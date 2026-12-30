## Decisions

The proposal's *Decisions for the reviewer* holds the main decisions behind this change. These three
settle narrower points.

1. **A hyphen is part of a word, not the end of one** (*Naming a capability or change names what its files name*). Most
   capability and change names hold hyphens. With capabilities `budget` and `budget-pacing`, an item that
   writes `budget-pacing` names only `budget-pacing`, not `budget` and not a capability called `pacing`. *Rejected:* letting a hyphen separate words, which would
   also put `budget`'s directory, and every path its files name, in scope, so an edit there would go
   unflagged.
2. **A revision's push and a resolution's push stay unchecked** (*A push that is not checked keeps the last scope
   result*). A revision often adds a path because the reviewer asked for it, and the item does not name it. A
   resolution carries what the base changed. Because a revision can also add a path that nobody asked for,
   #190 labels a pull request `review: read` after every revision, and after every other unchecked push but a resolution. After a resolution #190 goes by the last
   checked result, so a path that the resolution's own edits add goes unflagged. *Rejected:* checking them.
   A revision's check would flag work the reviewer requested, and a resolution's would first need a way to
   leave out what the base brought in.
3. **Planted text can put a path in scope** (*What an item names*). The check reads the same title
   and body that planted text would sit in, so text that names `.github/workflows/release.yml`, or a wide
   directory such as `src/`, puts an edit there in scope. That is accepted. The result says only what the
   item names, never that a change is safe; a person approves every pull request; and Igor cannot publish a
   change under `.github/workflows/` unless its GitHub App was granted Workflows write. The cost is that #190
   may label such a pull request `review: skim`. *Rejected:* a fixed list of paths that are always flagged, such as
   `.github/`. With such a list the pull request would say that the item does not name a path that it does name, on every ordinary issue about CI,
   and it would miss every other path that planted text can name.

## To measure

- **How often an item names anything** (task 0.2). For a one-phase role, a pull request whose item names nothing is not checked, and #190 then
  labels it `review: read`. Where most items name nothing, the check mostly says "not checked".
