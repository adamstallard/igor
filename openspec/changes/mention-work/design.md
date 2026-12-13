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
this change is built after #220's code. #220's guard, *Nothing from a private repository is
written to a public state branch*, re-reads a run's own repository's visibility before writing
that run's records, and keeps a private repository's words off a public state branch. As it
stands, it misses the kept verdict and the question record, which are not a run's records, and a
mention on a private pull request for an issue in a public repository, where the run works the
public issue and so counts as public. #220's line in the archive order issue #204 requires #220
to cover all three of those too, so this change keeps no rule of its own for them.
