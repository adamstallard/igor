# work-claiming: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: On GitHub, a label removed by anyone but the Igor is a stop.**
  Where a person took the `igor:<role>` label off while no run was at work, and nothing defers the
  item, a bot that adds the label back starts work, as a person would. A bot can label only where
  somebody gave it that access, and whoever gave it is responsible for what the bot labels. A bot
  that labels wrongly is the thing to fix. The Igor doesn't guard against it.
  Evidence: GitHub lets an App's token add a label only where the App was granted write access to the repository's issues or pull requests (read 2026-12-31), [Add labels to an issue](https://docs.github.com/en/rest/issues/labels#add-labels-to-an-issue)
