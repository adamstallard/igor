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
- **Rationale: A run adds its entry before it writes a file.**
  A run gone part-way after writing its files and before adding its entry leaves files that no
  entry names, which *A run gone part-way is cleaned up without a request* cannot find to delete.
  TLC finds them left for good with the rule turned off.
  Evidence: [the model's NoEntryFirst configuration](../../changes/lore-search/model/negative/NoEntryFirst.cfg)
