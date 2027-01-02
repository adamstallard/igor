- [ ] 1. Merge this change's pull request (#190) only after #217 and #189 have merged. The line of
  task 2 needs both:
  - #217 makes `oneLine` in `src/execute.ts` redact a command before cutting it. Without that, the
    line could publish part of a secret.
  - #189 collects the run's denials from every `result` event the worker gives. Without that, the
    line could leave out a command: each `result` lists only the denials of its own turn, and Igor
    would read only the last one.
- [x] 2. Pass the run's denials to `prBody` in `src/execute.ts`, and build the line from those whose
  `tool` runs a shell command: `Bash` and `Monitor`. `denialsFrom` has already put each command
  through `oneLine`. Quote each command with the fewest backticks that differ in number from every
  run of backticks inside the command: one for a command whose only run is two long. Where a command
  starts or ends with a backtick, put a space between the command and the quotes on both sides. Do
  not reword the line:

  ```markdown
  **Recorded by Igor:** commands that the sandbox refused the worker (<n>): `<command>`, `<command>`, and <m> more
  ```

  `<n>` is the number of different commands. `, and <m> more` appears only when `<n>` is above 10,
  and `<m>` is `<n>` minus 10.
- [x] 3. Write a test for each scenario in this change's spec, tagged with the scenario's name. Also
  test a worker that gives two `result` events, where the first lists a refused command and the last
  lists none: the line names that command.
