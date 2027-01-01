# The worker checks its own change

## Why

A worker's prompt lists the commands it may run but never tells it to run the tests, so a worker can finish without checking its change.

## What Changes

- The worker is told to run whichever of its commands test or lint the code before it finishes, to fix what its change broke, and to say what it ran and what still fails.
