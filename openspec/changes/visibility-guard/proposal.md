# Visibility guard: the lore store is no more visible than a repository Igor works (#219, #212)

Builds on: read-seat-windows-from-the-stream (adamstallard/igor#143)
Builds on: check-a-lore-repository (adamstallard/igor#113)
Builds on: seat-files (adamstallard/igor#171)
Builds on: stopped-scope-visible (adamstallard/igor#82)

## Decisions

1. **Igor refuses to work a repository less visible than its lore store.** The lore
   store is the repository `igor.config.yaml` names as `destination`, and its `igor-state`
   branch holds every Igor's records, worker transcripts among them. A transcript can quote the
   worked repository, so a more visible store would show that repository's content to more people.
   A team that works repositories of mixed visibility keeps its store no more visible than the least visible of
   them, and accepts that outsiders then cannot read the lessons about its more visible ones.
2. **The comparison is of two visibilities, each read from GitHub's API as the role's GitHub
   App.** A repository's `visibility` field is `private`, `internal` or `public`, which rank in
   that order from least to most visible. An internal repository's readers are its whole
   enterprise, so an internal store may not serve a private repository, nor a public store an
   internal one. The start check, the check of each item and the check before a write all use this
   comparison. The `publicStore` setting is never read for it, since a store made public after the
   setting was written leaves it wrong (#91).
3. **At start, the check covers every repository that the sources of any of the team's roles name,
   and a mismatch refuses the start, naming the store and each repository less visible than it.**
   All the roles share the one store. The process exits with status 78, under #82's *A process that
   refuses to start exits with status 78*. A role's GitHub App may not be installed on another
   role's repository, and GitHub then answers its read with a 404. Such a repository counts as
   internal, since a 404 shows only that it is not public. So its 404 refuses the start beside a
   public store and not beside an internal one. The other role's own start, whose App can read the
   repository, compares its exact visibility.
4. **A candidate from a repository less visible than the store is skipped, and a
   condition names both repositories.** A condition is Igor's record of a fault and its cure. The
   candidate is skipped before triage and before any claim. The cycle's triage decisions record the
   skip without content. Igor posts nothing on the item, unless it holds the item or was handed it:
   it then posts a handoff that gives the visibility mismatch as the reason, and after that releases
   the item. The
   condition is #171's kind, *A read-cleared condition opens on a failing read and clears on a
   passing one*, with the cure key `repo:<owner>/<name>:visibility` naming the worked
   repository. A candidate's repository is the code-host repository its run works: for a GitHub
   item, the item's own, which may differ from the one its source names, since a source's query
   can hold a second `repo:` qualifier. The condition also clears in two cases where the Igor no longer
   works the repository: at a cycle whose read of it gets a 404, and at a start after the source that
   returned the item was removed.
5. **A visibility change while Igor runs is caught at the next read:** a repository made less
   visible, or a store made more visible. At every cycle the code reads the store's visibility, the
   visibility of each repository a candidate comes from, and that of each repository with an
   open visibility condition (decision 4).
6. **Where a run works a repository less visible than the store, Igor never writes that run's
   transcript, or other content of the repository, to the store's state branch.**
7. **The code reads both visibilities again just before it writes a run's records, and on a
   mismatch, or a read GitHub does not answer, writes the records without their content.** A run
   can outlast a cycle, so a store made public after the cycle's read would otherwise receive
   that run's transcript. The run's ledger row keeps its structured fields, such as cost and
   outcome, because seat budgets sum every run's cost from the state branch. A run's pull request
   is published before its records are written. It names a transcript only where a read just
   before publishing is answered and finds no mismatch. Where the read before the write then
   withholds the transcript, as when the repository was made private in between, Igor removes the
   transcript path from the body, and reports an edit that fails. Igor also reads the visibilities
   again before every other write of content to the state branch. Each such read covers every
   repository the content comes from. Where a comment asked for the work, that includes the
   repository holding the comment. *Rejected:* reading
   once per cycle only, which leaves that window open for as long as a run lasts; and writing
   nothing at all, which would drop the run's cost from its seat's budget.
8. **`igor doctor` (#113) reports a mismatch by invoking the start check of decision 3**
   for each role, under #113's decision 3: `doctor` invokes an existing check and never
   re-implements one. Where `doctor` lacks a role's App key, that role's check is reported
   unchecked.
9. **#188's action log and #190's evidence table rely on this guard, and neither change drops
   anything by visibility itself.**
10. **A visibility read GitHub does not answer at a cycle leaves that repository's candidates for
    the next cycle, and opens no condition.** Where the unanswered read is the store's, every
    candidate of the cycle waits. Counting the store as public, as the start check does, would skip
    those from a private or internal repository as mismatches, and their sources' watermarks would pass them. Each waiting
    candidate holds its source's watermark back, as an untriaged one does, so the next cycle sees
    it again. An outage is not a mismatch, and a condition whose cure is changing a repository's
    visibility would mislead. At start, #82's rule for a check GitHub did not answer applies
    (exit 1) to a source's repository. At start, a store whose visibility GitHub does not return
    counts as public, so the start goes ahead only where every repository compared is public. Where the
    cause is an outage, the refused start exits with status 1, so that systemd tries it again.
11. **What counts as content is any text a run produced or read; structured fields are not.**
    A record's item id, cost, outcome and exit code stay, so the ledger stays whole.
12. **The rules live in a new capability, `visibility-guard`.** *Rejected:* `lore-store`, which
    owns the configuration. The guard reaches discovery, execution and `igor
    doctor`, not only the store's configuration.
13. **A pull request whose run's records were written without content names no transcript.**
    The code on `main` links the transcript in a pull request's body only where the store is
    public, since only then can the pull request's readers open it. Where a store turns public
    during a run on a private repository, decision 7 writes no transcript, so the link would
    point at nothing. Decision 7 says how the body is kept from naming one.

## Why

An Igor's transcripts and other records go to the state branch of its lore store, which is a
different repository from the one it works. A transcript can quote the worked repository's code
and its issues' text. Nothing compares the two repositories' visibilities, so a public store
serving a private repository publishes that repository's content.

The in-force `lore-review` requirement *A public destination refuses privately-sourced entries*
guards lore entries only, and trusts a `publicStore` setting that can be out of date (#91). A team
that works only private repositories and has a public store has every lesson refused by it, one at a
time. This change leaves that requirement as it is: it still catches an entry citing a
repository that no role works, or a repository that was made private after the start.

## What Changes

- New capability `visibility-guard`: the comparison, the start check, the per-candidate skip and
  its condition, the check of an item a person names, the reads before a run publishes and before
  text about an item is written to the state branch, and `igor doctor`'s report.
- `src/github.ts` gains a read of a repository's `visibility` as the App.

## Capabilities

### New Capabilities

- `visibility-guard`: Igor never works a repository less visible than its lore store, and writes
  none of such a repository's content to the store's state branch.

### Modified Capabilities

- `task-execution`: *Transcripts and outcomes are captured to the state branch* writes no
  transcript for a run whose content the guard withholds.

## Impact

- **Archive order:** every change the `Builds on:` lines at the top of this file name is ahead
  of this change in the order the open changes archive in.
  `lore-search` (#216) comes after this change in that order and modifies *Transcripts and outcomes are captured to the state branch* too,
  so `lore-search` must build on this change and restate that requirement from this change's text.
- **Code:** the start path in `src/cli.ts` (`actAsApp`), the cycle in `src/loop.ts`, the
  state-branch writes and the pull request body in `src/execute.ts`, `scopeOf` in
  `src/conditions.ts`, and `igor doctor`'s checks once #113 builds them.
