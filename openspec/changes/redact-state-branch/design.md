## Open Questions

Each question is for Adam. None blocks what the requirements already state.

1. **Should a secret the Igor holds also be matched in base64?** A registered secret is matched
   as written, JSON-escaped and URL-encoded. An HTTP `Authorization: Basic` or
   `Proxy-Authorization: Basic` header carries a user name and password in base64, and a
   tool's verbose output may print that header. Nobody has measured whether curl or git prints
   it unmasked. *Recommendation:* measure what `curl -v` and `GIT_CURL_VERBOSE=1 git` print
   through a proxy that asks for Basic authentication. If either prints the header, register
   the base64 form of `<user>:<password>`, the one string such a header carries, for each user
   name and password the Igor's tools send this way. Register the base64 form of nothing
   else.
