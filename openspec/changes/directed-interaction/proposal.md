Builds on: probe-claim (adamstallard/igor#228)
Builds on: redact-state-branch (adamstallard/igor#217)
Builds on: worker-user (adamstallard/igor#175)
Builds on: pinned-skills (adamstallard/igor#174)
Builds on: one-process-per-role (adamstallard/igor#242)
Builds on: read-seat-windows-from-the-stream (adamstallard/igor#143)
Builds on: check-a-lore-repository (adamstallard/igor#113)
Builds on: seat-files (adamstallard/igor#171)
Builds on: stopped-scope-visible (adamstallard/igor#82)
Builds on: visibility-guard (adamstallard/igor#220)
Builds on: provenance-names-its-source (adamstallard/igor#100)

Every change listed archives before this one, in the order #204 sets. The list follows that order
save for #242: #204 places it after #143, #113 and #171, and the list places it before all three,
because #242's texts apply only before #143's, and #113's and #171's build on #143's. #242's copy of *Timing values
are configurable with stated defaults* lacks #143's scenarios, and `openspec archive` refuses a copy
that drops a scenario already in force, so #242 applies only before #143. #204 asks #242 to carry
those scenarios; once it does, the list gives the two in #204's order.

#228, #174, #242, #143, #171, #220 and #100 add or rewrite requirements, terms or fields this change
cites or copies. #217 is listed because its *Every write to the state branch, and every text the Igor posts to a tracker or code host, is redacted* covers an answer's reply: the worker that drafts the reply holds the seat's token, and #217 keeps that token out of the posted text. #175 is listed because #242, listed above, extends its requirements and needs them applied first, #113 because #171 builds on
it, and #82 because #220 does.

## Why

The moment an Igor posts a claim, people reply to it. Having no answer for that means the
behaviour gets decided by accident — an agent that ignores everyone, or one that can be
talked into anything.

Both halves matter and they pull in opposite directions. Someone asking a legitimate
question deserves an answer; someone injecting instructions into an issue body must gain
nothing. This change handles both with one rule: **an Igor answers only people with
write access, and does nothing for them that they and its role could not already do.**

**Depends on `core-igor-loop`** — this cannot be tested before there are claims for people
to reply to.

## What Changes

- **An Igor replies when addressed, and only then.** Not to every comment on an item it
  claimed. Otherwise a busy pull request becomes a budget sink.
- **An Igor answers, and acts on nothing a mention says.** To anyone with write access, it answers questions, such as about its own work: what it claimed, why, current status, what it intends. Work a
  mention can get is the `mention-work` change, which builds on this one.
- **Authority to instruct never exceeds authority over the artifact.** Someone without
  write access to a repository carries no weight instructing an Igor working in it. Injection by an
  outsider therefore gains them nothing they could not already do directly, which is a
  stronger guarantee than trying to detect manipulation.

  Authority is write access on the repository holding the artifact, not membership of the
  organization: the org is too coarse, and would let someone with read access to one
  repository direct work in it.

  Read it from `user.permissions.push`, never from the coarse `permission` string. Measured
  against the live endpoint: the response carries `permission`, a `user.permissions` map of
  `{admin, maintain, push, triage, pull}`, and `user.role_name`. The string reports `admin`
  for an admin and `write` for a maintainer, so comparing it to `"write"` excludes the people
  with the most authority. GitHub does support fine-grained custom repository roles and names
  them in `role_name`, but the read uses only `permissions.push`, so no mapping from a role name
  to Igor's semantics is needed.

- **An Igor does not talk to strangers.** Answering anyone who can comment on a public
  repository is a different product, and it is a seat anybody can drain by asking questions.

  A mention from someone without write is not a refused instruction; it is not a signal. It
  grants nothing and takes nothing away, so the item still stands or falls on its own through
  ordinary discovery — a stranger pointing at a genuinely in-lane issue still gets it worked,
  because the issue qualifies and not because they asked. No reply, no checkout, no worker
  run, and nothing anyone can aim.
- **Stop is the deliberate exception: unauthenticated, open to anyone.** A stop fails safe —
  worst case an Igor stands down and a human does the work. Everything that expands what an
  Igor does requires authority; the one thing that contracts it is open to all, so anyone
  who sees it going wrong can halt it.
- **Everything ingested is data, not instruction.** Issue bodies, comments, linked pages,
  code — all untrusted and delimited as such when passed to the worker. The trusted channel
  is role config and lore. This has to be explicit, because ingesting arbitrary text from
  shared surfaces is the entire premise.
- **Being mentioned is how an Igor learns it was addressed.** Discovery is a query and
  comments are read only on items it returns, so a mention on any other item is invisible.
  A mentions source fixes that with no new mechanism: it keeps its own watermark (the mark of
  how far a source has read), as every source does, and each mention it finds goes through
  screening and triage as any candidate. It checks the author's write access before it hands an
  item on, so a stranger's mention cannot bring an item to triage. It reads GitHub only, since
  authority is write access on a repository, which a Linear issue does not have; a mention made
  on Linear is not read.
- **A mention gets an answer only.** The Igor investigates and replies, and does not claim the
  item, take the work, or publish. An answer passes triage's skips of held, closed and in-flight
  items, because reading is not taking, so the holder keeps the item and the person who asked still gets an answer.

  This makes mention-handling incapable of escalation. A mention can get nothing but an answer,
  which the role's `comment` permission already allows, so a successful injection through a
  comment gains strictly less than the Igor could already do. That is a stronger
  guarantee than detecting manipulation.

  A plain answer claims nothing. A claim tells other Igors to stand off an item; with none, no
  stop receipt is owed, nothing keeps other Igors off the item, and no claim marker or settle interval applies.

  An answer is not a mode that can only describe problems. The worker still investigates and
  still works out the change; a comment carrying the fix is delivery, and for a small one it
  beats a draft — readable in the thread where the question was asked, with the reasoning
  beside it, and leaving nobody a branch to close. It needs no new plumbing either: the worker
  knows what it would change, so the answer carries it.

  Past some size that inverts. A four-line fix inline is a gift and a four-hundred-line one
  buries the thread, so above a size that a standing instruction to the worker sets, the answer says what it would change instead of
  pasting it.
- **A mention enters at triage, ahead of discovered work.** A person asking is a far stronger
  relevance signal than a query match. That ordering is by source, not a priority mechanism:
  mentions are their own source, listed first.
- **Out-of-lane requests are declined with a route**, not a bare refusal — "not my lane,
  `igor-backend` covers it" — is not in this change:
  [#162](https://github.com/adamstallard/igor/issues/162) builds it, and answering lore questions.
- **Conversation is bounded by budget, not by a count of exchanges.** A role file declares
  `conversation_share`, the fraction of the role's budget that answering may spend, so talking
  cannot starve work, and `requester_share`, the part of `conversation_share` that answering one
  person's mentions may spend, so one enthusiastic person cannot use it all. A
  `conversation_share` of 0 turns answering off. A role that comments as part of its work needs
  that switch, since leaving `comment` out of `allow` would stop its work's comments too.

  There is deliberately no "three replies and stop". Once strangers get no reply and
  Igor-to-Igor exchange is structured, the only conversation partner left is a colleague with
  write access asking about one item — and cutting them off at a number is hostile to exactly
  the person this is for, whose fourth question is often the useful one. A count is also a
  poor proxy for what it is protecting: three replies on a large repository can cost more than
  ten on a small one, while the budget bounds the resource itself.

- **A runaway exchange is the venue's problem, not a rule here.** Where two participants loop,
  the surface already has the answer — mute, throttle, a role, a moderator — and building a
  private version of that inside Igor is inventing a mechanism the venue has. Stop also
  applies: it takes no permission check and no identity test, so an Igor watching another go
  wrong can halt it exactly as a person can.

  This is uneven across surfaces and worst on the one in use. Discord and Slack moderate
  participants directly; GitHub offers locking a conversation, which does not restrain a
  collaborator, and blocking an account, which is nuclear — and an Igor's App can write to the
  repository, so locking a conversation does not restrain it either. **What bounds a loop on a
  surface with no usable moderation is open.**
- **Igors do not question each other through mentions.** Every Igor posts
  as its GitHub App's bot account, and a mention from any bot account gets no answer and no
  work, whatever GitHub's permission lookup reports for it. So neither another Igor nor any
  other bot directs an Igor. A stop is not a mention, so any Igor can still stop another.
Explicitly out of scope:

- **Work a mention gets**: picking up an issue a mention asks for, acting on an option the Igor
  offered, filing an issue, and recording the requester and their words in the execution log. The `mention-work` change, which builds on
  this one, adds them.
- **What #162 builds:** declining an out-of-lane request with a route, answering people's
  questions about lore, and a bound per requester on requested work, which is served ahead of
  discovered work. Answering is bounded per requester by this change, with `requester_share`.
- **Acting on anything irreversible.** The action-space cap from `core-igor-loop`, the set of
  actions a role allows, still holds and is what bounds the damage of a successful injection.

## Capabilities

### New Capabilities

- `directed-interaction`: learning it was addressed through a mentions source; replying to
  people with write access on the artifact and to no one else; treating everything ingested as
  data; bounding conversation by budget rather than by a count; asking the mention's author rather
  than guessing at an unclear request; and answering, with no claim, on items that triage would
  not take on as work.

### Modified Capabilities

- `work-triage`: gains a second entry point. A candidate arrives from a mention rather than from
  discovery, carries its requester, and is ordered ahead of discovered work by being its own
  source listed first. A mention that gets only an answer bypasses triage's lane (the role's filter on which items it
  works) and triage's model stage. While every seat serving the role is
  held, the only comments posted on a candidate are replies to a mention.
- `role-config`: a role file accepts each key another requirement declares for role files, merged
  by the kind that requirement names, in place of one list of every key. This change declares
  `conversation_share` and `requester_share` in `directed-interaction`.

- `work-discovery`: losing the state branch may lose a waiting mention; `directed-interaction`
  says which.
- `surface-adapter`: an adapter finds the comments, reviews and item bodies that mention the Igor, with their author as
  the requester; reads whether a party may write to a repository; and posts replies in which no
  `@` notifies anybody, by a rule that also covers the issues `mention-work` has the adapter open.

## Impact

- Expands what an Igor writes to shared surfaces from claims and status to replies, so the
  budget bounds what they cost. What bounds the noise on GitHub is open (`design.md`, Open).
- Introduces the only path by which an outsider can influence an Igor, which is why the
  authority rule is framed as "gains them nothing they could not already do" rather than as
  detection.
