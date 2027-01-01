import { describe, expect, it } from 'vitest'
import { mentionsAccount, notifyingNobody } from '../src/github-text.js'

const Z = '\u200B'
/** Compared by code point, since U+200B prints as nothing. */
const points = (text: string): string[] => [...text].map((c) => c.codePointAt(0)!.toString(16))
const expectText = (given: string, wanted: string): void => expect(points(notifyingNobody(given))).toEqual(points(wanted))

describe('text that notifies nobody', () => {
  it.each([
    // @scenario surface-adapter: A copied mention notifies nobody
    ['a copied mention', 'as @alice said', `as @${Z}alice said`],
    // @scenario surface-adapter: A team mention notifies nobody
    ['a team mention', '@acme/everyone look', `@${Z}acme/everyone look`],
    // @scenario surface-adapter: An at sign written as an entity notifies nobody
    ['a decimal entity', '&#64;alice', `@${Z}alice`],
    ['a padded decimal entity', '&#0064;alice', `@${Z}alice`],
    ['a hexadecimal entity', '&#x40;alice &#X0040;bob', `@${Z}alice @${Z}bob`],
    ['a named entity', '&commat;alice', `@${Z}alice`],
    // @scenario surface-adapter: A code fence never closed lets no mention through
    ['an unclosed fence', '```\n@alice', `\`\`\`\n@${Z}alice`],
    ['a fence closed by too short a run', '````\n@alice\n```', `\`\`\`\`\n@${Z}alice\n\`\`\``],
    ['an unclosed fence in a quote', '> ```\n> @alice\n\nafter\n```', `> \`\`\`\n> @${Z}alice\n\nafter\n\`\`\``],
    // @scenario surface-adapter: A stray backtick does not let a mention notify
    ['a stray backtick', 'a ` then @alice', `a \` then @${Z}alice`],
    ['backtick runs of different lengths', 'a `` then @alice ` b', `a \`\` then @${Z}alice \` b`],
    // @scenario surface-adapter: A blank line does not let a mention notify
    ['a blank line between backticks', 'a `\n\n@alice `', `a \`\n\n@${Z}alice \``],
    // @scenario surface-adapter: A package scope in prose gets a zero-width space
    ['a package scope in prose', 'install @types/node', `install @${Z}types/node`],
    // @scenario surface-adapter: An at sign after a hyphen or full stop gets a zero-width space
    ['a hyphen or full stop before it', 'cc.@alice and x-@alice', `cc.@${Z}alice and x-@${Z}alice`],
    ['a fence line inside raw HTML', '<details>\n```\n@alice\n```\n</details>', `<details>\n\`\`\`\n@${Z}alice\n\`\`\`\n</details>`],
    ['a code span split by a table cell', '| a | b |\n| - | - |\n| `x | @alice` |', `| a | b |\n| - | - |\n| \`x | @${Z}alice\` |`],
    ['the second paragraph of a footnote', '[^1]\n\n[^1]: note\n\n    @alice', `[^1]\n\n[^1]: note\n\n    @${Z}alice`],
    ['an at sign in raw HTML', '<code>@alice</code>', `<code>@${Z}alice</code>`],
    ['a letter outside ASCII before it', 'é@alice', `é@${Z}alice`],
    ['a byte order mark at the start', '\uFEFF`a` @alice', `\`a\` @${Z}alice`],
    ['a byte order mark before another', '\uFEFF\uFEFF@https://example.com', `@${Z}https://example.com`],
    // @scenario surface-adapter: A mention in underscore italics notifies nobody
    ['italics written with underscores', '_@alice_ and __@alice__ and *_@acme/web_*', `_@${Z}alice_ and __@${Z}alice__ and *_@${Z}acme/web_*`],
    // @scenario surface-adapter: A mention right after an email address notifies nobody
    ['an address straight before it', 'foo@bar.com@alice', `foo@bar.com@${Z}alice`],
    ['an entity in raw HTML with no semicolon', '<p>&#64alice &#x40zoe</p>', `<p>@${Z}alice @${Z}zoe</p>`],
    ['an entity straight before it', '<p>&nbsp@alice</p>', `<p>&nbsp@${Z}alice</p>`],
    ['a tag that only some versions read as raw HTML', '<source> x\n```\n@alice\n```', `<source> x\n\`\`\`\n@${Z}alice\n\`\`\``],
    ['a comment that only some versions read as one', 'x <!-- -- ` --> ` @alice `', `x <!-- -- \` --> \` @${Z}alice \``],
    ['a run of backticks too long for GitHub', `${'`'.repeat(81)}@alice${'`'.repeat(81)}`, `${'`'.repeat(81)}@${Z}alice${'`'.repeat(81)}`],
    ['an address GitHub does not link', ']www.example.com/@alice', `]www.example.com/@${Z}alice`],
    ['a code span or a URL straight before it', '`a`@alice <https://example.com>@alice', `\`a\`@${Z}alice <https://example.com>@${Z}alice`],
    ['a code span straight before it', '`a`@alice `b`&#64;zoe', `\`a\`@${Z}alice \`b\`@${Z}zoe`],
    ['a URL earlier in the paragraph', 'https://example.com then @alice', `https://example.com then @${Z}alice`],
    ['a link to no web address', '[a](/@alice)', `[a](/@${Z}alice)`],
    ['a mention that already carries the space', `@${Z}alice`, `@${Z}alice`],
    // In every row from here on, Markdown parsers differ on where the code or the URL is.
    ['a longer run of backticks before a span', 'Use ``` to open a fence, then `npm i` and `@types/node`.', `Use \`\`\` to open a fence, then \`npm i\` and \`@${Z}types/node\`.`],
    ['a shorter run before a span', 'a ` b ``c`` ``@alice``', `a \` b \`\`c\`\` \`\`@${Z}alice\`\``],
    ['a tag on a line of its own after a list item', '- see\n<br>\nInstall `@types/node`', `- see\n<br>\nInstall \`@${Z}types/node\``],
    ['a fence under such a tag', '- see\n<br>\n```\n@alice\n```', `- see\n<br>\n\`\`\`\n@${Z}alice\n\`\`\``],
    ['an address that runs into a backtick', 'ftp://x.com/` @alice `', `ftp://x.com/\` @${Z}alice \``],
    ['an address after a bracket that does', ']www.x.com/` b ` @alice `', `]www.x.com/\` b \` @${Z}alice \``],
    ['an address before a link that does', 'https://x.com/](` @alice `', `https://x.com/](\` @${Z}alice \``],
    ['a declaration in small letters', 'x <!a` > ` @alice `', `x <!a\` > \` @${Z}alice \``],
    ['a fence in a list under indented code', '    >\n2) ```\n@a```', `    >\n2) \`\`\`\n@${Z}a\`\`\``],
    ['a table under a tab', '`\n\t2\n|-\n@e`', `\`\n\t2\n|-\n@${Z}e\``],
    ['an address after a bracket nothing closes', '[see https://x.com/@alice', `[see https://x.com/@${Z}alice`],
    ['a fence four spaces in', 'a\n    ```\n    @alice\n    ```', `a\n    \`\`\`\n    @${Z}alice\n    \`\`\``],
    ['a line left of its fence', '  ```\n@alice\n  ```', `  \`\`\`\n@${Z}alice\n  \`\`\``],
    ['a fence closed further in', '```\n@alice\n   ```\n@bob', `\`\`\`\n@${Z}alice\n   \`\`\`\n@${Z}bob`],
    ['a comment before a fence', '<!-- x\n\n```\n@alice\n```', `<!-- x\n\n\`\`\`\n@${Z}alice\n\`\`\``],
    ['one escaped backtick', '\\` @alice `', `\\\` @${Z}alice \``],
    ['a mail address that holds a backtick', 'mailto:a` @alice `', `mailto:a\` @${Z}alice \``],
    ['an escaped backtick', '\\`a` @alice `b\\`', `\\\`a\` @${Z}alice \`b\\\``],
    ['a link that holds a backtick', 'See [the docs](/a`b) and `c` by @alice in `d`', `See [the docs](/a\`b) and \`c\` by @${Z}alice in \`d\``],
    ['a host that begins with a hyphen', 'https://-a.b/@alice', `https://-a.b/@${Z}alice`],
    ['a comment that a footnote opens', '[^1]\n\n[^1]: <!-- a\n\n    --> `@alice`', `[^1]\n\n[^1]: <!-- a\n\n    --> \`@${Z}alice\``],
    ['a tag that a footnote opens, before a fence', '[^1]\n\n[^1]: <br>\n```\n@alice\n```', `[^1]\n\n[^1]: <br>\n\`\`\`\n@${Z}alice\n\`\`\``],
    ['a tilde fence that names a language across a line separator', '~~~a\u2028b\n```\n~~~\n@alice\n```', `~~~a\u2028b\n\`\`\`\n~~~\n@${Z}alice\n\`\`\``],
    ['a fence in a list closed by a line that begins with a tab', '- a\n  ```\n  \t```\n  @alice\n  ```', `- a\n  \`\`\`\n  \t\`\`\`\n  @${Z}alice\n  \`\`\``],
    ['a tag whose quote is never closed, before code', '<p align=\'center>\n\nDon\'t use `@alice` here', `<p align='center>\n\nDon't use \`@${Z}alice\` here`],
    ['a tag whose quote is never closed, before a fence', '<p align="center>\n\n```\n@alice\n```', `<p align="center>\n\n\`\`\`\n@${Z}alice\n\`\`\``],
    ['a fence longer than GitHub counts', `${'`'.repeat(256)}\nx\n${'`'.repeat(255)}\n\n@alice\n\n${'`'.repeat(256)}`, `${'`'.repeat(256)}\nx\n${'`'.repeat(255)}\n\n@${Z}alice\n\n${'`'.repeat(256)}`],
    ['a tilde fence before it', '~~~\n```\n@alice\n```\n~~~', `~~~\n\`\`\`\n@${Z}alice\n\`\`\`\n~~~`],
  ])('adds a zero-width space after an at sign: %s', (_name, given, wanted) => expectText(given, wanted))

  it.each([
    // @scenario surface-adapter: Code keeps its at sign
    ['a fenced block', '```sh\nnpm install @types/node\n```'],
    ['a fence in a list item', '- text\n\n  ```\n  @alice\n  ```'],
    ['a code span', 'use `@types/node` here'],
    ['an entity in a code span', 'write `&#64;alice`'],
    ['Windows line endings before a fence', 'a\r\n\r\n```\r\n@alice\r\n```'],
    // The identifier is the git remote, whose `@` stands inside a word.
    // @scenario surface-adapter: An identifier keeps its at sign
    ['a git remote and a URL', 'git@github.com:acme/web.git and https://example.com/@alice'],
    // @scenario surface-adapter: A URL keeps its at sign
    ['a URL in a sentence', 'see https://example.com/@alice for more'],
    ['HTML in a fence, and the code after it', '```html\n<!-- hi -->\nnpm i @types/node\n```\n\nand `@types/node`'],
    ['code after a tag named in code', 'The `<Preview>` and `Map<K, V>`:\n```sh\nnpm i @types/node\n```\nThen `@acme/ui`.'],
    ['a fence whose lines begin with a tab', '```make\n\t@echo\n```'],
    ['code after a comparison', 'a < b\n\n`@types/node`'],
    ['code after a paragraph in doubt', 'a ` b\n\n`@types/node`'],
    ['code in the line before a fence', '`@a`\n```\n@b\n```'],
    ['a fence right after a line of text', 'Run:\n   ```\n   @alice\n   ```'],
    ['a span beside another that holds a tag', 'a `List<T>` from `@types/node`'],
    ['an address in brackets', '(https://example.com/@alice)'],
    ['two fenced blocks', '```\n@a\n```\n\n```\n@b\n```'],
  ])('leaves an at sign as written: %s', (_name, given) => expectText(given, given))

  it('changes nothing in text whose at signs it has already handled', () => {
    const once = notifyingNobody('@alice &#64;bob `@c` ```\n@d')
    expect(points(notifyingNobody(once))).toEqual(points(once))
  })
})

describe('whether a text mentions an account', () => {
  const ME = 'acme-backend[bot]'
  it.each([
    '@acme-backend fix this',
    '@Acme-Backend fix this',
    'please, @acme-backend.',
    'cc.@acme-backend',
    '(@acme-backend)',
    '> quoted\n\n@acme-backend what of this?',
    '`a`@acme-backend',
    '`a` @acme-backend `b`',
    'https://example.com then @acme-backend',
    '`@acme-backend` is my name, and @acme-backend is asked',
    '| https://x.com|@acme-backend fix |',
    'awww.@acme-backend look',
    '`https://x.com`@acme-backend hi',
    '```\ncode\n```\n@acme-backend why?',
    '> ```\n@acme-backend why?',
    '~~~\n```\n~~~\n@acme-backend why?',
    '- use `foo\n- @acme-backend please check `bar`',
    '- > ```\n  > x\n  > ```\n\n@acme-backend go',
    '1. > ```js\n   > x\n   > ```\n\n2. @acme-backend go',
    `\`\`\`\n${'const a = { b: [1, 2] };\n'.repeat(2500)}\`\`\`\n\n@acme-backend why?`,
    // @scenario surface-adapter: A mention in underscore italics is found
    '_@acme-backend_ fix this',
    '_@acme-backend fix this_',
    '__@acme-backend__ fix this',
    '**_@acme-backend_** fix this',
    'please (_@acme-backend_)',
    '_@acme-backend, fix\nthis_ please',
    '_@acme-backend run `npm test`_',
    '__@acme-backend run `npm test`__',
    '_@acme-backend see https://example.com/a_',
    '_@acme-backend see https://example.com/a_.',
    '_@acme-backend see www.example.com_',
    '~~_@acme-backend see https://example.com/a_~~',
  ])('is a mention: %s', (text) => expect(mentionsAccount(text, ME)).toBe(true))

  it.each([
    'ops@acme-backend',
    // The next two rows, a word that ends in `_`: @scenario surface-adapter: An underscore inside a word before the at sign is not a mention
    'ops_@acme-backend',
    'ops_@acme-backend_',
    // @scenario surface-adapter: An underscore that no other closes keeps a text from mentioning the Igor
    '_@acme-backend',
    '_@acme-backend fix _ this',
    '_@acme-backend fix snake_case',
    '_@acme-backend\n\nfix this_',
    // A letter before the `@` or its underscores, a backslash, and a `_` inside a word.
    'é_@acme-backend_',
    '\u{20BB7}@acme-backend',
    '\u{20BB7}_@acme-backend_',
    '\\_@acme-backend_ fix this',
    '_@acme-backend look_www.example.com',
    'é@acme-backend',
    '@acme-backend-2 fix this',
    '@acme-backend2 fix this',
    '> @acme-backend fix this',
    '  > @acme-backend fix this',
    'use `@acme-backend` to ask',
    '```\n@acme-backend\n```',
    '```\n@acme-backend',
    '```\n\n@acme-backend\n```',
    '````\n```\n@acme-backend\n````',
    '`@acme-backend` and ``',
    'https://example.com/@acme-backend',
    '[https://x.com/@acme-backend](https://x.com/@acme-backend)',
    '[see https://x.com/@acme-backend for more]',
    '<a href="https://x.com/@acme-backend">x</a>',
    '<details>\nhttps://x.com/@acme-backend\n</details>',
    '[x](/@acme-backend)',
    'ftp://x.com/@acme-backend',
    'www.x.com/@acme-backend',
    '~~~\n@acme-backend\n~~~',
    '- see\n\n  ```\n  @acme-backend\n  ```',
    '```\n~~~\n@acme-backend\n```',
    '``a ` @acme-backend``',
    'a `line\n@acme-backend` here',
    `x ${'.'.repeat(5000)} @acme-backend-2 fix`,
    '> first\r\n> @acme-backend',
    'acme-backend',
    '',
    '```\n```js\n@acme-backend\n```',
  ])('is no mention: %s', (text) => expect(mentionsAccount(text, ME)).toBe(false))

  it('takes a dot in an account for a dot', () => expect(mentionsAccount('@axb', 'a.b')).toBe(false))

  it('matches nothing for an account with no name', () => expect(mentionsAccount('an @ sign', '')).toBe(false))
})

describe('a text made to be slow to read', () => {
  it.each([
    '*a_ ', '_@acme-backend ', '_', 'a_', '_@nobody ', '://_', '://_.', 'a]', 'a <!-- ', '[a](', '>', '@a', 'a@', 'www.', 'a://', '`', '` ', '``a`', '- ', '```\n', '  ```\n', '&', ' ', '1. ', 'https://a.b/',
  ])('is read in little time: %j', (unit) => {
    for (const text of [`@acme-backend ${unit.repeat(65000 / unit.length)}@alice`, `${unit.repeat(500)}a${'\n'.repeat(60000)}@alice`]) {
      const began = performance.now()
      expect(mentionsAccount(text, 'nobody')).toBe(false)
      expect(notifyingNobody(text)).toContain('@')
      expect(performance.now() - began).toBeLessThan(1000)
    }
  })
})
