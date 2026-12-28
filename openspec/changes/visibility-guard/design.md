## Decisions

The proposal's numbered decisions say how the guard works. This file holds what is still open.

## Open Questions

1. **For Adam: what Igor may record and post about a candidate it skips.** Decision 4 skips a mismatched candidate before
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
2. **For Adam: a source's watermark passes a candidate skipped for a mismatch.** A source's *watermark* is the time up to
   which discovery has seen that source's items. The in-force *Watermarks reduce
   reconsideration without governing it* lets the watermark advance over items a cycle skipped,
   so after the cure a skipped item is seen again only once it is updated. *Recommended:* accept
   it. A mismatch is a setup fault, so it skips few items, and each is seen again once it is
   updated. That requirement counts a skipped item as decided, so holding the mark back for one would
   modify it, and #242 and #106 modify it too. An unanswered read decides nothing, so it holds the
   mark back (decision 10).
3. **For Adam: a visibility condition names a private repository on a public branch.** A visibility
   condition is the record Igor opens when it finds a mismatch. Condition rows are
   written to the state branch, so decision 4's row names the private repository there. A
   repository a role's sources name is already public where the role files sit in the public
   store. #208 lets them sit in a private lore repository instead, and a repository found only
   through an item is named nowhere else, so the condition row can be the only public place that
   name appears. An item's id names its repository too. Where a store is made public during a
   run, the run's row in the execution ledger still keeps that id.
   *Recommended:* accept the name in the condition row and in the item's id, since a name is not
   content.
4. **For Adam: private text from a tracker that is not a repository,** such as a Linear issue,
   can still become public in two places, since the guard compares repositories only. One is a
   public state branch, a question #190 left to the guard. The other is what a run publishes in a
   public work repository, the repository the run works in for its item: a Linear issue's words in
   a pull request, for one. *Recommended:* a later change covers both, once a non-GitHub tracker
   is in use.
5. **For Adam: what the state branch already holds when a store is made more visible.** The guard
   stops new writes; it cannot take back records written while the store was less visible. Nor can
   it remove what a store holds about a repository that is then made less visible than the store.
   *Recommended:* `docs/architecture.md` warns that making a store public or internal shows its
   whole state branch to its new readers, and that making a repository less visible leaves its
   earlier records as visible as the store.
