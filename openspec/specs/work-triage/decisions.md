# work-triage: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: An absent named file keeps its entry open.**
  A process on a copied state directory finds no question file. If finding it absent let a
  process clear the entry, an entry would be cleared with no file deleted, and the hold released
  while the original directory still held the question. TLC, the model checker run on the
  lore-search change's TLA+ model, finds such a clear with the rule turned off.
  Evidence: [the model's NoClearByDeleting configuration](../../changes/lore-search/model/negative/NoClearByDeleting.cfg)
- **Rationale: A lost flagged-hold record is rebuilt from the ledger.**
  Without the rebuild, a lost record leaves open holds with no entry, and no process acts for them
  when a release is requested. TLC finds the release never completing with the rule turned off.
  Evidence: [the model's NoRebuildFromLedger configuration](../../changes/lore-search/model/negative/NoRebuildFromLedger.cfg)
- **Rationale: A released row is appended after re-reading the record.**
  A process that appends `released` without re-reading can release a hold whose entry a rebuild
  reopened meanwhile, with its files still on the host. TLC finds it with the rule turned off.
  Evidence: [the model's NoReReadBeforeReleased configuration](../../changes/lore-search/model/negative/NoReReadBeforeReleased.cfg)
- **Rationale: A process acts only in its own state directory.**
  A state directory belongs to the processes that run with it, and the operator reads its files
  there before releasing; a process that deleted in another's directory would remove files no one
  on that host had read. TLC finds such a delete with the rule turned off.
  Evidence: [the model's NoOwnDirOnly configuration](../../changes/lore-search/model/negative/NoOwnDirOnly.cfg)
- **Rationale: A run gone part-way is cleaned up without a request.**
  A run that ends after adding its entry and before its `needs a person` row leaves files no
  release covers, since no hold began. TLC finds them left for good with the rule turned off.
  Evidence: [the model's NoCleanOrphans configuration](../../changes/lore-search/model/negative/NoCleanOrphans.cfg)
- **Rationale: Any mismatch between the record and the files opens a notice.**
  A copy of a state directory, a crash between deleting a file and clearing its entry, and a lost
  record each leave the record and the files disagreeing with no process able to fix it. TLC
  finds a mismatch with no notice when the comparison is turned off.
  Evidence: [the model's NoDetectMismatch configuration](../../changes/lore-search/model/negative/NoDetectMismatch.cfg)
