# The worker checks its own change

## Why

A worker's prompt lists the commands it may run but never tells it to run the tests, so a worker can finish without checking its change.

## What Changes

- The worker is told to run whichever of its commands test or lint the code before it finishes, to fix what its change broke, and to say what it ran and what still fails.
- A worker's commands get 25 minutes in the foreground, so that it can wait for slow tests.
- Where a worker gives more than one result, Igor keeps the text of all of them, and the calls refused in any turn.
- Where a worker changes nothing, the handoff quotes all the worker's results that state no error, rather than one paragraph, and cuts that text if it is longer than 4,000 characters in all.
