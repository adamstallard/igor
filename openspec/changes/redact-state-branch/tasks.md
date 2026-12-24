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

- [ ] 1.7 `redact` reads the proxy variables (`HTTP_PROXY`, `HTTPS_PROXY` and `ALL_PROXY`, each in
      capitals and in lower case, and not `NO_PROXY`) from the Igor's environment on each call and
      registers each URL's credentials, so a proxy URL is known before the first worker's
      environment is built. A value that holds an `@`, and is no bare name ending at it, is
      also registered whole, as written and with `?` for each control character but tab and
      newline, which is how git prints it. That covers a value that does not parse.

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

## 3. Tests

- [x] 3.1 Exact shapes: each GitHub prefix with a right checksum is redacted, and a wrong
      checksum, a token run on into more letters or digits, a word holding `ghs_` but no real
      token, and a real token straight after a letter are not; a fine-grained token with an
      82-character body is redacted, and neither a shorter one nor one run on into `_` is; an Anthropic key
      of each type is redacted, and one with no version or under 40 characters is not; a token
      straight after `\n` or `%3A` is redacted.
- [ ] 3.2 By value: a seat token is redacted, whatever the name of the variable it came from; a
      registered secret as written, JSON-escaped and URL-encoded; a credential-named variable's
      value, not a 3-character one, not that of a variable whose name holds no credential word,
      and not that of a variable named `…_FILE`, `…_PATH` or `CREDENTIALS_DIRECTORY`; a seat
      token of 8 characters, not one of 4; a secret until its expiry; the longer of two secrets
      whole, where one holds the other; a private key whole, and each line of it behind any
      prefix; a `BEGIN` line that stands without its key is not redacted. A proxy URL's password
      under each variable task 1.7 reads is redacted, and one in `NO_PROXY` is not.
- [ ] 3.3 Registration (`test/redact-registry.test.ts`): the App's key from its file, its JWT, a
      minted installation token, an ambient login (the host's own Claude login, handed over when
      a seat names no token) and a forwarded proxy URL's credentials are each redacted with an
      empty environment, a proxy URL written without a scheme too; a proxy URL with no
      credentials is not, nor is a value of `NO_PROXY`, which the worker is still given. In
      `test/redact-proxy-user.test.ts`: a passwordless user name, and one with an empty
      password, is redacted where text holds it with its host, the name spelt as written,
      percent-decoded or percent-encoded, and where the host is an IPv6 address, with that host
      in its brackets (`<user>@[2001:db8::1]`). The bare name is not redacted, even where it is
      shaped like a token, nor is a login in an item id, nor anything from a passwordless URL
      naming no host (`http://k4VnB8sXq2@`) passed straight to `rememberUrlCredentials`.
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
- [ ] 3.11 Tag each test above with the `@scenario task-execution: <Scenario name>` of every
      scenario it checks, so that when this change is archived none of its scenarios is untagged.
      Write the two tests that are missing. One is for *A percent-encoded proxy password is
      redacted where text holds it decoded*. The other is for the `npm_config__authToken` half of
      *A variable with no credential word in capitals is not matched*; the other half has a test.
      The code already meets both scenarios.
- [x] 3.12 `test/stored-form.test.ts`: each of these is found where the stored value was
      redacted, and each test fails without task 2.6: a seat's spend; its capacity observation
      and its refusal; a condition on it, as `chooseSeat`, `renderBudget` and
      `renderCredentials` read it; and an issue made from a chat message. A text redacted twice, with a variable holding `redacted`, is redacted once.
- [x] 3.13 Test each text task 2.7 names: put a registered secret across the cut, and check that the
      shortened text holds no part of the secret. The test for the message of a triage call that
      failed is in `test/plan-cycle.test.ts`, and the others are in
      `test/redact-before-cut.test.ts`.
