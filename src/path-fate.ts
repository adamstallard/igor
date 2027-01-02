import type { PathState } from './path-state.js'
import { onSpecificationPath, type Phase } from './phases.js'

/** What is at a path, where a path with no state holds nothing. */
export type Kind = PathState['kind'] | 'absent'

/**
 * What a run does with a path that the worker changed:
 * - `published` and `deleted`: the pull request gets the change;
 * - `left-out`: the pull request keeps what it holds there, and its body names the path;
 * - `stops`: nothing is published, and a person is told of the path.
 */
export type Fate = 'nothing' | 'published' | 'deleted' | 'left-out' | 'stops'

type Change = 'nothing' | 'write' | 'remove' | 'foreign' | 'unreadable'

/**
 * What the worker did to a path whose state or content changed, by what was there before and what is
 * there now. A submodule's files belong to another repository, so whatever changed inside one is
 * `foreign`. An ignored path is left out without a word, as in any commit.
 */
const TABLE: Record<Kind, Record<Kind, Change>> = {
  // now:         absent               file           link           submodule             ignored             unreadable
  absent:     { absent: 'nothing', file: 'write', link: 'write', submodule: 'foreign', ignored: 'nothing', unreadable: 'unreadable' },
  file:       { absent: 'remove',  file: 'write', link: 'write', submodule: 'foreign', ignored: 'nothing', unreadable: 'unreadable' },
  link:       { absent: 'remove',  file: 'write', link: 'write', submodule: 'foreign', ignored: 'nothing', unreadable: 'unreadable' },
  submodule:  { absent: 'remove',  file: 'write', link: 'write', submodule: 'foreign', ignored: 'nothing', unreadable: 'unreadable' },
  ignored:    { absent: 'nothing', file: 'write', link: 'write', submodule: 'foreign', ignored: 'nothing', unreadable: 'unreadable' },
  unreadable: { absent: 'remove',  file: 'write', link: 'write', submodule: 'foreign', ignored: 'nothing', unreadable: 'unreadable' },
}

/** Decides one changed path. `path` is `undefined` where its name is not text, which no run can publish. */
export function fateOf(before: Kind, now: Kind, path: string | undefined, phase: Phase): Fate {
  const change = TABLE[before][now]
  if (change === 'nothing') return 'nothing'
  if (path === undefined) return 'stops'
  switch (change) {
    case 'unreadable':
      return phase === 'one' ? 'stops' : 'left-out'
    case 'foreign':
      return 'left-out'
    case 'write':
    case 'remove':
      if (phase === 'one' && !onSpecificationPath(path)) return 'left-out'
      return change === 'write' ? 'published' : 'deleted'
  }
}
