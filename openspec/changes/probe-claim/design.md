## Open Questions

- Are the cost and outcome of a run that a condition's stop ends recorded? On main a run's cost
  and outcome are fields of its run row, a `SpendRecord` in `src/budget.ts`. *A stop ends the
  runs under way in its scope, unpublished, and they start over* has such a run write no run
  row, so what its worker spent before the stop is in no record; only its transcript is
  written. `seat-budget`'s *Every invocation records which role spent from which seat* and
  `task-execution`'s *Transcripts and outcomes are captured to the state branch* have every run
  record its cost. `seat-budget`'s *The reserve is untouchable* guards a seat's reserve by the
  seat's recorded spend, so spend in no record can reach into the reserve unseen.
  1. Record them, recommended: the ended run writes one row of a new kind, not a run row, that
     carries its cost and outcome, counts as spend as a run row does, ends no probe row and
     counts as nothing for every condition. None of the three requirements needs an
     exception. The cost is one more kind of row that counts as nothing in this change's
     model of judging, `model/ProbeClaimJudge.tla`.
  2. Drop them: this change states an exception to the two requirements that have every run
     record its cost, and a seat's recorded
     spend is less than what was spent, by what each run a stop ended had spent.
- What happens to an item whose stopped run had already opened a pull request? A write made
  before the stop is read stays made, so such a run leaves an open pull request of its own
  that can merge. `work-triage`'s *Items with work already in flight are skipped* skips an
  item with such a pull request, so no Igor takes the item again, though the comment the
  stopped run's Igor posts on the item says one will. Either option below has this change state an exception to that requirement,
  letting the item through.
  1. Resume, recommended: the item's next run takes up the pull request the stopped run opened, as
     `graceful-handoff` has the next party resume from a linked artifact. After a stopped run that opened
     no pull request, whether or not it pushed, the next run starts from the start.
  2. Start over: the item's next run starts from the start, closes that pull request and opens
     its own.
- Does an item a person handed to the Igor keep its claim through a stop? A person an item is
  assigned to hands it to an Igor by naming the Igor in the item's holder field, a field apart
  from the assignee. `work-claiming`'s *An item someone else holds is not claimed* lets an Igor
  claim such an item only while the holder field names that Igor.
  Releasing takes the Igor out of the holder field, so no Igor may claim the item again, and
  the comment the stopped run's Igor posts, saying the item will be taken again, is false.
  1. Keep the claim, recommended: on such an item the run posts its comment and does not
     release, and the item's new run, once the scope takes items again, starts under the
     claim the Igor still holds.
  2. Release: the comment tells the person to hand the item over again once the condition
     clears.
