# task-execution: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A person can agree to a revert.**
  The alternative was a reply in an exact form, printed by the handoff. Once someone with write
  access posted a copy, the Igor would publish the revert even if the worker declared nothing.
  Whether the Igor stored that reply or looked for it in the comments each time, it needed rules for
  quoted, edited and expired replies and for names that don't copy exactly, all for a refusal not
  yet seen in practice. A marked answer already reaches the next worker, so what this
  requirement adds to its prompt is only the paths and the instruction.
  This smaller requirement gives up two things. Nothing guarantees that the worker declares the revert
  after a "yes", and how often it does has not been measured. The reports of a published revert don't
  name who agreed.
  Evidence: an earlier text of this requirement specified the exact reply, and shows the rules it needed, [the spec at bb4f9474](https://github.com/adamstallard/igor/blob/bb4f9474/openspec/changes/answer-a-refused-revert/specs/task-execution/spec.md)
  Evidence: on 2027-01-01 a search of the comments in this repository and in `igor-throwaway-tests`, where Igors have been tried out, found none with "no declaration covers", words from the refusal, [the search](https://github.com/search?q=repo%3Aadamstallard%2Figor+repo%3Aadamstallard%2Figor-throwaway-tests+in%3Acomments+%22no+declaration+covers%22&type=issues)
  Evidence: at bd33e99a, `conflictPrompt` gives the worker the item's comments with their marks, but lists what the base holds only for the paths in conflict, and says to touch no others, [src/execute.ts at bd33e99a](https://github.com/adamstallard/igor/blob/bd33e99a/src/execute.ts#L295)
- **Rationale: The Igor makes a revert that a person agreed to.**
  The worker could put the file back itself only from a copy, since the merged tree no longer holds the
  branch's version and the prompt forbids git. A copy in the working tree would be
  published with the worker's changes, and the run's outbox has to be empty when the worker gets it, so
  that only the worker's own word is read from it. And a worker writes text, so it can't put back a submodule or most binary files. The Igor only has
  to leave the path out of what it publishes.
  The worker still has to declare. An answer is free text, so only a model can tell whether it means
  yes, and declaring is how the worker says that it does. The Igor checks the rest: that it asked about
  the path, that an answer is marked, and that the base state is the one asked about. If the worker
  misreads an answer, a revert nobody agreed to is published, named as a declared one.
  What this gives up: the worker neither sees the version that is put back nor tests with it.
  Evidence: GitHub builds the new tree on `base_tree`, the branch's own, so a path with no entry stays as the branch has it, [src/github.ts at 6f214927](https://github.com/adamstallard/igor/blob/6f2149270bda55bfb0d904466ab7e041f8684d9a/src/github.ts#L92)
- **Rationale: A refused revert needs nobody to fix the Igor.**
  Nothing about the Igor needs fixing: it refused as it should, and its handoff only asks a question,
  which the people on the item can answer.
  Evidence: the refusal is a check on the resolution that finds a revert nobody declared, [src/execute.ts at 697d837d](https://github.com/adamstallard/igor/blob/697d837d/src/execute.ts#L1991)
