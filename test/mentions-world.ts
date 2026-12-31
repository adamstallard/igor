import type { Comment, Discussion, Mention, MentionRef, MentionSurface } from '../src/adapter.js'
import {
  AnswerRuns, type Hold, keepingOthers, type MentionDeps, type MentionReport, MentionsSource, type MentionState, type Visibility,
} from '../src/mentions.js'
import type { Role } from '../src/role.js'
import { roleNamed } from './github-world.js'

export const ME = 'igor-backend[bot]'
export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

const RANK: Record<Visibility, number> = { private: 0, internal: 1, public: 2 }
export const mismatch = (store: Visibility, worked: Visibility): boolean => RANK[worked] < RANK[store]

export interface Item { repo: string; native: string; open: boolean; seat: boolean; discussion: Discussion }

/** What a cycle returned, with the mentions it handed on by id. */
export interface Cycled { on: string[]; report: MentionReport }

/** A fake tracker with a clock, and one role's source reading it. Reads and writes named in `fails` fail. */
export class World {
  now = Date.parse('2026-12-01T12:00:00Z')
  store: Visibility | 'failed' = 'private'
  /** The visibility of each worked repository. One not named here is private. */
  visibility: Record<string, Visibility | 'failed'> = {}
  writers = new Set(['wren'])
  fails = new Set<string>()
  items: Item[] = []
  mentions: (Mention & {
    gone?: true
    /** Set where GitHub lists the mention's latest change late: when it first does. */
    listedAt?: number
  })[] = []
  opened: { repo: string; oldest: string; closed?: string }[] = []
  /** What the state branch holds. */
  state: MentionState | undefined
  settledRows = new Set<string>()
  released: string[] = []
  holds: Hold[] = []
  runs = new AnswerRuns()
  posts: string[] = []
  /** For each post, the accounts to which it must not read as a stop or a go-ahead. */
  heededBy: (readonly string[])[] = []
  /** Runs once, right after the cycle has asked the time. */
  meanwhile: (() => void) | undefined
  /** Runs once, right before the next write. It stands for a write by another process of the role that lands first. */
  beforeWrite: (() => void) | undefined
  listings: { repo: string; since: string; open: boolean }[] = []
  writes: MentionState[] = []
  reads: string[] = []
  role: Role
  source: MentionsSource
  private made = 0

  constructor(role: Partial<Role> = {}) {
    this.role = roleNamed('backend', role)
    this.source = this.start()
  }

  /** Starts the process again, under another role file if given: its memory is gone, and the state branch is not. */
  start(role: Partial<Role> = {}): MentionsSource {
    this.role = { ...this.role, ...role }
    this.runs = new AnswerRuns()
    const deps: MentionDeps = {
      role: this.role, identity: ME, store: 'o/lore', runs: this.runs, mismatch,
      surface: () => this.surface(),
      visibility: async (repo) => {
        const seen = repo === 'o/lore' ? this.store : this.visibility[repo] ?? 'private'
        if (seen === 'failed') throw new Error('no answer')
        return seen
      },
      holds: async () => this.holds,
      settled: async () => new Set(this.settledRows),
      readState: async () => structuredClone(this.state),
      writeState: async (read, next) => {
        this.need('write')
        const act = this.beforeWrite
        this.beforeWrite = undefined
        act?.()
        this.state = structuredClone(keepingOthers(read, next, this.state))
        this.writes.push(this.state)
        this.need('answer to the write')
      },
      recordReleased: async (m) => {
        this.need('record')
        this.settledRows.add(m.id)
        this.released.push(m.id)
      },
    }
    return (this.source = new MentionsSource(deps))
  }

  iso(at = this.now): string { return new Date(at).toISOString() }

  item(over: Partial<Item> = {}): Item {
    const native = String((this.made += 1))
    const repo = over.repo ?? 'o/r'
    const candidate = {
      id: `github:${repo}#${native}`, tracker: 'github', repo, native, title: '', body: '', labels: [], state: 'open', holders: [],
    } as never
    const item: Item = { repo, native, open: true, seat: false, discussion: { item: candidate, comments: [], removals: [], handedOver: [] }, ...over }
    this.items.push(item)
    return item
  }

  say(item: Item, body: string, who: Partial<Comment> = {}): Comment {
    const link = `https://github.com/${item.repo}/issues/${item.native}#issuecomment-${(this.made += 1)}`
    const said: Comment = { author: 'wren', at: this.iso(), body, accounts: {}, link, ...who }
    item.discussion.comments.push(said)
    item.discussion.comments.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    return said
  }

  mention(item: Item, over: Partial<Mention> = {}): Mention {
    const text = over.text ?? '@igor-backend what is this?'
    const said = this.say(item, text, {
      author: over.author ?? 'wren', at: over.postedAt ?? this.iso(), ...(over.bot === true ? { bot: true as const } : {}),
    })
    const made: Mention = {
      id: `comment:${said.link!.split('-').at(-1)}`, kind: 'comment', repo: item.repo, repoId: 9, native: item.native,
      link: said.link!, postedAt: said.at, changedAt: said.at, author: said.author, authorId: 7, bot: false, text, accounts: {},
      ...over,
    }
    this.mentions.push(made)
    return made
  }

  private need(what: string): void {
    this.reads.push(what)
    if (this.fails.has(what)) throw new Error('no answer')
  }

  private at(ref: Pick<MentionRef, 'repo' | 'native'>): Item {
    const found = this.items.find((i) => i.repo === ref.repo && i.native === ref.native)
    if (found === undefined) throw new Error('gone')
    return found
  }

  surface(): MentionSurface {
    return {
      time: async () => {
        this.need('time')
        const at = this.iso()
        const act = this.meanwhile
        this.meanwhile = undefined
        act?.()
        return at
      },
      repositoriesOpenedIn: async (_sources, closedSince) => {
        this.need('search')
        return this.opened
          .filter((o) => o.closed === undefined || (closedSince !== undefined && o.closed >= closedSince))
          .map(({ repo, oldest }) => ({ repo, oldest }))
      },
      mentionsSince: async (repo, since, only) => {
        this.need(`list ${repo}`)
        this.listings.push({ repo, since, open: only === 'openItems' })
        return this.mentions.filter((m) =>
          m.repo === repo && m.gone === undefined && (m.listedAt ?? 0) <= this.now &&
          (only === 'openItems' ? this.at(m).open && m.postedAt >= since : m.changedAt >= since))
      },
      readMention: async (ref) => {
        this.need('mention')
        const found = this.mentions.find((m) => m.id === ref.id && m.gone === undefined)
        if (found === undefined) throw new Error('gone')
        return found
      },
      discussion: async (ref) => (this.need('comments'), structuredClone(this.at(ref).discussion)),
      changesSeatFile: async (ref, store) =>
        ref.repo === store && (this.need('files'), this.at(ref).seat && this.at(ref).open),
      mayWrite: async (_repo, login) => (this.need('access'), this.writers.has(login)),
      trusts: async () => false,
      reply: async (ref, body, igors) => {
        this.need('reply')
        this.heededBy.push(igors)
        this.posts.push(body)
        this.say(this.at(ref), body, { author: ME, bot: true })
      },
    }
  }

  async cycle(minutes = 10): Promise<Cycled> {
    this.now += minutes * MINUTE
    const { handedOn, report } = await this.source.cycle()
    return { on: handedOn.map((h) => h.candidate.requester.id), report }
  }

  get waiting(): string[] { return (this.state?.waiting ?? []).map((w) => w.id) }

  /** A world whose source has read an empty tracker once, so that it has a watermark. */
  static async started(set: (w: World) => void = () => undefined, role: Partial<Role> = {}): Promise<World> {
    const w = new World(role)
    set(w)
    await w.cycle()
    return w
  }
}

export const sourcesIn = (...repos: string[]): Partial<Role> => ({ sources: repos.map((repo) => ({ tracker: 'github', repo, query: '' })) })
