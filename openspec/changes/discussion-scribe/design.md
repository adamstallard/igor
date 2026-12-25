## Context

The proposal says what the scribe must do. This file explains the one part that has real
alternatives: why a decision is recorded in three layers, of which the middle one is a MADR
(Markdown Architectural Decision Record), one file per decision, and what each layer may and may not
hold. It also says how the scribe sits beside rules other changes have already set, and gives
the reasons the spec's requirements leave out.

## Decisions

### Three layers, each holding what only it can

A decision is recorded once, in its MADR. Everything else points at that MADR.

| Layer | Holds | Read by | Changes when |
|---|---|---|---|
| Index (one per discussion) | What was decided, what is open and who owns it, what was dispatched | Anyone joining the discussion | Any of those changes |
| MADR (one per decision) | Context, options, the rejected alternative, outcome, consequences | Anyone asking why | Its status changes |
| OpenSpec change | The required behaviour the decision changes | Reviewers and implementers | Through the OpenSpec workflow |

**The index is a table of contents, not a summary.** It names each decision in a line and links its
MADR, so it stays short enough to pin in a channel. Reasoning written into the index would have to
be kept in step with the MADR, and the two would drift. The index lives in the discussion's home
repository; a MADR lives in the repository its decision concerns, or in the
home repository where the concerned repository's readers may not be the discussion's, and the index
links it.

**A MADR is the unit of decision.** One file per decision gives each decision a stable link,
which a lore candidate's provenance, an OpenSpec change and a later MADR can all cite. A
decision that reverses an earlier one is a new MADR, and once that is accepted, the earlier
one's status becomes `superseded by NNNN`, or `superseded` alone where a link would tell a wider
audience of a private decision. So a reader who lands on an old decision learns that it no longer
holds, and is never sent to a reversal nobody approved.

**An OpenSpec change cites its MADR and does not restate it.** The entries the change adds to a
capability's `decisions.md` link the MADR, where a reader finds the discussion that led to the
decision. Restating the MADR there
would give one decision two texts. The MADR adds what a change has no place for: the discussion the
decision came out of, and decisions that change no required behaviour.

**Rejected: OpenSpec changes as the only record.** Most decisions a discussion reaches change
no required behaviour: an owner chosen, an option ruled out, a question deferred. A record
that keeps only spec changes loses them.

**Rejected: MADRs as the only record.** A MADR is prose that nothing validates. Required
behaviour has to reach a spec, which `openspec validate` checks and an implementer builds
from.

### Summaries are scheduled, not answers

A scribe that posted in response to every message would spend its budget on the busiest thread
and say least where a summary helps most. So it posts on a schedule, or when asked. A
scheduled summary is not a reply to anyone. `directed-interaction` has two rules for mentions:
a stranger's mention gets no reply, and a mention narrows what an Igor may do. Neither forbids
a scheduled summary, and both still govern every answer the scribe gives a person. A request
for a summary only brings the next scheduled one forward. The summary is one the scribe would
have posted anyway, so the mention that asked for it adds nothing to what the scribe may do. A
request from someone without authority brings nothing forward.

### Authority comes from `directed-interaction`, through a home repository

`directed-interaction` grants authority by write access to the repository holding the artifact,
read from the code host's permission record. A Discord, Slack or Linear account has no such record,
so the scribe maps the account to a code-host login first. Issue #160, which builds the Discord
adapter, decided that mapping for Discord: a config entry keyed by the Discord user id. Without a
mapping a person has no authority, which fails closed.

A question or a request for a summary concerns no repository of its own, so each discussion
has a home repository, and authority in the discussion is authority over it. Approving a MADR
is checked against the repository holding it. Confirming work is
checked against each repository the work concerns and the one it is filed in, because filing writes
to one repository and asks for work in the others.

**On Discord, an approval is a reply that names the approving option.** The scribe matches the
reply against its record of the options and carries out an option once. The spec calls
such a reply a choice, and does not handle it as a mention. Triage, or a spent `conversation_share`,
can leave a mention with no work done, and a mention in a chat gets no work at all, because it is on
no issue or pull request. Under any of these an approval would be lost. How a
person approves on Slack or Linear is open.

### A personal agent's post is told apart only by its marking

`directed-interaction` separates instruction from data by who wrote it, not by what it says. A post
under an authorised person's account counts as theirs, whoever drafted it. So the scribe can refuse
an approval from a personal agent only when the post says it came from one. A marker in the post's
text says so, and the account the post comes from marks nothing. The spec treats an unmarked post
as the person's own, because the scribe has no way to tell that an agent wrote it. Letting a marked
post approve would put one person's agent in the place of the person.

### Filing follows a choice

The scribe files an issue and does not claim it, so the issue reaches other roles through
discovery. The issue links the message that confirmed it, as `work-claiming`'s *An issue created
from chat points back to the chat* asks. But the scribe does not use that link to find an issue it
already filed, because one message can confirm two issues. It records an intent for each choice, as
pull request #257 does for a mention, and finds the issue by the identifier the intent and the
issue's body both carry.

### A private discussion stays among its own readers

A record quotes arguments and names who made them. Written into a public repository from a
private channel, that publishes the channel. `lore-review` refuses lore whose provenance cites a
private repository, but it checks only repositories, and the record reaches a public repository
before any lore is proposed. So a discussion is
private unless its role declares it public, and one check compares it with its home repository
before anything is read or posted. After that check, the home repository stands for the discussion:
its readers are the ones the scribe may write for. Two private repositories can have different
readers, and an Igor cannot tell, so a private
discussion's record goes to no other private repository. The lore repository is the exception: its
readers can already read the discussion in the transcripts of the scribe's runs, so a record there
shows them nothing new.

Text from a discussion is written as data. An `@`-mention copied into a summary, a pull request
body or a filed issue notifies the person named. `lore-review` forbids mentions in the pull
request bodies it writes for that reason. Raw HTML or an image link would render as the poster
chose, so a record could show content that reads as the repository's own, or load an image
from the poster's server.

### Neutral means recording, not judging

The scribe records each option with the arguments made for and against it, and who made each
argument. It does not add arguments of its own, rank the options, or recommend one. A summary
that recommended would make the scribe one more voice in the discussion, and the team could
not tell its view from the team's.

### Lore candidates name an approver

The people who approved a decision asserted it; the scribe only noticed it. `lore-review` sends a
candidate to its author for review, so naming an approver sends it to someone who can confirm
what was meant, as `lore-from-corrections` names the correcting person rather than the Igor.
`lore-store` gives each provenance item one author and counts support from the items. One item
per approver would count a single decision as support several times. So a decision is one
item, and its author is the first person to approve it: any approver can confirm what was
meant, and the first is the one the MADR records without ambiguity.
The candidate's provenance cites the MADR, which lives in a repository, so `lore-review`'s
refusal to put an entry citing a private repository into a public store applies unchanged.

## Open

Every open question of this change is in the proposal's *Still open* list, and section 0 of
`tasks.md` has a task for each. One of them decides much of the build:

- **How an approval is recognised on Slack and on Linear.** Until that is decided, the
  scribe can record a decision from a Slack or Linear discussion only as `proposed`, and can file
  no work from one.
