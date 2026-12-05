## Open Questions

Each question is for Adam. None blocks what the requirements already state.

1. **Should a proxy URL be matched from the moment the Igor starts?** The Igor's own `git` and
   `gh` use the proxy in `HTTPS_PROXY` from the start, and git quotes the whole proxy URL in an
   error. The URL is registered only when the Igor first builds a worker's environment
   (`workerEnv` in `src/execute.ts`). The clone and the merge of the base branch run before
   that, and a failed merge's error becomes the reason recorded in the run's row on the state branch. So a proxy
   password can be written before anything registered it. The name `HTTPS_PROXY` holds no
   credential word, so matching by variable name does not catch it either. *Recommendation:*
   yes. Read the proxy variables each time credential redaction runs, as it reads
   credential-named variables. State that in *A proxy user name with no password is registered
   only with its host*, the requirement that also covers a proxy's password and whole URL.

2. **Should a deferral be looked up by its item's redacted id?** A credential-named variable
   that holds no secret is still matched. Where an item id holds that variable's value, the id is redacted
   when `deferred.json` is written, so the item's deferral is never found and the item is
   worked again each poll. The requirement in force *An item handed back is not re-worked
   until something answers* says such an item SHALL NOT be worked again. *Recommendation:*
   yes. Redact the item's id before comparing it with the keys of `deferred.json`, so the
   deferral is found and the requirement in force holds with no exception. The other choice
   is to accept the repeated work and state the exception in that requirement.

3. **Should a secret the Igor holds also be matched in base64?** A registered secret is matched
   as written, JSON-escaped and URL-encoded. An HTTP `Authorization: Basic` or
   `Proxy-Authorization: Basic` header carries a user name and password in base64, and a
   tool's verbose output may print that header. Nobody has measured whether curl or git prints
   it unmasked. *Recommendation:* measure what `curl -v` and `GIT_CURL_VERBOSE=1 git` print
   through a proxy that asks for Basic authentication. If either prints the header, register
   the base64 form of each user name and password the Igor sends in such a header, and of no
   other secret, since no other is sent in base64.
