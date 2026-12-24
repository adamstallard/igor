# A person's answer to a refused revert outlives the run that asked

## Why

`guard-silent-reverts` refuses to publish a resolution that would undo what the base did to a
path, unless the resolution declares that path. The declaration is deliberately not durable.
The worker writes it to the run's outbox, a directory outside the worker's tree, and Igor reads it
and never commits it. A later run whose resolution has the same revert needs a new declaration from
its own worker.

So a worker can answer for a revert within one run, and nobody can answer for it across runs. When
a revert was refused, handed off, and then **agreed to by a person**, no Igor can read that person's
answer. If the next run's resolution has that revert, Igor refuses it again, and the person resolves
the branch by hand.

The default is right. What is missing is a way for the answer to come back.

## What Changes

- A person can authorise a refused revert where the refusal was posted, and a later run then
  publishes the resolution. Requirements added to `task-execution` say so and set the limits.

## What must be true

A person who agrees to a refused revert can say so where the refusal was posted. When a later run
makes its own resolution with that revert in it, the run publishes that resolution. The answer
permits nothing else.

Three properties make it an answer rather than a permission:

- **It names one revert.** One artifact, one path, and the base state being discarded.
- **It expires by construction.** It names what the base holds at the path, so once the base changes
  that path again it matches nothing. The worker's declaration names the same thing, and stops
  matching in the same way.
- **It is matched, never interpreted.** The run computes the refusal it would issue and asks
  whether an answer matching that exact triple exists. No text from the item reaches a decision.

## What this is not

**Not a lore entry.** `guard-silent-reverts`' design names one and refuses it, correctly. The
objection is to lore as a *store*: lore is general, curated knowledge shared by every Igor, and a
one-shot authorisation for one path on one artifact is none of those. Storing it there is what
would make it look like standing permission — not the fact that it persists.

**Not a durable declaration.** If the worker's file survived the run, a later run would inherit a
permission that its own worker never gave, which the guard exists to prevent.

## Scope

The refusal and the declaration are already in force, in `task-execution`'s requirement *A base
change is undone only where the resolution says so*. This change leaves that requirement as it is
and adds one exception to it: a revert that a person authorised counts as one the worker declared.
