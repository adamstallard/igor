## Open Questions

Every question is for Adam. Each names a gap the requirements leave, and none blocks
building credential redaction.

1. **Should a lore proposal's entry files be redacted?** A lore proposal is the pull request
   the Igor opens to add what it learned to the team's lore. Under the requirement *Every
   write to the state branch, and every text the Igor posts, is redacted*, the Igor sends
   files committed to a work branch as written, because they are the worker's work. A lore
   proposal's entry files are built from people's review comments instead, so a token quoted
   in a review reaches the committed file while the pull request's body is redacted.
   *Recommendation:* redact them, in a change of their own that narrows "sent as written" to
   files a worker wrote.

2. **Is it acceptable that a secret the Igor never held is redacted only when it has a token's
   shape?** Such a secret reaches the Igor's text in four ways, besides from the repository
   it works on or the item it reads:
   - The worker runs as the Igor's own user, so it can print host files such as `~/.ssh`
     keys, `~/.aws/credentials` or `~/.netrc` into its transcript. `worker-user` (#175, an
     open pull request) gives the worker a user of its own under `igor serve`, and leaves
     `igor run` as it is.
   - A variable is registered only where its name holds `TOKEN`, `KEY`, `SECRET`, `PASSWORD`
     or `CREDENTIAL`. So `DATABASE_URL` holding `postgres://u:pw@…` is not registered, nor is
     a lower-case `_authToken`.
   - Claude Code sets `CLAUDE_CODE_MESSAGING_TOKEN` inside the worker. The Igor never sees
     its value, so it cannot register it.
   - The state branch can be in a public repository while the worker works on a private one.
     A secret the worker reads there, such as a `.env` value it quotes in its closing summary,
     reaches the public branch. `visibility-guard` (#220, an open pull request) has the Igor
     work no private repository while its state branch's repository is public.

   *Recommendation:* accept all four here. Once they merge, #175 closes the first under
   `igor serve` and #220 closes the last. Broader patterns redact ordinary text, as the
   Rationale entry for *Credential redaction also matches tokens by their exact shape* in
   `openspec/specs/task-execution/decisions.md` records.

3. **Should branch names, state-branch file paths, chat posts and the Igor's own log be
   redacted?** Under the requirement question 1 names, the Igor sends chat posts, such as a
   reply on Discord, as written. A
   branch whose name holds a token is pushed under that name, while only its merge commit's
   message is redacted. A transcript path holding a registered value is written as it is,
   while the pull request's link to it is redacted, which breaks the link. Nothing redacts
   the Igor process's log. *Recommendation:* accept the names and paths, since a redacted name
   no longer names its branch or file; redact chat posts in the change that next touches the
   chat surface, and decide the log in the change that next touches logging.

4. **Should a credential-named variable that holds no secret be exempt?**
   `GITHUB_APP_PRIVATE_KEY_FILE` holds a path, and `KEY` also matches inside a name such as
   `MONKEY`. The value is then redacted from every record and post that quotes it, including
   the error saying which key file failed to read. A path or a common word is likelier than a
   random token to appear in an item id. An item id holding it would have its `deferred.json`
   key redacted, so its deferral would never match, and the item would be worked again each
   poll. Nobody has measured which such variables a deployed Igor has. *Recommendation:* skip
   variables whose names end in `_FILE` or `_PATH`, and accept the rest: a value redacted in
   an item id costs repeated work on that item, while a secret left in a record is public for
   good.

5. **Should the replacement text be something Markdown does not read as link text?**
   `[redacted]` followed by `(…)` in a posted body renders as a link whose target is
   whatever is in the parentheses. *Recommendation:* accept it: that target is text the Igor
   was already posting, and other changes' scenarios quote `[redacted]`.

6. **Is it acceptable that a proxy's user name stays unredacted in `curl -v` output?** Under the
   requirement *A proxy user name with no password is registered only with its host*, such a
   user name is matched only beside its host. curl's verbose output has the line
   `Proxy auth using Basic with user '<user>'`, so a token used as the user name is left in
   that output. The errors of curl, git and npm either quote the whole URL or no part of it.
   *Recommendation:* accept it: only verbose output has the line, and registering the bare
   name would redact a login wherever it appears.

7. **Should this change modify the requirement in force on what a worker's environment
   holds?** That requirement, *The worker is given an explicit environment holding no
   credential but its seat's*, says the environment "SHALL carry no credential but the token
   of the seat the work is charged to", and passes "the host's network settings". This change
   registers as secrets a forwarded proxy URL's password, and its user name with its host. So
   this change treats a network setting in the worker's environment as holding a credential,
   which the requirement in force says the environment never holds. This change forwards
   nothing new. `seat-files` (#171, an open pull request) rewrites the requirement in force.
   *Recommendation:* no. Leave the rewrite to #171, and accept that the requirement in force
   and this change's proxy requirement disagree until #171 archives.

8. **Should the Igor say when a secret is too short to register?** A seat token, a variable's
   value or a proxy password shorter than 8 characters is not registered, so it is written and
   posted as it is, and nothing tells the operator. `worker-user` (#175) has the Igor fail the
   run, or refuse to start, when a secret it hands a worker is that short. *Recommendation:*
   accept it here and leave the refusal to #175.
