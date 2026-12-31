## 0. Before building

- [x] 0.1 Capture real failure messages on separate runs, for two repositories, and check that the
      masks of `design.md` make each failure's messages identical and keep different failures apart.
      `work-claiming`'s decision record holds the captures and what they do not cover, under
      *Identical failures share a source and a masked message*. The time curl reports for a refused
      connection varied from run to run, which is why the masks replace durations
- [ ] 0.2 Sections 2 to 4 build on `condition-backoff` (#101), which is in force, and wait until the
      code of #217 (#213's redaction function), #242 (worker slots, and the order runs end in),
      #228 (which row ends a probe), #141 (who answers a deferral) and #150 (resumes for a read and late
      finishes) has merged. Task 3.4c also waits for the code of #290 (the handoff and verdicts kept for an
      item), and section 5 for that of #99 (carried candidates) and #141 (`saveMark`). Tasks 3.1
      and 4.1 call #213's redaction function
- [ ] 0.3 Check that #242's retry of a state write the branch refused (*A state write refused
      because the branch moved is retried*) covers appends to `executions.ndjson`, with several
      roles appending together. Record the result in `design.md`. If it does not, report it to
      #242: a lost `pre-worker` row of a matching failure undercounts, a lost run row of a worker
      start or a lost row of a different failure joins the failures on either side of it into one
      count, and a lost `outage` row lets an outage's failures count. The configuration
      `openspec/specs/work-claiming/model/findings/LateRows.cfg` shows an item set down early for
      such a row
- [x] 0.4 Make the model match the decisions taken on its earlier TLC findings: `SetDownOnce`
      TRUE in every configuration but its negative, `negative/NoSetDownOnce.cfg`, with
      `NoDoubleSetDown` checked in every configuration CI runs; `findings/LateRows.cfg` kept as
      an accepted limit. Also `IgorPostsLiftNothing`, the lifting rule, with
      `NoSetDownWithoutAnswer` and `negative/NoIgorPostsLiftNothing.cfg`

## 1. The agreement

- [x] 1.1 `work-claiming`: only a tracker or code host failing counts as the surface failing; a
      failure before the worker that repeats three times sets the item down; two identical ones
      on different items in a row end the cycle
- [x] 1.2 `design.md`: the count rebuilt from `executions.ndjson`, what "identical" means, how an
      outage is excluded, and where the set-down is said
- [x] 1.3 `openspec/specs/work-claiming/model/PreWorkerBreaker.tla`, a TLA+ model of the breaker in one
      serving process, with its configurations, negatives and findings, and
      `.github/workflows/tla-pre-worker-breaker.yml`, which runs TLC on the configurations and the
      negatives (`design.md`, *What the model proves*)

## 2. Which surface failed

- [ ] 2.1 In `runItem`, pass `execute` the tracker, code host and tree provider through wrappers
      that tag an error thrown out of any call with `tracker`, `code-host` or `tree`, and with
      its HTTP status or exit code and whether the surface answered, as `unanswered` in
      `src/claiming.ts` reads a status (`design.md`). An untagged error is `igor`. A clone the code host did not answer is
      tagged `code-host`, by git's trace (2.1a); a token mint inside a clone that gets no answer
      is tagged `code-host`, and a refused one stays `tree`
- [ ] 2.1a In `CloneProvider.provision`, run the clone with `GIT_TRACE_CURL` naming a file beside
      the tree, under a name that the sweep of abandoned trees at startup deletes after a crash,
      `GIT_TRACE_CURL_NO_DATA=1`, `GIT_TRACE_REDACT=1`, `http.lowSpeedLimit=1` and
      `http.lowSpeedTime=60`; on a failure, report with it whether the code host answered the last
      request, read from the trace (`design.md`); and delete the file on every path. Tests against a
      local server that refuses the connection, hangs after accepting, closes without replying,
      never finishes TLS, and answers 403, 404, 429 and 503, through a proxy that answers only
      `CONNECT`, and a clone onto an unwritable tree: one per scenario in *A clone's answer is read
      from git's trace* and *A clone that hears nothing is ended*
- [ ] 2.2 `execute` reports, with a failure it returns rather than throws, the source of the step
      that failed: `tracker`, `code-host`, `tree` or `igor`. A returned failure with no source is
      `igor`
- [ ] 2.3 Set `surfaceFailed` on a run only where the tag is `tracker` or `code-host` and the
      surface did not answer, in the
      claimed-run handler and in `takeClaim`'s claim window (whose calls are all the tracker's).
      Update the `surfaceFailed` doc comment in `ItemRun` and the comment above `abandon` in
      `src/serve.ts`, which say every throw counts
- [ ] 2.4 Tests, one per scenario in *Only a tracker or code host failing counts as the surface
      failing*: two items in a row failing to clone in different ways do not end the cycle; two
      failing on a tracker call do; two working-tree failures after the worker ran do not; two
      failures in the Igor's own code do not; a working-tree failure whose message names a
      GitHub API error is not a surface failure; a code-host failure after the worker ran
      counts; `igor run` stops on two tracker failures with different messages; two clones the code host did not answer
      end the cycle;
      two
      refused token mints inside clones, with different messages, do not end it; and two token mints
      that got no answer do end it

## 3. The breaker

- [ ] 3.1 `provision` reports the path it made with a failure it throws, so the caller can mask
      it. A pure `signature(message, treePath)` that passes the message through the credential
      redaction of [#213](https://github.com/adamstallard/igor/issues/213), applies the masks in
      `design.md` in order, and returns the masked text's unkeyed SHA-256 as the fingerprint;
      and a pure `trailing(rows, item, role, source, fingerprint)` counting as `design.md`
      *Counting* says, with `item` and `role` compared in their redacted form. Tests for an item whose
      repository name holds a registered secret's text, which redaction changes, for each mask, for a 404 and a 500 kept apart, for an exit status of 128
      left as it is, for `HTTP 404 sent` left as it is, although `404 s` in it looks like a duration, for a
      seat's token redacted before the masks run, for each way the count stops,
      for a run row marked `workerless` skipped, and for the outage exclusion
- [ ] 3.2 A `failure` handoff's `next` gains `'set-down'`, whose tail is, exactly, with `<N>` the
      number of identical failures in a row, 3 or more, and "It" the role's Igor:

      ```
      It has failed the same way <N> times in a row before starting work, so it will not try again until someone with write access replies here or edits this item, a person adds the `igor:<role>` label, this role's own pull request for this item is merged, or another role's work on this item succeeds
      ```

      It may be reworded only to keep it true of *What lifts a set-down*. Where the Igor has
      an open pull request for the item under #150's two-phase workflow, "replies here or edits this item" becomes
      "replies here, edits this item, or approves or requests changes on its pull request", since
      such a review lifts the item's deferral, and a set-down is a deferral (`work-triage`'s
      *A decisive review answers a handoff*, from #150). An undirected handoff's "It
      will try again next cycle" becomes this sentence. A directed handoff, whose tail is its
      relabel sentence alone, gets this sentence first and keeps the relabel sentence after it.
      Where `igor run --claim` started the run, the posts of that run about a failure before the
      worker, 3.3's included, say neither that a reply restarts the item nor that the Igor will try
      again next cycle, since only running the command again starts such a run again (#141's *A handoff after `igor run --claim` names the command*). Each such post ends with the
      sentence of #141's task 3.6, "To have **<role>** try again, run `igor run <role> --claim <item>`
      again." Just before that sentence, a set-down's post has the one below, where "It" is again the role's Igor, instead of "It has failed
      the same way <N> times in a row before starting work, so it will not try again until …":

      ```
      It has failed the same way <N> times in a row before starting work, so it has stopped retrying.
      ```

      It may be reworded. Where a bot's label started the run, the set-down's post names the
      failure as below, and then has these two sentences in place of the one that starts this task:
      "It has failed the same way <N> times in a row before starting work, so it has stopped
      retrying.", and then what `afterBotSentence` (`src/claiming.ts`, from #141) returns, "To have
      **<role>** try again, a person can add the `igor:<role>` label, after removing it if it is
      already there." So the post does not name a reply as a way to bring the item back, as #141's *A handoff after a bot's label names a person's label* requires. Test
      *A set-down after a bot's label offers no reply* and *A set-down's post names adding the label*.
      The post of a refused run that a mention started says "It will try again next cycle" only where the
      table of #257's *How a run doing work ends* leaves the mention waiting. Where the table ends the
      mention's wait, as at its third fault, no later cycle tries again.
      In place of the raw error message the in-force handoff quotes, a set-down's post names the
      failure from the row's `source` and status, such as "Setting up the working tree failed
      (exit code 128)", and quotes no part of the message. The refused runs
      before a set-down name the failure the same way, before their "It will try again next
      cycle", and where the run records a cure key they also name what would cure the fault. For the other sources, the plain words are "A call to the
      tracker failed (HTTP 403)", "A call to the code host failed (HTTP 502)" and "Igor met an
      internal error". These examples may be reworded
- [ ] 3.3 On the third identical failure in the claim window, whichever message `takeClaim` posts
      carries the sentence or sentences that 3.2 gives a set-down's post, which depend on what started
      the run. The message is `claimWithdrawn`, right after "Nothing was done, so there is
      nothing to clean up.", or `claimStuck`, where the release did not clear the label, right after
      "Nothing was done.". Either way it comes before a directed claim's relabel sentence. Post it
      even where the claim message never landed, and remove the role's label, save a person's label
      that releasing the claim leaves. Where the claim message was never sent and the run sets
      nothing down, post nothing if the release confirms the label is off, and `claimStuck` if it
      does not; the in-force code posts nothing in either case. Test each scenario of *A claim
      nobody was told of is given back silently*. Before a set-down, a claim-window refusal's
      `claimWithdrawn` or `claimStuck` names the failure in the plain words of 3.2 and, unless the
      claim is directed, was made for a mention (save where 3.2 keeps the sentence) or was made by `igor run --claim`, says it will try
      again next cycle. Where the set-down's post fails, take the
      saved set-down back and refuse the run (3.4). Where a mention started the run and the tracker did not
      answer its claim (`unanswered` in `src/loop.ts`), post none of these messages, set nothing down, and
      leave the mention waiting; the failure still writes its `pre-worker` row. Test the scenario of *A mention's claim
      that gets no answer posts nothing*. Also test each of this task's other messages, and a set-down posted where the claim message never landed
- [ ] 3.4 In `runItem`, on a failure before the worker (a refused claim window, a throw raised
      before `execute` spawned the worker, or a failure `execute` returns before spawning it;
      #101's `workerless` mark on a run row tells that last kind apart from a worker that
      started and produced nothing): build the signature, ask the count reader for the trailing
      count, and on a count of 3 or more including this one, unless 4.5's function says this run is
      the second of two that end the cycle, and unless the failure records a cure key, return
      `handed-off` with `handoff: 'failure'` and the set-down tail. Otherwise refuse: give the claim
      back with the refusal. This turns a failure `execute` returns, which the in-force code hands
      off and defers at once, into a refusal (the proposal's decision 25). A count reader that
      throws or is absent counts as 0, and the `pre-worker` row is still written. Before posting a
      set-down, read the item's record in `deferred.json`; where it holds a set-down by this role
      that has not lifted, post no set-down, and give the claim back with the refusal, leaving out
      its "It will try again next cycle". Where it holds none, or only one that has lifted, save the new set-down there before posting it, with no link, and once the post has landed add its link, which
      the code that builds a prompt uses to find the comment to mark as the handoff. Where the
      record can't be read or the save fails, refuse the run and post no set-down. Where the post fails, take the set-down
      out again and refuse the run; where the set-down can't be taken out, have the process treat the item
      as not set down, and try the removal again each cycle. A caller of `runItem` that saves a handoff through `noteHandoff` doesn't save a set-down
      again. Test each scenario of *A set-down is saved before it is posted*
- [ ] 3.4a Where a run fails before the worker on a tracker or code-host call, a clone included, refused with a
      404, or with a 403 that nothing shows to be for a rate limit, call `InstallationTokens.renew()` and compare the new
      token's `permissions` with `REQUIRED` in `src/app.ts`. Record one cure key under #101's
      mechanism for each permission missing, scoped to the role, so the breaker does not count the
      failure (proposal, decision 32); where none is missing, or the mint fails, record none. Tests:
      *A missing App permission sets no item down* and each scenario of *A missing App permission is
      read from the installation*
- [ ] 3.4b Give a thrown failure its cure key: where a throw out of a claimed run comes from a
      fault #101 keys a condition on, the handler records that cure key on the run row, as it
      does for a result `execute` returns, so 3.4 does not count it. Test: a throw that
      carries a cure key writes a run row with it, marked `workerless`, writes no `pre-worker` row,
      and counts toward no item's breaker
- [ ] 3.4c In `src/deferred.ts`, keep each role's set-down under the item's redacted id and then the
      role, beside the handoff and the triage verdicts that #290's code keeps for the item. Saving a
      set-down changes neither that handoff nor those verdicts. Saving a new handoff that is no
      set-down replaces the stored handoff and verdicts, and changes no set-down. `standingOf`
      (`src/answers.ts`) says whether something answered. Have it ignore other roles' set-downs, because they don't keep
      this role off the item. Have `deferralOf` (`src/deferred.ts`), from which a prompt marks the handoff and its answers,
      return the latest of the stored handoff and every role's set-down.
      Tests: one per scenario of `work-triage`'s *Each role has its own set-down of an item*, *An item's record keeps each role's set-down* and *Prompts mark the latest handoff or set-down*
- [ ] 3.4d Once #257's code is on `main`, give a filing 3.4a's cure key too. A filing opens an issue that a
      mention asked for, and is not a run. After a failed `createIssue` call it lists the App's recent issues, in case
      the call opened one. Where that listing finds none, and the call was refused with a 403 that is not for a
      rate limit, or a 404, compare a new token's permissions with `REQUIRED` as 3.4a does. Where one is
      missing, pass its cure key to the function that task 1.5 of #257 writes for the table of *How a run doing
      work ends*. The table counts a failure with a cure key as a fault: the mention's first two get no reply, and
      the filing is tried again; the third gets a reply that the Igor could not file the issue. Write no run row, since a filing is not a run. Test the scenario of *A filing refused for a missing permission has
      a cure key*, at the mention's first, second and third try
- [ ] 3.5 The threshold is a named constant, 3, with a comment saying why three
- [ ] 3.6 Tests, one per scenario in *A failure before the worker that repeats sets the item
      down*, including a restart (a fresh loop reading the same rows) and a deferral lifted by
      a reply followed by an identical failure
- [ ] 3.7 A set-down's record in `deferred.json` says it is a set-down. #141's check of who replied
      or edited, and its check for a merge, decide whether a set-down has lifted, as for any
      deferral. For a set-down, also
      read `executions.ndjson` and lift it where a run row of another role, for the same item in its
      redacted form, dated after the set-down, has `outcome` `produced` and no `workerless` mark; a
      log that cannot be read lifts nothing. Tests: one per scenario in *What lifts a set-down* and
      *Another role's successful run lifts a set-down*
- [ ] 3.7a At the start of a cycle, where `deferred.json` holds set-downs by this role, read
      `executions.ndjson`, and find the set-downs that another role's run has lifted. Add the item of
      each to the cycle's candidates, whatever the watermark says. Reading an item by its id needs a
      new method on `Tracker`, unless another change has added one. Delete the set-down's record from
      `deferred.json` once a cycle of the role's `igor serve` claims the item, or any cycle of the role skips it for a lasting reason, as
      *Which skips end a lifted item's return* defines one. Keep the set-down's record where a cycle passes over
      the item because a run of the role is at work on it, which #150's work entry or #242's list of busy workers
      shows. Until the record is deleted, every cycle of the role adds the lifted item again, for example after the budget runs out before the claim.
      Tests: one per scenario in *A lifted set-down brings its item back to discovery* and in
      *Which skips end a lifted item's return*
- [ ] 3.8 Reword `docs/architecture.md`'s account of `deferred.json`, which says what answers an item
      handed back, to add that another role's successful run lifts a set-down, and that each role has
      its own set-down of an item

## 4. The record

- [ ] 4.1 Append a `kind: 'pre-worker'` row for each failure before the worker that records no cure
      key, with `item`, `role` and `cycle`, the cycle the run counts toward, named by the process's
      start id and a count of its cycles, the next count where the run ends between cycles,
      `source`, `httpStatus` or `exitCode`, and the fingerprint of 3.1, and no message text,
      wherever a run is recorded (an `igor run --claim` row, which runs outside any cycle, has no
      `cycle`): `serve`'s event handler, and the two loops of `igor run`'s cycle in `src/cli.ts`,
      over the items it claims and over its catch-ups, and `igor run --claim`'s catch-up path, which
      must also defer a set-down item. Write the full message, after #213's redaction, to the
      process's own log. Tests check that no part of the message reaches the row, and that a seat's
      token does not reach the log. A failure that records one of #101's cure keys writes only its
      ordinary run row, with its `cures`, from which #101 builds its conditions. A failure `execute`
      returns that records no cure key keeps its run row too, which #101's code marks `workerless`,
      so #101's probe, the one item it lets through to test whether a fault has cleared, still ends
      on it. The run row of a thrown failure that records a cure key is marked `workerless` too
      (agents' decision A4). The run row's `reason` and the set-down's deferral record carry the
      plain words of 3.2, not the error message (agents' decision A3). *Counting* reads #101's
      `workerless` mark; no second marker is added. Mark `workerless` too the run row of a run that
      ended before its worker started because of a person's stop, an exhausted budget, a seat
      whose usage nothing has read, or, in a run started only for a pull request's consistency read, no
      seat for that read
      (*A resume for a read with no seat is no failure*). A run that a condition stops (#228) or its
      process stops (#242) before its worker starts writes no run row to mark. None of these stopped
      runs writes a `pre-worker` row (*A stopped run did not fail before the worker*)
- [ ] 4.2 Each cycle, `serve`'s and `igor run`'s, appends a `kind: 'outage'` row when it ends on
      two surface failures, with four fields and no message text: `role`; `cycle`, the cycle's name of
      4.1; `items`, every item whose failure in that cycle writes a `pre-worker` row; and `failures`,
      each of those failures' fields from 4.1, as `design.md` says
- [ ] 4.3 Supply the count reader through `wiring.ts`: it reads `executions.ndjson` with `readLog`,
      bypassing its cache for every day file dated from the day before the reading host's date
      onward, including one dated later that a host whose clock runs ahead wrote, as `design.md`
      says.
      `readLog` reports a failed listing of the day files and each day file it failed to read
      (in the in-force code `listPartitions` and `readStateRaw` return an empty result for either), and the count
      reader treats such a read as one that failed, so the run sets nothing down
- [ ] 4.4 Check that every reader of `executions.ndjson` that counts runs skips `pre-worker`, `outage` and
      `late-finish` rows. #101's `stuck-conditions` requires readers to skip rows carrying a `kind`,
      and its task 2.3 builds that
- [ ] 4.5 One function, which `serve`'s cycle and the single cycle `igor run` runs in
      `src/cli.ts` both call, applies both two-in-a-row rules: it ends the cycle on two surface
      failures in a row, and on two runs in a row, of different items, that fail before the worker
      with the same source and masked message. It keeps the previous run's item, source, message and
      whether it was a surface failure, for the cycle only. Move `serve`'s surface-failure count
      into it, so `igor run` gains the surface rule. A cycle that ends on two surface failures
      appends the `outage` row of 4.2; one that ends on two identical failures appends an
      `outage` row naming only those two items. Where the two identical failures are also
      surface failures, the cycle ends on the surface rule and writes 4.2's row. Runs are
      compared in the order they end, as #242 counts them, except that a run that fails before the worker counts as ending when it asks whether it is the second of a pair (A13). A run that records a cure key leaves
      the previous run in place. A refused call, a tracker or code-host call outside the working
      tree that was answered and refused, is never one of a pair, but becomes the previous run.
      The previous run is cleared when a cycle ends; a run that ends between cycles counts toward
      the next. `igor run --claim` does not call the function
- [ ] 4.6 Tests through both `serve` and `igor run`: one per scenario in *Two identical failures
      before the worker on different items end the cycle* (the cycle ends and neither count
      moves; after two different failures the cycle continues
      and both count; an item alone in its cycle counts once), in *A refused call never
      pairs, and separates its neighbours*, in *A call that returns no usable answer got no answer*,
      in *A run that records a cure key neither pairs nor separates* and in *Two runs in a row that the
      surface failed stop a cycle*. Two more tests: two tracker failures in a row with
      different messages end the cycle, and an `igor run --claim` failure counts toward the breaker
      and ends nothing
- [ ] 4.7 A run that fails before the worker asks the cycle's two-in-a-row function before it
      counts, posts or releases, and its place in a pair is fixed then (A13); a failure that
      records a cure key writes only its run row, marked `workerless` (A4), which counts toward its
      condition as a handoff's row does. No `pre-worker` or `outage` row names a probe row. Test
      each scenario of *A run that fails before the worker ends when it decides*, *A failure that
      records a cure key writes a run row* and *A breaker row takes no part in a probe*
- [ ] 4.8 One test per scenario of `work-triage`'s *Which failures before the worker suppress their
      item* and of every `work-claiming` requirement this change adds or modifies that no task above
      names, such as *A stopped run did not fail before the worker*, *A run that lost its item did not fail
      before the worker* and *Only a worker start or a
      different counted failure starts the count again*

- [ ] 4.9 In a run that resumes an artifact for its read, treat the start of the read's run
      as the worker's start wherever the code asks whether a run started its worker. So its run row
      carries `workerless` only where the read's run never started. Where spec-check's script ends such a run, by
      reporting an error or by failing to run, or where #150's code marks a run's outcome row as an unfinished end, write no
      `pre-worker` row, set nothing down, post no refusal, and have both two-in-a-row rules treat the run as
      they treat a successful one, so the runs on either side of it are not in a row. The
      outage rule makes one exception, and still counts a run that ended because the tracker or code host did not answer, as when #150
      could not read its pull request's state. Test each scenario of *In a resume for a read, the
      read is the worker* and *A run whose ending another rule counts is left out of the breaker*
- [ ] 4.10 In #150's late finish, tag the calls as 2.1 tags a run's. Take the refused calls that left a write
      unmade, in the order they were made. Leave out a refused review request. If any call was refused with a 403
      that is not for a rate limit, or a 404, mint one new token and compare its permissions with `REQUIRED` as 3.4a does; if a
      permission is missing, leave out each of those calls, recording no cure key. If no call is left, the
      late finish is not a refused one: count nothing and append no row. Otherwise build the signature of the
      first call left, count the earlier `late-finish` rows as
      `design.md`'s *Counting a refused late finish* says, and add one for this refusal. Then append
      its `late-finish` row, with the fields of 4.1 and the run record's commit. Where the count is 3
      or more, take the path #150's code takes for a write
      unmade for 24 hours. Do not pass a late finish to 4.5's function. Test each scenario of *A
      refused late finish counts toward the breaker*, *Some refusals do not make a late finish refused*,
      *Refused late finishes are identical within one run record*, *Three identical refusals end a
      late finish*, *A late finish takes no part in the two-in-a-row rules* and *A refused late
      finish's row holds no message text*, and *A count that cannot be read ends no late finish*

## 5. The watermark

- [x] 5.0 `specs/work-discovery/spec.md` adds five requirements. The first two say that the watermark stays below the items
      a cycle had not reached when either two-in-a-row rule ended it, with a scenario for each rule, and
      below an item whose claim was refused in a run that records a cure key, with a scenario of its own (decision 12).
      *A waiting item's refused claim holds no watermark* lets the watermark pass such an item where it is a waiting item.
      *A carried candidate holds no watermark back* lets it pass one of #99's carried candidates, where
      the candidate's claim is refused in a run that records a cure key, or a two-in-a-row rule ends the
      cycle before reaching it. The last requirement says
      that the watermark never moves back for an item that a cycle considers because its set-down
      lifted
- [ ] 5.1 Build all five: where a two-in-a-row rule ends a cycle, keep the mark below the items it had
      not reached; and in `passesMark` (`src/loop.ts`), which passes every claim the tracker refused,
      keep the mark below an item whose claim was refused in a run that recorded a cure key. #141's `saveMark` (`src/loop.ts`) takes every
      waiting item out of the items that hold the mark. Have it do so after the items that `passesMark`
      returns false for are added to them, so that a waiting item refused with a cure key is taken out too. #99's `settleSource`
      (`src/discovery.ts`) already lets no carried candidate hold the mark, and goes on carrying each
      item that the cycle did not finish with. Check that a carried candidate never reached, and one that
      `passesMark` returns false for, neither holds the mark nor stops being carried. Never move
      the mark back for an item it has already passed that the cycle considers because its set-down
      lifted (3.7a). One test per scenario of `work-discovery`'s five
      requirements

## 6. Close

- [ ] 6.1 `npm test` passes; `openspec validate pre-worker-breaker --strict` passes
- [x] 6.2 Check that this change needs no rule of its own to keep a probe row alive. It needs none:
      `probe-claim`, the change of pull request #228, archives before this one, and its requirement
      *An Igor keeps its probe row alive until the row ends* has an Igor append keepalive rows for
      any probe row it wrote, whatever fault the probe tests, until a run row or a void row ends it.
      A `pre-worker` or `outage` row is neither, as this change's requirement *A breaker row takes no
      part in a probe* says, so the keepalive rows go on past it
- [ ] 6.3 The pull request that carries the implementation, gate two, closes #155 when it merges
