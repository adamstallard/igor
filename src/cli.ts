#!/usr/bin/env node
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Command } from 'commander'
import { configFindings, loadConfig, localConfig, type Config } from './config.js'
import { initialize, renderInit, INIT_TARGETS } from './init.js'
import { uniqueId } from './id.js'
import { scoreEntry } from './scoring.js'
import {
  loadAll,
  rejectedIds,
  takenIds,
  writeEntry,
  serialize,
  createTarget,
  ENTRIES_DIR,
} from './store.js'
import { eligibleToPropose, idsOnDefaultBranch, propose, upstreamHoldsTheName, ProposeError } from './propose.js'
import { reconcile, promoteInPlace, renderReconciliation } from './reconcile.js'
import { actAs } from './gh.js'
import { canMint, canWriteWorkflows, startApp, type AppSession } from './app.js'
import { claimRequested, contradictoryRunFlags } from './flags.js'
import { explainRole, loadRole, rolesFrom, RoleError, runnableRoles, type Role } from './role.js'
import { catchUpItem, honourIdleStop, passesMark, planCycle, runItem, UNTRIAGED_NO_SEAT, type CycleCandidate, type CycleReport, type ItemRun } from './loop.js'
import { LastResort, working } from './probe.js'
import { waitingNotice } from './claiming.js'
import { addSeat } from './seat-add.js'
import { terminalOn } from './terminal.js'
import { renderProgress } from './execute.js'
import { serve, untilSignalled } from './serve.js'
import { printable } from './printable.js'
import { GitHubTracker, GitHubCodeHost } from './github-adapter.js'
import type { Candidate } from './adapter.js'
import { laneVerdict, staleOwnArtifact, universalSkip } from './predicate.js'
import { noteHandoff, shouldDefer } from './deferred.js'
import { noCapacity } from './handoff.js'
import { CloneProvider } from './worktree.js'
import { BudgetError, loadLogForReport, roleReserves, renderBudget, renderCredentials, usableSeats } from './budget.js'
import { describeCondition, describeForCycle, describeForListing } from './conditions.js'
import { loadObservations } from './capacity.js'
import { readForAPerson } from './lore-read.js'
import { RUN_TOKEN } from './seat-token.js'
import { evaluate, notRead } from './evaluate.js'
import { wire } from './wiring.js'
import { readLog } from './state.js'
import { repoFromCheckout } from './github.js'
import { staleBuildWarning } from './staleness.js'
import { endFailedStart, FailedStart, isReported, startChecks } from './start.js'
import { provenanceFromCitations } from './entry.js'
import type { Entry, Status } from './entry.js'

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

const program = new Command()
program
  .name('igor')
  .description('Teammates that find their own work, claim it where people can see, and hand off cleanly')
  .option('-c, --config <path>', 'path to igor.config.yaml')

program
  .command('create')
  .description('Scaffold an entry and assign its id')
  .requiredOption('--claim <text>', 'the lesson, in a sentence or two')
  .requiredOption('--prose <text>', 'when this applies, in prose')
  .requiredOption('--author <name...>', 'who is asserting this; give several to cite a cluster of comments')
  .option('--url <url...>', 'source url, one per --author positionally; omit for hand-authored citations')
  .option('--at <date...>', 'ISO date, one per --author positionally; defaults to today when omitted')
  .option('--scope <scope>', 'global | role:<name> | project:<name>', 'global')
  .option('--path <glob...>', 'path predicate; repeatable')
  .option('--status <status>', 'provisional | active | deprecated', 'provisional')
  .option('--body <text>', 'reasoning and exceptions')
  .option('--into <dir>', `write the entry to <dir>/${ENTRIES_DIR}/ as a candidate, not to the store`)
  .action(async (opts) => {
    const config = loadConfig(program.opts()['config'])
    const upstream = await idsOnDefaultBranch(config.destination)
    const target = createTarget(config.destination, opts.into, upstream.ids)
    const id = uniqueId(opts.claim, target.taken)
    if (upstream.unread !== undefined) {
      process.stderr.write(
        `! ${config.destination} could not be read at its default branch, so ${id} is gated ` +
          `against this checkout alone — ${upstream.unread}\n`,
      )
    }
    const spokenFor = upstreamHoldsTheName(opts.claim, id, upstream, target.checkout)
    if (spokenFor !== undefined) process.stderr.write(spokenFor)
    const entry: Entry = {
      id,
      claim: opts.claim,
      scope: opts.scope,
      status: opts.status as Status,
      conditions: {
        ...(opts.path ? { paths: opts.path as string[] } : {}),
        prose: opts.prose,
      },
      provenance: provenanceFromCitations(
        opts.author as string[],
        opts.url as string[] | undefined,
        opts.at as string[] | undefined,
        today(),
      ),
      supersedes: [],
      body: opts.body ?? '',
    }
    const file = writeEntry(target.dir, entry)
    process.stdout.write(`${id}\n${file}\n`)
    if (entry.status === 'provisional') {
      // Only active entries fire, so a provisional entry sitting on main does nothing and
      // says nothing about why. Name the next step rather than leaving that silent, and where
      // the entry landed in the store say that propose will not take it from there.
      const next = opts.into
        ? `Run:\n  igor propose --from ${opts.into}\n`
        : `It is in the store, though, and propose only takes candidates from\n` +
          `outside it. Write candidates with --into <dir>, then:\n` +
          `  igor propose --from <dir>\n`
      process.stdout.write(`\nprovisional — it will not fire until reviewed.\n${next}`)
    }
  })

program
  .command('validate')
  .description('Report every invalid entry in the store')
  .action(() => {
    const config = loadConfig(program.opts()['config'])
    const loaded = loadAll(config.destination)
    const bad = loaded.filter((l) => l.errors.length > 0)

    for (const item of bad) {
      process.stdout.write(`${item.file}\n`)
      for (const error of item.errors) {
        process.stdout.write(`  ${error.field || '(root)'}: ${error.message}\n`)
      }
    }

    if (bad.length === 0) {
      process.stdout.write(`${loaded.length} entries, all valid\n`)
      return
    }
    process.stdout.write(`\n${bad.length} of ${loaded.length} entries invalid\n`)
    process.exitCode = 1
  })

program
  .command('list')
  .description('Show entries with support and newest evidence, derived from provenance')
  .option('--scope <scope>', 'filter by scope')
  .action((opts) => {
    const config = loadConfig(program.opts()['config'])
    const loaded = loadAll(config.destination)
    const entries = loaded
      .map((l) => l.entry)
      .filter((e): e is Entry => e !== undefined)
      .filter((e) => (opts.scope ? e.scope === opts.scope : true))

    if (entries.length === 0) {
      process.stdout.write('no entries\n')
      return
    }

    for (const entry of entries) {
      const s = scoreEntry(entry, { experts: config.experts })
      const expert = s.expertSupport > 0 ? ` expert:${s.expertSupport}` : ''
      process.stdout.write(
        `${entry.status.padEnd(11)} support:${String(s.support).padEnd(4)} newest:${s.newestAt ?? '(none)'}${expert}  ${entry.id}\n` +
          `            ${entry.scope}  ${entry.claim.replace(/\s+/g, ' ').trim()}\n`,
      )
    }

    const invalid = loaded.filter((l) => l.errors.length > 0).length
    if (invalid > 0) {
      process.stdout.write(`\n${invalid} invalid entries not shown — run validate\n`)
    }
  })

program
  .command('propose')
  .description('Open a pull request per dominant author proposing candidate entries')
  .requiredOption('--from <dir>', 'store-shaped directory holding candidates in <dir>/entries/')
  .action(async (opts) => {
    const config = loadConfig(program.opts()['config'])

    // Two very different mistakes both produce an empty candidate list, and the bare
    // "no candidates" they used to share says nothing about which one happened.
    const from = resolve(opts.from)
    if (!existsSync(join(from, ENTRIES_DIR))) {
      throw new ProposeError(
        `${from} has no ${ENTRIES_DIR}/ directory.\n` +
          `--from takes a store-shaped directory: candidates live in <dir>/${ENTRIES_DIR}/, ` +
          `the same layout as the destination.`,
      )
    }
    const candidates = loadAll(from)
    if (candidates.length === 0) {
      throw new ProposeError(`no entry files in ${join(from, ENTRIES_DIR)}`)
    }
    const bad = candidates.filter((c) => c.errors.length > 0)
    if (bad.length > 0) {
      for (const item of bad) {
        process.stderr.write(`${item.file}\n`)
        for (const e of item.errors) process.stderr.write(`  ${e.field || '(root)'}: ${e.message}\n`)
      }
      throw new ProposeError(`${bad.length} candidate(s) invalid — refusing to propose`)
    }
    const eligible = eligibleToPropose(
      candidates.map((c) => c.entry!),
      takenIds(config.destination),
      rejectedIds(config.destination),
    )
    const entries = eligible.entries
    if (eligible.inStore.length > 0) {
      process.stdout.write(`skipping ${eligible.inStore.length} candidate(s) already in the store\n`)
    }
    if (eligible.rejected.length > 0) {
      process.stdout.write(
        `skipping ${eligible.rejected.length} candidate(s) rejected before: ${eligible.rejected.join(', ')}\n`,
      )
    }

    const outcome = await propose(config, entries, serialize)
    // `entries/` upstream only ever advances through a merged pull request, so an id there
    // that the local pass let through means this checkout is behind, and pulling fixes it.
    if (outcome.skipped.inStore.length > 0) {
      process.stdout.write(
        `behind    ${outcome.skipped.inStore.join(', ')} — in the store upstream but not in this checkout; pull the destination\n`,
      )
    }
    // `rejected/` diverges the other way just as often: `reconcile` writes a rejection into the
    // checkout for somebody to commit, and un-rejecting is deleting that file in a pull request.
    // So the checkout may be behind or ahead here, and telling someone to pull would undo the
    // deletion they are in the middle of landing. Name the state upstream and not a remedy.
    if (outcome.skipped.rejected.length > 0) {
      process.stdout.write(
        `rejected  ${outcome.skipped.rejected.join(', ')} — still rejected on the destination's default branch; that record has to go before these can be proposed again\n`,
      )
    }
    for (const r of outcome.results) {
      const owner = r.reassignedTo
        ? `${r.reassignedTo.join(', ')} (${r.author} is not a collaborator here)`
        : r.author
      process.stdout.write(
        `${r.pr.url}\n  assigned: ${owner}${r.reviewers.length ? `  also drawn from: ${r.reviewers.join(', ')}` : ''}\n  ${r.entries.join(', ')}\n`,
      )
    }
  })

program
  .command('reconcile')
  .description('Promote merged entries, report declines, and flag stale pull requests')
  .option('--stale-after <days>', 'days without activity before a pull request is stale', '7')
  .action(async (opts) => {
    const config = loadConfig(program.opts()['config'])
    const r = await reconcile(config, { staleAfterDays: Number(opts.staleAfter) })

    process.stdout.write(renderReconciliation(r, config.reviewers))
  })

program
  .command('init')
  .description('Write the files a lore repository needs into the repository you are standing in')
  .option(
    '--force [target...]',
    `overwrite exactly the targets named: ${INIT_TARGETS.join(', ')}`,
  )
  // No config is loaded: init runs where there is not one yet, and writes it. A `--config` on
  // the invocation is refused rather than ignored — see `initialize`.
  .action((opts) => {
    const config = program.opts()['config'] as string | undefined
    process.stdout.write(
      renderInit(initialize(process.cwd(), { force: opts.force, ...(config === undefined ? {} : { config }) })),
    )
  })

program
  .command('promote')
  .description(
    'Set provisional entries active in place — a manual repair for an entry already on the ' +
      'default branch without a pull request; reconcile promotes everything else',
  )
  .requiredOption('--by <login>', 'who approved — you, since you are making the judgment')
  .option('--at <date>', 'ISO date of approval', new Date().toISOString().slice(0, 10))
  .option('--only <path...>', 'limit to these entry paths; without it, every provisional entry')
  .action((opts) => {
    const config = loadConfig(program.opts()['config'])
    const promoted = promoteInPlace(config, opts.by, opts.at, opts.only)
    for (const p of promoted) process.stdout.write(`promoted  ${p.id}  by ${p.by} on ${p.at}\n`)
    if (promoted.length === 0) process.stdout.write('nothing to promote\n')
  })

const role = program.command('role').description('Inspect the roles an Igor can be given')

role
  .command('list')
  .description('Show the roles defined in the destination')
  .action(() => {
    const config = loadConfig(program.opts()['config'])
    const names = rolesFrom(config)
    if (names.length === 0) {
      process.stdout.write(`no roles in ${config.destination}/roles\n`)
      return
    }
    for (const name of names) process.stdout.write(`${printable(name)}\n`)
  })

role
  .command('explain')
  .description('Show a role’s effective config and which level each value came from')
  .argument('<name>')
  .action((name: string) => {
    const loaded = loadConfig(program.opts()['config'])
    const config = { ...loaded, budget: usableSeats(loaded.budget) }
    process.stdout.write(`${explainRole(loadRole(config, name), process.env, config.budget)}\n`)
  })

/**
 * Starts acting as the role's GitHub App, or refuses to start, naming why. Runs before any other
 * GitHub call, so nothing `run` or `serve` does reaches GitHub as anyone else: from here every
 * `gh` call carries the App's token, and so do the clones and fetches of the trees it hands out.
 */
async function actAsApp(role: Role, destination: string, warn: (line: string) => void) {
  const session: AppSession = await startApp(
    role.name,
    [...role.sources.map((s) => s.repo), destination],
    process.env,
  )
  for (const warning of session.warnings) warn(warning)
  const token = () => session.tokens.token()
  actAs(token)
  const tracker = new GitHubTracker({ account: session.account, role: role.name })
  const codeHost = new GitHubCodeHost({ canWriteWorkflows: canWriteWorkflows(session.tokens.permissions) })
  return {
    session,
    identity: session.account.login,
    deps: { tracker, codeHost, trees: new CloneProvider(1, token), destination },
  }
}

/** A floor reads as one: a cycle that spent money it cannot account for must not look cheap. */
function triageSpend(report: CycleReport): string {
  const amount = `$${report.triageCostUsd.toFixed(4)}`
  return report.triageCostUnreported > 0
    ? `at least ${amount}; ${report.triageCostUnreported} call(s) reported no cost`
    : amount
}

/**
 * What a cycle left untriaged and why, so it cannot be read as a cycle that found nothing.
 *
 * One line per reason, because they answer differently. Where the gate could use no seat, that is
 * a wait or a fault depending on why, so that group gets the fuller sentence; a seat
 * whose credential would not read already has a failure line carrying what the provider said;
 * and items past the cycle's cap are simply next in line.
 */
function untriagedLines(report: CycleReport): string[] {
  const counts = new Map<string, number>()
  for (const u of report.untriaged) counts.set(u.reason, (counts.get(u.reason) ?? 0) + 1)
  return [...counts].map(([reason, n]) => {
    const why = reason === UNTRIAGED_NO_SEAT && report.heldSeats !== undefined
      ? noCapacity(report.heldSeats)
      : reason
    return `${n} left untriaged — ${why}`
  })
}

/**
 * The condition that stopped the role before triage, where one did. Of the reasons a cycle can be
 * idle, it is the one a configuration change cures, so the line names the key and the cure.
 */
function conditionLines(report: CycleReport): string[] {
  return report.condition === undefined ? [] : [`stopped: ${describeCondition(report.condition)}`]
}

function renderCycle(report: CycleReport, verbose: boolean): string {
  const out: string[] = []
  for (const f of report.failures) out.push(`  ! ${f}`)
  out.push(
    `${report.returned} returned, ${report.fresh} fresh${report.coldStart ? ' (cold start)' : ''}, ` +
      `${report.skippedUniversal} closed, busy or held, ${report.skippedLane} out of lane, ` +
      (report.skippedDeferred > 0 ? `${report.skippedDeferred} awaiting an answer, ` : '') +
      (report.skippedStopped > 0 ? `${report.skippedStopped} stopped, ` : '') +
      (report.skippedUnreadable > 0 ? `${report.skippedUnreadable} unreadable, ` : '') +
      `${report.triaged} triaged (${triageSpend(report)})`,
  )
  if (report.toCatchUp.length > 0) {
    out.push('', `own artifacts that no longer merge (${report.toCatchUp.length}):`)
    for (const c of report.toCatchUp) {
      out.push(`  ${c.candidate.native.padStart(6)}  ${c.reason}`)
    }
  }
  const directed = report.toClaim.filter((c) => c.directed === true)
  if (directed.length > 0) {
    out.push('', `handed to this Igor by a person (${directed.length}), claimed without triage:`)
    for (const c of directed) out.push(`  ${c.candidate.native.padStart(6)}  ${c.reason}`)
  }
  if (report.stopped.length > 0) {
    out.push('', `handed to this Igor and stopped while nothing ran (${report.stopped.length}), label to take off:`)
    for (const c of report.stopped) out.push(`  ${c.candidate.native.padStart(6)}  ${c.reason}`)
  }
  if (report.waiting.length > 0) {
    out.push('', `handed to this Igor but held or in flight (${report.waiting.length}), owed a notice:`)
    for (const c of report.waiting) out.push(`  ${c.candidate.native.padStart(6)}  ${c.reason}`)
  }
  out.push(...conditionLines(report), ...untriagedLines(report))
  if (verbose && report.skipped.length > 0) {
    out.push('', `skipped before any model call (${report.skipped.length}):`)
    for (const s of report.skipped.slice(0, 40)) {
      out.push(`  ${s.candidate.native.padStart(6)}  ${s.reason}  — ${s.candidate.title.slice(0, 56)}`)
    }
    if (report.skipped.length > 40) out.push(`  … and ${report.skipped.length - 40} more`)
  }
  if (report.verdicts.length > 0) {
    out.push('', 'model verdicts:')
    for (const v of report.verdicts) {
      out.push(`  ${v.outcome === 'proceed' ? 'CLAIM' : 'skip '} ${v.candidate.native.padStart(6)}  ${v.candidate.title.slice(0, 52)}`)
      out.push(`         ${v.reason}`)
    }
  }
  return out.join('\n')
}

program
  .command('run')
  .description('One cycle: discover, triage, then claim and work what qualifies')
  .argument('<role>')
  .option('--plan', 'stop after triage — claim nothing, post nothing')
  .option('--limit <n>', 'cap on model calls this cycle', '10')
  .option('--max-items <n>', 'cap on items worked this cycle')
  .option('--since <days>', 'look back this far instead of using the stored watermark')
  .option('--claim <id>', 'work only this item, which a previous run reported it would claim')
  .action(async (name: string, opts) => {
    const { role, destination, identity, deps, wiring } = await startChecks(async () => {
      // Checked first, so that a contradiction costs no network call and no model call.
      const contradiction = contradictoryRunFlags(opts)
      if (contradiction !== undefined) throw new RoleError(contradiction)
      const config = localConfig(loadConfig(program.opts()['config']), process.env)
      const role = loadRole(config, name).role
      process.stdout.write(
        `igor run spends the token in ${RUN_TOKEN}, as seat "${config.budget.seats[0]!.id}". It draws on no seat under seats/.\n`,
      )
      const destination = await repoFromCheckout(config.destination)
      const out = {
        say: (line: string) => process.stdout.write(`  ${line}\n`),
        warn: (line: string) => process.stderr.write(`  ! ${line}\n`),
      }
      const app = await actAsApp(role, destination, out.warn)
      return { ...app, role, destination, wiring: await wire(config, role, destination, out) }
    })
    const { tracker } = deps
    const { gate: gateFor, loreFor, record, returnAfterRefusal, store, stopped, take, watchFor, tend, settleProbes } = wiring

    /**
     * Works one item. Returns `passed over` or `opened` where it did not and the next item may still be
     * worked, and `stopped` where none may. `opened` means that the item was in work when a condition
     * now due opened. `only` says that this cycle can take no other item, and such an item is then worked.
     */
    const work = async (
      item: Candidate, directed = false, since?: string, only = false,
    ): Promise<ItemRun | 'passed over' | 'stopped' | 'opened'> => {
      const gate = await gateFor(item.id, only)
      if (gate.notThisItem === true) {
        process.stdout.write(`\nnot working ${item.id}: ${gate.reason}\n`)
        return 'opened'
      }
      // A condition stops the role before any claim: claimed and then handed back, the item
      // would carry a notification about something only an operator can fix.
      if (gate.condition !== undefined) {
        process.stdout.write(`\nnot working ${item.id}: ${gate.reason}\n`)
        return 'stopped'
      }
      // Read before the bid: a malformed lore entry throws here, and a bid holds the role for minutes.
      const lore = loreFor(item)
      const probe = await take(gate.probes ?? [], item.id, only)
      if (probe === undefined) return 'passed over'
      process.stdout.write(`\nworking ${item.id}  "${item.title}"\n  seat: ${gate.seat ?? '(unenforced)'}\n`)
      // A terminal redraws one line; a log gets a line every few minutes, because the gap this
      // closes is telling a wedged Igor from a working one in `journalctl`, and \r there writes
      // a new record per redraw rather than overwriting anything.
      const live = process.stdout.isTTY === true
      let drawn = false
      const run = await working(probe, () => runItem(deps, item, role, identity, {
        claim: { ...(directed ? { directed: true } : {}), ...(since === undefined ? {} : { since }) },
        budget: gate,
        watch: watchFor(item.id, gate.seat),
        returnAfterRefusal,
        lore,
        store,
        progressMs: live ? 1_000 : 300_000,
        onProgress: (progress) => {
          const line = renderProgress(progress)
          drawn = true
          process.stdout.write(live ? `\r  ${line}\u001b[K` : `  ${line}\n`)
        },
        // The working step prints nothing where progress will overwrite it a second later.
        onStep: (step) => {
          if (step === 'working' && live) return
          if (drawn && live) process.stdout.write('\n')
          drawn = false
          process.stdout.write(`  ${step}…\n`)
        },
      }))
      if (drawn && live) process.stdout.write('\n')
      process.stdout.write(`  ${run.outcome}: ${run.reason}\n`)
      if (shouldDefer(run.outcome, run.handoff, run.cures)) {
        await noteHandoff(destination, item, run.reason).catch(() => undefined)
      }
      if (run.execution) {
        await record(item, run.execution, gate.seat)
        const spent = run.execution.costUsd
        process.stdout.write(spent === undefined ? '  cost not reported\n' : `  cost $${spent.toFixed(4)}\n`)
        if (run.execution.artifact) process.stdout.write(`  ${run.execution.artifact.url}\n`)
      }
      if (!run.spoke && run.outcome !== 'refused' && run.outcome !== 'lost') {
        process.stdout.write('  WARNING: held a claim and left no message — that is a bug\n')
      }
      return run
    }

    if (claimRequested(opts)) {
      const repo = opts.claim.replace(/^github:/, '').split('#')[0]!
      const [item] = (
        await tracker.search({ tracker: 'github', repo, query: `is:issue ${opts.claim.split('#')[1]}` })
      ).filter((c) => c.id === opts.claim)
      if (item === undefined) throw new RoleError(`no open item ${opts.claim}`)

      // Naming an item skips triage — a person directing an Igor is exercising their own
      // judgement, and the lane exists to substitute for one. The universal skips still
      // apply: acting on a closed item, or one already being worked, is not a preference
      // anybody gets to express.
      const universal = universalSkip(item, identity, {
        holder: tracker.holder,
        distinctFromAssignee: tracker.holderField.distinctFromAssignee,
      })
      if (universal) throw new RoleError(`refusing ${item.id}: ${universal.reason}`)
      await tend()

      // An item whose own artifact stopped merging passes the universal skips and is not new
      // work: opening a second pull request for it is the duplication that rule exists to
      // prevent, and the branch is there already, so producing one would simply fail.
      if (staleOwnArtifact(item, identity) !== undefined) {
        const gate = await gateFor(item.id)
        if (gate.condition !== undefined || gate.notThisItem === true) {
          process.stdout.write(`  not catching up ${item.id}: ${gate.reason}\n`)
          return
        }
        const probe = await take(gate.probes ?? [], item.id)
        if (probe === undefined) return
        const run = await working(probe, () => catchUpItem(deps, item, role, identity, {
          budget: gate, store, watch: watchFor(item.id, gate.seat), returnAfterRefusal,
        }))
        process.stdout.write(`  ${run.outcome}: ${run.reason}\n`)
        if (run.execution) await record(item, run.execution, gate.seat)
        await settleProbes()
        return
      }

      const lane = laneVerdict(role.lane, item)
      if (lane.outcome === 'skip') {
        process.stdout.write(`note: outside this role's lane (${lane.reason}) — working it anyway\n`)
      }
      await work(item)
      await settleProbes()
      return
    }

    // A preview writes nothing, and looking after the probes appends rows.
    if (opts.plan !== true) await tend()
    const report = await planCycle(deps, role, {
      identity,
      limit: Number(opts.limit),
      ...(opts.since === undefined ? {} : { sinceDays: Number(opts.since) }),
      // A preview stops before the cycle's two writes, so looking at the backlog does not mark
      // its candidates seen and cost them the cycle that would have worked them.
      preview: opts.plan === true,
      // The seat triage spends from and records against is the same one a worker would choose —
      // read lazily, so a cycle with nothing to triage never pays for a seat's usage reading.
      gate: gateFor,
      stopped,
      // The discovery watermark is saved by `settle()` at the end of this command, once it is known
      // which items were taken. An item this cycle chose to claim and did not take, because of
      // `--max-items`, the budget, a condition or a tracker that did not answer its claim, keeps
      // the mark below it.
      markAfterWork: true,
    })
    process.stdout.write(`${renderCycle(report, opts.plan === true)}\n`)

    if (opts.plan) {
      process.stdout.write(
        `\n${report.toClaim.length} would be claimed and ${report.toCatchUp.length} caught up. ` +
          'Nothing was claimed, merged, posted or recorded, and the discovery mark is unchanged.\n',
      )
      for (const c of report.toClaim) {
        process.stdout.write(`  igor run ${name} --claim ${c.candidate.id}\n`)
      }
      return
    }

    const lastResort = new LastResort()
    /** Catches up one item, and says whether to stop the loop there. */
    const catchUp = async (c: CycleCandidate, only = false): Promise<boolean> => {
      const gate = await gateFor(c.candidate.id, only)
      const passedOver = lastResort.passOver(gate.notThisItem === true, () => catchUp(c, true))
      if (gate.condition !== undefined || passedOver) {
        process.stdout.write(`  not catching up ${c.candidate.id}: ${gate.reason}\n`)
        return !passedOver
      }
      const probe = await take(gate.probes ?? [], c.candidate.id, only)
      if (probe === undefined) return false
      const run = await working(probe, () =>
        catchUpItem(deps, c.candidate, role, identity, {
          budget: gate, store, watch: watchFor(c.candidate.id, gate.seat), returnAfterRefusal, claim: { since: report.readAt },
        }),
      )
      process.stdout.write(`  ${c.candidate.id}: ${run.reason}\n`)
      if (shouldDefer(run.outcome, run.handoff, run.cures)) {
        await noteHandoff(destination, c.candidate, run.reason).catch(() => undefined)
      }
      if (run.execution) await record(c.candidate, run.execution, gate.seat)
      return false
    }
    for (const c of report.toCatchUp) if (await catchUp(c)) break

    // Owed whether or not anything is claimed, and usually the cycle's only finding.
    for (const c of report.stopped) {
      if (c.stop !== undefined) await honourIdleStop(tracker, c.candidate, role, identity, c.stop).catch(() => undefined)
    }
    for (const c of report.waiting) {
      await tracker.report(c.candidate, c.notice ?? waitingNotice(role, c.holders ?? [])).catch(() => undefined)
    }
    const taken = new Set<string>()
    const settle = () =>
      report.settle?.(
        report.toClaim
          // A directed item is found by its label each cycle, whatever the watermark says, so it
          // never needs the mark held back for it.
          .filter((c) => c.directed !== true && !taken.has(c.candidate.id))
          .map((c) => c.candidate.id),
      )
    if (report.toClaim.length === 0) {
      await lastResort.run()
      await settle()
      await settleProbes()
      process.stdout.write('\nnothing to claim\n')
      return
    }
    // Where `--max-items` isn't a number, no item is worked, rather than every item.
    const cap = opts.maxItems === undefined ? report.toClaim.length : Math.trunc(Number(opts.maxItems)) || 0
    let worked = 0
    /** Claims one item, and says whether to stop the loop there. */
    const claim = async (c: CycleCandidate, only = false): Promise<boolean> => {
      if (worked >= cap) return true
      const run = await work(c.candidate, c.directed === true, c.handedOverAt ?? report.readAt, only)
      lastResort.passOver(run === 'opened', () => claim(c, true))
      if (run === 'stopped') return true
      if (run === 'passed over' || run === 'opened') return false
      worked++
      if (passesMark(run)) taken.add(c.candidate.id)
      // A closed budget stops the cycle rather than being rediscovered per item. Read off the
      // handoff kind rather than the prose, which is written for whoever reads the item.
      if (run.outcome !== 'handed-off' || (run.handoff !== 'budget' && run.handoff !== 'condition')) return false
      process.stdout.write(`\nstopping this cycle, ${run.reason}\n`)
      return true
    }
    let stoppedEarly = false
    for (const c of report.toClaim) if ((stoppedEarly = await claim(c))) break
    if (!stoppedEarly) await lastResort.run()
    await settle()
    await settleProbes()
  })

program
  .command('serve')
  .description('Run the cycle on the role\'s interval until stopped')
  .argument('<role>')
  .option('--limit <n>', 'cap on model calls per cycle', '10')
  .option('--poll <minutes>', "override the role's poll interval")
  .option('--cycles <n>', 'stop after this many cycles')
  .action(async (name: string, opts) => {
    const stamp = () => new Date().toISOString().slice(11, 19)
    const say = (line: string) => process.stdout.write(`${stamp()} ${line}\n`)
    const { role, session, identity, deps, wiring } = await startChecks(async () => {
      const loaded = loadConfig(program.opts()['config'])
      for (const finding of configFindings(loaded)) process.stderr.write(`! ${finding}\n`)
      const config = { ...loaded, budget: usableSeats(loaded.budget) }
      const role = loadRole(config, name).role
      const destination = await repoFromCheckout(config.destination)
      const app = await actAsApp(role, destination, (line) => say(`! ${line}`))
      const out = { say: (line: string) => say(`  ${line}`), warn: (line: string) => say(`  ! ${line}`) }
      return { ...app, role, wiring: await wire(config, role, destination, out) }
    })
    const { gate, loreFor, record, returnAfterRefusal, store, stopped, take, watchFor, tend, appCredential, openConditions, probeSeats } = wiring
    const summary = await serve(deps, role, identity, {
      limit: Number(opts.limit),
      ...(opts.poll === undefined ? {} : { pollMinutes: Number(opts.poll) }),
      ...(opts.cycles === undefined ? {} : { maxCycles: Number(opts.cycles) }),
      until: untilSignalled(),
      credential: appCredential(session.app.credentials.key, () => canMint(session.tokens)),
      gate,
      stopped,
      take,
      watchFor,
      tend,
      openConditions,
      probeSeats,
      loreFor,
      returnAfterRefusal,
      store,
      onEvent: (e) => {
        switch (e.kind) {
          case 'planned': {
            say(
              `cycle ${e.cycle}: ${e.report.fresh} fresh, ${e.report.triaged} triaged, ` +
                `${e.report.toClaim.length} to claim (${triageSpend(e.report)})`,
            )
            for (const line of untriagedLines(e.report)) say(`  ${line}`)
            for (const f of e.report.failures) say(`  ! ${f}`)
            break
          }
          case 'conditions':
            for (const c of e.open.conditions) say(`cycle ${e.cycle}: open condition ${printable(describeForCycle(c))}`)
            if (e.open.unknown !== undefined) say(`cycle ${e.cycle}: ! ${printable(e.open.unknown)}`)
            break
          case 'working':
            say(`  working ${e.item.native} "${e.item.title.slice(0, 50)}" on ${e.seat ?? '(no seat)'}`)
            break
          case 'worked': {
            say(`  ${e.run.outcome}: ${e.run.reason}`)
            if (e.run.execution) void record(e.item, e.run.execution, e.seat)
            break
          }
          case 'cycle-failed':
            say(`cycle ${e.cycle} failed: ${e.error.message}`)
            break
          case 'credential-refused':
            say(`cycle ${e.cycle}: taking no new work, ${e.reason}`)
            break
          case 'sleeping':
            say(`sleeping ${e.minutes}m`)
            break
          case 'stopping':
            say(`stopping: ${e.reason}`)
            break
          default:
            break
        }
      },
    })
    process.stdout.write(
      `\n${summary.cycles} cycles, ${summary.worked} items, ${summary.failures} failed cycles, ` +
        `$${summary.costUsd.toFixed(4)}\n`,
    )
  })

program
  .command('budget')
  .description('What each seat has left — read live where it can be, derived from observation where it cannot')
  .option(
    '--credentials',
    "Also print each seat's credential: its hash, how many times in a row the provider refused it, and " +
      'when its next probe is due. Reads only: nothing clears a condition on request',
  )
  .action(async (options: { credentials?: boolean }) => {
    const loaded = loadConfig(program.opts()['config'])
    const config = { ...loaded, budget: usableSeats(loaded.budget) }
    const repo = await repoFromCheckout(config.destination)
    // Read before the capacity log, so that where neither can be read, the error says that the command
    // could not tell which conditions are open.
    const rows = await loadLogForReport((path) => readLog(repo, path))
    const [readings, observations] = await Promise.all([
      readForAPerson(config.budget.seats, config.seatKey),
      loadObservations((path) => readLog(repo, path)),
    ])
    // The same figures the loop gets, so the table and the lines on roles below cannot disagree —
    // and so that a seat nothing can read is reported in the state it is actually in rather
    // than as one broken line.
    const seen = evaluate({ budget: config.budget, readings, rows, observations, settings: config.conditions, now: Date.now() })
    const conditions = seen.conditions()
    const reported = seen.reported().filter((c) => c.otherCredential !== 'replaced')
    const roles = runnableRoles(config)
    process.stdout.write(
      renderBudget(
        readings, seen.bounds, observations, reported, seen.at, rows,
        roleReserves(config.budget, roles),
        config.budget,
      ),
    )
    if (options.credentials === true) {
      process.stdout.write(`\n${renderCredentials(readings, reported, config.conditions.threshold, config.budget)}`)
    }
    for (const role of roles) {
      const gate = seen.gate(role, conditions)
      // A role's name is its filename, which can hold anything, and the reason repeats the name.
      const named = printable(role.name)
      process.stdout.write(`\nrole ${named}: ${gate.reason.replaceAll(role.name, () => named)}\n`)
    }
  })

program
  .command('conditions')
  .description('Every open condition: what it stops, how to cure it, and what clears it')
  // Commander ignores extra words by default, so a role given here would seem to limit the list.
  .allowExcessArguments(false)
  .action(async () => {
    const config = loadConfig(program.opts()['config'])
    const repo = await repoFromCheckout(config.destination)
    const budget = usableSeats(config.budget)
    // Read before the capacity log, so that where neither can be read, the error says that the command
    // could not tell which conditions are open.
    const rows = await loadLogForReport((path) => readLog(repo, path))
    // The listing needs only the hash of each seat's credential, so this skips reading the seats' usage,
    // which would cost a call for each.
    const [readings, observations] = await Promise.all([
      readForAPerson(budget.seats, config.seatKey, async (opened) => notRead(opened)),
      loadObservations((path) => readLog(repo, path)).catch((error: unknown) => {
        throw new BudgetError(
          `the capacity log, which says when a refused credential is next tested, could not be read, so no condition is listed: ${(error as Error).message}`,
        )
      }),
    ])
    const seen = evaluate({ budget, readings, rows, observations, settings: config.conditions, now: Date.now() })
    const open = seen.reported().filter((c) => c.state !== 'counting')
    process.stdout.write(open.length === 0 ? 'no condition is open\n' : open.map((c) => `${printable(describeForListing(c))}\n`).join(''))
  })

const seat = program.command('seat').description('Lend a Claude subscription to the Igors')

seat
  .command('add')
  .description('Open a pull request that lends your seat, or, for a seat already lent, replaces its token')
  .argument('<id>', "the seat's name: lowercase letters, digits and hyphens")
  .option('--lore <owner/repo>', "the lore repository; inside a clone of it, taken from the clone's remotes")
  .option('--reserve <r>', 'for a new seat: how much of each usage window Igors try to leave for you, from 0 to 1')
  .option('--roles <a,b>', 'for a new seat: the roles it serves, separated by commas')
  // No config is loaded: a lender may hold no clone, and the lore repository is read on GitHub.
  .action(async (id: string, opts: { lore?: string; reserve?: string; roles?: string }) => {
    const terminal = terminalOn(process.stdin, process.stdout)
    const url = await addSeat({ id, ...opts }, { terminal, cwd: process.cwd() })
    terminal.say(`Opened ${url}\n`)
    // A pipe that its writer keeps open would otherwise keep this process running.
    process.stdin.destroy()
  })

// Before anything runs, because stale output looks exactly like current output. Silent in a
// published package, which has no `src` to be newer than its `dist`.
const stale = staleBuildWarning()
if (stale !== undefined) process.stderr.write(`! ${stale}\n`)

try {
  await program.parseAsync()
} catch (error) {
  if (error instanceof FailedStart) process.exit(await endFailedStart(error, (text) => process.stderr.write(text)))
  if (isReported(error)) {
    process.stderr.write(`${error.message}\n`)
    process.exit(1)
  }
  throw error
}
