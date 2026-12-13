## Open Questions

### Whether an installation token reads write access for a collaborator who has it

The mentions source reads a mention's author's write access from `user.permissions.push` with
the role's App installation token. That token has read an admin, as `permission: admin`, and a
non-collaborator: on 2026-12-13 the igor-generalist App's token read `octocat` on
igor-throwaway-tests as `permission: none`, `role_name` empty and every entry of
`user.permissions`, `push` included, `false`. A collaborator with write access only has not been
read; task 2.0c reads one. If the token reads such a collaborator as `push: false`, their
mentions are ignored as a stranger's, with nothing held or reported. If the read errors instead,
each of their mentions is held and then released unanswered after 24 hours, named in the cycle
report. Either way the fallback is to read the collaborator list instead.
*Recommended:* measure before task 2.1 is built.

### Whether answering is built before #220's guard

#220 archives after this change in the archive order issue #204 sets, and code is built in that
order, so this
change's code can run before #220's *Nothing from a private repository is written to a public
state branch* does. Until then, an answering run's transcript can carry a private repository's
mention to a state branch in a public repository (see *Known Limits* below). The options are to build
answering after #220's code merges, or to accept the limit until then. *Recommended:* build
answering after #220's code, since a role whose state branch is in a public repository and that
answers mentions in a private one is the only case exposed, and the cost of waiting is only that answering is built later.

## What measurement showed

Each entry names the requirements whose GitHub behaviour it measured. A requirement that rests on
GitHub behaviour no entry measured is listed under *Waiting* below.

- **The margin**, for *An Igor learns it was addressed by being mentioned*. The design assumed
  GitHub lists every update kind within 12 seconds, as it listed a comment-only review by the pull request's author. On 2026-12-12, on a pull request one GitHub App opened, a second App's
  approval showed in `issues?since=` 14 seconds late, so the margin, ten times the longest lag
  rounded up, rose from 120 to 150 seconds. A comment edit reached `issues?since=` 4 seconds
  after the edit, stamped with the edit's own time, well inside 150 seconds. Each update kind was
  measured once, accurate to about 1.5 seconds either way.
- **Searching for mentions of an App's bot account finds none, and searching for what an App opened finds those items**, for *A mention is
  found by reading the repositories, not by search* and *An Igor learns it was addressed by being
  mentioned*. On 2026-10-04 `mentions:dependabot[bot]` returned no results (`surface-adapter`'s
  decisions.md). On 2026-12-05 `repo:adamstallard/igor-throwaway-tests author:app/igor-generalist`
  returned the App's three issues and its pull request, so the repositories holding what the
  Igor opened are found by search (task 1.2e).
- **The permission read**, for *Authority to instruct is write access on the artifact*. An
  installation token read an admin on 2026-12-05 and a non-collaborator on 2026-12-13, as the
  open question above gives; a collaborator with write access only waits on task 2.0c.
- **A transferred issue**, for *A waiting mention no run can answer is released*. On 2026-12-13,
  issue 52 of igor-throwaway-tests, with one comment, was transferred to a second private
  throwaway repository, where it became issue 1. A REST read of the issue at its old address
  answered `301` with its new address. The issue's id and node id changed, and so did the
  comment's: its id went from 7665082775 to 7665084159 and its URL to the new repository, and the
  old comment id answered `404` in REST and resolved to nothing in GraphQL. The comment kept its
  author, body and `created_at`. So a held mention whose issue was transferred fails every read,
  and is released after 24 hours, as any mention that cannot be read is. Answering where the
  issue went would mean following the redirect, finding the mention again by author and
  `created_at`, and reading its author's write access in a repository where that access can
  differ and where the App may not be installed. That path is not built. The mention's author is
  not told, since a reply would need the same path; where the role reads the new repository, the
  author can mention the Igor again there, though nothing prompts them to, and where it does not,
  the request is lost. The untold author and the lost request are accepted rather than build the path.
- **An `@` that a reply repeats and that notifies nobody**, for *A requester's words are ingested content*. On
  2026-12-05, `&#64;name` still mentioned
  ([issue 23](https://github.com/adamstallard/igor-throwaway-tests/issues/23)); `@`, U+200B, then
  the name rendered as plain text with no `mentioned` event
  ([issue 27](https://github.com/adamstallard/igor-throwaway-tests/issues/27#issuecomment-7445984830)),
  and posted by the igor-generalist App it notified nobody
  ([issue 28](https://github.com/adamstallard/igor-throwaway-tests/issues/28)).
- **An `@` inside code**, for *A requester's words are ingested content*. A comment on PR 51 in
  igor-throwaway-tests naming an account only in an inline code span and in a fenced block left
  the pull request out of `issues?mentioned=` for that account, which lists every item where
  GitHub found a mention of it. So GitHub did not read either as a mention, and task 8.1's rule
  leaving an `@` in a reply's code as written holds.
- **Linear.** Two measurements on Linear were taken on 2026-12-12: whether a copied `@` in a
  Linear issue's description mentions anyone, and whether Linear's search finds an issue whose
  description links a request. Their results moved to
  [#251](https://github.com/adamstallard/igor/issues/251), with the rules for a role that claims
  on Linear, for whoever adds a Linear adapter.

*Waiting.* *A waiting mention no run can answer is released* assumes that reading a deleted
comment, or a comment on a deleted item, by id fails; the rule releases on any failure, and the assumption was not measured. *A run a mention starts ends with a reply* assumes that a reply on an archived
repository fails, which GitHub documents and was not measured. Neither rule depends on which
error comes back.

## Known Limits

### A private repository's words reach the state branch in an answering run's transcript

Where the state branch is in a public repository, an answering run's transcript carries a private repository's words:
the transcript goes to the state branch, as `task-execution` records every worker's, and it
carries the mention's words. This closes when #220's implementation merges: its *Nothing from a
private repository is written to a public state branch* covers it.

### Lore more private than the item can reach a public reply

A reply on a public repository can repeat lore the worker was given, and `lore-firing` in force
filters lore by scope alone, the roles an entry applies to, with no check of how private the
entry's source is. This closes when #216's implementation merges: its *No entry reaches a run more visible than
its sources* withholds every lore entry, of any scope, from a run whose item's repository is
more visible than even one of the entry's sources.
