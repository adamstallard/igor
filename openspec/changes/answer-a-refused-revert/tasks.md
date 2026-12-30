## 1. The requirement

- [x] 1.1 Added `task-execution` requirements: a person's answer to a refused revert outlives
      the run that asked, names one artifact, one path and the base state it discards, expires
      when the base moves, is matched rather than interpreted, takes write access, and is
      reported with its authoriser
- [x] 1.2 Leave *A base change is undone only where the resolution says so*, the requirement
      `guard-silent-reverts` added, unmodified, and state the new rule as an exception to it

## 2. The channel, and the words it uses

- [ ] 2.1 The handoff for an undeclared revert prints the exact token to reply with, one block per
      refused path. **Carried verbatim; may be reworded only with the reviewer's agreement, since
      a person retypes it by hand:**

      ```
      igor: declare
      - path: src/config.ts
        discards: 9f2c4a1
      ```

- [ ] 2.2 `discards` takes the whole id git holds for the path in the base, which the block in 2.1
      shortens: the blob of a regular file or of a symbolic link, or the commit a submodule names.
      Where the base deleted the path it takes the word `deleted`. The worker's declaration already
      takes the same values and needs no change
- [ ] 2.3 Where an authorisation has expired because the base touched the path again, the handoff
      that asks a second time says so rather than repeating itself unchanged. **Carried verbatim,
      may be reworded:**

      ```
      This was authorised before, naming the version the base then held. The base has changed
      this path since, so that answer no longer covers it — the state it agreed to discard is
      not the state on offer.
      ```

- [ ] 2.4 Parsing is exact and total: anything that is not this shape is not an authorisation, and
      a malformed block is ignored rather than guessed at
- [ ] 2.5 The block names no artifact: the reply covers the artifact of the item it is posted on
- [ ] 2.6 No block for a path that one line of text cannot hold exactly, or on an item whose tracker
      has no repositories. The handoff says to make the revert by hand instead

## 3. Matching, never interpreting

- [ ] 3.1 The run computes the refusal it would issue — artifact, path, base state — before any
      authorisation is looked up
- [ ] 3.2 The lookup is by those three. An authorisation that matches no computed refusal authorises
      nothing
- [ ] 3.3 Confirm by construction, not by inspection: the matching function takes the computed
      refusal and returns a boolean, and has no access to item text

## 4. Who may authorise

- [ ] 4.1 An answer authorises a revert only where its author has write access to the artifact's
      repository. Ask GitHub, with the tracker adapter's `mayWrite`, which
      [#141](https://github.com/adamstallard/igor/pull/141) adds. If #141 has not merged, add
      `mayWrite` as part of this change
- [ ] 4.2 Never read from the comment, and never from configuration
- [ ] 4.3 An answer from an account without write access authorises nothing, and the refusal stands.
      The same goes for an answer from a bot, and for one whose author's access could not be read
- [ ] 4.4 The authoriser's identity is carried into what is published and recorded

## 5. The store

- [ ] 5.1 On the state branch, keyed by artifact, path and base state
- [ ] 5.2 Written once when the authorisation is read, not reconstructed from comments each cycle
- [ ] 5.3 An entry whose base state no longer matches authorises nothing. It is kept, because the
      handoff in 2.3 needs it to say that an earlier answer has expired

## 6. Tests

- [ ] 6.1 A refusal, an authorisation, and a later run that publishes
- [ ] 6.2 The authorisation expires when the base touches the path again
- [ ] 6.3 Two reverted paths, one authorised: nothing published, the handoff names the other
- [ ] 6.4 An authorisation from an account without write access: refused
- [ ] 6.5 Text in the authorisation's shape on an item with no computed refusal: no effect
- [ ] 6.6 The authorisation never reaches the published tree
- [ ] 6.7 Each of 6.1–6.6 observed red before its fix, and mutation-checked
- [ ] 6.8 **The adversarial one**: an authorisation naming a path the resolution does not revert,
      and one naming a different artifact, neither of which authorises anything

## 7. Documentation

- [ ] 7.1 `docs/architecture.md`'s declaration section says the answer can also arrive from a
      person, and that it is matched rather than read
- [ ] 7.2 `guard-silent-reverts`' `design.md` §Open points here, so the question it left open says
      where it went rather than trailing off

## 8. Boundaries

- [ ] 8.1 Confirm this does not weaken the worker's declaration: its file is still read, from the
      run's outbox, and still not durable
