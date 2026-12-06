# stuck-conditions: constraints, rejected alternatives and rationale

## Rejected
- **Rejected: a conditional probe-row append, refused if the state branch moved since the read that decided.**
  Facing: a probe-row write stamped just before midnight, which the store accepts into the earlier day's partition after its Igor gave up on it, is filed ahead of a row already read as deciding, and may give a second probe by a path not yet established.
  Lost because: every write to the state branch by any role moves its one ref, and two concurrent writes to different paths conflict on that ref, so on a busy fleet a probe append would be refused for unrelated writes and each retry would need a new reread, [the 409 measurement in adamstallard/igor#179](https://github.com/adamstallard/igor/blob/7eacf627c5762dbee331011f60538a39d9c7acaf/openspec/changes/concurrent-instances/proposal.md#L136-L139).
  Instead: the oldest unended probe row decides on a reread after the probe settle interval, and a second probe at midnight, should one follow, is accepted at the cost of one extra worker run; revisit this if the log ever shows a double probe, two probe rows for one cooldown that each led to a run.
  Paths: src/conditions.ts, src/wiring.ts, src/state.ts


## Rationale
- **Rationale: A seat's refused credential is a condition on that seat.**
  Nothing on the machine separates a revoked credential from a working one, so the record of runs
  the provider refused is the only account of a refused credential, and the seat's own reading
  cannot overrule it.
  Evidence: `claude -p '/usage'` exits zero whatever the token is, and `claude auth status` reports the same fields for a valid `setup-token` and for the string `garbage`, measured in adamstallard/igor#56
- **Rationale: A credential refusal is the provider's verdict on a run that did not finish.**
  A run that exited non-zero did not finish. A run that exited zero may have published a pull
  request, so it counts as unfinished only where its envelope, the JSON result the worker prints
  as it exits, says it errored. A looser test, which also counts a zero exit whose envelope says
  nothing either way, suits deciding whether to save a run's envelope as a possible refusal,
  where a wrong call only saves one envelope too many. Deciding to stop a seat, a wrong call takes a
  working seat out of use, and does so again each time a finished run repeats an old
  authentication error in its output.
  Evidence: a run that finished while repeating a stale 401 stopped a working seat, and the loose guard copied from the usage-limit check was wrong for this decision, bug-hunter findings 3 and 5 on adamstallard/igor#65
- **Rationale: Reporting tells a refused credential from an unreadable one, and clears nothing.**
  The two are fixed by different people in different places: a token this machine could not read
  is fixed on the machine, by whoever runs the Igor; a token the provider read and refused is
  fixed with the provider, by whoever owns the seat. A report that merges them sends somebody to
  check a path or a variable that is correct. Reading the report clears nothing, and no command
  clears the condition, because a clear on request would serve an operator who believes they
  fixed the credential and has not, and the seat would go straight back to failing items.
  Evidence: budget reporting showed a stopped seat as having an unreadable credential when its usage reading failed, bug-hunter finding 1 on adamstallard/igor#65
- **Rationale: Exactly one Igor takes a due probe, decided by the log after it writes.**
  An Igor that takes the item on the read that found the probe due races every other Igor that
  read the log before either probe row landed, and both take an item. A reread made as soon as the
  Igor's own row lands can miss a row still in flight that lands ahead of it at midnight, so the
  reread waits the probe settle interval. A rule that let the newest unended row decide would
  fail: a stale reread, missing rows that landed after the Igor's own, shows that Igor its own row
  as the newest, while another Igor, reading the whole log, sees its own later row as the newest,
  and both take an item. An Igor whose append failed takes no item, because its row may never have
  landed, and another Igor's row may have decided meanwhile.
  Evidence: two Igors racing for one probe both took an item, in a test that failed on `main` and that the reviewing agent could not refute, candidate 4 of [adamstallard/igor#226](https://github.com/adamstallard/igor/issues/226)
  Evidence: TLC finds a violation of `ExactlyOneProbe` in the change's model with each of these rules turned off, in the configurations `NoReread.cfg`, `NoSettle.cfg`, `NoOldestDecides.cfg` and `NoFailedTakesNone.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs and requires to fail
  Evidence: `ProbeClaim.tla` takes a probe row's cooldown from the occurrence row the probe row names, where each run row carries an identifier of its own, and its configurations with `MaxRounds` above 0 let a probe meet the condition again. So `ExactlyOneProbe`, `HeldOnlyByItsProbe` and `DueProbed` are checked in cooldowns after the first as well. With every rule on, that model never lands a probe row of an earlier cooldown after a later occurrence in storage order, and never has two meeting run rows of one cooldown; `ProbeClaimMember.tla` checks membership where such a probe row does land. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both models
- **Rationale: An Igor that bid for a probe and takes no item voids its row.**
  A row nobody works would hold the scope until it lapses. One such row is the loser's: the
  winner's run row names the winner's probe row and ends only that one, so after a run that
  neither meets nor clears the condition, the loser's row holds the scope and no next probe comes
  until that row lapses. Another is a row whose append its Igor was told failed, but which landed.
  A void names its row by identifier, not by item, because two Igors that cover the same work pick
  the same item, and a void by item from the loser would end the winner's probe and let another
  Igor probe beside it.
  Evidence: TLC finds a violation in the change's model with each of these rules turned off: of `HeldOnlyByItsProbe` in `NoVoidLoser.cfg` and `NoVoidFailed.cfg`, of `DueProbed` in `NoVoidLoserLiveness.cfg`, and of `ExactlyOneProbe` in `NoVoidById.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs and requires to fail
- **Rationale: An Igor that took a probe item and ends with no run row voids its row.**
  A probe row ends with a run row naming it. So when an Igor takes a probe item and stops with no
  run row, as when the comment announcing its claim fails to post, its worker cannot start, or a
  stop arrives before the worker runs, its row is one nobody works, holding the scope until it
  lapses, 90 minutes past the run ceiling. The requirement writes down what Igor's code on main
  already does in each of these cases, so that a rewrite of the probe keeps it.
  Evidence: TLC finds a violation of `HeldOnlyByItsProbe` in the change's model with this rule turned off, in `NoVoidAbandoned.cfg`, and none with it on in `ProbeClaim.cfg` and `ProbeClaimRounds.cfg`, each of which lets one probe item end with no run row. `ProbeClaimLiveness.cfg` and `ProbeClaimLivenessLosses.cfg` also let one end so, with the rule on, and check only `DueProbed`, so their passes show the void keeps the probe from stalling. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs them all
  Evidence: the probe row is voided where a probe item ends with no worker execution, [`serve.ts` on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/serve.ts#L183)
- **Rationale: A probe row names its bid, and a void row the probe row it ends.**
  A run row that met the condition is a new occurrence, and starts a new cooldown. At midnight a
  meeting run row can be accepted late into the earlier day's file, ahead in storage order of a
  probe row whose bid read the earlier occurrence as current. Taking a probe row's cooldown from
  where it sits after the last occurrence would put that row in the new cooldown: the earlier
  cooldown would be judged without it, and its run would count in a cooldown it was never a probe
  of. Naming the occurrence its bid read ties the row to its own cooldown whatever its storage
  order, and the judgement row lists the probe rows of its own cooldown only.
  Evidence: in `ProbeClaimMember.tla`, a meeting run row of occurrence 0's probe items starts occurrence 1, and rows land anywhere in storage order. `JudgedWithOwnCooldown` says a reader that finds a cooldown ready to judge judges it from the probe rows naming its occurrence. Where membership comes from the occurrence a row names, in `ProbeClaimMember.cfg`, the property holds by definition, so its passing is no evidence for the rule. The evidence is that TLC finds a violation where membership comes from storage order, in `negative/NoOccurrenceMember.cfg`: a meeting run row lands ahead of another probe item's row of the same occurrence, and the reader judges that occurrence's cooldown without it. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the second to fail
- **Rationale: A probe row ends with its run, its own void row or its lapse.**
  A stopped scope lets one probe item through per cooldown, or two at midnight, and never items of
  two cooldowns at once. A probe row that has not ended may still have its probe item running:
  where two probe items of one cooldown run at midnight, one's meeting run row can start the next
  cooldown while the other is still running. If that occurrence released the scope, a probe item
  of the new cooldown could be taken while the earlier one runs, and two would run in the stopped
  scope at once. A reader cannot tell such a row from one whose void row is merely in flight, so
  every unended row holds the scope until its run row, void row or lapse ends it. The cost is a
  wait no longer than the lapse rule allows.
  Evidence: in `ProbeClaimMember.tla`, two probe items of one cooldown are taken at midnight, and one's meeting run row starts the next cooldown while the other still runs. `NoOverlapAcrossCooldowns` says no probe item of the new cooldown runs at the same time as one of the earlier cooldown. TLC finds no violation with the hold, every unended probe row holding the scope, in `ProbeClaimMember.cfg`, but that pass shows little: in that model an item runs exactly while its probe row is unended, so the hold is nearly the property itself. The evidence is that TLC finds a violation without it, in `negative/NoKeyWideMember.cfg`, where an item of the new cooldown is taken while the earlier one runs. That shows the take rule alone, under which an Igor takes an item only while no run row of its cooldown has met the condition or counted as clearing, does not stop the overlap. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both and requires the second to fail
  Evidence: in `ProbeClaim.tla`, which never runs two items of one cooldown, TLC finds a violation of `OneProbePerKey`, which says no Igor takes a probe item while a probe row of an earlier cooldown is unended, with the hold turned off, in `NoKeyWide.cfg`: a losing Igor's void row is still on its way when the winner's meeting run row lands, and another Igor takes a probe item of the new cooldown while the loser's row is unended. No two items run there; it shows that a reader taking an item at that point cannot tell the loser's row from a running one. With it on, `ProbeClaimRounds.cfg` and `ProbeClaimRoundsLate.cfg` find none. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs them all and requires the first to fail
- **Rationale: A condition's probe items are judged together.**
  The change allows two probe items to run for one condition at midnight, where a probe row lands
  late, earlier in storage order than a row already read as deciding. Their run rows then land in
  either order. A rule that let the newest run row
  decide, as `conditionOf` on main does, clears the condition when a clearing row lands while the
  other probe row is still open, or after a row whose run met the condition, the condition
  recurring in it. The condition's scope would then resume work while the condition is still
  present.
  Evidence: TLC finds a violation of `JudgedTogether` in the change's model of the probe items of one cooldown, `ProbeClaimJudge.tla`, with the newest row deciding, in `NoJudgeTogetherJudge.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs and requires to fail. `JudgedTogether` has two clauses; its first says the condition is never cleared while a probe row the judgement counts is open or once a run met it, and its second is described under *A cooldown's probe items are judged once no probe row can still land*. With the probe items judged together, a judgement is made only once every probe row it counts has ended, so the first clause's part on open rows holds by definition, and `ProbeClaimJudge.cfg` passing is no evidence for that part; its part on a run that met the condition can fail, if a meeting run row lands after a clearing judgement, and passing shows it does not
  Evidence: `conditionOf` on main walks back from the newest row and stops at the first that observes the scope, so the newest observing row decides, [`conditionOf` in src/conditions.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L199-L202)
- **Rationale: A run already under way counts in the cooldown it lands in.**
  A run begun before its condition stopped the scope can land its row during the cooldown. On main
  any row observing the scope settles the condition. Counting such a row in the cooldown it lands
  in keeps a meeting one an occurrence, as on main, since the condition did recur. A clearing one
  is judged with the cooldown's probe items rather than clearing the condition at once, so the
  condition does not clear while a probe item's run, which may still meet it, is unjudged. No
  model covers these runs, since `ProbeClaim.tla` leaves them out; task 2.15's tests, once
  written, are the check, and until then the rule rests on this reasoning alone.
  Evidence: the walk from the newest row counts each row observing the scope that meets the condition and stops at the first that does not, [`conditionOf` in src/conditions.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L199-L202)
- **Rationale: A cooldown's probe items are judged once no probe row can still land.**
  A probe row can land late, at midnight, ahead of rows already read, and a late row that takes a
  probe item adds a run to the cooldown. Judging as soon as the probe items' rows in the log have
  ended would let that run land after the judgement and reopen it: a clearing judgement would stand
  beside a run that met the condition. Two guards keep that from happening, each designed for its
  own part of the danger. The take rule, the reread's check in *Exactly one Igor takes a due probe,
  decided by the log after it writes*, stops new takers: no bid takes an item once a run row that
  met the condition or counted as clearing is in the log. The wait makes the judging read safe
  against rows still landing: the judging Igor reads a probe settle interval or more after it first
  read that run row, and *A judging read is made after the probe settle interval and is fresh* has
  that read show every row landed before it. The model shows either guard alone keeping the
  judgement right, but the wait alone does so only under the model's assumption that no bid is in
  flight once the interval has passed. The spec does not ensure that: an append has a deadline, but
  nothing bounds the time between the read a bid begins on and the start of its append, so a bid
  begun on a read made before the run row can append after the interval. The take rule is what
  keeps that bid from taking an item. A given-up bid takes no item by *An Igor that bid for a probe and takes no item voids
  its row*, a rule, not a finding of the model. Whether a second probe item can happen at midnight
  is unproven. Three paths to a second taker were looked at, and none is shown to give one. Igor
  A's row, which A gave up on, lands ahead of Igor B's, already read as deciding, but A takes no
  item. A third Igor that rereads before A's void lands sees A's row deciding, not its own. And A's
  void may fail to append, which gives no second item but holds the scope until A's row lapses.
  Since the judgement waits for every bid, a second probe item, if one can happen, is judged with
  the first.
  Evidence: in `ProbeClaimJudge.tla`, `JudgedTogether` requires, reading only the log, that once the cooldown is judged no run row names a probe row the judgement does not count, and the log still gives the judgement's verdict. Each of three bids either lands anywhere in storage order and takes an item, or is given up and may land late at any time. TLC finds `JudgedTogether` holds with every rule on, in `ProbeClaimJudge.cfg`; with this wait off, in `ProbeClaimJudgeNoWait.cfg`, where the reread of *Exactly one Igor takes a due probe, decided by the log after it writes* still takes no item after a meeting or clearing run row; and with that reread rule off, in `ProbeClaimJudgeNoTake.cfg`, where the wait stays. It fails only with both off, in `negative/NoWaitJudge.cfg`: a bid's row lands after the judgement and takes an item. So the model shows that one of the two is needed, not this wait in particular: with the take rule on, a fresh judging read made before the wait already counts every probe item. The change keeps both, as a guard against a fault in either. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs all four, and requires the last to fail
- **Rationale: A judging read is made after the probe settle interval and is fresh.**
  A judgement counts the probe rows its read shows. A read that missed a landed probe row whose item
  still runs would judge the cooldown without it, and that item's run row would land after the
  judgement. So the judging read meets the same freshness rule as a bidder's reread, and judges
  nothing where that reread would fail. It is made at least a probe settle interval, by the judging
  Igor's own clock, after its first read that showed a meeting or clearing run row of the cooldown.
  The wait is timed from that read, not from a row's stamp, because no row's time orders rows. The
  entry for *A cooldown's probe items are judged once no probe row can still land* gives the wait's
  role.
  Evidence: in `ProbeClaimJudge.tla`, TLC finds a violation of `JudgedTogether` where the judging read may miss rows that landed before it, in `negative/NoFreshReadJudge.cfg`: the read misses a probe row whose item still runs, and that item's run row names a probe row the judgement does not count. With the read fresh and made once the wait has passed, `JudgedTogether` holds, in `ProbeClaimJudge.cfg`. The model shows that the freshness part is needed, and not the wait: with the take rule on, a fresh read made before the wait judges right too (`ProbeClaimJudgeNoWait.cfg`). No model shows the wait needed; it is kept for the role the entry for *A cooldown's probe items are judged once no probe row can still land* gives it, as a guard against a fault in the take rule. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs these three Judge configurations, and requires `NoFreshReadJudge.cfg` to fail
- **Rationale: A cooldown's judgement is a row in the execution log.**
  *A condition is rebuilt from the execution log alone* leaves no other place to keep a judgement.
  Without a row, every reader judges afresh, and a given-up probe row that lands after the
  judgement, ahead in storage order, looks like an open probe item until its void lands, or until
  it lapses if the void fails: the judgement is reopened for every reader in that window. Storage
  order cannot tell that row from a probe row that landed before the judgement, since it can land
  ahead, and timestamps never order rows. A judgement row that names the condition key, the
  occurrence row that started the cooldown and the probe rows it judged tells the two apart: any probe row of the cooldown the judgement row does not list landed after the judging read, when no
  bid could still take an item. A judgement row's append can fail, be given up or land late, so the
  next reader that finds none judges again, and two rows can land. Both are read from logs in which
  every bid has landed or been given up and every probe item has ended, so no run row is still to
  come and they agree on the verdict; they may list different probe rows, so taking the first in
  storage order makes every reader pick the same one.
  Evidence: in `ProbeClaimJudge.tla`, each of two judging attempts' rows lands at once, lands late anywhere in storage order, or never lands, and another attempt may start while the log shows no judgement row, and every attempt may be lost. Reading only the log, TLC finds that `JudgedTogether`, `JudgementsAgree` (every judgement row gives the same verdict) and `NeverReopened` (a reader that finds the cooldown judged finds it judged, with the same verdict, at every later step) hold in `ProbeClaimJudge.cfg`, and that `NeverReopened` fails where no judgement row is written, in `NoJudgeRowJudge.cfg`. With a judgement row, the passing `NeverReopened` is little evidence: a judgement row once in the log stays, so only its verdict part, which `JudgementsAgree` also checks, could fail. The evidence for the judgement row is `NoJudgeRowJudge.cfg` failing and `JudgementsAgree` holding. The model assumes, without checking, that an unlisted probe row holds no scope, and does not check that a lost judgement row is written again, which is liveness. In `NoJudgeRowJudge.cfg`, after the cooldown reads as judged, a given-up probe row lands late, open until its void lands, and the next reader finds the cooldown not judged. [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs both, and requires the second to fail
- **Rationale: An occurrence row carries an identifier, and a cooldown has one occurrence row.**
  A probe row ties itself to its cooldown by naming an occurrence row, so the occurrence row needs
  something unique to be named by. On `main` no execution-log row carries one: a `SpendRecord`
  holds `at`, `kind`, `seat`, `role`, `costUsd`, `cures`, `denials`, `tokenFingerprint`,
  `workerless`, `item`, `key`, `met`, `discriminator` and `void`, and two rows can match on all of
  them. If two probe items of one cooldown run at midnight, though no path is yet shown to give
  two, both can meet the condition. Counting each as a recurrence would lengthen the next cooldown
  twice where the condition came back once, and would split the next cooldown's probe rows between
  two occurrence rows. Timestamps never order rows, so this requirement picks the occurrence row
  by storage order, and counts probe rows naming either in its cooldown so that membership does
  not depend on which one a reader picked, which can change when a row accepted late at midnight
  moves ahead. No model checks the rule for two meeting run rows: `ProbeClaim.tla` never has two
  of one cooldown, and `ProbeClaimMember.tla` assumes, rather than checks, that a probe row naming
  either of the two meeting run rows counts in the cooldown the first in storage order starts, as the headers of those model files explain.
  Evidence: the `SpendRecord` interface in [src/budget.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/budget.ts#L243-L277) has no identifier field
- **Rationale: A probe's append deadline and probe settle interval are fixed in code.**
  The deadline is 30 seconds, about twelve times the slowest append measured: 2.01 seconds for
  the contents GET and PUT, plus the GET of the branch ref that comes first, which was not timed:
  a read, two requests, took at most 0.48 seconds, so one request takes no longer. A probe row's append makes no retry, so the slower appends measured with a
  retry do not set the deadline. The probe settle interval is the longer of twice the deadline and the
  deadline plus 5 minutes, so 5 minutes 30 seconds. The factor of two is a chosen margin against
  error in the measured deadline, not a fitted value; at this deadline the 5 minutes set the
  interval. The 5 minutes cover clock skew at midnight, the most two Igors' clocks may differ,
  which the clock check keeps by holding each within 2.5 minutes of GitHub: a host whose clock
  runs behind can begin a row up to 5 minutes after another Igor's row landed in the new day's
  file, yet stamp it before midnight and file it ahead of that row; it lands within one deadline
  of beginning, so it has landed once the deadline plus 5 minutes have passed since that other row
  landed. The measurement covers one host and one small repository at one time of day; a deadline
  twelve times the slowest measured append is meant to absorb what it does not cover.
  Evidence: on 2026-12-06 UTC, in `adamstallard/igor-throwaway-tests` on branches since deleted, so the result is checked by repeating these steps, one host running `gh` made each step as Igor's code makes it: 30 appends one after another, each the GET for content and sha and the PUT that `appendRecord` makes, leaving untimed the GET of the branch ref it makes first, took 1.18 to 2.01 seconds, median 1.34; 20 appends made two at once to one file, each retrying after a refused PUT, as #242's retry of state writes does for a run row's append and not for a probe row's, took 1.11 to 3.33 seconds with any retry, median 1.93, with 10 retries in all; 30 reads as `readLog` makes them, a directory listing then the partition, took 0.35 to 0.48 seconds; 5 shallow clones and checkouts as `CloneProvider.provision` makes them took 0.39 to 0.54 seconds for that repository and 0.59 to 0.66 seconds for `adamstallard/igor`; 5 publications as `createBranchWithFiles` and `openPullRequest` make them for one changed file, a blob, tree, commit and branch then a draft pull request, took 2.93 to 3.59 seconds, about 0.7 seconds a request, [GitHub REST: create or update file contents](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents)
- **Rationale: A role whose claim settle interval would break the lapse margin is refused.**
  The largest claim settle interval is 10 minutes, and a probe row lapses at `PROBE_LAPSE_MS`, the
  run ceiling plus 90 minutes, which is 7 hours 30 minutes. The ceiling counts from the worker's
  spawn, so those 90 minutes, less the 5-minute margin, must cover everything else in a live probe
  row's life: 85 minutes. The lapse is a constant of its own, not the tree sweep's
  `SWEEP_AFTER_MS`, the ceiling plus 60 minutes: the sum below, with #150's keys, comes to more
  than 60 minutes. Being separate, the probe's bound can grow for keys other changes add without
  keeping a dead worker's tree on disk longer. The
  cost is that a dead Igor's probe row holds its scope 30 minutes longer than the sweep's interval
  would, delaying the next probe by that much, which a stopped scope waiting hours for its
  cooldown can bear.
  Today at most four condition keys can be due for one item, its role's `commands` and `allow` and
  its seat's `token` and `credential`, since the App credential of the item's Igor is never due.
  The bound is sized for seven, adding #150's `role:<role>:drafts` and
  `instance:<role>@<host>:spec-check` and one of #173's role keys. For each key, the row's append up
  to its 30-second deadline, the 5 minutes 30 seconds of probe settle interval and the read after
  it take at most about 6 minutes 30 seconds, 45 minutes 30 seconds for seven. The other steps took
  seconds each when measured, or were not timed and make a few requests each, and get allowances:
  5 minutes for provisioning a larger repository; 1 minute for publication, enough for about 80
  changed files at the measured rate; 1 minute for the run row's append; and 1 minute for the rest
  together, which is taking and verifying the claim and its comment, the merge that brings the
  tree up to date before the worker, the claim checkpoint and the release or handoff comment after
  the worker, and the state writes made before the run row. #150's retried writes take up to 6
  minutes more, and its spec-check call 1 minute. With the 10-minute cap, that is 70 minutes 30
  seconds of the 85, leaving 14 minutes 30 seconds for allowances that prove short. The shipped default of 10 seconds is far
  under the cap.
  Evidence: the tree sweep's constant is the run ceiling plus an hour, [`SWEEP_AFTER_MS` in src/sweep.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/sweep.ts#L25), and the ceiling's timer is set when the worker is spawned, [`watchWorker` in src/execute.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/execute.ts#L780-L786)
  Evidence: #150 adds the drafts and spec-check keys, retries its state writes for up to 6 minutes and allows 1 minute for spec-check's call, [adamstallard/igor#150](https://github.com/adamstallard/igor/pull/150)
  Evidence: an item's probes are its role's and its seat's due conditions, [`gate` in src/wiring.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/wiring.ts#L112-L158), and an App's credential condition is never due, [`conditionOf` in src/conditions.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L224-L228)
  Evidence: publication posts one blob per changed file, which the measurement under the entry above made for one file, [`createBranchWithFiles` in src/github.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/github.ts#L74-L81)
- **Rationale: An Igor's reread after its probe row lands is fresh, in storage order.**
  Every Igor appends through GitHub's contents API and reads the log's partitions back through it,
  listing them from the tree of the commit that an uncached read of the branch's ref names. A read that
  missed a row another client had landed would leave an older probe row out of storage order, so
  two Igors could each see their own row as deciding. The reread comes a probe settle interval
  after the reader's own row lands. That interval is at least the append deadline plus 5 minutes,
  and a row that could land ahead of the reader's begins at most 5 minutes after it and lands
  within the deadline, so every such row has landed. Every measured read, made 0.49 to 5 seconds
  after the write, showed it, so a read made 5 minutes after leaves a wide margin. The measurement
  covers one host, one small repository and one file, and no read earlier than half a second after
  the write returned. The reread starts at the reader's yesterday because a row goes to its
  writer's clock's day, and hosts' clocks differ by minutes, so a row landing now is dated no
  earlier than that. That holds while no host's clock is off by a day; the clock check binds only Igors that
  bid or judge, and a run row from a host a day off could land in a partition read from cache, which the
  reread would then miss. That is an accepted gap, not handled here. The partitions are listed through the Git trees API, because the contents
  API lists at most 1,000 entries in a directory, and with one partition a day the log passes that
  about 2.7 years after its first row; a list cut short there would leave out the newest days while
  the read looked whole. The tree is the one that the branch's ref, read uncached, names. That ref
  read is fresh, as the measurement below shows, and a commit's tree never changes once made, so
  the list is as fresh as the ref read.
  Storage order comes from the day files rather than the state branch's commit history. Commit
  order would close the midnight gap, but every reader of the log, spend attribution and
  condition rebuilds included, reads it through `readLog`'s day files, so all of them would change
  to close a gap the probe tolerates.
  Evidence: the contents API lists at most 1,000 files in a directory and points larger ones to the Git trees API, [GitHub REST: get repository content](https://docs.github.com/en/rest/repos/contents#get-repository-content)
  Evidence: on 2026-12-05, in `adamstallard/igor-throwaway-tests` on a branch since deleted, so the result is checked by repeating these steps, two clients (a user's token and the `igor-generalist` App's) took turns as writer over 60 trials; each write was `appendRecord`'s own append, a GET for content and sha then a PUT with that sha; the other client then read the file through the contents API at the branch ref, through a directory listing compared with the PUT's blob sha as `readLog` does, and through `git/ref/heads/<branch>`, compared with the commit the PUT made, first 0.49 to 0.89 seconds after the PUT returned and again at 1 and 5 seconds; every read showed the write, 0 misses in 180 reads per method, and no append was lost, [GitHub REST: create or update file contents](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents)
  Evidence: every reader goes through the day files, [`readLog` in src/state.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/state.ts#L188-L215)
- **Rationale: A due probe is eventually taken.**
  Every Igor in the scope may bid, and the oldest unended probe row decides, rather than one
  designated prober such as the lowest-named role: a seat's scope spans roles, and nothing in
  Igor's specs or code tells one role's process whether another role's is alive, so a dead
  designee would hold every probe while other Igors kept running. Under the rule chosen, any
  running Igor that finds the probe due bids, and a dead Igor's row holds the scope only until it
  lapses, so the probe is taken while some Igor runs; TLC checks this as `DueProbed`.
  Evidence: TLC checks `DueProbed` in `ProbeClaimLiveness.cfg`, [ProbeClaim.tla on this branch](https://github.com/adamstallard/igor/blob/53e2a884103f7af489af887bf71bbaadd44d9433/openspec/changes/probe-claim/model/ProbeClaim.tla#L509)
  Evidence: a dead designee is noticed by nobody, [adamstallard/igor#241](https://github.com/adamstallard/igor/issues/241)
- **Rationale: A condition is rebuilt from the execution log alone.**
  A lock file per condition, created only if absent, would decide a probe in one step, but it is
  condition state kept apart from the log, which a reader can find disagreeing with the log with
  no way to tell which is right. Creating it only if absent also needs a conditional write to the
  state branch, which any other role's write refuses on a busy fleet.
  Evidence: two concurrent writes to different paths on one branch conflict on the branch ref, [the 409 measurement in adamstallard/igor#179](https://github.com/adamstallard/igor/blob/7eacf627c5762dbee331011f60538a39d9c7acaf/openspec/changes/concurrent-instances/proposal.md#L136-L139)
- **Rationale: Every Igor in a scope judges a probe row's lapse alike, from the log.**
  Igors that disagree on a lapse disagree on which row decides. Igors whose clocks differ can
  still disagree about a row near its lapse bound, but that only delays a probe. This requirement
  demands a bound at least 5 minutes past the longest a live row can last, a margin
  that `PROBE_LAPSE_MS` keeps for any claim settle interval up to 10 minutes, as the sum in the
  entry on refusing a larger claim settle interval shows, and
  the clock check keeps the clocks of any two Igors that bid or judge within those 5 minutes.
  Where both hold, no Igor reads a live row as lapsed. A row near its bound is then dead, and the
  worst an Igor that still counts it as holding does is take no item.
  Evidence: the lapse bound is counted from the time its writer stamped in the row, and the age is the row's own time subtracted from now, [`probeRunning` in src/conditions.ts on main](https://github.com/adamstallard/igor/blob/7d969cd6ab7820e143c2802a9ead44b3a91332b0/src/conditions.ts#L248-L257)
- **Rationale: An item that would probe several conditions bids for them one at a time.**
  Igors that bid for every key at once and judge their rows only once all have landed can each
  win one key, void every row, and do the same at the next probe without end, so no probe is
  ever taken. Bidding in key order, appending the next key's row only once its row for the previous key decides,
  lets some Igor win every key it bids for, as processes taking locks in one fixed order do.
  Evidence: TLC finds a violation of `DueProbed` in the change's model of several keys, `ProbeClaimKeys.tla`, with ordered bidding turned off, in `NoOrderedKeys.cfg`, and finds no violation of `DueProbed` or `OnePerKey` with it on, in `ProbeClaimKeys.cfg` and `ProbeClaimKeysWide.cfg`, which [tla-probe-claim.yml](../../../.github/workflows/tla-probe-claim.yml) runs
