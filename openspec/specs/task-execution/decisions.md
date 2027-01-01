# task-execution: constraints, rejected alternatives and rationale

## Rejected
- **Rejected: a table in the pull request's body of what Igor recorded about the run: files changed, cost, base changes undone.**
  Facing: a reviewer sees only the worker's account of its run.
  Lost because: GitHub's *Files changed* tab lists the files, the merge commit's message names each base change undone, and the run's record holds the cost, https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/reviewing-proposed-changes-in-a-pull-request, https://github.com/adamstallard/igor/blob/36f12f3d/src/execute.ts#L1947-L1951, https://github.com/adamstallard/igor/blob/36f12f3d/src/execute.ts#L2189
  Instead: one line naming the commands the sandbox refused. A table is worth proposing again once Igor records several facts that a reviewer needs and GitHub does not show.
  Paths: src/execute.ts
- **Rejected: a label that sorts an Igor's pull requests into ones to skim and ones to read closely.**
  Facing: which pull requests a reviewer reads closely.
  Lost because: "skim" would say that tests passed and the change is small, not that it is right, and it is costly to specify: in a draft that had it, 8 of the 31 requirements and all 4 role settings existed only for the label, https://github.com/adamstallard/igor/tree/ff2ac4d9/openspec/changes/review-evidence/specs
  Instead: a person reads every pull request. A label is worth proposing again once Igors open so many a day that people must sort them before opening them, and there is evidence of which signals predict a problem.
  Paths: src/execute.ts, src/github.ts, src/github-adapter.ts, src/role.ts

## Rationale
- **Rationale: A pull request says which commands the sandbox refused.**
  The line stands above the summary because markup that a summary leaves open can hide what follows it.
  Where there is no line, a worker could write an imitation in its summary. That is accepted: it could make the same claim in its own words.
  Nobody has measured how often the sandbox refuses a command.
  Evidence: a code fence or an HTML comment that is never closed runs to the end of the document, https://github.github.com/gfm/#fenced-code-blocks, https://github.github.com/gfm/#html-blocks
- **Rationale: A refused command is shown as code.**
  Anyone who can write an issue could plant text there that steers what the worker runs. Shown as plain text, a command could mention people or close an issue.
  Evidence: measured on GitHub on 2027-01-01. In a pull request's description, `Closes #57` as plain text linked issue 57 as one that merging would close, and as inline code did not. In a comment, `@adamstallard` as plain text made a mention, and as inline code did not, https://github.com/adamstallard/igor/pull/190#issuecomment-8280353538
