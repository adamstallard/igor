# Design

## Open Questions

- **Where does the Linear writer rule live until a Linear adapter exists?** No Linear adapter exists
  on `main`, so no test this change builds can tag the scenarios of *On Linear, a workspace member
  who is neither a guest nor an app user is a writer*. spec-trace's baseline is not meant to list a
  scenario: its own note says a new scenario gets a tagged test instead. So this change cannot
  archive while it holds that requirement. The owner chooses between moving the requirement to the
  change that adds a Linear adapter, with a new issue recording the rule for that change; holding
  this change's archive until that adapter is built; or listing the scenarios in the baseline
  anyway, as an exception the owner grants.
