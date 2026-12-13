## Open Questions

### Whether filing for a mention claims the item the mention concerns

*Work a mention gets is claimed first* has a filing run claim the mention's item before filing.
Its use is to order two runs for one mention, so the second finds the first's record. But a scope
stopped by a refused-command condition can take no claim, so requiring one would block the filing
that *Under a refused-command condition a mention is held only once triage gives it work* lets go
ahead; and no rule says how a claim taken only to file ends, with a claim comment and a handoff
or without. There are two options. One keeps the claim, holds filing under such a condition, and says how
the claim ends. The other drops the claim and orders a mention's runs by the start record an
answer-only run already writes. *Recommended:* drop it: one process serves a role, so no second
process can race the first, and the start record already orders the runs one mention starts.

### Whether #220's guard covers every record that carries a mention's words

#220's *Nothing from a private repository is written to a public state branch* re-reads the
visibility of a run's own repository before writing that run's records. Three cases fall outside
that. First, a mention on the Igor's pull request in a private repository, where the pull request
is for an issue in a public repository: the run's repository is the issue's, which is public, so
the guard lets the mention's words through. Second, the triage verdict kept for a mention waiting for the
share. Third, the question record. Neither of the last two is a run's record. The options are for
#220 to cover them, through a line for #220 in the archive order issue #204, or for this change
to restore, for these three, its earlier rule that a link stands in for a private repository's
words. *Recommended:* have #220 cover them, so one guard holds the rule.

## What measurement showed

Each entry names the requirements whose GitHub behaviour it measured.

- **A copied `@` that notifies nobody**, for *A person with write access can have an Igor file an
  issue*. `directed-interaction`'s design.md gives the measurement: on 2026-12-05 the form `@`, U+200B,
  then the name, rendered as plain text with no `mentioned` event, and posted by the
  igor-generalist App it notified nobody, while `&#64;name` still mentioned. The filed issue
  writes U+200B after every `@`, inside code too, so the rule needs no measurement of how GitHub treats an `@` inside code.

*Waiting to be measured.* Whether the same form notifies anybody in the body of an issue the App
opens through `createIssue`. Only a comment the App posted was measured.

No other requirement in this change rests on GitHub behaviour that a measurement must settle:
the rest are rules about what an Igor does with a mention `directed-interaction` already found.

## Built after #220

Three records this change adds can carry a mention's words to the state branch: the requested
item's entry, a question record with each question's and option's text, and the triage verdict
kept for a mention waiting for the conversation share, which may quote the mention. #220 archives
before this change in the archive order issue #204 sets, and code is built in that same order, so
this change is built after #220's code. Whether #220's guard covers them, and the case of a private
pull request for a public issue, is the second open question above.
