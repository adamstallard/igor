## Purpose

Where Igor's model steps load their skills from, how model calls name the plugin directory that
holds them, how a model step is given the worked repository's own conventions, how the worker's home
starts each model step from Igor's template, how Igor keeps the worker's session logs, and how Igor
confirms its skills load before it works.

A *model step* is one part of Igor's work done by a model: one `claude -p`, alone or with the
`claude -p --resume` calls that continue its session, such as the worker, #153's later steps, triage
or the startup check. An *execution* of an item is one Igor process's work on that item from when it
takes the item up until it finishes or stops, starting at the first model step after triage. A
process that takes the item up again later starts another execution. Igor's *state directory* is
where Igor keeps its own files on its host, as #143's *The state directory is found from the
environment* defines it. The *service user* is the Unix user `igor serve` runs as. In *same-user
mode*, which only `igor run` uses, there is no worker user (#175), and the worker runs as the user
Igor runs as. A *local host* is a machine on which Igor runs its workers as its own child processes:
the machine `igor serve` runs on, as
#175 uses the term, and the machine of a person running `igor run`. A *skill* is an entry under a
`skills/` directory, a directory or a link to one, whose top level holds a `SKILL.md`; any other
entry there is not a skill and is ignored. The worked repository's *conventions* are the
instructions for whoever works in it that have been merged to its default branch, in the files *The
conventions are the root CLAUDE.md, or AGENTS.md* names. A run's *record* is its line in the
execution log on the state branch. A run's *run directories* are its home, the plugin directory it
assembled, and the startup check's and triage's directories.

## ADDED Requirements

### Requirement: Skills come from one plugin directory the server names

Igor's model steps SHALL load their skills from one Claude Code plugin directory, `skills_dir`:
`/opt/igor/skills`, or the path `IGOR_SKILLS_DIR` names in its starting environment, which SHALL be
absolute or refuse the start. It holds `.claude-plugin/plugin.json` naming the
plugin `igor`, and each skill in `skills/<name>/`. Igor SHALL call each skill `igor:<name>`, and
give its scripts paths in its `skills/<name>/`. Without `skills_dir`, `igor serve` SHALL refuse to
start.

#### Scenario: serve refuses a missing skills directory

- **WHEN** `igor serve` starts and `skills_dir` does not exist
- **THEN** it refuses to start, naming `skills_dir`
- **AND** the process exits with status 78

#### Scenario: The default directory is used

- **WHEN** Igor starts with no `IGOR_SKILLS_DIR` in its environment
- **THEN** `skills_dir` is `/opt/igor/skills`, and skills load from `/opt/igor/skills/skills/`,
  each as `igor:<name>`

#### Scenario: The server's environment overrides the default

- **WHEN** Igor starts with `IGOR_SKILLS_DIR=/srv/igor-skills`
- **THEN** `skills_dir` is `/srv/igor-skills`

#### Scenario: A relative directory is refused

- **WHEN** Igor starts with `IGOR_SKILLS_DIR=skills`
- **THEN** it refuses to start, naming `IGOR_SKILLS_DIR` and saying it must be absolute
- **AND** the process exits with status 78

#### Scenario: A lore file cannot name the directory

- **WHEN** `igor.config.yaml`, a role file or a seat file (#171) sets `skills_dir: /tmp/x`
- **THEN** Igor refuses the key as it does any unknown key in that file: the configuration or role
  file fails to load, and where a seat file holds it, Igor starts without that seat

#### Scenario: A step names a skill by its plugin name

- **WHEN** a model step directs the worker to use the skill `prose`
- **THEN** it names the skill `igor:prose`
- **AND** every path of a prose script Igor runs for that step is under
  `<skills_dir>/skills/prose/`

### Requirement: Without the server's directory, igor run loads the person's skills

Without `skills_dir`, where `~/.claude/skills` in the starting `HOME` holds an entry that has a
`SKILL.md` and whose script Igor's code runs for every role, `igor run` SHALL use as `skills_dir` a plugin directory it assembles in the state directory,
named with the run's id, and SHALL remove it when it ends. Its `skills/` links each such entry, by
symbolic link to the resolved path, and no other. Where it holds no such entry, it SHALL load no
skills.

#### Scenario: run uses the skills the person installed

- **WHEN** `igor run` starts on a machine where `skills_dir` does not exist, the person's
  `~/.claude/skills` holds `spec-trace` and `slack-post`, each a link into a clone
- **THEN** each call that carries `--plugin-dir` names a directory the run assembled, whose name
  holds the run's id, such as `<state directory>/plugin/<role>-<run>`, which holds a
  `.claude-plugin/plugin.json` naming the plugin `igor`, as any `skills_dir` does, and whose
  `skills/` links to `spec-trace` and not to `slack-post`, since only `spec-trace` is on the list
  in Igor's code of skills its own code runs for every role
- **AND** `spec-trace` loads as `igor:spec-trace`
- **AND** the startup check runs against that directory
- **AND** the directory is gone once the run ends

#### Scenario: run loads no skills where neither is installed

- **WHEN** `igor run` starts on a machine where `skills_dir` does not exist, and the person's
  `~/.claude/skills` is missing or holds no skill, or holds `slack-post` only
- **THEN** no call it makes carries `--plugin-dir`, and it makes no startup check

### Requirement: Without the server's directory, igor run says what it loaded

Without `skills_dir`, `igor run` SHALL say as it starts which skills it loaded from
`~/.claude/skills`, or that it loaded none.

#### Scenario: The run loaded the person's skills

- **WHEN** `igor run` starts without `skills_dir`, and links a skill from `~/.claude/skills`
- **THEN** it says as it starts that it loaded that skill from `~/.claude/skills`

#### Scenario: The run loaded no skills

- **WHEN** `igor run` starts without `skills_dir`, and finds no skill to link in `~/.claude/skills`
- **THEN** it says as it starts that it loaded no skills, naming the path of the missing `skills_dir`
  and `~/.claude/skills`

### Requirement: Every model call names the plugin directory

Every `claude -p` process Igor spawns SHALL carry `--plugin-dir <skills_dir>`, except the calls
of an `igor run` that loads no skills, and none SHALL pass `--bare`. Under `igor serve`, every
skill under `skills_dir` SHALL load for every role.

#### Scenario: The worker names the directory

- **WHEN** Igor spawns a worker, and `skills_dir` exists
- **THEN** its arguments include `--plugin-dir` followed by `skills_dir`

#### Scenario: Triage names the directory

- **WHEN** Igor spawns a triage call, and `skills_dir` exists
- **THEN** its arguments include `--plugin-dir` followed by `skills_dir`

#### Scenario: Every other model call names the directory

- **WHEN** Igor spawns a `claude -p` that is neither the worker nor triage, such as #143's seat
  probe, the startup check, or a model step #153 runs, and `skills_dir` exists
- **THEN** its arguments include `--plugin-dir` followed by `skills_dir`

#### Scenario: Under igor serve, every installed skill loads for every role

- **WHEN** `skills_dir` holds `prose`, `bug-hunter` and `spec-trace`, and `igor serve` runs a
  worker for each of two roles
- **THEN** each worker's `system/init` event lists `igor:prose`, `igor:bug-hunter` and
  `igor:spec-trace`

#### Scenario: No call passes --bare

- **WHEN** Igor spawns any `claude -p`
- **THEN** its arguments do not include `--bare`

### Requirement: No call loads the worked repository's settings

No `claude -p` process Igor spawns, the startup check included, SHALL load the worked repository's
`.claude/settings.json`, `.mcp.json`, skills under `.claude/skills/`, `CLAUDE.md` or `AGENTS.md`.
Every such process SHALL pass `--setting-sources user` and `--strict-mcp-config` to keep them out.
Igor itself supplies the text of the last two of those files, as *Each model step on an item gets
the merged conventions* requires.

#### Scenario: A call names only the user's settings

- **WHEN** Igor spawns any `claude -p`
- **THEN** its arguments include `--setting-sources user` and `--strict-mcp-config`

#### Scenario: A repository's own settings do not reach the worker

- **WHEN** the worked repository holds a `.claude/settings.json` with a hook, a `.mcp.json`, a
  skill under `.claude/skills/` and a `CLAUDE.md`
- **THEN** the worker's `system/init` event lists neither that skill nor that MCP server
- **AND** that hook does not run
- **AND** Claude Code does not load the `CLAUDE.md` in the worker's working tree

### Requirement: Each model step on an item gets the merged conventions

Igor SHALL put the worked repository's conventions in the system prompt of each call of every model
step that writes or judges code or text for an item: the worker, whether it does the item's work or
only answers a mention, and every later step. A step whose whole prompt is a single brief SHALL get
none, and neither SHALL any other call.

#### Scenario: The worker is given the merged text

- **WHEN** the worked repository's default branch holds a `CLAUDE.md`, and Igor starts a worker on an
  item
- **THEN** the worker's system prompt holds that file's text

#### Scenario: A worker that only answers a mention is given the merged text

- **WHEN** the worked repository's default branch holds a `CLAUDE.md`, and Igor starts a worker only
  to answer a mention
- **THEN** the worker's system prompt holds that file's text

#### Scenario: A resumed call is given the conventions again

- **WHEN** Igor continues a later step's session with `claude -p --resume`
- **THEN** the resumed call's system prompt holds the same conventions as the step's first call

#### Scenario: A step given one brief gets no conventions

- **WHEN** the worked repository's default branch holds a `CLAUDE.md`, and Igor starts a step whose
  whole prompt is one brief, such as #153's cold read
- **THEN** the step is given the brief, and none of that file's text

#### Scenario: Triage and the startup check get no conventions

- **WHEN** the worked repository's default branch holds a `CLAUDE.md`, and Igor makes its startup
  check and then triages an item
- **THEN** neither call's prompt or system prompt holds that file's text

### Requirement: Conventions are read once, from the default branch

For each execution of an item, and each run that only answers a mention, Igor SHALL read the
conventions once, before its worker or any later step starts, from the commit the repository's
default branch then points at. Every step given conventions SHALL get that text. Igor SHALL NOT read
them from a working tree or from another branch.

#### Scenario: A worker's edit does not reach a later step's conventions

- **WHEN** a worker edits `CLAUDE.md` in its working tree, and a later model step of the execution
  writes the pull request's description
- **THEN** that step's system prompt holds the text the default branch held before the worker started

#### Scenario: A pull request based on another branch does not supply them

- **WHEN** Igor works on a pull request whose base is another open pull request's branch, and that
  branch changes `CLAUDE.md`
- **THEN** the worker's system prompt holds the default branch's `CLAUDE.md`

### Requirement: The conventions are the root CLAUDE.md, or AGENTS.md

A *usable* file is a regular file of valid UTF-8. Where the repository's root holds a usable
`CLAUDE.md`, the conventions SHALL be its text; otherwise they SHALL be the text of the root's
`AGENTS.md`, if that is usable. Igor SHALL give the whole
text, follow no link, and include no other file, except as *An imported AGENTS.md is given beside
CLAUDE.md* says.

#### Scenario: CLAUDE.md is used where both files exist

- **WHEN** the root holds a `CLAUDE.md` and an `AGENTS.md`, and `CLAUDE.md` does not import the other
- **THEN** the worker is given the text of `CLAUDE.md` and not that of `AGENTS.md`

#### Scenario: AGENTS.md is used where there is no CLAUDE.md

- **WHEN** the root holds an `AGENTS.md` and no `CLAUDE.md`
- **THEN** the worker is given the text of `AGENTS.md`

#### Scenario: A CLAUDE.md that links to AGENTS.md gives AGENTS.md

- **WHEN** the root's `CLAUDE.md` is a symbolic link to `AGENTS.md`, a regular file
- **THEN** the worker is given the text of `AGENTS.md`, once

#### Scenario: A subdirectory's file is not given

- **WHEN** the repository holds a `CLAUDE.md` at its root and another at `web/CLAUDE.md`
- **THEN** the worker's system prompt holds the first file's text and not the second's

### Requirement: An imported AGENTS.md is given beside CLAUDE.md

Where the `CLAUDE.md` Igor uses holds `@AGENTS.md` or `@./AGENTS.md` at the start of a line or after
a space, Igor SHALL give the text of the root's `AGENTS.md` after it, if that is usable. Igor SHALL
follow no other import.

#### Scenario: An imported AGENTS.md is given too

- **WHEN** the root's `CLAUDE.md` holds the line `@AGENTS.md`, and the root holds an `AGENTS.md`
- **THEN** the worker is given the text of both files

#### Scenario: An import inside a sentence counts

- **WHEN** the root's `CLAUDE.md` holds "Follow @./AGENTS.md in every change", and the root holds an
  `AGENTS.md`
- **THEN** the worker is given the text of both files

#### Scenario: A name in backticks is no import

- **WHEN** the root's `CLAUDE.md` names `@AGENTS.md` only in backticks, and the root holds an
  `AGENTS.md`
- **THEN** the worker is given the text of `CLAUDE.md` and not that of `AGENTS.md`

#### Scenario: Another import is not followed

- **WHEN** the root's `CLAUDE.md` holds the lines `@docs/style.md` and `@../secrets.md`
- **THEN** the worker is given both lines as they stand, and the text of neither file

### Requirement: The prompt says where the conventions come from

Igor SHALL put the conventions after its own instructions, the role's and the lore. It SHALL name
each file and the commit it was read at, SHALL say that the instructions before it win where they
differ, and SHALL say that other imported files and files in subdirectories are not included. Where
the root holds neither file, the prompt SHALL say nothing about conventions.

#### Scenario: The source is named

- **WHEN** a worker is given the text of `AGENTS.md`, read at commit `1a2b3c4`
- **THEN** its system prompt names `AGENTS.md` and `1a2b3c4` just before that text
- **AND** it says there that the instructions above win where they differ, and that other imported
  files and files in subdirectories are not included

#### Scenario: The conventions come last

- **WHEN** a worker's role has standing instructions, lore applies to the item, and the repository
  has a `CLAUDE.md`
- **THEN** the system prompt holds the standing instructions, then the lore, then that file's text

#### Scenario: A repository with neither file adds nothing

- **WHEN** the root holds neither `CLAUDE.md` nor `AGENTS.md`
- **THEN** the worker's system prompt does not mention conventions or either file

### Requirement: A conventions file Igor cannot use is named and not followed

Where the root holds a `CLAUDE.md`, or an `AGENTS.md` Igor would otherwise give, that is not usable,
Igor SHALL go on without it, and SHALL give its name and the reason in the system prompt and in the
run's record. It SHALL NOT report a link from one of the two files to the other where it gives the
other's text.

#### Scenario: A link out of the repository is not followed

- **WHEN** the root's `CLAUDE.md` is a symbolic link to `/etc/passwd`, and there is no `AGENTS.md`
- **THEN** the worker is given no text from `/etc/passwd`
- **AND** its system prompt and the run's record say that `CLAUDE.md` is a symbolic link Igor did not
  follow

#### Scenario: A link between the two files is not reported

- **WHEN** the root's `CLAUDE.md` is a symbolic link to `AGENTS.md`, whose text Igor gives
- **THEN** neither the system prompt nor the run's record says that `CLAUDE.md` could not be used

#### Scenario: An unusable CLAUDE.md gives way to AGENTS.md

- **WHEN** the root's `CLAUDE.md` is not valid UTF-8, and its `AGENTS.md` is
- **THEN** the worker is given the text of `AGENTS.md`
- **AND** its system prompt and the run's record say that `CLAUDE.md` is not valid UTF-8

#### Scenario: A directory named AGENTS.md is reported

- **WHEN** the root holds a directory named `AGENTS.md` and no `CLAUDE.md`
- **THEN** the worker starts with no conventions
- **AND** its system prompt and the run's record say that `AGENTS.md` is not a file

### Requirement: A failed read of the conventions stops the worker

Where git cannot read the default branch's commit, or either file at it, Igor SHALL NOT start the
worker, and the run SHALL fail with a reason that names the read, as a run fails whose working tree
cannot be made.

#### Scenario: A commit git cannot read fails the run

- **WHEN** git fails to read `CLAUDE.md` at the default branch's commit, though the commit lists it
- **THEN** no worker starts, and the run fails with a reason that names the failed read

### Requirement: The worker's home is its user's, or its run's

Each worker SHALL have a home of its own. Igor's own process, a worker of another role, and another
worker the same process runs at the same time SHALL NOT use it. Igor SHALL set the worker's `HOME`
to it for every call it starts in that home. Triage and the startup check SHALL NOT run in it. A
local host meets this as *A local worker's home is its worker user's, or its run's* states.

#### Scenario: A worker user's home is its own

- **WHEN** Igor runs a worker as the worker user of role `generalist`
- **THEN** each `claude -p` it starts for that worker's task has `HOME` set to that user's own
  home
- **AND** that home is reset before each model step of the task

#### Scenario: Triage and the startup check do not run in the worker's home

- **WHEN** Igor runs triage or the startup check
- **THEN** neither runs in the worker's home

#### Scenario: Each igor run has a home of its own

- **WHEN** two `igor run`s of the role `generalist` run at once
- **THEN** each `claude -p` that either run starts in the worker's home has `HOME` set to its own
  run's home, such as `<state directory>/home/<role>-<run>`, which the other run never uses
- **AND** that home is reset as a worker user's is
- **AND** each run's home is gone once that run ends

### Requirement: A local worker's home is its worker user's, or its run's

On a local host, with a worker user (#175), the worker's home SHALL be that user's own, lasting
across runs. With none, in same-user mode, which only `igor run` uses, each run SHALL have its own
home for its tasks, named by the run's id, in Igor's state directory. Igor SHALL remove a run's
home when the run ends.

#### Scenario: A worker user's home lasts across runs

- **WHEN** a worker running as the worker user of role `generalist` leaves `~/.gitconfig` in its
  home, and Igor later runs another worker of `generalist` as that user
- **THEN** the later worker's `HOME` is the same home, and `~/.gitconfig` is still there

#### Scenario: A run's home is named by its id in the state directory

- **WHEN** an `igor run` of the role `generalist` with run id `r1` starts a call in the worker's
  home
- **THEN** that call's `HOME` is a directory in Igor's state directory whose name holds `r1`;
  `<state directory>/home/generalist-r1` is one such path

### Requirement: An igor run removes what a crashed run of its role left

Each `igor run` SHALL pick a run id and, while it runs, hold an exclusive lock on its own file,
`<role>-<run id>.lock`, in Igor's state directory, which the system frees when its process ends.
Before its first cycle, an `igor run` SHALL remove the run directories of each earlier run of its
role whose lock it can take, and then that lock's file, and nothing of a run whose lock it cannot
take. `igor run --plan` SHALL remove nothing an earlier run left.

#### Scenario: A crashed run's home and plugin directory are removed

- **WHEN** an `igor run` of `generalist` crashes, leaving its home and the plugin directory it
  assembled, and a later `igor run` of `generalist` starts
- **THEN** the later run takes the crashed run's lock, and at its start removes both and then the
  crashed run's lock file

#### Scenario: A crashed run's triage directory is removed

- **WHEN** an `igor run` of `generalist` crashes during a triage call, leaving that call's `HOME`
  in the state directory, and a later `igor run` of `generalist` starts
- **THEN** the later run removes that directory at its start, with the crashed run's home

#### Scenario: A live run's home is left alone

- **WHEN** an `igor run` of `generalist` starts while another `igor run` of `generalist` is still
  running
- **THEN** it cannot take the other run's lock, and removes nothing of that run's

#### Scenario: A plan removes nothing an earlier run left

- **WHEN** a person runs `igor run generalist --plan`, and Igor's state directory holds the home
  and the plugin directory, both of which a run keeps there, of an earlier run of `generalist`
  that crashed
- **THEN** the plan removes neither

### Requirement: A run whose lock file was removed picks another id

After it locks its file and before it makes any run directory, an `igor run` SHALL check that the
file it locked is still the one at the lock file's path. Where it is not, the run SHALL pick another
run id and lock a new file.

#### Scenario: A lock file removed before it was locked is not used

- **WHEN** an `igor run` creates its lock file, and before it locks the file, another `igor run` of
  the role, cleaning up after crashed runs, takes that free lock and removes the file
- **THEN** the first run picks another run id and locks a new file, before it makes any run
  directory

### Requirement: Under igor run, triage runs in an empty home of its own

Under `igor run`, Igor SHALL run each triage call with `HOME` set to a new, empty directory in the
state directory, named with the run's id, and SHALL remove it after the call. Triage SHALL NOT
run with the `HOME` Igor started with, because the person's hooks and `CLAUDE.md` there would load
into it.

#### Scenario: Triage under igor run does not load the person's Claude Code setup

- **WHEN** the person's own `~/.claude` holds a hook and a `CLAUDE.md`, and `igor run` triages an
  item
- **THEN** the triage call's `HOME` is a new, empty directory under the state directory whose name
  holds the run's id
- **AND** the hook does not run and that `CLAUDE.md` does not load
- **AND** the directory is gone once the call ends

### Requirement: Igor follows no link when it resets, removes or copies the worker's files

Igor SHALL replace `~/.claude` and `~/.claude.json` in a reset, and remove a run's run directories,
without following any link in them, so it removes a link and never what it names. Igor SHALL write
each session log copy to a file it creates new, failing where any entry already has that path, and
SHALL follow no link in doing so.

#### Scenario: A link in a run's home is removed, not followed

- **WHEN** a worker in same-user mode leaves in the run's home a link to a file the person owns,
  and the run ends
- **THEN** the run's home is gone, and the file the link named is unchanged

#### Scenario: A link the worker made in place of ~/.claude is removed by the reset, not followed

- **WHEN** a worker in same-user mode replaces `~/.claude` with a link to a directory the person
  owns, and Igor then resets the home
- **THEN** the reset removes the link and writes a fresh `~/.claude` from the template
- **AND** the directory the link named is unchanged

#### Scenario: A link planted at a log copy's path is not written through

- **WHEN** a link to another file already sits where Igor would write a session log copy
- **THEN** Igor does not write through the link, and the file it names is unchanged
- **AND** the run's record says the log was not copied

### Requirement: Every model step in the worker's home starts from Igor's template

Before every model step in the worker's home, Igor SHALL replace `~/.claude` and `~/.claude.json`
with a fresh copy of a template in Igor's installation, keeping nothing, a stored login included.
Igor SHALL reset nothing else in the home, and nothing between one step's calls. The template SHALL
hold a `~/.claude/settings.json` of `{}`, no skills or `CLAUDE.md`, and a `~/.claude.json` of
`{"hasCompletedOnboarding": true}`.

#### Scenario: A later call does not load what an earlier one wrote

- **WHEN** a worker writes a hook, a `CLAUDE.md` or a skill under `~/.claude`, and an MCP server
  into `~/.claude.json`
- **AND** no process the worker started is still running
- **AND** Igor later starts another model step in that home
- **THEN** that step's `~/.claude` and `~/.claude.json` hold only what the template holds
- **AND** the hook does not run, and neither that `CLAUDE.md`, that skill nor that MCP server
  loads

#### Scenario: A stored login does not survive the reset

- **WHEN** the worker's home holds `~/.claude/.credentials.json` and Igor resets `~/.claude`
- **THEN** that file is gone
- **AND** the next call in that home authenticates with its seat's token, from its environment

#### Scenario: Under igor run, the reset leaves alone a login stored outside the home

- **WHEN** `igor run` starts a call, such as one in the worker's home with `IGOR_RUN_TOKEN` in its
  environment, and the developer's own login is stored where setting `HOME` does not move it,
  such as in the macOS Keychain
- **THEN** the reset leaves that login where it is, since it resets only `~/.claude` and
  `~/.claude.json`

#### Scenario: The rest of the home persists

- **WHEN** a task leaves `~/.gitconfig` and a file a repository's tests cache under `~/.cache` in
  the worker's home
- **AND** Igor starts the next task in that home
- **THEN** each of those files is still there

#### Scenario: The reset leaves exactly the template's files

- **WHEN** Igor resets the worker's home
- **THEN** `~/.claude` holds `settings.json`, whose content is `{}`, and no skill or `CLAUDE.md`
- **AND** `~/.claude.json` holds `{"hasCompletedOnboarding": true}`

#### Scenario: A step's resumed call finds its session

- **WHEN** a model step writes its reader goals in a first `claude -p`, and Igor then runs
  `claude -p --resume` for that step's session in the same home
- **THEN** Igor does not reset the home between the two calls
- **AND** the resumed call continues the first call's session

### Requirement: Nothing a step left running survives into the next reset

Before every reset of the worker's home, unless the worker runs in same-user mode, Igor SHALL end
every process the worker's earlier model steps started, so that none writes in the home after the
reset; with a worker user, a local host does this by the kill *A worker user's processes are killed
before each reset* states. In same-user mode Igor SHALL kill nothing before a reset, because ending
every process of the user Igor runs as would end Igor and the person's own processes.

#### Scenario: A process a step left running has ended before the next reset

- **WHEN** a model step in the worker's home starts a process that keeps running after the step
  exits, and the worker does not run in same-user mode
- **AND** Igor then resets that home for its next model step
- **THEN** that process has ended before the reset begins

#### Scenario: Same-user mode does not end a process that left the worker's group

- **WHEN** an `igor run` in same-user mode runs a worker that starts a process that calls
  `setsid()` and keeps running after the worker exits
- **THEN** Igor does not kill that process before the next reset

### Requirement: A worker user's processes are killed before each reset

With a worker user, before every reset of its home, Igor SHALL run the kill of #175's *A kill
reaches the worker's whole process tree*, which ends every process the worker user owns after its
`sudo` check; this is how a local host meets *Nothing a step left running survives into the next
reset*. Where #175's `sudo` check is refused and the kill is skipped, the run SHALL fail as #175's *A kill by worker user follows a check that sudo allows it* says, and no reset
follows.

#### Scenario: A process that escaped its group is killed before the next reset

- **WHEN** a worker running as a worker user starts a process that calls `setsid()` and keeps
  running after the worker exits
- **THEN** Igor kills it before the next reset in that user's home, the one before the next
  model step there

#### Scenario: No reset follows a refused check

- **WHEN** `sudo` refuses #175's check before a reset of a worker user's home
- **THEN** the run fails, and Igor does not reset that home

### Requirement: The worker's session log outlives the reset

When a model step in the worker's home exits, Igor SHALL copy its session log to the state directory
before the next reset, redacted, readable only by Igor's user. A step's *session log* is every file
Claude Code wrote for its session under `~/.claude/projects/`: the session's own file, and those of
each subagent it started.

#### Scenario: The record points at a log the reset did not delete

- **WHEN** a worker exits and Igor then resets its home for a later call
- **THEN** a copy of the worker's session log is in Igor's state directory, readable by Igor's
  user alone
- **AND** the run's record in the execution log names that copy by its path relative to the
  state directory, so it names no home directory or user name, and the reset left the copy in place
- **AND** that record is in the execution log on the state branch, the git branch in the lore
  repository where Igor keeps its records, not in the state directory on Igor's host

#### Scenario: A subagent's log is copied with its step's

- **WHEN** a worker starts a subagent, and exits
- **THEN** the state directory holds a copy of the worker's own session file and of the subagent's

#### Scenario: A resumed call continues its step

- **WHEN** a model step in the worker's home resumes, with `claude -p --resume`, the session of
  its first call, as #153's step that writes a post does
- **THEN** the first call and the resumed call are one model step, so Igor copies one session log
  for them, after the resumed call exits

#### Scenario: Every step's session log is copied

- **WHEN** the worker exits, and two more model steps, such as #153's bug hunt and prose pass, then
  run in the same home, each after a reset
- **THEN** the state directory holds a copy of each of the three steps' session logs
- **AND** the run's record names each copy beside its step's session id

#### Scenario: A token the worker printed is redacted in the copy

- **WHEN** a worker runs `env`, which prints its seat's token into the session log, and exits
- **THEN** the copy in Igor's state directory holds `[redacted]` where the log held the token,
  since Igor redacts each copy with credential redaction, as #217 defines it in *Credential
  redaction replaces every credential the Igor knows*, where *the Igor* is a running Igor process

### Requirement: A session log is read without trusting what the worker left there

Igor SHALL read each file of a session log as the user the worker runs as, following no link in its
path below `~/.claude/projects/`. It SHALL NOT wait on a file that blocks, such as a named pipe, and
SHALL copy only a regular file with one hard link.

#### Scenario: A session log the worker replaced with a link is not copied

- **WHEN** a worker running as a worker user replaces its session log with a symbolic link, or a
  hard link, to another file the worker user can read
- **THEN** Igor copies nothing through the link
- **AND** the run's record says the log was not copied

#### Scenario: A link in place of a directory is not followed

- **WHEN** a worker replaces a directory of its session log's path below `~/.claude/projects/`, such
  as `<session id>/subagents`, with a symbolic link
- **THEN** Igor copies nothing through the link
- **AND** the run's record says that the step's session log files under that directory were not copied

#### Scenario: A worker user's session log is read as that user

- **WHEN** a worker running as a worker user exits
- **THEN** Igor reads its session log as that user, through #175's spawn, not as Igor's own user

#### Scenario: A session log the worker replaced with a FIFO is not copied

- **WHEN** a worker, with a worker user or in same-user mode, replaces its session log with a named
  pipe and exits
- **THEN** Igor's copy does not wait on the pipe, and copies nothing
- **AND** the run's record says the log was not copied

### Requirement: The execution log names each session log copy

The execution log SHALL name each session log copy by its path relative to the state directory, with
its step's session id. Where a file of a session log was not copied, it SHALL say so.

#### Scenario: A file that was not copied is said to be missing

- **WHEN** Igor copies a worker's own session file, and does not copy a subagent's because the worker
  replaced it with a link
- **THEN** the run's record names the first copy, and says that the subagent's file was not copied

### Requirement: Igor deletes an item's earlier session log copies when an execution of it ends

When an execution of an item ends, Igor SHALL delete the log copies of each execution of it started
earlier that has ended or whose process stopped. Igor SHALL find copies by listing its state
directory, not the execution log, and delete only regular files.

#### Scenario: An execution's log copies last until the item's next execution ends

- **WHEN** an execution of an item ends, and a later execution of the same item ends
- **THEN** Igor deletes the first execution's log copies, and keeps the later one's
- **AND** the record may then name a copy Igor has deleted

#### Scenario: A later model step of the same execution deletes nothing

- **WHEN** an execution of an item makes several model steps, and one of them exits
- **THEN** Igor keeps the copies of the execution's earlier steps, also while it waits to start the
  next one

#### Scenario: A running execution's log copies stay

- **WHEN** two executions of one item run at once on one host, and the later one ends first
- **THEN** Igor keeps the earlier execution's log copies, since it is still running

#### Scenario: A crashed execution's log copies go when the next execution ends

- **WHEN** an execution of an item never ends because its Igor process stopped, and a later
  execution of the same item on the same host ends
- **THEN** Igor deletes the stopped execution's log copies, and those of any finished execution
  before it

#### Scenario: A link among the log copies is not followed

- **WHEN** an execution of an item ends, and in Igor's state directory an earlier execution's
  log copy has been replaced by a link to a file elsewhere
- **THEN** Igor leaves the link in place and deletes nothing it points to, since it deletes only
  regular files

#### Scenario: Another host's copies stay until the item ends there

- **WHEN** an execution of an item ends on one host, and earlier executions of the item left
  copies in another host's state directory
- **THEN** those copies stay until an execution of the item ends on that host, and stay for good
  where the item never runs there again

### Requirement: Igor confirms its skills load before its first model call

Unless an `igor run` loads no skills, Igor's first model call SHALL be a startup check: `claude -p
--model haiku --tools "" --plugin-dir <skills_dir> --setting-sources user --strict-mcp-config
--output-format stream-json --verbose`. Igor SHALL refuse to start, exiting 78, unless its
`system/init` event lists `igor:<name>` for each skill in `<skills_dir>/skills/`. Where no event
arrives because the model provider did not answer, it SHALL exit 1 instead, as #82 requires.

#### Scenario: Every installed skill loads

- **WHEN** the `system/init` event lists `igor:<name>` for every skill installed under
  `skills_dir`
- **THEN** Igor starts
- **AND** it reports each skill with the commit of the clone it is in, or as not checked where
  *Igor reports the commit each skill loads from* says so

#### Scenario: A skill that does not load stops the start

- **WHEN** a skill is installed under `skills_dir` but `igor:<name>` is missing from the
  event's `skills` list
- **THEN** Igor refuses to start, naming the skill
- **AND** the process exits with status 78

#### Scenario: Under igor run, a skill that does not load stops the run

- **WHEN** `igor run` makes its startup check against the directory it assembled, and
  `igor:<name>` is missing from the event's `skills` list for a skill linked there
- **THEN** the run refuses to start, naming the skill
- **AND** the process exits with status 78

#### Scenario: No init event stops the start

- **WHEN** the call exits without a `system/init` event, though the model provider answered it, and
  the answer was no server error, request timeout (a 408) or rate limit
- **THEN** Igor refuses to start, saying it could not confirm its skills load
- **AND** the process exits with status 78

#### Scenario: A check that fails after the first cycle has begun is still a refusal

- **WHEN** the check runs after Igor's first cycle has begun, as where no seat could be spent at
  start, and it finds a skill that did not load
- **THEN** the process exits with status 78, a refusal under #82's *A process that refuses to start
  exits with status 78*

#### Scenario: A check the provider did not answer is not a refusal

- **WHEN** the call exits without a `system/init` event, because Igor's host cannot
  reach the model provider, or because the provider answered with a server error, a
  request timeout (a 408) or a rate limit, which #82's *A start failed by an outage or a refused
  credential exits 1* counts as no answer
- **THEN** Igor says it could not reach the model provider to confirm its skills load
- **AND** the process exits with status 1, not 78

#### Scenario: A call that fails after the init event is still judged on its list

- **WHEN** the check's call prints a `system/init` event listing every installed skill and then
  fails, such as on a refused token
- **THEN** the check passes on that list
- **AND** the failure is handled as it would be on any other call of the same kind: as a probe's
  failure where the check is a seat's probe, and otherwise as a gated call's

#### Scenario: The check runs on haiku, with one seat's token

- **WHEN** Igor runs the check
- **THEN** its arguments include `--model haiku` and `--tools ""`, so the call has no tools
- **AND** it runs from an empty directory, with `HOME` set to another empty directory
- **AND** the call's environment holds only `PATH`, the network settings the host is configured
  with, that `HOME` and one seat's token, so no other seat's token and no API key
- **AND** its prompt is one word, such as `ok`, on stdin, as #175's *A prompt reaches claude on
  stdin, never in its arguments* requires
- **AND** the call runs to its end, unless *A startup check still running after two minutes is
  ended* ends it
- **AND** the spend is recorded against that seat, as any call's is

### Requirement: A startup check still running after two minutes is ended

Igor SHALL end a startup check's call, with every process the call started, at the limit #143's *A
seat probe still running after two minutes is ended* sets, whether or not the check is a seat's
probe. It SHALL judge the check on the output that had arrived. Where no `system/init` event
had arrived, it SHALL treat the provider as not having answered, and exit 1 under #82's *A start
failed by an outage or a refused credential exits 1*.

#### Scenario: A check that hangs with no init event exits 1

- **WHEN** the check's call reaches that limit and has printed no `system/init` event
- **THEN** Igor ends the call and says the model provider did not answer the check
- **AND** the process exits with status 1, not 78

#### Scenario: A check that hangs after its init event is judged on its list

- **WHEN** the check's call reaches that limit after printing a `system/init` event that lists
  every installed skill
- **THEN** Igor ends the call, and the check passes on that list

### Requirement: The startup check spends a seat it may probe, or else the gate's

Under `igor serve` the startup check's call SHALL be a probe of a seat due one under #143's *A seat
nothing has read is probed on the Igor server with its own token*, where no rule of #143 holds that
probe off. Otherwise it SHALL spend the seat the budget gate chooses.

#### Scenario: Under igor serve, the check is a reserved seat's first probe

- **WHEN** `igor serve` starts, and its only seat keeps a reserve, a share of each usage window
  held back from Igors (#143), and has no reading
- **THEN** the check's call is that seat's probe, made with no choice by the gate
- **AND** its `rate_limit_event` is recorded as the seat's first reading, from which the gate
  then decides whether to draw on the seat

#### Scenario: The check's probe is recorded and limited as any probe is

- **WHEN** the startup check's call under `igor serve` is a seat's probe
- **THEN** Igor records its `rate_limit_event` as that seat's reading
- **AND** except as *A probe never spawned does not delay a startup check* says, every limit and
  exclusion of a probe applies to it, such as #143's hourly limit and its skip of a seat spending
  extra usage, the paid usage past its plan's limits
- **AND** its working directory and `HOME` are the two directories #143's *A seat probe runs where
  only the Igor can write* creates for a probe

#### Scenario: Under igor serve, a seat with a reading is spent through the gate

- **WHEN** `igor serve` starts, and no seat is due a probe under #143, as when every seat has an
  unexpired reading below the level at which the budget gate stops drawing on it
- **THEN** the check spends the seat the gate chooses for it

#### Scenario: Under igor serve, a seat held off from probing is not waited for

- **WHEN** `igor serve` starts, one seat is due a probe but #143's hourly limit holds it off, and
  another seat has an unexpired reading below the level at which the budget gate stops drawing on it
- **THEN** the check spends the seat the gate chooses, and does not wait for the held-off seat's
  probe

#### Scenario: Under igor serve, a seat in back-off is not waited for

- **WHEN** `igor serve` starts, one seat is in #143's back-off of up to five hours after a probe
  that received no `rate_limit_event`, and another seat has an unexpired reading
  below the level at which the budget gate stops drawing on it
- **THEN** the check spends the seat the gate chooses, without waiting out the back-off

### Requirement: With no seat to spend, Igor starts before its check

Where no seat may be probed and the budget gate names none, Igor SHALL start without its startup
check, and SHALL make the check as soon as a seat may be probed or the gate names one, before any
other model call.

#### Scenario: A single held-off seat with no reading waits

- **WHEN** `igor serve` starts with one seat, and that seat keeps a reserve, has no reading, and
  is in #143's back-off
- **THEN** the gate has no seat to spend, since it draws on a seat that keeps a reserve only once
  the seat has a reading
- **AND** no check runs until that seat may be probed

#### Scenario: No seat to spend, no check yet

- **WHEN** Igor starts, and no seat can be probed and the gate names none, as when the
  provider refused every seat for a usage limit, and each was probed within the hour, so #143's
  hourly limit allows no other probe yet
- **THEN** Igor starts, makes no model call, as #171's *A spend with no seat behind it is not
  made* requires, and runs the check before its first model call once a probe or the gate allows
  one
- **AND** if that check fails, the process exits then, with the status the failure has at a start

### Requirement: Under igor run, the check spends the run's local seat

Under `igor run` the startup check SHALL spend the run's local seat, through the budget gate. It
SHALL run with a new working directory and a new `HOME` in Igor's state directory, and Igor SHALL
remove both after the call.

#### Scenario: The check's seat is the one igor run makes

- **WHEN** `igor run`, which makes no seat probe (#171), makes its startup check
- **THEN** the check spends, through the gate, the run's implicit local seat, the one seat
  `igor run` makes from the token in `IGOR_RUN_TOKEN` (#171)

#### Scenario: Under igor run, the check's directories are under the state directory

- **WHEN** `igor run` makes its startup check
- **THEN** the check's call runs with two new directories under Igor's state directory as its
  working directory and its `HOME`, not under the system's temporary directory

#### Scenario: The `igor run` check leaves no directories behind

- **WHEN** an `igor run` startup check's call ends
- **THEN** its working directory and its `HOME` under Igor's state directory are gone

### Requirement: A startup probe a bad directory blocks stops the start

Under `igor serve`, where the startup check is a seat's probe and #143 does not spawn it because of
a directory, Igor SHALL refuse to start, naming the directory and what is wrong with it, and exit
78. It SHALL refuse also where the seat already has a reading it could start on, because every later
probe would fail the same way until a person fixes the directory.

#### Scenario: A probe #143 does not spawn stops the start

- **WHEN** the startup check is a seat's probe under `igor serve`, and #143 does not spawn it,
  because a directory fails #143's *Every directory above a seat probe is checked before it is
  spawned* or one of the probe's own two directories cannot be created
- **THEN** Igor refuses to start, naming that directory and what is wrong with it, rather than
  wait for a later seat probe
- **AND** the process exits with status 78

#### Scenario: A blocked hourly probe stops the start though its seat has a reading

- **WHEN** the startup check is the hourly probe #143 makes of a seat whose reading keeps
  the gate from starting work on it, and #143
  does not spawn it because of a directory
- **THEN** Igor refuses to start, naming that directory and what is wrong with it

### Requirement: A probe never spawned does not delay a startup check

A probe that #143's *A seat probe not spawned is recorded as one that errored* marks as not spawned
SHALL NOT delay a startup check, as an exception to #143's *The hourly limit and the five-hour
back-off hold a seat probe off*. No call was made, so there is nothing to limit.

#### Scenario: A person who fixes the directory gets the check at once

- **WHEN** Igor refused to start because a directory kept it from spawning the startup check's probe
  of a seat with no reading, and a person fixes the directory and starts Igor again a minute later
- **THEN** Igor makes the startup check at once, as a probe of that seat

#### Scenario: A probe a running Igor could not spawn does not delay the next check

- **WHEN** a running Igor recorded a probe as not spawned an hour and a half ago, and a person fixes
  the directory and restarts Igor
- **THEN** the startup check is made at once, with no wait for the five-hour back-off

#### Scenario: A probe that was made still delays the check's probe

- **WHEN** Igor starts, and a probe of its only seat was spawned half an hour ago
- **THEN** #143's hourly limit holds the startup check's probe of that seat off, as it holds any

### Requirement: Igor refuses a skills directory that is empty or holds more than skills

Where Igor makes a startup check, before its call, Igor SHALL refuse to start, naming the path and
exiting with status 78, when `<skills_dir>/skills/` is missing or holds no skill, when
`skills_dir` holds any entry besides `.claude-plugin/` and `skills/`, when `.claude-plugin/` holds
anything besides `plugin.json`, or when `plugin.json` holds any key besides `name`, `version` and
`description`.

#### Scenario: An empty skills directory stops the start

- **WHEN** `<skills_dir>/skills/` is missing, is empty, or holds only entries with no `SKILL.md`
- **THEN** Igor refuses to start, naming that path, and makes no call
- **AND** the process exits with status 78

#### Scenario: A plugin directory that holds more than skills stops the start

- **WHEN** `skills_dir` holds a `hooks/` directory, or `plugin.json` holds a `hooks` key
- **THEN** Igor refuses to start, naming what it found, and makes no call
- **AND** the process exits with status 78

#### Scenario: A manifest key other than name, version and description stops the start

- **WHEN** `plugin.json` holds an `mcpServers` key beside `name`
- **THEN** Igor refuses to start, naming `mcpServers`, and makes no call
- **AND** the process exits with status 78

#### Scenario: A manifest directory that holds more than plugin.json stops the start

- **WHEN** `<skills_dir>/.claude-plugin/` holds `hooks.json` beside `plugin.json`
- **THEN** Igor refuses to start, naming `hooks.json`, and makes no call
- **AND** the process exits with status 78

### Requirement: Igor reports the commit each skill loads from

Igor SHALL report, for each skill, the commit of the git clone its entry resolves to, and SHALL say
that it did not compare the skill's files with that commit. Where *Igor reads a commit only in
root's clones or its own* leaves a commit unread, Igor SHALL report it as not checked, and the
startup check still passes where every skill is listed.

#### Scenario: Each skill is reported with its commit

- **WHEN** every installed skill loads, and each skill's entry resolves into a git clone Igor
  trusts
- **THEN** Igor reports each skill with its clone's commit
- **AND** where Igor writes the commit, it says that the skill's files were not compared with it

### Requirement: Igor reads a commit only in root's clones or its own

Igor SHALL turn git's file-system monitor off for every command that reads a skill's commit. For a
clone root owns, Igor SHALL trust that clone (`safe.directory`) for that one command, without
changing the service user's git configuration. Igor SHALL run no git command in a clone owned by a
user other than root or the user it runs as.

#### Scenario: A root-owned clone's commit is read

- **WHEN** every installed skill loads, and the clone a skill's entry resolves to is owned by
  root while Igor runs as its service user
- **THEN** Igor reports that skill with the clone's commit
- **AND** the command that reads it names the clone in git's `safe.directory`, without which git
  refuses to work in a clone another user owns
- **AND** the service user's `~/.gitconfig` is unchanged

#### Scenario: A trusted clone's commit is read with git's file-system monitor off

- **WHEN** Igor reads the commit of a root-owned clone whose configuration sets `core.fsmonitor`
  to a program
- **THEN** the command that reads it passes `-c core.fsmonitor=false`, and that program does not
  run

#### Scenario: A clone Igor's own user owns is read without trust

- **WHEN** every installed skill loads, and the clone a skill's entry resolves to is owned by the
  user Igor runs as, as under `igor run`'s fallback
- **THEN** Igor reports that skill with the clone's commit
- **AND** the command that reads it passes no `safe.directory` option, and passes
  `-c core.fsmonitor=false`

#### Scenario: A clone another user owns is not trusted

- **WHEN** every installed skill loads, and the clone a skill's entry resolves to is owned by a
  user who is neither root nor the user Igor runs as
- **THEN** Igor starts
- **AND** it reports that skill's commit as not checked, having run no git command in that clone

#### Scenario: An unreadable commit is reported as not checked

- **WHEN** every installed skill loads, but the commit of one skill's files cannot be read, or
  its entry is not in a git clone
- **THEN** Igor starts
- **AND** it reports that skill's commit as not checked
