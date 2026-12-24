# Design

## Open Questions

- **What should a cycle do when every triage call it made for a source failed, as when the model
  provider is down?** A source's mark is the time up to which its items have been examined; later
  cycles read only what changed after it. The requirements move the mark past every candidate whose
  call failed, and keep a limited number of those candidates to try again. With the provisional
  numbers in `tasks.md`, ten calls a cycle and three kept candidates per source, an outage loses up
  to seven candidates each cycle. The cycle reports each one it loses.
  1. Where all of a source's calls failed, hold its mark below those candidates (recommended). No
     candidate is lost, and nothing is triaged twice, since the source had no verdict. The risk: a
     source with ten candidates that fail every time because of their own content would never get past
     them.
  2. Move the mark past those candidates, as the requirements say: a source never stops, and an
     outage loses candidates.
- **How much of a fault's text may a failure entry hold, when the state branch can be read by anyone
  who can read the repository?** The requirements ask for everything that printing the fault to a
  console would have shown. Some faults print private text: the error for a worker process that could
  not be started lists its arguments, which here include the item's text and the role's instructions.
  Pull request [#173](https://github.com/adamstallard/igor/pull/173) keeps message text off the state
  branch for this reason, in the entry it writes when a service is down.
  1. Name the fields an entry holds, and nothing else (recommended): the one-line sentence, the code or
     status, where the fault was raised, and the messages wrapped around it, each cut to a stated
     length. Whatever else the error object carries stays out. A message can still quote private text.
  2. Keep what a console would show. A reader learns the most, and private text can become public.
