Builds on: probe-claim (adamstallard/igor#228)
Builds on: worker-user (adamstallard/igor#175)
Builds on: pinned-skills (adamstallard/igor#174)
Builds on: one-process-per-role (adamstallard/igor#242)
Builds on: read-seat-windows-from-the-stream (adamstallard/igor#143)
Builds on: check-a-lore-repository (adamstallard/igor#113)
Builds on: seat-files (adamstallard/igor#171)
Builds on: stopped-scope-visible (adamstallard/igor#82)
Builds on: visibility-guard (adamstallard/igor#220)
Builds on: provenance-names-its-source (adamstallard/igor#100)
Builds on: directed-interaction (adamstallard/igor#140)

Every change the lines above name before `directed-interaction` is ahead of this one in the order the open changes archive in.
Each is listed because `directed-interaction` builds on it; this change itself cites only three of them: `one-process-per-role`
(#242)'s serving record and its rule for adopting or giving back a claim at a takeover,
`seat-files` (#171)'s rule that triage's model call is made only where a seat can pay for it, and
`visibility-guard` (#220). `directed-interaction` (#140) archives right before this change.
`directed-interaction` has an Igor answer a mention, and act on nothing the mention asks; this change lets a mention get work.
Every requirement here names `directed-interaction`'s rules where it adds to them.

## Why

An Igor that can only answer leaves a person who asks it to fix an issue, or who picks one of
the options it offered on its own pull request, with an answer and no work. Work suggested on a
pull request lives only in a comment thread, where no discovery query finds it and no role can claim it.

## What Changes

- **A mention never widens what the role may do.** A mention from someone with
  write access gets work done only on an open pull request the Igor authored, or on an open issue
  that nobody else holds or is assigned to and that has no work in flight. Anywhere else it gets
  `directed-interaction`'s answer. A mention can get only work the role's `allow` already permits, on an item
  triage would work anyway, so a successful injection through a comment gains the attacker
  no more than the Igor could already do.

  Work a mention gets, by picking up an issue or acting on an option the person chose, first
  claims the item the work is for, in the way a pickup does: the issue itself, or, on the
  Igor's pull request, the issue that pull request is for.

  Where the person who *holds* the item mentions the Igor, that could be an invitation to open
  a draft pull request on their item, which a mention may not get. This change does not let such a mention get one:
  an answer carrying a small change already covers most such requests.
- **A mention that may get work enters triage as an ordinary candidate.** Same path, same
  guardrails, held and closed skips included. It differs in three ways: its provenance; a
  proceed also names the work, a pickup, acting on an option, or filing an issue; and it passes
  the in-flight skip on the Igor's own pull request, since that pull request is the in-flight
  work for the mention's item.
- **A role that claims elsewhere than GitHub gets only answers.** Work a mention gets is claimed
  first, and a role that claims on Linear would claim there, and file an issue there, through a
  Linear adapter the code on the repository's main branch does not have. Such a role's mentions get `directed-interaction`'s answer and no work, until the rules for
  such a role, which issue #251 holds, are built. A role that may not comment gets nothing for a
  mention: no answer, as `directed-interaction` says, and no work, since it could not reply.
- **A mention's pickup is not answering.** A pickup of an open issue that a mention starts
  spends as any pickup does, not from `conversation_share`, and runs even with answering off.
  Acting on a chosen option is answering, spent from `conversation_share`: it is a reply to a
  question the Igor asked on its own pull request, not the pickup of an open issue. Filing an issue starts no worker and, after triage, spends nothing.
- **A requested item records who asked and what they said.** The decision log already carries
  the item, the stage, the outcome and triage's reason, and the execution record adds the seat,
  the cost, what changed and what was refused. For a discovered item that is complete, because
  the provenance is the query. For a requested one it is not: the person and their words are
  missing, and the record reads only "triage said proceed".

  So the record gains a field for the requester and their words, and no second mechanism. Read
  after the fact, that field shows that a person asked for the work, which work injected
  through an item's text carries no such record of, and "who told
  it to" is the first question anybody asks about an Igor that did something odd.
- **A person with write access can have an Igor file an issue.** Asked to track something on a pull
  request it authored, or on an issue nobody holds, an Igor opens an issue
  carrying what was asked, where, and by whom, and does not work it. It takes no claim and starts no worker,
  records that it is about to file before it files, so a crash files no second issue, checks its
  own records of an issue filed for the request, and the adapter that opens the issue neutralizes each `@` that could mention someone, so the
  issue notifies nobody.  Opening an issue is a new role
  action and must be granted like any other, so a mention still cannot widen a role. A mention on an Igor's pull request files its issue in the repository of the issue that pull
  request is for, which may be another repository. When the mention's repository is more private than
  the one the issue lands in, the issue says only that a mention asked for it: no words, no link
  and no name of the repository or of who asked. Roles that claim on another tracker, such as Linear, are left to #251,
  which holds their rules for whoever adds a Linear adapter to carry into the change that adds it. Filing for a
  mention is separate from the chat path: `work-claiming` already has an Igor file an issue on the claiming
  tracker for a request made in a chat channel, such as Discord.
- **An answer to a question the Igor asked may be acted on.** An Igor that posts a decision with
  numbered options — bug-hunter's open decisions on a pull request it published, per
  [#139](https://github.com/adamstallard/igor/issues/139) — takes the answer from a comment that
  mentions it. Matched against what it recorded when it asked, never read back out of the
  description, so a reply can choose among options the Igor already proposed but cannot add one.
  Mentioning a different Igor gets that Igor's answer only, since it did not author the
  artifact; for that Igor's role to do the work, the person opens an issue for the role, or has an
  Igor file one.
- **Ambiguity is asked about rather than guessed at, and nothing counts the questions.** A
  question costs a comment; acting on a bad guess costs a wrong pull request and somebody's
  time reading it. The bias belongs on the side of asking, and budget bounds it as it bounds
  everything else.

  Asking about ambiguity is the existing hand-back phrased as a question rather than a new path: an item the
  worker cannot act on already produces a message carrying its own account of why. The
  deferral record already supplies the waiting: a handed-back item stays quiet until something
  `work-triage` names lifts the hold, such as a reply or an edit.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `directed-interaction`: asking rather than guessing, moved from #140; a mention narrowing the action space to work it may get; a role that
  claims on Linear, or may not comment, getting no work; a mention's pickup of an open issue, which is not
  answering; filing an issue; acting on an option the Igor offered; and recording who asked.
- `work-triage`: a mention that may get work is triaged as a discovered candidate, keeping the
  held and closed skips, and a proceed names the work it gets.
- `work-claiming`: an issue filed for a mention needs no claim.
- `role-config`: `allow` gains `issue`.
- `surface-adapter`: an adapter opens an issue.
- `work-discovery`: a lost state branch may cost a second filed issue.
- `stuck-conditions`: a filing run's row carries a cure key only for its own GitHub call.

## Impact

- Lets a person with write access direct an Igor's work by mentioning it, within what the role
  allows, so the authority rule of `directed-interaction` now bounds work as well as answers.
