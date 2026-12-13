## Waiting to be measured

- **Whether a package scope written by the App mentions a team**, for `surface-adapter`'s *A
  tracker adapter opens an issue*. GitHub reads `@org/team` as a team mention, and the adapter
  cannot tell a package scope such as `@types/node` from one, so the requirement writes U+200B
  after its `@`, which breaks copying the name. Whether the App, which belongs to no team, can
  mention a team in an issue it opens was not measured; if it cannot, the requirement can leave
  a package scope's `@` unchanged.
- **Whether an `@` inside a URL or right after a letter mentions anyone**, for the same
  requirement, which leaves such an `@` unchanged, as in `https://example.com/@alice` and
  `git@github.com`, so a reader can copy it. Nobody measured whether GitHub reads either as a
  mention when the App writes it.
