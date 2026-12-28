# Design

## Open Questions

- **Does a search with an App's installation token find the issues the App commented on?** With a
  person's token, `commenter:app/<slug>` returned them, in a private repository too. Task 4.3 checks
  it with an installation token before task 1.5 is built. If the search leaves issues out, the query
  names each of the installation's repositories with `repo:`, as the queries of the role's sources
  do. The requirements stay as they are, since they don't say how the search is written.
