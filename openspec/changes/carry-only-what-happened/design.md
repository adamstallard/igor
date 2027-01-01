## Open Questions

Each question is for the repository's owner. The specs and tasks follow none of the
recommendations below.

- **Is a file that git reports as removed ever untouched?** *An untouched file keeps the blob
  the index held* compares only the bytes found at the indexed path. So it puts a file back,
  and the artifact drops the removal, in three cases. A requirement already in force, *The
  artifact carries every change the worker made, including removals*, says to publish each:
  - The worker runs `git rm --cached dist/b` and adds `dist/` to `.gitignore`. The file stays on
    disk.
  - The worker moves `docs/` to `documentation/` and leaves a symbolic link `docs` in its place.
    The old path still reaches the file through the link.
  - The worker runs `git mv File.txt file.txt` on a macOS volume that ignores case. The old name
    still finds the file.

  The recommended answer is never. All three removals are then published, as they are without
  this change. It adds one condition to the definition of an untouched file, that git does not
  report the file as removed, and the same condition to task 5.3.
- **Does a file keep its stored blob where the worker changed only its executable bit?** The
  delta spec says no: such a file is not untouched, so git stages it. Where a line such as `*
  text` covers a file stored with CRLF line endings, staging then rewrites every line. The
  recommended answer is yes: the artifact holds the stored blob at the new mode. *A changed file
  that names a filter is unreadable* already says this for a file with a filter, so one
  comparison of bytes would serve both rules.
- **Does *One file on disk yields one entry* stay?** It guards only an Igor on macOS, because
  Linux keeps the two forms of a name apart. The Igors run on Linux servers.
  - The recommended answer is to cut it, with sections 2 and 3 of tasks.md and its entry in the
    decision record. In their place the Igor would set `core.precomposeunicode` to `false` in
    its clone. On APFS, git then reports neither an untouched file nor an edited one under a
    second name. That entry turns this setting down, for two failures that would remain: a file
    that a worker on macOS deletes and creates again under the other form of its name would be
    published twice, and the setting does not work on HFS+. Both need an Igor on macOS and are
    rare there.
  - Keeping it leaves one case open: on macOS, a new file in a directory whose name HEAD holds
    decomposed is published under a second directory name.
