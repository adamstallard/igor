# Design

## Open Questions

Not yet measured (task 3.1a):

- Whether a ruleset read by an administrator of its repository comes back with its bypass list. If it
  does not, `doctor` cannot tell who may bypass a ruleset's rules. It then reports two checks as
  unchecked: whether administrators can push straight to the default branch, and whether the
  reconciliation workflow can. The reason it prints is that GitHub left the bypass list out.
