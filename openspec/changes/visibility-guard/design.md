## Decisions

The proposal's numbered decisions say how the guard works. This file holds what is still open.

## Open Questions

1. **For Adam: #212's ranking.** Issue #212, whose rule is settled but has no OpenSpec change
   yet, refuses a start where the lore store is more visible than at least one repository a role
   works,
   ranking private below internal below public. #216 (`lore-search`) writes the same ranking into
   its rule for where a lore citation may go. Both are stricter than this change for an internal
   store serving a private repository, which this change allows. #212 also counts a store whose
   visibility GitHub does not return as public, so with a private source it refuses that start
   as a mismatch, with status 78, which systemd does not restart. This change exits 1 under #82's
   rule for an unanswered check, which systemd restarts, since an outage may pass.
   *Recommended:* when #212 is specified, it changes this change's comparison into #212's
   three-level ranking, and this change's handling of an unanswered store read into #212's, so one
   rule states visibility for the state branch. An internal store would
   then no longer serve a private repository, which reverses the consequence decision 2 states.
   #216 keeps its ranking for citations either way.
2. **For Adam: what a skipped candidate may say.** Decision 4 skips a mismatched candidate before
   triage, posting and recording nothing. Requirements in force expect more of some candidates.
   `work-triage` records every candidate a cycle examined. Under `work-claiming`, Igor posts the
   claim message when a person hands it an item, and posts a stop receipt and removes itself from
   the holder field when a stop is said on a handed-over item. Under `graceful-handoff`, silence
   never follows a claim, so Igor never leaves its own claim held without a word. A skipped candidate does none of these, and this change does not
   modify them. *Recommended:* the skip writes a triage record holding only structured fields, and
   on an item the Igor holds or was handed, Igor releases the holder field with a fixed notice
   naming the visibility mismatch. The triage record holds structured fields on the state
   branch, and the notice is posted in the worked repository, so no content reaches the public
   branch.
3. **For Adam: the watermark passes a skipped mismatch.** A source's *watermark* is the time up to
   which discovery has seen that source's items. The in-force *Watermarks reduce
   reconsideration without governing it* lets the watermark advance over items a cycle skipped,
   so after the cure a skipped item is seen again only once it is updated. *Recommended:* accept
   it. A mismatch is a setup fault, so it skips few items, and each is seen again once it is
   updated. Holding the mark back would modify that requirement, which #179 and #106 also
   modify. An unanswered read holds the mark back instead (decision 10).
4. **For Adam: the condition names a private repository on a public branch.** Condition rows are
   written to the state branch, so decision 4's row names the private repository there. A
   repository a role's sources name is already public where the role files sit in the public
   store. #208 lets them sit in a private lore repository instead, and a repository found only
   through an item is named nowhere else, so the condition row can be the only public place that
   name appears. An item's id names its repository too. Where a store is made public during a
   run, the run's row still keeps that id; #212 gives such ids as a reason for its own refusal.
   *Recommended:* accept the name in the condition row and in the item's id, since a name is not
   content.
5. **For Adam: private text from a tracker that is not a repository,** such as a Linear issue,
   can still become public in two places, since the guard compares repositories only. One is a
   public state branch, a question #190 left to the guard. The other is what a run publishes in a
   public work repository, the repository the run works in for its item: a Linear issue's words in
   a pull request, for one. *Recommended:* a later change covers both, once a non-GitHub tracker
   is in use.
6. **For Adam: what the state branch already holds when a store is made public.** The guard stops
   new writes; it cannot unpublish records written while the store was private. Nor can it remove
   what a public store holds about a repository that was public and is then made private.
   *Recommended:* `docs/architecture.md` warns that making a store public publishes its whole state
   branch, and that making a repository private leaves its earlier records public.
