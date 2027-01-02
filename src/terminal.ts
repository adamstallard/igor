import type { Readable, Writable } from 'node:stream'

/** The input ended, or the person pressed Ctrl-C or Ctrl-D, before an answer was complete. */
export class NoAnswer extends Error {}

/** What a command needs from the person running it. */
export interface Terminal {
  say(text: string): void
  /** Prints `prompt` and returns the line typed after it. */
  ask(prompt: string): Promise<string>
  /** As `ask`, showing nothing of what is typed or pasted. */
  askHidden(prompt: string): Promise<string>
}

type Input = Readable & { isTTY?: boolean; setRawMode?: (raw: boolean) => unknown }

/** A pause this long after a line break ends a hidden answer. After an Esc character, it means the Esc key was pressed. */
const QUIET_MS = 150

/** `MARK_PASTES` has the terminal mark where each paste begins and ends. `UNMARKED` stops that. */
const MARK_PASTES = '\u001b[?2004h'
const UNMARKED = '\u001b[?2004l'

/** A key or a paste's mark, as a terminal sends it: `ESC [ … x`, `ESC [ [ x`, `ESC O x` or `ESC x`, where x is its last character. */
const WHOLE_SEQUENCE = /^\u001b(?:\[[0-?]*[ -/]*[@-Z\\-~]|\[\[.|O.|[^[O])$/

/**
 * A secret as it is typed or pasted into a terminal in raw mode, where the terminal acts on no key
 * itself, so Backspace and Ctrl-C arrive as characters.
 * Fed one character at a time, because a terminal may split a paste anywhere, an escape sequence
 * included.
 */
class HiddenLine {
  private typed: string[] = []
  private sequence = ''
  private pasting = false
  /** Whether a line break outside a paste was the last thing typed. */
  ended = false

  get text(): string {
    return this.typed.join('')
  }

  /** Forgets an Esc that nothing followed, which was the key itself and began no sequence. */
  dropEsc(): void {
    if (this.sequence === '\u001b') this.sequence = ''
  }

  take(char: string): void {
    if (this.sequence === '\u001b' && (char === '\u007f' || char === '\b')) {
      // Option-Delete, which deletes a word. A secret is one word, so that is all of it.
      this.sequence = ''
      this.typed = []
      this.ended = false
      return
    }
    if (this.sequence !== '' && char >= ' ') {
      this.sequence += char
      if (!WHOLE_SEQUENCE.test(this.sequence)) return
      if (this.sequence === '\u001b[200~') this.pasting = true
      if (this.sequence === '\u001b[201~') this.pasting = false
      this.sequence = ''
      return
    }
    this.sequence = char === '\u001b' ? char : ''
    if (char === '\u0003' || char === '\u0004') throw new NoAnswer('it was cancelled')
    if (char === '\r' || char === '\n') {
      // Text copied from a terminal that wrapped it holds line breaks, so one inside a paste does
      // not end the answer.
      if (!this.pasting) this.ended = true
      return
    }
    if (char === '\u007f' || char === '\b') this.typed.pop()
    // Ctrl-U and Ctrl-W, which clear a line and its last word. A secret is one word.
    else if (char === '\u0015' || char === '\u0017') this.typed = []
    else if (char >= ' ') this.typed.push(char)
    else return
    this.ended = false
  }
}

/** The terminal at `input` and `output`, where either can be a pipe instead. */
export function terminalOn(input: Input, output: Writable): Terminal {
  // What has arrived and no answer has used, such as the lines after the first from a pipe.
  let waiting = ''

  /** Hands each chunk to `onChunk` until `answer` is called, which can be after `onChunk` returns. */
  function read(onChunk: (chunk: string, answer: (text: string) => void) => void): Promise<string> {
    return new Promise((resolve, reject) => {
      const settle = (finish: () => void) => {
        input.off('data', data)
        input.off('end', end)
        input.off('error', fail)
        input.pause()
        finish()
      }
      const fail = (error: unknown) => settle(() => reject(error))
      const answer = (text: string) => settle(() => resolve(text))
      const data = (chunk: string) => {
        try {
          onChunk(chunk, answer)
        } catch (error) {
          fail(error)
        }
      }
      const end = () => fail(new NoAnswer('its input ended before an answer'))
      if (input.readableEnded) {
        end()
        return
      }
      input.setEncoding('utf8')
      input.on('data', data)
      input.on('end', end)
      input.on('error', fail)
      input.resume()
    })
  }

  function firstLine(): string | undefined {
    const end = waiting.indexOf('\n')
    if (end === -1) return undefined
    const line = waiting.slice(0, end).replace(/\r$/, '')
    waiting = waiting.slice(end + 1)
    return line
  }

  async function line(): Promise<string> {
    return (
      firstLine() ??
      (await read((chunk, answer) => {
        waiting += chunk
        const line = firstLine()
        if (line !== undefined) answer(line)
      }))
    )
  }

  /**
   * Reads up to a line break that nothing follows for `QUIET_MS`. Not every terminal marks pastes,
   * and an unmarked one can arrive in pieces, the first ending at a line break inside it. Ending
   * the answer there would show the rest of the secret on the terminal and leave it for the shell
   * to read.
   */
  function hiddenLine(): Promise<string> {
    const line = new HiddenLine()
    let quiet: NodeJS.Timeout | undefined
    return read((chunk, answer) => {
      clearTimeout(quiet)
      for (const char of chunk) line.take(char)
      quiet = setTimeout(() => {
        line.dropEsc()
        if (line.ended) answer(line.text)
      }, QUIET_MS)
    }).finally(() => clearTimeout(quiet))
  }

  return {
    say: (text) => void output.write(text),
    async ask(prompt) {
      output.write(prompt)
      return line()
    },
    async askHidden(prompt) {
      if (input.isTTY !== true || input.setRawMode === undefined) {
        output.write(prompt)
        return line()
      }
      // Raw mode turns the terminal's own echo off. It is on before the prompt appears, so
      // nothing pasted in answer to the prompt can be shown.
      input.setRawMode(true)
      try {
        output.write(MARK_PASTES + prompt)
        return await hiddenLine()
      } finally {
        input.setRawMode(false)
        output.write(`${UNMARKED}\n`)
      }
    },
  }
}
