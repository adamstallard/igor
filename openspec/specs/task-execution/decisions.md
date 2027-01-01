# task-execution: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: A person can agree to a revert.**
  The alternative was a reply in an exact form, printed by the handoff. Once someone with write
  access posted a copy, the Igor would publish the revert even if the worker declared nothing.
  Whether the Igor stored that reply or looked for it in the comments each time, it needed rules for
  quoted, edited and expired replies and for names that don't copy exactly, all for a refusal not
  yet seen in practice. A marked answer already reaches the next worker, so this requirement adds
  only the paths, a copy of the branch's version of each, and the instruction.
  It gives up two things: nothing guarantees that the worker declares the revert after a "yes", and
  the reports of a published revert don't name who agreed. How often a worker declares after a "yes"
  has not been measured.
  Evidence: on 2027-01-01 a search of the comments in this repository and in `igor-throwaway-tests`, where Igors have been tried out, found none with "no declaration covers", words from the refusal, [the search](https://github.com/search?q=repo%3Aadamstallard%2Figor+repo%3Aadamstallard%2Figor-throwaway-tests+in%3Acomments+%22no+declaration+covers%22&type=issues)
  Evidence: at bd33e99a, `conflictPrompt` gives the worker the item's comments with their marks, but lists what the base holds only for the paths in conflict, and says to touch no others, [src/execute.ts at bd33e99a](https://github.com/adamstallard/igor/blob/bd33e99a/src/execute.ts#L295)
- **Rationale: A refused revert needs nobody to fix the Igor.**
  Nothing about the Igor needs fixing: it refused as it should, and its handoff only asks a question,
  which the people on the item can answer.
  Evidence: the refusal is a check on the resolution that finds a revert nobody declared, [src/execute.ts at 697d837d](https://github.com/adamstallard/igor/blob/697d837d/src/execute.ts#L1991)
