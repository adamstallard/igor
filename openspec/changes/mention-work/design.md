## What measurement showed

Each entry names the requirements whose GitHub behaviour it measured.

- **A copied `@` that notifies nobody**, for *A person with write access can have an Igor file an
  issue*. `directed-interaction`'s design.md gives the measurement: on 2026-12-05 the form `@`, U+200B,
  then the name, rendered as plain text with no `mentioned` event, and posted by the
  igor-generalist App it notified nobody, while `&#64;name` still mentioned. The filed issue
  writes U+200B after every `@`, inside code too, so the rule needs no measurement of how GitHub treats an `@` inside code.

No other requirement in this change rests on GitHub behaviour that a measurement must settle:
the rest are rules about what an Igor does with a mention `directed-interaction` already found.

## Known Limits

### A private repository's words reach the state branch in two more records

On a public state branch, two records of this change carry a private repository's words, beside
the answering run's transcript that `directed-interaction` names. A question record holds each
question's and option's text. And a mention waiting for the conversation share keeps its triage
verdict in the execution log, and that verdict may quote the mention; task 2.2 keeps that
verdict only for such a mention, so that handing it on again needs no second model call. The
link rule of *A requested item records who asked and what they said* covers neither: it puts a
link in place of the words only in the requested item's own record in the execution log. This
closes when #220 archives, after this change in #204's order: its *Nothing from a private repository is written to a
public state branch* covers both.
