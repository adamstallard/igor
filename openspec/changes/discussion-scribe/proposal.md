**In short:** a scribe is an Igor whose role is to watch a discussion and keep the team's
record of what it decided. People brainstorm and decide together in a shared channel or
document. The scribe takes notes, writes each decision into the repository, and files the work
a decision calls for once a person with authority confirms it. Tracked in #201.

This pull request's phase one is the specification, reviewed before any code is written. Phase two
is the implementation, on the same branch. Decisions 1 to 9, 24 and 25 are settled. Decisions 10 to
23 and 26 to 34 are choices made to carry those out, and are for the reviewer to confirm. The
questions under *Still open* need answers before phase two builds anything.

## Decisions

1. **Agents serve a shared process of deciding, not each person privately.** People decide
   together in a shared discussion, and agents take part there as note-takers and dispatchers.
   People keep personal agents for private thinking, and post what those agents produce to the
   discussion as proposals. The scribe folds those proposals into the record, so every
   personal agent's work reaches one shared record through the scribe.
   *Rejected:* "my agent talks to your agent", where each person's agent negotiates with the
   others' in a chat or tracker tool. Each agent carries one person's partial view, so context
   fragments. Decisions are buried in agent-to-agent traffic nobody reads. Reasoning is
   repeated, responsibility blurs, and agents instruct each other with nobody reviewing it.
   *Also rejected:* deciding in private notes, which leaves the team nothing to read.
2. **The scribe watches a discussion within a budget.** It summarises at intervals or when
   asked, never in response to each message: the open `directed-interaction` change warns that
   an Igor replying to every message in a busy thread drains its budget.
3. **The record lives in the repository, never only in chat replies.** A summary the scribe
   posts in the discussion links the record it updated.
   *Rejected:* summaries in chat alone. They scroll away, and a later reader cannot tell which
   one is current.
4. **A discussion's record is an index plus one MADR per decision, and a decision that changes
   required behaviour is also dispatched as an OpenSpec change.**
   - The **index** is one living file per discussion, also pinned in the discussion. It lists
     what was decided, each item linking its MADR; the open questions, each with an owner; and
     what was dispatched.
   - A **MADR** (Markdown Architectural Decision Record), such as `docs/decisions/NNNN-title.md`,
     records one decision. Its status is `proposed` when drafted, `accepted` once a person with
     authority approves it, or superseded once a decision that reverses it is
     accepted (decision 21). It holds the
     context, the options considered including any rejected alternative, the outcome, the
     consequences, and links to the discussion and to what was dispatched.
   - An **OpenSpec change** dispatched from a decision links the MADR in the entries it
     adds to `openspec/specs/<capability>/decisions.md`, instead of repeating it.

   *Rejected:* OpenSpec changes alone, which record only decisions that change required
   behaviour and lose the rest. *Also rejected:* MADRs alone, which nothing validates and no
   implementer builds from. `design.md` gives the reasoning for each layer.
5. **Records live in the repository the decision concerns.** A decision that spans repositories
   goes in the team's lore repository. A record that may not go where these rules put it goes in
   the discussion's home repository, the one that holds its index (decision 11). Decision 13 says
   which records those are. `docs/architecture.md` §6.7 makes that repository the home of
   everything specific to the team, so the scribe has one place to look for such decisions, and so
   does the inquisitor (#211): an Igor that asks the team the questions the team must decide, and
   searches the scribe's record before asking. A team that works in private repositories keeps its
   lore repository private. Igor refuses to start with a public lore repository when a role's
   repository is private (#212).
6. **The scribe dispatches only with approval.** It suggests issues and OpenSpec changes, and
   files one only after a person with authority confirms it. Authority follows
   `directed-interaction`: an instruction counts only from a person with write access to the
   repository it would change, here the repository the issue or change concerns (decision 16).
7. **The scribe answers from the written record**, such as "we decided X in #123, because Y",
   citing the records and lore, the store of lessons every Igor reads.
8. **The scribe stays neutral.** It represents the team, records each argument with who made
   it, and never argues a position.
9. **Decisions feed lore.** An accepted decision and its reasons become a lore candidate, which
   reaches the store only through `lore-review`: a person reviews and merges it, as with every
   other candidate.

**Following from those, for the reviewer to confirm:**

10. **A summary is the scribe's own work, not a reply.** Two `directed-interaction` rules govern
    the scribe's answers and not the summaries its role posts on a schedule: *A mention the role
    would not handle is ignored* and *A mention narrows what an Igor may do*. *Rejected:* summaries
    only when asked, which would drop the intervals of decision 2.
11. **Each discussion has a home repository, configured on the role, which holds its index and
    decides who has authority in the discussion.** A person on Discord, Slack or Linear has
    authority only through a configured mapping to a code-host account, as #160 decided for
    Discord.
12. **The scribe does not claim an issue it files.** The issue reaches the role that works it
    through discovery, as an issue filed on request does under pull request #257. This differs
    from `work-claiming`'s Discord scenario, where the Igor asked for the work claims the issue
    it opens: the scribe files work for others.
13. **A discussion is private unless its role declares it public, and its home repository must
    match.** A private discussion with a public home repository, or a public one with a private
    home repository, whose index its readers could not open, is refused. So is a private one whose
    lore repository is more visible than its home repository, because the lore repository receives
    the transcripts of the scribe's runs. An internal lore repository counts as more visible than a
    private home, since a whole enterprise can read it. Every filed issue holds only links and the
    text shown in the question the person confirmed. So does an OpenSpec change filed outside the
    home repository, since even another private repository may have different readers. A public
    discussion is answered only from public records, and a private discussion learns only that a
    record in another private repository exists. It gets no link, because a link holds the record's
    title. *Rejected:* relying on `lore-review`'s guard, which checks only repositories cited, so a
    private chat reaches a public repository through a MADR before any lore is proposed.

    The scribe writes a MADR in the home repository, except in two cases:
    - A public discussion's MADR goes in the public repository it concerns. One that concerns a
      private repository stays home, because the scribe could not quote a record in a private
      repository back to a public discussion.
    - A private discussion's MADR goes in the lore repository when the decision spans repositories,
      because that repository already receives the transcripts. One that concerns another private
      repository stays home, because an Igor cannot tell whether two private repositories have the
      same readers. So a team whose repositories are all private finds its decisions in home
      repositories and the lore repository, not beside the code they concern. *Rejected:* writing it
      beside that code, which could show the discussion to people outside it.
14. **A lore candidate's author is the first person who approved the MADR, in one provenance
    item citing it.** `lore-review` routes a candidate to its author, and an approver can
    confirm what was meant. One item means one decision counts as support once, however many
    approved it. *Rejected:* everyone who argued, which would ask people to vouch for an
    outcome they may have argued against. *Also rejected:* one item per approver, which would
    count one decision as support several times. The scribe proposes only where its role grants
    the action that proposes lore.
15. **A request for a summary moves the next scheduled summary earlier, and changes nothing
    else.** The summary is the role's own scheduled work, so a mention asking for it widens
    nothing, as `directed-interaction` requires of a mention. Until the moved summary's original
    time, another request gets a link to the latest one. *Rejected:* answering a request
    with a summary that does not update the index, which would link an index that is out of
    date, against decision 3.
16. **Confirming filed work takes authority over each repository the work concerns, and over the
    repository it is filed in.** Where it concerns no repository, the discussion's home repository
    stands for it. A scribe files no work when its role's claiming tracker, the tracker the role is
    configured to take claims on, is Linear. Under `directed-interaction`, an
    Igor acts on a person's request for work only when its role's claiming tracker is GitHub, and
    this change makes no exception for the scribe.
17. **The scribe works on no tracker item, so `work-claiming`'s claim-before-work rule does not
    govern its records or what it files.** That rule governs pickups of tracker items, and the
    scribe picks up none. *Rejected:* a `work-claiming` delta exempting the scribe, which would
    carve one role out of a rule `work-claiming` declares not configurable.
18. **Anyone in the discussion can stop the scribe there,** with no authority, as anyone can stop
    an Igor on an item under `work-claiming`. A stop cannot be posted on the claiming tracker,
    because the scribe holds no claim there. The message must mention the scribe or reply to it,
    and replying "stop" to anything the scribe posted is enough. *Rejected:* `work-claiming`'s rule
    that a message opening with "stop" stops every Igor when it names none, since "Stop using Redis
    for this" is ordinary talk in a discussion.
19. **Only a person with authority can lift that stop early, with a go-ahead that mentions the
    scribe or replies to it.** Otherwise the scribe resumes after the role's cooldown. In a
    channel, anyone could undo a stranger's stop the moment it was posted, and `work-claiming`
    itself holds that lifting a stop by mistake costs more than leaving one in place. *Rejected:* a
    go-ahead from anyone, as `work-claiming` allows on a tracker item, where only people who can
    comment on the item can post one.
20. **A post marked as a personal agent's output never approves a MADR or confirms a
    dispatch.** *Rejected:* letting it approve, which would put one person's agent in the
    place of the person (`design.md`).
21. **A reversal leaves the earlier MADR `accepted` until the reversal is accepted.** A reader who
    lands on the old decision is never sent to a reversal nobody approved. Once it is accepted, the
    earlier MADR links it, unless the earlier one is in a more visible repository. Then the earlier
    MADR becomes `superseded` with no link. *Rejected:* a link there, which would tell the public
    that a private decision exists. *Also rejected:* leaving it `accepted`, which would mislead its
    readers.
22. **A summary names the messages it could not read,** and where the scribe cannot tell
    whether content was withheld, says that some may be missing. It never claims every message
    was read.
23. **Approving a MADR takes authority over the repository holding it,** not over the
    discussion's home repository, because the MADR is a file in that repository.
24. **On Discord, a person approves by a reply that names the approving option.** The scribe asks
    for an approval with a numbered question whose options are lettered. It records the question and
    its options, and matches a reply such as `2b` against that record. Such a choice is not a
    mention, so a role that answers nobody, or has spent its share for answers, still acts on
    approvals. Each option is carried out once, matched to the choice and not to the message, so one
    reply can confirm two issues. The scribe delays a choice only while it is stopped, or until a
    failed read of the author's access succeeds. *Rejected:* handling a choice as a
    `directed-interaction` mention with exceptions, since each mention rule not excepted could lose
    something a person approved.
25. **Summaries draw on the role's `budget_share`,** the ceiling on what the role may spend of
    its seats. Answers to people stay under `conversation_share`, a fraction of what
    `budget_share` allows.
26. **Discord is the first surface.** The scribe reads a surface through its adapter, and
    `docs/architecture.md` §5.1 puts the Discord adapter (#160) next after GitHub's. *Not chosen:*
    Slack, which has no adapter issue, and Linear, whose adapter (#161) comes third.
27. **A marker in a post's text marks it as a personal agent's output.** The account the post comes
    from marks nothing, since an agent may post under its person's own account.
28. **The index lives on a branch of its own in the discussion's home repository, and the scribe
    pushes to it directly.** *Rejected:* a pull request for each change to the index, since the
    index a summary links would be out of date until a person merged it. *Also rejected:* a commit
    to the default branch, which holds the team's reviewed code. Where the home repository is the
    team's lore repository, its branch protection would refuse the commit as well.
29. **`summary_hours` in the role file sets how often the scribe summarises,** 24 unless it is
    set. An interval in which nobody posts gets no summary.
30. **A reversal held in another repository than the decision it reverses takes authority over
    both,** because accepting it changes the status of a file in each.
31. **A MADR reaches its repository by pull request, and the approval in the discussion is what
    makes it `accepted`.** Merging the pull request only delivers the file, so a decision is
    approved once. *Rejected:* a direct commit to the default
    branch, which holds the team's reviewed code.
32. **`allow` gets one action for each kind of write that only a scribe makes, and for proposing
    lore:** `record`, `post`, `pin` and `propose-lore`. Filing an issue takes `issue`, and opening
    an OpenSpec change takes `draft-pr` or `pr`. In a discussion, `post` stands for `comment`.
    Separate actions let a team allow a scribe to post without letting it write to repositories.
    Pushing the index falls under `record`, because an index is a record. `propose-lore` is the
    action `lore-from-corrections` adds for corrections, used here for accepted decisions too.
33. **The scribe leaves out anything that looks like a credential, and says that it did.** A record
    stays in git history, so a password copied into one cannot be taken back. Pull request #217
    redacts only secrets the Igor itself holds and known token shapes. *Rejected:* relying on that
    alone. It remains the only protection for the transcripts of the scribe's runs, which hold the
    messages the scribe read.
34. **A question longer than one Discord message is posted in parts, and no option counts until
    every part is posted.** So a person confirms only text they could read in full. *Rejected:* an
    attached file, which a person can confirm without opening. *Also rejected:* filing nothing,
    which would leave out most OpenSpec changes, since Discord caps a message at 2,000 characters.

**Still open:**

- **Whether a discussion is a new surface role.** `surface-adapter` defines two surface roles,
  tracker and code host. `work-claiming` and `docs/architecture.md` also describe Discord as a
  surface that directs work but holds no claim, which neither of those roles covers. A
  discussion may be that directing role, made explicit, or a separate one. This change leaves
  `surface-adapter` unchanged until that is decided. The answer covers more than the scribe:
  the inquisitor (#211), an Igor that asks the team the questions it must decide, and searches
  the scribe's record before asking, works in the same discussions.
- **Who builds an OpenSpec change the scribe files.** Under pull request #150 a run
  implements a change only through the issue that tracks it, and a change the scribe files has no
  issue. Either the filed change gets
  an issue, or this change says who builds it.
- **How a person's approval is recognised on Slack and on Linear.** Decision 24 covers Discord
  only.
- **Whether the scribe's role may have a seat paid by API credits.** Such a seat would hold an API
  key whose calls are paid from a Claude Max plan's monthly API credits, and the Claude Console's
  spend limit would cap that key's spending. If it were the role's only seat, a busy channel could
  not use up the subscription seat the team's coding work draws on, and the scribe's calls would
  stop from when the credits ran out until the next month.
- **What keeps two MADRs from sharing a number, and a summary from being posted twice.** Pull
  request #242 keeps a role to one `igor serve` process at a time. That leaves four cases: a crash
  between posting a summary and recording it, two MADRs on open pull requests, two scribe roles
  writing MADRs in one repository, and a person adding a MADR by hand. Once a way to prevent all
  four is chosen, a TLA+ model beside this spec checks it.
- **How a role names the discussion it watches.** In `role-config`, a `sources` entry names a
  tracker and carries its query; a channel or a document is neither.
- **What the surfaces can do.** One part is documented: on Discord, a bot without the Message
  Content intent gets empty `content` in messages that neither mention it nor were sent to it
  directly, over HTTP as well as the gateway ([Discord's
  documentation](https://docs.discord.com/developers/events/gateway)). So a scribe's bot needs that
  intent. 
  Still to measure: whether the bot can tell a withheld message from an empty one, and whether
  Linear lets a document be read from the last position handled, or anything be pinned.

## Why

In most teams using agents, collaboration runs as "my agent talks to your agent". Igor already
moves *acting* into the open: Igors take work from the team's tracker and put claims, handoffs and
pull requests where everyone can see them. *Deciding* was still done privately: before this change,
both `README.md` and `docs/architecture.md` §0 told each person to brainstorm and decide with their
own AI. A scribe gives a shared discussion what a private agent gave one person: notes, a memory of
what was decided, and someone to file the follow-up work.

## What Changes

- A new capability, `discussion-scribe`: what the scribe watches, when it summarises, the
  record it keeps and where, how it dispatches, how it answers, and how it feeds lore.
- `role-config` gains four `allow` actions: `record`, `post`, `pin` and `propose-lore`. Whether
  `surface-adapter` gains a discussion role is open.
- `README.md` and `docs/architecture.md` §0 no longer tell each person to decide with their own
  AI. Each says deciding happens in a shared discussion, and that the scribe keeps its record.

## Capabilities

### New Capabilities

- `discussion-scribe`: watching a discussion within a budget; a record per discussion, held in
  repositories as an index and one MADR per decision; keeping a private discussion's records out of
  repositories that people outside it may read; filing issues and OpenSpec changes only on
  confirmation; answering from the record; neutrality; and lore candidates from accepted decisions.

### Modified Capabilities

- `role-config`: the closed `allow` set also holds the four actions a scribe writes with.

## Dependencies

- **`directed-interaction`** (pull request #140) supplies the authority rule, the mentions source
  through which a person asks the scribe something on GitHub, and `conversation_share`. That
  source works as `surface-adapter`'s *A mention is found by reading the repositories, not by
  search* says.
- **`mention-work`** (pull request #257) supplies two things: the `issue` action, and the filing
  intent an Igor records so that a crash files nothing twice.
- **`lore-from-corrections`** (open change) adds `propose-lore`, the role action that lets an
  Igor submit a lore candidate for review. There it covers corrections, and this change uses it for
  accepted decisions.
- **#160** builds the Discord adapter and defines the mapping from a
  Discord account to a code-host login that this change extends to each surface.
- **Pull request #153** (`signed-publishing`) requires every post a model writes, for a role
  that lists the prose skill, to carry a valid prose footer, and sets rules for every commit
  Igor pushes. Once it lands, the scribe's summaries, filed issues and record commits must meet
  them.

## Impact

- The scribe writes records into the team's repositories. Other Igors write code, specs or
  lore, so a decision record is a new kind of artifact for a person to review.
- A team gains a decision log in each repository the scribe records for. A reader learns why
  something was decided by reading a file, not by searching chat.
