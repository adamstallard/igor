## ADDED Requirements

### Requirement: A spec-check script that cannot run is an occurrence without a handoff

`two-phase-workflow` names a cure key for a spec-check script that could not run. Under
`igor serve`, when the script could not run, the loop SHALL post no handoff, and SHALL append
under that key a condition row of kind `check` with `met: true`, which records that the fault was
seen. How such a row counts is in *A check row of the spec-check condition counts but starts no cooldown*. The key's scope SHALL be the role's
instance, its processes on the host where the script could not run.

#### Scenario: A missing spec-check becomes a condition with no handoff posted

- **WHEN** spec-check's script could not run as many times as the count of handoffs that
  opens a condition under one cure key, and no handoff was posted for it
- **THEN** the condition for that key opens, and the role's processes on the host that lacks
  the script take no new item
- **AND** the stop names as its cure installing spec-check and an `openspec` no older than
  the script needs

#### Scenario: A loop under `igor run` counts nothing when the script is missing

- **WHEN** a loop that a person started with `igor run`, whose runs name no instance, cannot
  run spec-check's script
- **THEN** that loop writes no entry under the key, and each later cycle of that loop tries the
  script again

### Requirement: A cycle on which the script runs ends the spec-check key's count

While no condition is open under the spec-check cure key, a cycle on which an instance calls
spec-check's script and it runs SHALL end that instance's count under the key, by a
`check` row with `met: false` that the loop appends under the key. No other event SHALL end that count, not even the clean run that ends an instance's count under
*A failed worker spawn is a condition on its instance*, since a clean run need not call the
script. Nor SHALL the script's running end another key's count.

#### Scenario: A cycle on which the script runs ends the count

- **WHEN** the script could not run on one cycle of an instance, the instance calls it on a
  later cycle and it runs, and on a cycle after that it cannot run again
- **THEN** the count under the spec-check key starts again at one with that last failure, so
  the two failures open no condition
- **AND** a cycle on which the instance does not call the script leaves the count as it was

### Requirement: An open spec-check condition clears on a passing check at a cycle's start

The spec-check condition SHALL clear only where a cycle of its instance starts by finding
spec-check's script and an `openspec` new enough for it; that cycle SHALL append a `check` row
with `met: false`, which clears the condition and ends the count under the key. The condition
takes no probe (*The spec-check condition has no probe and no cooldown*).

#### Scenario: Installing spec-check clears the condition at the next cycle

- **WHEN** the spec-check condition is open on an instance, and a person installs spec-check's
  script and an `openspec` new enough on its host
- **THEN** the instance's next cycle finds both at its start, as `two-phase-workflow`'s *A script
  that lacks the `openspec` it needs counts as a script that cannot run* checks them, and the
  condition clears
- **AND** the cycle records the clear in the execution log, from which every process rebuilds
  the condition
- **AND** no item is taken as the condition's probe

#### Scenario: A failed check at a cycle's start keeps the condition open and counts nothing

- **WHEN** the spec-check condition is open, and a cycle's start still finds no script
- **THEN** the condition stays open, and the failed check is no occurrence under the key

#### Scenario: A role the spec-check condition stops leaves the service running

- **WHEN** the spec-check condition stops the instance that an `igor serve` process serves
- **THEN** the process goes on running its cycles, as *An open condition never ends a running
  service* requires, and lets no item through as a probe
- **AND** the instance takes items again from the cycle of its own whose start finds the script
  and an `openspec` new enough for it, with no restart of the process

#### Scenario: A run already under way does not clear the spec-check key

- **WHEN** a condition is open under the spec-check cure key, and a run begun before it opened
  calls the script and it runs
- **THEN** the condition stays open until a cycle's start finds the script and `openspec`

### Requirement: A check row of the spec-check condition counts but starts no cooldown

Each `check` row with `met: true` recorded under the spec-check key
SHALL count as one occurrence of that key and SHALL start no cooldown, though *A row that starts
a cooldown is its occurrence row* has a `check` row opening a condition start one, and though
*A condition that recurs stops the affected scope from taking new work* counts only handoffs and
failed answers.

#### Scenario: The row that opens the spec-check condition starts no cooldown

- **WHEN** a `check` row under `instance:dev@host-a:spec-check` opens the condition
- **THEN** the condition is open with no cooldown and no probe due, and the row counts as one
  occurrence

### Requirement: The spec-check condition has no probe and no cooldown

The spec-check condition SHALL take no probe, no held mention as its probe and no cooldown, and
SHALL clear only as *An open spec-check condition clears on a passing check at a cycle's start*
says. These are exceptions to *A condition clears by not recurring, and a probe is
what observes that*, *No recurrence count or cooldown is fixed here* and `directed-interaction`'s
*A held mention probes the condition that paused its role*.

#### Scenario: A held mention is not the spec-check condition's probe

- **WHEN** the spec-check condition is open on an instance, and a mention held because of it is
  the earliest posted of the mentions held
- **THEN** the mention is not taken as a probe, and stays held until the condition clears

### Requirement: While a condition stops the role, a resume is tried only as its probe

While an open condition stops a role or its instance from taking items, resuming a role's
artifact for a read, revision or phase two SHALL count as taking an item, which a stopped role
does only as its probe, after any held mention *A held mention probes the condition that paused its role* has chosen as that probe.

#### Scenario: Waiting reads are not all tried while the condition is open

- **WHEN** a condition on the role's seats is open and three artifacts wait for their reads
- **THEN** each cycle that takes a probe resumes one of the three, and no cycle resumes a
  second beside its probe while the condition is open
- **AND** were the open condition one that takes no probe, such as the spec-check condition on
  the role's instance, no cycle would resume any of them until it cleared

#### Scenario: A held mention probes ahead of a waiting resume

- **WHEN** an unset seat token stops the role, a read waits for its resume, and a mention is
  held because the role is stopped
- **THEN** the held mention is the condition's next probe, ahead of that waiting read

### Requirement: No answer-only or filing mention is held for the spec-check condition

Where only the spec-check condition, alone or beside conditions about a refused command, would hold a
mention, the loop SHALL send it to triage, and hold it only where triage gives it work beyond
answering or filing an issue. A mention that #257 allows only an answer SHALL NOT be held for that condition or a refused command. This is an exception to *A held mention is held for the
highest-ranked of its causes*.

#### Scenario: A question asked on a host without spec-check is answered

- **WHEN** the spec-check condition stops the role's instance on a host, and someone with write
  access mentions the Igor, on an item that instance watches, asking a question
- **THEN** triage gives it only an answer, and it is not held, gets no pause reply, and is answered

#### Scenario: Another cause still holds a mention back

- **WHEN** the spec-check condition stops an instance, every seat of the role has an unset token, and
  someone asks the Igor a question
- **THEN** the mention is held because no seat can be used, as it would be without the spec-check condition

### Requirement: A mention held for the spec-check condition gets the pause reply

A mention held only for the spec-check condition, or for it and conditions about a refused command,
SHALL get the pause reply, unless `conversation_share` is 0 or the mention was already told, after the
condition opened, that this share is spent.

#### Scenario: Work asked for on a host without spec-check waits, and the person is told

- **WHEN** the spec-check condition alone stops an instance, and triage gives a mention there work on an
  issue
- **THEN** the mention is held, and the person gets the pause reply

#### Scenario: A person already told that the share is spent gets no pause reply

- **WHEN** the spec-check condition holds a mention, and the Igor had already told the person who wrote it,
  after the condition opened, that `conversation_share` is spent
- **THEN** the mention is held with no pause reply

#### Scenario: A role with no conversation share gives no pause reply

- **WHEN** the role's `conversation_share` is 0, and the spec-check condition holds a mention
- **THEN** the mention gets no pause reply

### Requirement: An answer-only or filing run under the spec-check condition settles nothing

As an exception to *A condition that recurs stops the affected scope from taking new work* and
*A run that claims nothing is held to every condition but a refused command's*, the run of a mention that #257 allows only an answer, or to
which triage gives only an answer or a filing, SHALL neither be stopped
by the spec-check condition nor have its row counted under that key or clear it: the run needs
no spec-check script.

#### Scenario: An answer given on a host without spec-check counts nothing

- **WHEN** the spec-check condition stops an instance, and triage gives a mention there only
  an answer
- **THEN** the answering run starts and replies
- **AND** its row neither counts toward the condition nor clears it

#### Scenario: A filing request on a host without spec-check is filed

- **WHEN** the spec-check condition stops an instance, and someone with write access asks the
  Igor to file an issue on an item that instance watches, and triage gives the mention a filing
- **THEN** the issue is filed and the mention answered, with no pause reply
- **AND** the filing run's row neither counts toward the condition nor clears it

### Requirement: The listing says what clears a spec-check condition

For an open spec-check condition, the listing of `igor conditions` SHALL show its recurrence
count and no probe time, and SHALL say that a cycle of the condition's instance that starts by
finding spec-check's script and an `openspec` new enough clears it, as *The listing shows each
condition as its kind defines it* requires for each kind.

#### Scenario: A spec-check condition says a passing check at a cycle's start clears it

- **WHEN** `instance:dev@host-a:spec-check` is open
- **THEN** the listing shows its count and no probe time, and says that a cycle on `host-a`
  that starts by finding spec-check's script and an `openspec` new enough clears it
