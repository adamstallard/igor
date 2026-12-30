## 0. Measure first

- [ ] 0.1 Measure whether adding a label that does not exist yet to a pull request (`POST
      /repos/{repo}/issues/{n}/labels`), as an Igor's App, creates the label. If it does not,
      2.4 creates each label first. Record the answer in this change.

## 1. The record

- [ ] 1.1 Keep `assistantTurns` in the execution record on every run, not only where `costUsd`
      is undefined (`src/execute.ts:1520-1523`).
- [ ] 1.2 Add `reviewLabel` to the execution record: the label set, or the error that stopped it
      being set. A role whose `allow` does not list `label` leaves the
      field out.
- [ ] 1.3 Add `linesChanged` to the execution record: the lines the run's published paths add
      plus the lines they remove. For a catch-up resolution, count paths and lines only from
      what the Igor's own resolution changed, never from what the base brought in.
- [ ] 1.4 Add `skim_max_paths` (default 5) and `skim_max_lines` (default 200) to `ROLE_KEYS` and
      `Role` in `src/role.ts`, merged by override (the most specific level wins), and shown with
      their provenance in `igor role explain`. Document both in `README.md`'s roles section and
      `templates/org.yaml`.

- [ ] 1.5 Add `skim_label` (default `review: skim`) and `read_label` (default `review: read`) to `ROLE_KEYS`
      and `Role` in the same way, with the refusals of *A role names its two review labels*. Document both
      beside the thresholds, and say there that no review label is set until `allow` lists `label`.

## 2. The table and the label

- [ ] 2.1 Write `evidenceTable(record)`, a pure function from the run's record to the evidence
      section below, marker included. Where the summary was cut, the transcript pointer comes
      right after the marker, before `---`. The wording is the deliverable: the heading, row names and fixed phrases may not be
      reworded. `<…>` marks a value.

      ```markdown
      <!-- igor:evidence -->
      ---
      **Checked by Igor, not reported by the worker**

      | Check | Result |
      |---|---|
      | Tests | pass: `<check>`, `<check>` |
      | Commands run | <n>, <k> failed |
      | Files changed | <n>, all inside <scope> |
      | Spec scenarios | <n> changed, each tagged by a test |
      | Sandbox denials | none |
      | Cost | $<0.00>, <n> turns |

      <details><summary>Commands run</summary>

      | Step | Result | Command |
      |---|---|---|
      | <`worker`, `bug-hunter` or `prose`> | <exit code, `failed`, or `no result`> | `<command>` |

      </details>
      ```

      The other values each row can take, verbatim:

      | Row | Value |
      |---|---|
      | Tests | ``**fail**: <result>; <result>; the pull request is a draft because of it`` |
      | Tests | `not checked: the role declares no checks` |
      | Tests, after the results whether they passed or failed, once per `ci_only` line, `<line>` being that line | `` `<line>`: CI-only, not run by Igor. `` |
      | Tests | `not checked: this Igor's version does not run checks` |
      | Files changed | ``**<n>, <k> outside <scope>:** `<path>`, `<path>` `` |
      | Files changed | `<n>, not checked against scope: this Igor's version has no scope check` |
      | Files changed | `<n>, not checked against scope: the issue names no paths` |
      | Files changed | `<n>, not checked against scope: this pull request's specification adds no change directory` |
      | Files changed | `<n>, not checked against scope: this pull request's specification adds more than one change directory` |
      | Files changed | `<n>, not checked against scope: this push was not checked, and no earlier result is recorded` |
      | Files changed | `<n>, not checked against scope: neither the issue nor the approved change names a path` (phase two, where the change phase one approved names nothing either) |
      | Spec scenarios | ``**<k> of <n> changed have no test:** `<capability>: <Scenario>`, `<capability>: <Scenario>` `` |
      | Spec scenarios | `none changed` |
      | Spec scenarios | `not checked: a specification pull request carries no tests` |
      | Spec scenarios | `not checked: the repository has no openspec/specs/` |
      | Spec scenarios | `not checked: the spec-trace skill is not installed` |
      | Spec scenarios | `not checked: spec-trace failed` |
      | Spec scenarios | `not checked: spec-trace found no test files` |
      | Sandbox denials | ``**<n>**: `<command>`, `<command>` `` |
      | Cost | `not reported, <n> turns` |

      `<scope>` is what `scope-check` (#187) compared against: `the issue's scope` for a
      one-phase role, `this pull request's specification` at phase one, and
      `the issue's and the approved change's scope` at phase two. Where the push was not checked
      and an earlier result is recorded, even one that was itself a `not checked against scope`
      value, the scope part is that earlier result's, followed by
      ` (from an earlier push; this push was not checked)`.

      Where the run declared that it undid a base change, the Files changed value, whichever it
      is, ends with ``; undoes the base's change to `<path>` ``, listing each such path as
      `` `<path>`, `<path>` ``.

      In a failing Tests row, `<result>` is one per check, in the order the role declares them:
      `` `<check>` passed ``, `` `<check>` exited <code> ``, `` `<check>` failed with no exit
      code `` (killed by a signal, or not found), `` `<check>` timed out at the <n>-minute limit ``
      (`<n>` is the role's `check_minutes`) or `` `<check>` was not run ``. Under the table, in
      the order the role declares the checks, each check that failed or timed out gets this
      block, holding the end of its output as `loop-verifies-commands` keeps it, in a fence one
      backtick longer than the longest run of backticks in the output, and at least three:

      ````
      <details><summary>Output of `<check>`</summary>

      ```
      <the end of the output>
      ```

      </details>
      ````

      The commands' `<details>` block comes after every output block.

      The commands are the shell (`Bash`) calls of every model step #188 logs, each listed with
      its step's label in the Step column. The labels are exactly `worker` (its subagents
      included), `bug-hunter` and `prose`. A command's Result
      is the exit code `keep-action-log` recorded, `failed` where it recorded an error with no
      code, or `no result` for a call that never returned.

      Show at most 30 commands in the list. Where more were run, end the list with the line that
      says what the action log actually kept of the rest. Which entries the log drops for size
      follows from `keep-action-log`'s deterministic cut, so `evidenceTable` works them out
      before the pull request is opened, before the log exists. The log is written afterwards; where that write fails,
      the loop rebuilds the section (2.4) with the line for a failed write:

      | What the log kept | Line |
      |---|---|
      | every one of them | `and <m> more in the action log` |
      | some, the rest dropped for size | `and <m> more, <j> of them in the action log; the rest were dropped from it for size` |
      | none, dropped for size | `and <m> more, dropped from the action log for size` |
      | none, the write failed | `and <m> more, not kept: the action log could not be written` |

      `<m>` is how many are left out, and `<j>` how many of those the log kept. Name at most 10
      paths outside scope, and at most 10 denied commands, then `and <m> more`. Cut each
      command shown to 200 characters.

      For every command, path and output the table shows, redact first, then cut, then quote.
      Redact with `redact` in `src/redact.ts`, credential redaction's function, which
      `redact-state-branch` (#217) adds. Task 5.1 has #217 built before this change.
      Redacting before the 200-character cut means a token the cut would split is still found. To quote: a newline becomes a space, `|` becomes `\|`, and a value holding
      a backtick is quoted with a longer run of backticks.
- [ ] 2.2 Write `reviewLabel(record, role)`, returning the role's `skim_label` only when all four
      conditions of *A pull request is labelled skim only when its evidence is clean* hold, neither the Tests row nor the scope result it uses is
      `not checked`, and every push since the last one
      `scope-check` checked was a catch-up resolution (*An unchecked push other than a resolution makes the review label read*),
      with the role's `skim_max_paths` and `skim_max_lines` as the role file resolves them (task
      1.4). In every other case return the role's `read_label`. A `ci_only` line is left out of the label's test
      (proposal, decision 3). Test: *A CI-only check does not keep a pull request from skim*. A role may set other names (1.5), but the two defaults may not be reworded:

      ```text
      review: skim
      review: read
      ```
- [ ] 2.3 In `prBody`, build the body in the order of *A pull request body holds a capped
      summary, then the loop's evidence*: the opening block (with the lines #150's code writes, bug-hunter's open
      decisions as #153's code writes them, and the questions that #150 says a rewritten body keeps, each where it applies), the summary or signed
      description, then the section from 2.1. Before that, remove every occurrence of
      `<!-- igor:evidence -->` from the summary and drop every summary line that contains
      `**Checked by Igor, not reported by the worker**`. For a role whose `skills` lists `prose`,
      run `prose verify-post` on the span #153 defines. A signed description that holds
      the marker or the heading is not edited, since that would break its footer: it goes back to
      the prose pass, as #153 returns any text that fails.
- [ ] 2.4 Add `CodeHost.setReviewLabel(artifact, add, remove)`, which adds one of the role's two labels and removes the
      other, `CodeHost.replaceBody(artifact, body)` for 2.5's pushes that replace the body, and `CodeHost.replaceEvidence(artifact, table)`, which replaces the body from
      `<!-- igor:evidence -->` to its end. Where the body has no marker, as on a pull request
      opened before this change shipped, it appends the section. Implement both in `src/github.ts`.
- [ ] 2.5 Make each `setReviewLabel` call below only where the role's effective `allow` lists `label`. Call it after `produce()`, which opens every new pull request with its
      section already in the body (2.3), phase one's included. Call `setReviewLabel` and
      `replaceEvidence` after a catch-up's
      `resolve()`, after a failed action log write (2.1), and, for a `two-phase` role, after phase two's and each revision's publish (#150
      task 7.1), not after a clean
      server-side `catchUp` that ran no worker. Where #150 leaves the body as it is, such as for a revision that lost its claim, replace no
      evidence. On a revision and on phase two's push, call `CodeHost.replaceBody(artifact, body)` in place of `replaceEvidence`, with the whole new body: the recomputed opening block, then that run's summary, capped as in 2.3, or
      the description #153 rewrites, then the new evidence section. After an upkeep run of #150's, call it
      too, with the body as it stands but for #150's lines in the opening block and the new evidence
      section. A failure of any of these calls is recorded in
      `reviewLabel` (1.2) and leaves the pull request open as it is.

## 3. Rows filled here

- [ ] 3.1 Fill the Commands row from `keep-action-log`'s record of each shell call: its error
      flag, and its exit code where it recorded one.
- [ ] 3.2 Fill the Spec scenarios row by running
      `python3 <skills_dir>/skills/spec-trace/scripts/spec_trace.py report --include-changes`
      in a tree holding exactly the pull request's head, from the pinned skills directory of
      `pinned-skills` (#174), passing no test patterns. First measure whether the Igor image carries
      the OpenSpec CLI, 1.15.0 or later, which `report` reads scenarios through, and record the
      answer in design.md in place of its open question on it. Keep the scenarios of the spec files the
      pull request changes against its base. In each of these cases use the matching `not checked` value from 2.1: the
      pull request is at phase one, the tree has no `openspec/specs/`, the script is missing, it exits
      non-zero, or it finds no test files.

The Tests row is filled by `loop-verifies-commands` (#189, task 3.2) and the scope part of the
Files changed row by `scope-check` (#187, task 2.1), each when it ships after this change. Until
then those rows show `not checked: this Igor's version does not run checks` and
`<n>, not checked against scope: this Igor's version has no scope check`.

## 4. Tests

- [ ] 4.1 A test for each scenario in the spec delta. A scenario that needs a check result or a
      scope result (the label's skim case, a resolution's scope, a failed check) is tested on
      `evidenceTable` and `reviewLabel` with a record holding that result, so it can pass
      before #187 and #189 ship.
- [ ] 4.2 A test for each verbatim value in 2.1, including that no row reads `pass` when its
      source is absent.
- [ ] 4.3 The Spec scenarios row never changes the label.

## 5. Order

- [ ] 5.1 Build this change after `redact-state-branch` (#217) and `keep-action-log` (#188),
      and before `scope-check` (#187) and `loop-verifies-commands` (#189). Archive in the same
      order: archive after #217 and #188 archive, and before #187 and #189 do.
