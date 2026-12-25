# discussion-scribe: constraints, rejected alternatives and rationale

## Rationale

- **Rationale: A summary says what it could not read.**
  On Discord, a bot without the Message Content intent gets an empty `content` field for a message
  that neither mentions it nor was sent to it directly. A summary that said nothing about those
  messages would read as though nobody had written them.
  Evidence: Discord's gateway documentation, read 2026-12-24, says that apps without the intent
  receive empty values in fields holding what users wrote, over the HTTP API as well as the
  gateway, https://docs.discord.com/developers/events/gateway
