## 1. The rule

- [x] 1.1 `src/redact.ts`: `redact` for one string and `stringifyRedacted` for a document,
      replacing each registered secret and each exact-shape token with exactly `[redacted]`.
- [x] 1.2 The registry: `rememberSecret` (with an optional expiry), `rememberKey` and
      `rememberUrlCredentials`, each value held as written, JSON-escaped and URL-encoded.
- [x] 1.3 Registration where each secret is obtained: `resolveToken` (seat tokens),
      `readCredentials` (the App's private key), `appJwt` and `mint` (the JWT and installation
      tokens, until they expire), and `workerEnv` (forwarded proxy URLs, and the host's own login when a seat names
      no token).
- [x] 1.4 Remove key-block detection, URL-credential patterns, the JWT pattern, and the AWS,
      Slack and `age` patterns.
- [x] 1.5 `rememberUrlCredentials`: a user name with no password, or an empty one, is
      registered only with its host, as `<user>@<host>` written, percent-decoded and
      percent-encoded, and with an empty password also as `<user>:@<host>`. The whole URL is
      registered too, and the bare name never.

- [x] 1.6 A credential-named variable whose name ends in `_FILE` or `_PATH`, or that is
      `CREDENTIALS_DIRECTORY`, is not matched by value.

- [x] 1.7 `redact` reads the proxy variables (`HTTP_PROXY`, `HTTPS_PROXY` and `ALL_PROXY`, each
      in capitals and in lower case, and not `NO_PROXY`) from the Igor's environment on each
      call and registers each URL's password and user info and the URL itself. Because the call
      reads them itself, it knows a proxy URL even when no worker's environment has been built
      yet. A value that holds an `@` is also registered whole, unless it is only a name and the
      `@`, such as `jdoe@`. It is registered as written, and with `?` in place of each control
      character but tab and newline, since git prints `?` there. Registering the whole value
      covers a value that does not parse as a URL.

## 2. Every write

- [x] 2.1 `writeState` and `appendRecord` serialize through `stringifyRedacted` and redact the
      commit message.
- [x] 2.2 The tracker's `report` and `createIssue`, and `openPullRequest`,
      `createBranchWithFiles`, `commitOnBranch` and `mergeIntoBranch`, pass every text they post
      through `redact`: comment bodies, issue and pull request titles and bodies, and commit
      messages.
- [x] 2.3 `deferralKey` in `src/deferred.ts` gives an item's id as redacted; `defer` stores a
      deferral under that key, and `planCycle` and `dropDeferred` in `src/loop.ts` look a
      deferral up under it.
- [x] 2.4 `sourceKey` in `src/discovery.ts` returns the key as redacted, so the watermark of a
      source whose repository name holds a value that credential redaction matches is found. The
      state branch stores that key redacted, and a lookup under the name as written misses it.
- [x] 2.5 Code that signs a text the Igor posts passes it through `redact` before signing it.
      No code in this change signs a text, so nothing is built here. The rule is a Constraint in
      `openspec/specs/task-execution/decisions.md`; its requirement, code and tests belong to
      `signed-publishing` (#153), the change that adds the signing.
- [x] 2.6 `storedForm` in `src/redact.ts` gives a value as the state branch and posted text hold
      it. `spendByRole`, `roleSharePercent` and the seat's condition and observation reads in
      `src/budget.ts`, `spendInInstance`, `newestFirst` and `spentFor` in `src/capacity.ts`,
      `conditionOf` and `roleConditions` in `src/conditions.ts`, the callbacks that find a seat's
      reading by a condition's seat in `src/wiring.ts` and `src/cli.ts`, `appKeyFor` in
      `src/wiring.ts`, and `findLinking` in `src/github-adapter.ts` compare against it.
      `saidWith` in `src/loop.ts`, which finds the Igor's own earlier comments on an issue by the
      hidden marker in each, compares against the marker's `storedForm` too, and
      `test/stored-form.test.ts` tests each of those searches.
- [x] 2.7 Redact each text the Igor cuts before that text is written to the state branch or posted,
      and only then cut it. Add `redactedStart` to `src/redact.ts`, which redacts a text and returns
      the first characters of the result, and call `redact` on the whole text where code does not
      simply keep the first characters, such as a cut at a sentence's end. The texts are a worker's
      reason for doing nothing, its summary in a pull request's body, a refused tool call's command
      and tool name, a worker's error output, a triage reply that holds no usable
      verdict, which an error quotes, the message of a triage call that failed, and a `gh` reply that is not JSON.
      Make that error quote the start of the redacted reply. Leave out of it the JSON object found
      in the reply, and the JSON parser's message, which quotes a few characters of that object:
      both hold a piece of the reply taken before redaction, which could hold part of a secret.
- [ ] 2.8 Have `updateState`, which pull request #290 (`item-comments`) adds to `src/state.ts`,
      redact what it writes, as `writeState` does. If #290 merges before this change, do this task
      when merging `main`, with #290 in it, into this branch. If this change merges first, drop this
      task: #290 then does the same work, under its task 5.4.

      - In `src/state.ts`, have `updateState` and `writeState` serialize and write through one
        function. It serializes with `stringifyRedacted` and passes the commit message through
        `redact`.
      - Use `deferralKey` wherever `src/deferred.ts` and `src/loop.ts` store or look up an item's
        record in `deferred.json`. That includes `noteVerdicts` and `deferralOf`, and two places in
        `planCycle`: where it builds the thread for triage's prompt, and where it handles the
        verdict that triage returns.
      - An item's record holds more than its key in redacted form: the link of the comment in which
        an Igor handed the item back, the link of the last comment that a verdict covers, and the
        role's name, under which `declined` holds the verdict. Wherever the code compares one of
        these with a comment's link or a role's name as written, pass the latter through
        `storedForm` first.
      - Have `fingerprint` hash the `storedForm` of every label on the item. `editedSince` computes
        a fingerprint from the `igor:` labels in the record, which are redacted, and compares it
        with the stored one, so both have to be made from redacted labels.
      - Add a test that saves a deferral through `noteHandoff`. Register two values: one stands in
        the item's id, in its comments' links and in the role's name, and so in the item's `igor:`
        label, and the other stands in the deferral's reason. Check that `deferred.json` holds
        `[redacted]` everywhere either value stood. Check too that the record is found again, that
        the prompt marks the comment that handed the item back, and that `editedSince` reports no
        edit where only `igor:` labels changed.
      - Add a test that saves the same deferral, then adds a verdict to it through `noteVerdicts`.
        Check that the record holds both, and that `dropDeferred` drops the item because of the
        verdict. Then add a reply made in the same second as the last comment that the verdict
        covers, so that only the comments' links tell the two apart, and check that `dropDeferred`
        keeps the item.
      - Add a test that calls `updateState` with a registered value in the commit message, and check
        that the message is sent with `[redacted]` in its place.
      - Adapt four of this change's tests, which fail in the merge until then:
        - *deferred.json's reason*, *a deferral for an item whose repository name holds a GitHub
          prefix still holds* and *a deferral for an item whose id holds a registered value is still
          found*, all in `test/state-redaction.test.ts`, call `saveDeferrals`, which #290 removes.
          Have them save through `noteHandoff`. In that test file, also give the `FakeGhError`
          thrown for a missing state file a `status` of 404, and fix the two type errors that #290's
          record and report types cause.
        - *reads such an item once where its id holds a registered value*, in
          `test/plan-cycle.test.ts`, expects one read of the item's comments. #290 makes that read
          go back to the item's creation, and a second read follows where the deferral is older than
          that. The test's item is created after its deferral, so have the test create it no later.

## 3. Tests

- [x] 3.1 Exact shapes: each GitHub prefix with a right checksum is redacted, and a wrong
      checksum, a token run on into more letters or digits, a word holding `ghs_` but no real
      token, and a real token straight after a letter are not; a fine-grained token with an
      82-character body is redacted, and neither a shorter one nor one run on into `_` is; an Anthropic key
      of each type is redacted, and one with no version or under 40 characters is not; a token
      straight after `\n` or `%3A` is redacted.
- [x] 3.2 By value. Each of these is redacted: a seat token, whatever the name of the variable
      it came from; a registered secret as written, JSON-escaped and URL-encoded; a
      credential-named variable's value; a seat token of 8 characters; a secret until its
      expiry; the longer of two secrets whole, where one holds the other; a private key whole,
      and each line of it, also where other text such as a quote mark or a line number comes
      before it on the line; a proxy URL's password held in `HTTP_PROXY`, `HTTPS_PROXY` or
      `ALL_PROXY`, in capitals or in lower case. Each of these is not redacted: a
      credential-named variable's value of 3 characters; the value of a variable whose name
      holds no credential word, or that is named `…_FILE`, `…_PATH` or `CREDENTIALS_DIRECTORY`;
      a seat token of 4 characters; a `BEGIN` line that stands without its key; a proxy URL's
      password held in `NO_PROXY`.
- [x] 3.3 Registration (`test/redact-registry.test.ts`): each of these is redacted by a `redact`
      call that is given an empty environment, so the value is known only because the code that
      obtained it registered it: the App's key from its file, its JWT, a minted installation
      token, an ambient login (the host's own Claude login, handed over when a seat names no
      token) and a forwarded proxy URL's credentials, also where the URL has no scheme. A proxy
      URL with no credentials is not redacted, and neither is a value of `NO_PROXY`, which the
      worker is still given. In `test/redact-proxy-user.test.ts`: a passwordless user name, and
      one with an empty password, is redacted where text holds it with its host, the name spelt
      as written, percent-decoded or percent-encoded, and where the host is an IPv6 address,
      with that host in its brackets (`<user>@[2001:db8::1]`). The bare name is not redacted,
      even where it is shaped like a token, nor, in an item id, is a GitHub login that equals
      the proxy's user name, nor anything from a passwordless URL naming no host
      (`http://k4VnB8sXq2@`), where the test calls `rememberUrlCredentials` itself; in a proxy
      variable, that value is registered whole.
- [x] 3.4 One test per write site, each with a registered secret and a real-shaped token in an
      error message: a run row's reason, the transcript, the refusal envelope, `deferred.json`,
      triage's `decisions.ndjson`, a capacity observation's reset phrase, and one test each
      through `writeState` and `appendRecord` directly, commit message included.
- [x] 3.5 One test per posting path: a comment, an issue, a pull request opened by the code
      host (title, body and commit message), a resolution's commit message (a merge commit
      the Igor builds itself to bring a base into an artifact's branch), `openPullRequest`,
      `createBranchWithFiles` and `commitOnBranch` each called by the test itself, the message of
      a merge the Igor asks GitHub to make (`mergeIntoBranch`), a comment carrying a signature
      footer, and a commit message carrying a signature trailer. Two more tests check the
      opposite: a pull request's file contents, and the name of a branch merged into, are sent
      as written.
- [x] 3.6 The acceptance test (`test/redact-corpus.test.ts`): over this repository's commit
      messages, docs and specs, and state-branch records from `adamstallard/igor-throwaway-lore`
      (`test/fixtures/igor-state.json`), `redact` changes nothing.
- [x] 3.7 Linear time: 64 KiB of `sk-ant-api03-`, `ghp_` or `github_pat_` repeated, each nearly a
      token, is redacted in under 200 ms, so no pattern backtracks over the text.
- [x] 3.8 Measure a real fine-grained `github_pat_` token's length and character set, and
      correct the pattern if it differs from 82 letters, digits or `_`. Not done here:
      moved to issue #218, which outlives this change.
- [x] 3.9 Check what curl, git and npm print when an error of theirs quotes a proxy URL's
      credential. *A proxy user name with no password is registered only with its host* assumes
      each prints the proxy's host beside the credential. Result: git quotes the whole URL, and
      the errors of curl and npm quote no part of it, so the assumption holds for errors.
      `curl -v` prints the user name without the host, so a token used as the user name stays
      in that output, an accepted limit. Each result is on an *Evidence* line of that
      requirement's Rationale entry in `openspec/specs/task-execution/decisions.md`.
- [x] 3.10 Measure whether git, gh, curl or npm print a Basic authorization header, which holds
      a credential in base64, in output the Igor records or posts. Result: the Igor's own git
      and gh, which it runs with no trace or verbose setting, do not print the header, and
      npm printed it at no log level. A worker can make git or curl print it, and so can an
      operator who starts the Igor with git's trace variables set: git prints it with
      `GIT_TRACE_CURL=1` and `GIT_TRACE_REDACT=0` set together, and `curl -v` prints it. A
      registered secret is not matched in base64, so a worker, or such an operator, who makes
      git or curl print the header can leak a registered password into text the Igor then
      writes to the state branch or posts. That is an accepted limit. The Rationale entry of
      *Credential redaction replaces every credential the Igor knows*, in
      `openspec/specs/task-execution/decisions.md`, states it with its evidence.
- [x] 3.11 Tag each test that checks a scenario of this change with
      `@scenario task-execution: <Scenario name>`, so that none of its scenarios is untagged when
      it is archived. Write a test for each scenario that has none: *A percent-encoded proxy
      password is redacted where text holds it decoded*, *A removed seat's token is still
      redacted* and *A proxy URL in a git error is redacted before any worker runs*. Where a
      test checks only part of its scenario, extend it. For example, the test for *A variable with
      no credential word in capitals is not matched* must also set `npm_config__authToken`, whose
      name holds a credential word that is not in capitals.
- [x] 3.12 `test/stored-form.test.ts`: each of these is found where the stored value was
      redacted, and each test fails without task 2.6: a seat's spend; its capacity observation
      and its refusal; a condition on it, as `chooseSeat`, `renderBudget` and
      `renderCredentials` read it; and an issue made from a chat message. A text redacted twice, with a variable holding `redacted`, is redacted once.
- [x] 3.13 Test each text task 2.7 names: put a registered secret across the cut, and check that the
      shortened text holds no part of the secret. The test for the message of a triage call that
      failed is in `test/plan-cycle.test.ts`, and the others are in
      `test/redact-before-cut.test.ts`.
