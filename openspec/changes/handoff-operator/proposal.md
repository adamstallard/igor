# Handoffs mention the operator of an Igor that has malfunctioned

## Why

When an Igor hands back an issue assigned to a person, the assignee is expected to act, even when the
problem that stopped the Igor can be fixed only by its operator, the person who runs it. The Igor
cannot mention its operator, because nothing tells it who that is.

## What Changes

- A role can name its operator, and a handoff mentions people in order: the operator when the Igor
  itself was the problem, then the item's assignees, then its creator.
