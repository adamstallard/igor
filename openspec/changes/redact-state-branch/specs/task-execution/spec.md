## ADDED Requirements

### Requirement: Credential redaction replaces every credential the Igor knows

*Credential redaction*, the one rule applied wherever a change says text is redacted, SHALL replace
with `[redacted]` each value the code registers or matches by value under these requirements, and
each token of a shape the exact-shape requirement below lists. A value is replaced as written,
JSON-escaped and URL-encoded, longest first. No value under 8 characters, and none that is itself
part of the text `[redacted]`, is matched. The Igor keeps its list of registered secrets only in
memory.

#### Scenario: The longer of two registered secrets is replaced whole

- **WHEN** one registered secret holds another, and text holds the longer one
- **THEN** credential redaction replaces the longer one whole with one `[redacted]`

#### Scenario: A short seat token is not matched by value

- **WHEN** a seat's token is `igor`, and text holds the item id `github:adamstallard/igor#12`
- **THEN** credential redaction leaves the id unchanged

#### Scenario: A registered secret is redacted JSON-escaped and URL-encoded

- **WHEN** text holds a registered secret, JSON-escaped inside a JSON string or URL-encoded inside
  a URL's query
- **THEN** credential redaction replaces the escaped or encoded secret with `[redacted]`

#### Scenario: Text redacted twice is redacted once

- **WHEN** the Igor's environment holds `PLACEHOLDER_API_KEY` with the value `redacted`, which is
  part of the text `[redacted]`, and credential redaction runs over a text it has already
  redacted
- **THEN** the text is unchanged

#### Scenario: Text holding no secret is unchanged

- **WHEN** credential redaction runs over this repository's commit messages, docs and specs,
  and over state-branch records a running Igor wrote, with nothing registered and no credential-named
  variable and none of the proxy variables (`HTTP_PROXY`, `HTTPS_PROXY` and `ALL_PROXY`, in
  capitals or in lower case) in the environment
- **THEN** it changes none of them

### Requirement: Each listed secret is registered before text can hold it

Code obtaining a listed secret SHALL register it (`rememberSecret`) before text the Igor writes or
posts can hold it: each seat token the Igor reads; its GitHub App's private key, whole and per
base64 line; each credential put in a worker's environment, except one that only `NO_PROXY` holds;
the App's signed JWT; each installation token it mints. The last two SHALL stay registered until
each expires, the others for the process's life.

#### Scenario: A seat token is redacted by its value

- **WHEN** the token of a seat, a Claude subscription the Igor uses, comes from a variable named
  `SEAT_A`, a name holding none of the credential words `TOKEN`, `KEY`, `SECRET`, `PASSWORD` and
  `CREDENTIAL`, and text holds the token
- **THEN** credential redaction replaces it with `[redacted]`

#### Scenario: A removed seat's token is still redacted

- **WHEN** a seat whose token was read is removed from the configuration, and text later
  holds that token
- **THEN** credential redaction replaces it with `[redacted]`

#### Scenario: A line of the App's private key is redacted

- **WHEN** text holds one base64 line of the App's private key, after a prefix on the same
  line: a diff's `-`, or a `cat -n` line number and its tab
- **THEN** credential redaction replaces that line, and keeps the prefix in front of it

#### Scenario: The App's whole private key is redacted

- **WHEN** text holds the App's whole private key, from its `BEGIN` line to its `END` line
- **THEN** credential redaction replaces the whole key, those two lines included, with one
  `[redacted]`

#### Scenario: A registered secret is no longer matched by value once it expires

- **WHEN** a secret with no token shape, such as the App's JWT, was registered with an expiry, and
  that time has passed
- **THEN** credential redaction leaves text holding it unchanged; a token with one of the shapes
  that *Credential redaction also matches tokens by their exact shape* lists would still be
  matched by its shape

#### Scenario: A credential handed to a worker is redacted

- **WHEN** a seat names no token, so the worker's environment is given the Igor's own
  `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY`, and credential redaction then runs over text
  holding that credential, reading an environment that holds neither variable, so that only the
  registration can match it
- **THEN** credential redaction replaces it with `[redacted]`

### Requirement: A credential-named environment variable is matched by its value, unless its name marks a path

Credential redaction SHALL match the value of each variable in the Igor's environment whose name
contains `TOKEN`, `KEY`, `SECRET`, `PASSWORD` or `CREDENTIAL`, case-sensitively, anywhere, unless
the name ends in `_FILE` or `_PATH` or is `CREDENTIALS_DIRECTORY`. It SHALL read the environment each time it runs, with no
registration.

#### Scenario: A credential-named variable's value is redacted

- **WHEN** a variable named `DEPLOY_KEY` in the Igor's environment holds `opensesame42`, and
  text holds that value
- **THEN** credential redaction replaces it with `[redacted]`

#### Scenario: A variable with no credential word in capitals is not matched

- **WHEN** variables named `DATABASE_URL` and `npm_config__authToken` in the Igor's environment
  each hold a value of 8 characters or more, and text holds both values
- **THEN** credential redaction leaves the text unchanged

#### Scenario: A credential-named variable ending in `_FILE` or `_PATH` is not matched

- **WHEN** variables named `GITHUB_APP_PRIVATE_KEY_FILE` and `SECRET_PATH` in the Igor's
  environment each hold a path, and text holds both paths
- **THEN** credential redaction leaves the text unchanged

#### Scenario: CREDENTIALS_DIRECTORY is not matched

- **WHEN** `CREDENTIALS_DIRECTORY` in the Igor's environment holds the directory in which systemd
  put the credentials of the unit the Igor runs as, and text holds a path inside it
- **THEN** credential redaction leaves the text unchanged

### Requirement: A proxy URL in the Igor's environment is registered each time credential redaction runs

Each time it runs, credential redaction SHALL read `HTTP_PROXY`, `HTTPS_PROXY` and `ALL_PROXY`
from the Igor's environment, under each name in capitals and in lower case. Where a value
holds user info, it SHALL register the password, the user info and the whole URL by the rules of *A
proxy user name with no password is registered only with its host*. It SHALL NOT read `NO_PROXY`, which lists the hosts reached without
a proxy.

#### Scenario: A proxy URL in a git error is redacted before any worker runs

- **WHEN** `HTTPS_PROXY` in the Igor's environment is `http://user:<password>@proxy:3128`, no
  worker's environment has been built yet, and a failed merge's git error quoting that URL is
  recorded as the reason the run failed
- **THEN** the run's row on the state branch holds `[redacted]` where the URL was

#### Scenario: A proxy URL under another variable name is redacted

- **WHEN** `https_proxy` or `ALL_PROXY` in the Igor's environment holds
  `http://user:<password>@proxy:3128`, and text holds the password
- **THEN** credential redaction replaces the password with `[redacted]`

#### Scenario: NO_PROXY registers nothing

- **WHEN** `NO_PROXY` in the Igor's environment holds `http://user:<password>@proxy:3128`, no other
  variable holds that URL or the password, and text holds the password
- **THEN** credential redaction leaves the text unchanged

### Requirement: A proxy value that does not parse as a URL is still registered

Credential redaction SHALL register a proxy variable's whole value if it holds an `@`, except a
bare name: a value that ends at its first `@` with no `:` or `/` before it. From a value in which
it finds no `@` before the first `/`, `?` or `#` after any `scheme://`, it SHALL register nothing
else: no user info and no password taken from the value.
The whole value SHALL also be registered with `?` for each control character but tab and newline,
as git prints it in an error.

#### Scenario: A proxy value git refuses as malformed is redacted whole

- **WHEN** `HTTPS_PROXY` holds `http://svc:<pass/word>@proxy:3128`, whose password has a raw `/`,
  and text holds git's error `Invalid proxy URL '<the whole value>'`
- **THEN** credential redaction replaces the whole value with `[redacted]`

#### Scenario: A malformed proxy value that ends in a carriage return is redacted

- **WHEN** `HTTPS_PROXY` holds `http://svc:<pass/word>@proxy:3128` followed by a carriage return,
  and text holds git's error, which prints the value with `?` in place of the carriage return
- **THEN** credential redaction replaces the value as git prints it with `[redacted]`

#### Scenario: A bare name that ends at its `@` is not registered

- **WHEN** `HTTPS_PROXY` holds `<login>@` and text holds the address `<login>@users.noreply.github.com`
- **THEN** credential redaction leaves the address as it is

#### Scenario: No piece of a proxy value that does not parse is redacted on its own

- **WHEN** `HTTPS_PROXY` holds `http:/<login>@proxy:3128`, with one slash after its scheme, so that the
  text after its first `:` and before its `@` is `/<login>` and no password, and text holds a link to `https://github.com/<login>/igor`
- **THEN** credential redaction leaves the link as it is

### Requirement: A proxy user name with no password is registered only with its host

Where a proxy URL holds user info, the whole URL SHALL be registered. If the URL holds a password that
is not empty, these SHALL be too: its user info, and its password as written and percent-decoded. A
user name with no password, or with an empty password (`user:`), SHALL never be registered on its own.
It is registered as `<user>@<host>`, with no port, as written, percent-decoded and
percent-encoded, and where the password is empty as `<user>:@<host>` too.

#### Scenario: A proxy's password is redacted

- **WHEN** `HTTPS_PROXY` is `http://user:<password>@proxy:3128`, and text holds the password
- **THEN** credential redaction replaces it with `[redacted]`

#### Scenario: A percent-encoded proxy password is redacted where text holds it decoded

- **WHEN** `HTTPS_PROXY` is `http://user:Pa%2Fssw0rd-9x@proxy:3128`, and text holds
  `Pa/ssw0rd-9x`
- **THEN** credential redaction replaces it with `[redacted]`

#### Scenario: A proxy's user name is redacted with its host

- **WHEN** `HTTPS_PROXY` is `http://x7Kp2mQ9vL@proxy:3128`, with no password, and text holds
  `x7Kp2mQ9vL@proxy`
- **THEN** credential redaction replaces it with `[redacted]`

#### Scenario: A proxy's user name is not redacted on its own

- **WHEN** `HTTPS_PROXY` is `http://JaneDoeContractor2024@proxy:3128`, with no password, and
  text holds the item id `github:JaneDoeContractor2024/igor#3`
- **THEN** credential redaction leaves the id unchanged, since a name alone can appear where it
  is no secret

#### Scenario: A proxy's user name with an empty password is redacted with its host

- **WHEN** `HTTPS_PROXY` is `http://build-agent.proxy-user01:@proxy:3128`, and text holds
  `build-agent.proxy-user01@proxy` and `@build-agent.proxy-user01: approved`
- **THEN** credential redaction replaces the first with `[redacted]` and leaves the second
  unchanged, since no host follows the name there

#### Scenario: A proxy's whole URL and user info are redacted

- **WHEN** `HTTPS_PROXY` is `http://user:<password>@proxy:3128`, and text holds the whole URL,
  or its user info, `user:<password>`
- **THEN** credential redaction replaces each with `[redacted]`

#### Scenario: A proxy password shorter than 8 characters is not matched alone

- **WHEN** `HTTPS_PROXY` is `http://proxyuser:abc1234@proxy:3128`, and text holds `abc1234`
  on its own, not inside `proxyuser:abc1234`
- **THEN** credential redaction leaves it unchanged, since a value shorter than 8 characters is
  not registered

#### Scenario: A proxy's user name is redacted in each spelling

- **WHEN** `HTTPS_PROXY` is `http://CORP%5Cjane.doe@proxy:3128`, with no password, and text
  holds `CORP%5Cjane.doe@proxy` or `CORP\jane.doe@proxy`
- **THEN** credential redaction replaces each with `[redacted]`

#### Scenario: A proxy's user name with an empty password is redacted with its colon

- **WHEN** `HTTPS_PROXY` is `http://build-agent.proxy-user01:@proxy:3128`, and text holds
  `build-agent.proxy-user01:@proxy`
- **THEN** credential redaction replaces it with `[redacted]`

### Requirement: Credential redaction also matches tokens by their exact shape

Credential redaction SHALL match by pattern only these shapes:

- a GitHub token: `ghp_`, `gho_`, `ghu_`, `ghs_` or `ghr_`, 30 letters or digits, then the
  CRC32 of those 30 in base62 (`0`-`9`, `A`-`Z`, `a`-`z`), left-padded to 6 with `0`;
- a fine-grained GitHub token: `github_pat_` and 82 letters, digits or `_`;
- an Anthropic key: `sk-ant-`, a type of 1 to 16 lowercase letters, a two-digit version, `-`,
  and at least 40 letters, digits, `-` or `_`.

#### Scenario: A GitHub token with a right checksum is redacted

- **WHEN** text holds a `ghp_` token whose last 6 characters are its checksum
- **THEN** credential redaction replaces it with `[redacted]`

#### Scenario: A fine-grained GitHub token is redacted

- **WHEN** text holds `github_pat_` and 82 letters, digits or `_`
- **THEN** credential redaction replaces it with `[redacted]`

#### Scenario: A token-shaped string with a wrong checksum is left alone

- **WHEN** text holds `ghp_` and 36 letters and digits whose last 6 are not their checksum
- **THEN** credential redaction leaves it unchanged

#### Scenario: An Anthropic key with its type and version is redacted

- **WHEN** text holds `sk-ant-api03-`, `sk-ant-oat01-` or `sk-ant-admin01-` followed by 40 or
  more letters, digits, `-` or `_`
- **THEN** credential redaction replaces the key with `[redacted]`

#### Scenario: An Anthropic prefix with no version, or too short a body, is left alone

- **WHEN** text holds `sk-ant-` followed by 48 letters and digits with no type and version, or
  `sk-ant-api03-short`
- **THEN** credential redaction leaves both unchanged

### Requirement: A token shape counts only where it stands apart from the text around it

A token of a shape that *Credential redaction also matches tokens by their exact shape* lists SHALL
count only where no letter or digit comes straight before it, or where it comes straight after a
JSON escape (`\n`, `\r`, `\t`) or a percent-encoded character such as `%3A`. A GitHub token SHALL
count only where no letter or digit follows it, and a fine-grained token only where no letter,
digit or `_` follows it.

#### Scenario: A token straight after a letter is left alone

- **WHEN** text holds the letters `high` followed straight by a `ghs_` token with a right
  checksum, so that a letter comes straight before the token
- **THEN** credential redaction leaves it unchanged

#### Scenario: A token straight after a JSON escape or a percent-encoded character is redacted

- **WHEN** text holds a GitHub token straight after `\n` in a JSON string, or straight after
  `%3A` in a percent-encoded URL
- **THEN** credential redaction replaces the token with `[redacted]` and keeps the `\n` or `%3A`

#### Scenario: A token run on into more letters or digits is left alone

- **WHEN** text holds a GitHub token with a right checksum, followed straight by a letter
- **THEN** credential redaction leaves it unchanged

#### Scenario: A fine-grained token run on into `_` is left alone

- **WHEN** text holds `github_pat_` and 82 letters, digits or `_`, followed straight by `_`
- **THEN** credential redaction leaves it unchanged

### Requirement: Every write to the state branch, and every text the Igor posts to a tracker or code host, is redacted

Credential redaction SHALL run, before writing or sending, over all the Igor writes to the state
branch, each string and object key of every document and record, and commit messages; and over
every comment, title, body and commit message it posts to a tracker or code host, merge commits
included, and a pull request a person opens with `igor propose` too. Signed text is redacted like
any other.

#### Scenario: A token in a run's failure does not reach the branch

- **WHEN** a run fails with a reason holding a GitHub token
- **THEN** the run's row in the execution log holds `[redacted]` where the token was

#### Scenario: A run's transcript is redacted

- **WHEN** a run's transcript, which is the worker's closing summary, holds a GitHub token
- **THEN** the transcript record written to the state branch holds `[redacted]` where the token was

#### Scenario: A token in a record's object key does not reach the branch

- **WHEN** a record written to the state branch has an object key holding a GitHub token
- **THEN** the key as written holds `[redacted]` where the token was

#### Scenario: A registered secret in a deferral's reason does not reach the branch

- **WHEN** the Igor hands an item back, and the deferral it records has a reason holding a git
  remote's URL, and that URL holds an installation token the App minted
- **THEN** `deferred.json` holds `[redacted]` where the token was

#### Scenario: A commit message is redacted

- **WHEN** a write's commit message holds a GitHub token
- **THEN** the commit on the state branch has `[redacted]` in its message where the token was

#### Scenario: A token in a posted comment is not sent

- **WHEN** the Igor posts, on an item, a comment holding a GitHub token
- **THEN** the comment sent to the tracker holds `[redacted]` where the token was

#### Scenario: Signed text is redacted like any other

- **WHEN** the Igor posts a comment that ends in a signature footer, such as `prose ✓ 3f2a91`, or
  sends a commit message that carries a signature trailer, such as `Prose: ✓ 4d593e935186`, and
  the comment or message holds a GitHub token
- **THEN** the text sent holds `[redacted]` where the token was, and keeps its footer or trailer

#### Scenario: A token in a pull request is not sent

- **WHEN** the Igor opens a pull request whose title, body or commit message holds a GitHub
  token
- **THEN** each text sent to the code host holds `[redacted]` where the token was

#### Scenario: A pull request `igor propose` opens for a person is redacted

- **WHEN** a person runs `igor propose`, and the title, body or commit message of the pull
  request it opens holds a GitHub token
- **THEN** each text sent to the code host holds `[redacted]` where the token was

#### Scenario: A token in an issue's title or body is not sent

- **WHEN** the Igor opens an issue whose title and body each hold a GitHub token
- **THEN** the title and the body sent to the tracker each hold `[redacted]` where the token was

#### Scenario: A token in a merge commit's message is not sent

- **WHEN** the Igor merges a base into a branch whose name holds a GitHub token
- **THEN** the merge commit's message sent to the code host holds `[redacted]` where it was

#### Scenario: A refusal envelope is redacted

- **WHEN** a refusal envelope, the provider's reply kept in `refusals/` on the state branch when a limit stopped a
  run, holds an Anthropic key
- **THEN** the envelope written to `refusals/` holds `[redacted]` where the key was

### Requirement: Text is redacted before it is cut

Where the Igor shortens a text that it then writes to the state branch or posts, credential
redaction SHALL run over the whole text before it is cut, because part of a secret matches
neither by value nor by shape.

#### Scenario: A secret that straddles a cut does not leak its first part

- **WHEN** a text holds a registered secret across the point where the Igor cuts it, such as a
  worker's summary cut to fit a pull request's body
- **THEN** what is written or posted holds no part of the secret

### Requirement: A deferral is looked up by its item's redacted id

An item id is the Igor's name for an issue or pull request, such as `github:adamstallard/igor#12`.
The Igor SHALL keep an item's deferral in `deferred.json` under its redacted id, which is its item
id after credential redaction has run over it, and SHALL look the deferral up under that same
redacted id, because every key written to the state branch is redacted and a lookup under the id
as written would miss the stored key.

#### Scenario: A deferral is found for an item whose id was redacted

- **WHEN** an item's id holds a value that credential redaction matches, the item was handed back, and
  nothing has answered it
- **THEN** the Igor finds the item's deferral and does not work the item again

### Requirement: A watermark is looked up by its source's redacted key

The Igor SHALL keep a source's watermark in `discovery.json`, and look it up, under the source's
redacted key: the text that identifies the source, with credential redaction run over that text.
Credential redaction runs over every key written to the state branch, so where it changes a key, a
lookup under the key before redaction would miss the stored watermark.

#### Scenario: A watermark is found for a source whose repository name was redacted

- **WHEN** a source's repository name holds a value that credential redaction matches, and a cycle
  has stored the source's watermark
- **THEN** the next cycle finds the watermark and is not a first run, which has no watermark and looks back over a bounded window

### Requirement: A value read back is compared in its redacted form

Where the Igor compares a value it reads back from the state branch, or from a text it posted,
with a value it holds as written, it SHALL compare against the held value after credential
redaction has run over it, because the copy it reads was redacted when it was written.

#### Scenario: A seat's spend is counted where its id was redacted

- **WHEN** a seat's id holds a value that credential redaction matches, and its runs' spend rows
  on the state branch hold that id redacted
- **THEN** the Igor counts those runs' spend as the seat's, by role and within the seat's window

#### Scenario: A capacity observation is found where its seat's id was redacted

- **WHEN** a seat's id holds a value that credential redaction matches, and an observation of its
  usage on the state branch holds that id redacted
- **THEN** the Igor derives the seat's capacity from that observation

#### Scenario: A condition is found where its key was redacted

- **WHEN** a seat's id or a role's name holds a value that credential redaction matches, and the
  run rows that met a condition on that seat or role hold the condition's key, such as
  `seat:<id>:token`, redacted
- **THEN** the Igor finds that condition when it asks about the condition's key as written

#### Scenario: An issue made from a chat message is found again where its link was redacted

- **WHEN** the Igor made an issue from a chat message, the issue's body links the message, and
  the link held a value that credential redaction matched, so the body was posted with the link
  redacted
- **THEN** reading the message again, the Igor finds that issue and makes no second one

#### Scenario: A waiting notice is posted once where the role name in it was redacted

- **WHEN** the Igor has posted a notice that another Igor holds an item, the notice's hidden
  marker names that Igor's role, the role's name holds a value that credential redaction
  matches, and on the next cycle the same Igors still hold the item
- **THEN** the Igor finds its notice by the marker and posts no second one

### Requirement: File contents, names, chat posts and the process log are left as written

The Igor SHALL send or write each of these as it is, unless another requirement says it is
redacted:

- the contents of files it commits to any branch but the state branch;
- branch names, and file paths on any branch;
- its posts to a chat surface such as Discord;
- its own process log.

#### Scenario: A branch name is sent as written

- **WHEN** the Igor merges a base into a branch whose name holds a GitHub token
- **THEN** the branch name sent to the code host still holds the token

#### Scenario: A committed file's contents are sent as written

- **WHEN** the Igor opens a pull request whose title holds a GitHub token, carrying a file whose
  contents hold it too
- **THEN** the file's contents sent to the code host still hold the token, and the title holds
  `[redacted]` where it was
