# Follow the two-phase workflow

## Why

In this project a person reviews a specification first, and its author then implements it on the same pull request for a second review. An Igor, one of the agents this software runs, can't work that way: it publishes everything its model session changed, in one run, and never returns to its open pull request for a review ([#149](https://github.com/adamstallard/igor/issues/149)).

## What Changes

- A role may set `workflow: two-phase`. Its Igor then publishes a specification, waits for an approving review, and implements the specification on the same pull request.
