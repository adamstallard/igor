## 0. Measure, and answer the open questions, before phase two

- [x] 0.1 Choose the first surface: Discord (decision 26)
- [ ] 0.2 Decide whether a discussion is the role Discord already plays as a surface that
      directs work, or a third surface role beside `surface-adapter`'s tracker and code host.
      If a third, amend `surface-adapter`. Decide it for
      the inquisitor (#211) too, which works in the same discussions
- [x] 0.3 Decide how a MADR reaches its repository, and what makes it `accepted`: it arrives by
      pull request, and the approval in the discussion makes it `accepted` (decision 31)
- [ ] 0.4 Decide how a person's approval is recognised on Slack and on Linear, before the scribe
      watches either. On Discord it is a reply naming an option the scribe recorded (3.3a)
- [x] 0.5 Decide how often the scribe summarises: `summary_hours` (decision 29)
- [ ] 0.6 Write the marker that a personal agent's post carries in its text, and put it in
      this task word for word, in a fenced block, saying whether it may be reworded
- [x] 0.7 Decide whose posts go into the record: everyone's, each argument under the person who
      made it (decision 8)
- [x] 0.8 Decide through what action the scribe proposes a lore candidate: `propose-lore`
      (decision 32)
- [x] 0.9 Name the repository for decisions that span repositories: the team's lore
      repository, per `docs/architecture.md` §6.7 (decision 5)
- [x] 0.9a Name the `allow` actions a scribe writes with: `record`, `post`, `pin` and
      `propose-lore` (decision 32)
- [ ] 0.9b Decide what keeps two MADRs in one repository from sharing a number, and what the scribe
      does after a crash that would post one scheduled summary twice or leave a post in parts half
      posted, and check it with a TLA+ model beside this spec. Two processes of one role need no
      rule here, since pull request #242 lets only one serve
- [ ] 0.10 Decide how a role names the discussion it watches, its home repository, whether it is
      public, and how each merges with a base's value. The mapping of a Discord account to a GitHub
      login is decided in #160, a config entry keyed by the Discord user id, so decide only how it
      merges. A `sources` entry cannot name the discussion, because it names a tracker
- [ ] 0.11 Measure two things on Discord. First, with a bot that has the Message Content intent:
      whether messages that do not mention the bot arrive with their content. If they do not, stop:
      the scribe cannot summarise on Discord. Second, with a bot that lacks the intent: whether it
      can tell a message whose content was withheld from an empty one
- [ ] 0.12 If Linear comes first, measure whether a document can be read incrementally, from
      the last position handled, and whether anything can be pinned
- [ ] 0.13 Decide who builds an OpenSpec change the scribe files, or give that change an issue
- [ ] 0.13a Decide whether the scribe's role may have a seat paid by API credits. The proposal's
      *Still open* describes it
- [ ] 0.14 Write each answer into the spec as a requirement, or, where no test can check the answer
      and evidence supports it, into `openspec/specs/discussion-scribe/decisions.md`

## 1. A discussion surface

- [ ] 1.1 Read a discussion's messages after the last one handled, post a summary, and pin a
      message, on the first surface
- [ ] 1.2 Map a surface account to a code-host login from configuration; no mapping, no
      authority
- [ ] 1.3 Tests: an unmapped person has no authority

## 2. Watching and summarising

- [ ] 2.1 Summarise every `summary_hours`, and bring the next summary forward when a person
      with authority asks
- [ ] 2.2 Post nothing about a message that does not address the scribe
- [ ] 2.3 Draw summaries on the role's `budget_share`, not on `conversation_share`, and stop
      summarising when the role's budget is spent
- [ ] 2.4 Name the messages whose content the surface withheld, and say content may be missing
      where that cannot be told
- [ ] 2.4a Stop on a message from anyone that mentions the scribe and says "stop", or that replies
      to it and opens with "stop", and resume after the cooldown
      or on a go-ahead that a person with authority addresses to it
- [ ] 2.5 Tests: a busy discussion gets one summary; a request without authority gets none; a
      spent budget summarises nothing

## 3. The record

- [ ] 3.1 Keep one index per discussion as a file on the branch `igor-discussions` of its home
      repository, push to that branch directly, pin a link to it
      where the surface allows, and link it from every summary
- [ ] 3.2 Write one MADR per decision as `proposed`, with context, options, the rejected
      alternative, outcome, consequences and links, in the repository
      that *A MADR stays home where another repository's readers may differ* gives: home, the
      repository the decision concerns, or the team's lore repository
- [ ] 3.3 Mark a MADR `accepted` only on approval by a person with authority over its
      repository, and record who approved. Ask again when the MADR has changed since the question
- [ ] 3.3a On Discord, ask for an approval or a confirmation by posting a numbered question with
      lettered options. Record the question and its options, and match a reply against that record.
      Post a question too long for one message in parts, and count no option until all are posted
- [ ] 3.4 Supersede an accepted MADR once its reversal is accepted, and point the old one at it, or
      mark it `superseded` with no link where its repository is more visible than the new one's
- [ ] 3.5 Refuse a discussion whose declaration disagrees with its home repository's visibility, or
      a private one whose lore repository is more visible than its home repository
- [ ] 3.6 Write discussion text so mentions do not notify and markup renders as text, in
      records, summaries, filed issues and pull request bodies
- [ ] 3.6a In a public discussion, answer and summarise only from public records and a public lore
      store; in a private one, say of another private repository's record only that
      it exists. File an issue anywhere, and
      an OpenSpec change outside the home repository, with only the confirmed text, a link to the
      message that confirmed it, and links to records that readers of the repository it
      is filed in can open
- [ ] 3.6aa Give a scribe's run only the lore its discussion may read
- [ ] 3.6b Leave out anything that looks like a password, key or access token, with "credential left
      out" in its place
- [ ] 3.6c Call `redact()` (`src/redact.ts`, pull request #217) on the whole text of each post
      before it is shortened, split or signed, and again in the function that posts to Discord, as
      the GitHub adapter's posting functions do, to catch a secret registered in between. Call it
      too on each file's contents before the scribe commits it, since `createBranchWithFiles` and
      `commitOnBranch` send contents as given, and on a title before a file or branch is named from
      it. Test each of these calls
- [ ] 3.6d Update `openspec/specs/task-execution/decisions.md`, which #217 adds. The entry "File
      contents, names, chat posts and the process log are left as written", and the constraint on
      chat posts, both rest on the Igor's only chat post being `Tracked in <issue link>`. Say that
      the scribe's posts are redacted under this change, and link the code that does it
- [ ] 3.7 Accept `record`, `post`, `pin` and `propose-lore` in `allow`, and write records, post and
      pin only where the role lists the action for it
- [ ] 3.7a Open a pull request for each MADR in the repository that holds it, change the MADR on
      that pull request while it is open, open a new one for a change once it has merged or been
      closed, and merge none
- [ ] 3.8 Recognise the marking chosen in 0.6 on a personal agent's post, and record such a post
      as a proposal that cannot approve
- [ ] 3.9 Tests for each, including approval from someone without authority, approval from a
      marked personal agent's post, and an unmarked post counting as its person's

## 4. Dispatching

- [ ] 4.1 Suggest each issue or OpenSpec change in the discussion before filing it
- [ ] 4.2 File only after a person with authority over each repository the work concerns, and over
      the one it is filed in, confirms, and only with an action the role grants
- [ ] 4.3 File an issue without claiming it, linking the message that confirmed it
- [ ] 4.3a Record each choice before acting on it, carry out each option once, and finish after a
      crash what was recorded and not finished. Act without triage, and even where
      `conversation_share` is spent, since a person has already confirmed the work. Before filing,
      record an intent for each choice, as *A filing records its intent before it files* describes, a
      requirement that pull request #257 adds to `directed-interaction`
- [ ] 4.4 Open a confirmed OpenSpec change whose pull request description, and whose entries in
      `decisions.md`, link the MADR where the spec allows the link; suggest an issue where the
      repository has no `openspec/`
- [ ] 4.5 Add each dispatch to the index and the MADR
- [ ] 4.6 Tests: a confirmed issue is filed; a scribe whose claiming tracker is Linear files none;
      unconfirmed work is not filed; confirmation cannot widen the role

## 5. Answering, neutrality and lore

- [ ] 5.1 Answer from MADRs, indexes and lore, linking what is cited, and say so when nothing
      was recorded
- [ ] 5.2 Record each argument under the person who made it, and never recommend an option
- [ ] 5.3 Propose a lore candidate from an accepted MADR that states a rule for future work,
      where the role grants the action, as one provenance item citing the MADR and authored by
      its first approver
- [ ] 5.4 Tests for each

## 6. Documentation

- [x] 6.1 `README.md`: the paragraph about deciding together says the scribe keeps the record
- [ ] 6.1a `README.md`: say how to point the scribe at a discussion, once task 0.10 decides it
- [x] 6.2 `docs/architecture.md` §0: say the scribe keeps the record
- [ ] 6.3 `docs/architecture.md` §5.1: if a discussion becomes a surface role (task 0.2), add
      it beside tracker and code host
