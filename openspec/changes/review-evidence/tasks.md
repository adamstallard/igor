- [ ] 1. Merge only after #217 has merged. Its `oneLine` in `src/execute.ts` redacts a command
  before cutting it; without that, the line could publish part of a secret.
- [ ] 2. Pass the run's denials to `prBody` in `src/execute.ts`, and build the line from those whose
  `tool` runs a shell command: `Bash` and `Monitor`. `denialsFrom` has already put each command
  through `oneLine`. Quote each with one backtick more than the longest run of backticks in it.
  Where a command starts or ends with a backtick, put a space between the command and the quotes on
  both sides. Do not reword the line:

  ```markdown
  **Recorded by Igor:** commands that the sandbox refused the worker (<n>): `<command>`, `<command>`, and <m> more
  ```

  `<n>` is the number of different commands. `, and <m> more` appears only when `<n>` is above 10,
  and `<m>` is `<n>` minus 10.
- [ ] 3. Write a test for each scenario, tagged with its name.
