/**
 * The seam between the loop and the surfaces it works on.
 *
 * A surface plays one or two roles: a **tracker**, where work is discovered, claimed, verified
 * and reported on; and a **code host**, where an artifact is produced and linked back. GitHub
 * plays both. Linear plays only the first, which is why they are separate interfaces even
 * though only GitHub ships now.
 */

import type { Accounts } from './signals.js'

/**
 * Whether an artifact still merges into its base.
 *
 * `unknown` is its own answer and not a pessimistic `conflicting`. GitHub computes
 * mergeability asynchronously and answers `null` until it has, so a first ask on a freshly
 * pushed branch reports nothing — and reading that as a conflict would send a worker at every
 * artifact the moment it was opened.
 */
export type Mergeability = 'clean' | 'conflicting' | 'unknown'

/** Work already underway on an item — the reason to leave it alone. */
export interface InFlight {
  kind: 'pull-request' | 'branch'
  ref: string
  url: string
  draft: boolean
  /** When the pull request was opened, by the tracker's clock. */
  createdAt: string
  /** Who opened it, so an Igor can tell its own artifact from one it must not touch. */
  author: string
  mergeable: Mergeability
  /** The branch the artifact is on, and the branch it merges into. */
  branch: string
  base: string
}

/** A pull request in the item's own repository that refers to the item, whatever became of it. */
export interface Attempt {
  ref: string
  number: number
  url: string
  /** Who opened it. */
  author: string
  branch: string
  state: 'open' | 'closed' | 'merged'
  /** When it was closed, or merged, by the tracker's clock. Absent while it is open. */
  closedAt?: string
}

/** One change to an item's body, title, labels or assignees. A comment is no edit. */
export interface Edit {
  at: string
  /** Who made it, spelled as a comment's author is. Absent where the surface names nobody. */
  login?: string
  /** Set where a bot account made it. */
  bot?: true
  /** For a change of one label: the label, and whether it was added. */
  label?: string
  added?: boolean
}

/**
 * The normalized shape every tracker must produce. Normative rather than per-adapter: lane
 * predicates are only as portable as this is consistent.
 *
 * Two ages, deliberately. `ageDays` is what `lane.age.max_days` reads; `idleDays` is carried
 * so the dry-run milestone can observe whether time-since-creation is the wrong axis — an
 * ancient issue commented on yesterday is arguably live, and only real data settles it.
 */
export interface Candidate {
  /** Globally unique and stable: `<tracker>:<repo>#<native id>`. */
  id: string
  tracker: string
  repo: string
  native: string
  url: string
  title: string
  body: string
  author: string
  state: 'open' | 'closed'
  labels: string[]
  assignees: string[]
  /**
   * What the holder field shows, one entry per holder, spelled as `Tracker.holder` spells this
   * Igor: on GitHub, the item's `igor:` labels.
   */
  holders: string[]
  /** Paths the item names. Issues have no files, so these are read out of the text. */
  paths: string[]
  createdAt: string
  updatedAt: string
  ageDays: number
  idleDays: number
  inFlight?: InFlight
  /** Set where the item is itself a pull request. */
  pullRequest?: {
    /** Its head is in another repository, or in one that is gone. */
    fork: boolean
    commits: number
    /** The issues that merging it closes. */
    closes: { repo: string; native: string; url: string }[]
  }
  /** Empty where no pull request refers to the item. Absent where the tracker's adapter never reads them. */
  attempts?: Attempt[]
}

export type ClaimStatus = 'held' | 'lost' | 'stopped'

/**
 * `stopped` outranks `lost`. An Igor that was both removed from the holder field and stopped
 * must report the stop, because a stop carries a receipt obligation that losing a race does
 * not — so precedence belongs in the contract rather than in whichever call site checks first.
 */
export interface ClaimVerdict {
  status: ClaimStatus
  /** Who holds it now, when lost; who stopped it, when stopped. */
  by?: string
  at?: string
  /** Verbatim text of the stop, for the receipt. */
  reason?: string
  /**
   * Set on a stop made by removing this Igor from the holder field rather than by a comment.
   * Nothing a person wrote marks such a stop, so the receipt carries the mark the cooldown reads.
   */
  fromHolder?: true
  /**
   * Set on a held verdict where a go-ahead lifted a stop, to the go-ahead's creation time on the
   * surface's clock. A later check scans for stops from here, so the stop it lifted does not end
   * the run.
   */
  liftedAt?: string
}

/**
 * How a tracker's holder field behaves. The loop reads this rather than the field's name, so it
 * resolves claims and picks candidates the same way on every tracker.
 */
export interface HolderField {
  /**
   * `single`: a second write replaces the first, so the later writer holds the item, and a
   * losing Igor must not clear the field, which by then names the winner. `list`: every write is
   * kept, so any other holder present after the settle interval means the claim is lost.
   */
  holds: 'single' | 'list'
  /**
   * Whether the field is separate from the assignee. Where it is, the assignee is the person
   * accountable, and an item assigned to a person is claimed only where the holder field names
   * this Igor.
   */
  distinctFromAssignee: boolean
}

/** Who last put this Igor in an item's holder field. */
export interface HolderSetting {
  /** Whether it was this Igor itself, rather than a person or another account. */
  self: boolean
  by: string
  /** Set where a bot account made it. */
  bot?: true
  at: string
}

export interface Source {
  tracker: string
  repo: string
  query: string
}

export interface Comment {
  /** Empty where the surface reports none, so a caller comparing identities never sees undefined. */
  author: string
  at: string
  body: string
  /**
   * The comment's own link: the same string `report` returned when it was posted, so the two can be
   * compared. Absent where the surface gives none.
   */
  link?: string
  /** Set where the surface says a bot account posted it. */
  bot?: true
  /** Set on a submitted review of a pull request: its verdict, such as `changes requested`. */
  verdict?: string
  /** Set on a comment on a pull request's diff: the file it is on. */
  file?: string
  /** The line of `file`. Absent where the comment is on the whole file. */
  line?: number
  /** Set on a comment on a diff: the link of the first comment in its thread, which may be this one. */
  thread?: string
  /**
   * For a comment that opens with a stop or a go-ahead: the kind of each name mentioned there,
   * `igor` or `other`, as the surface resolved it. A name it could not resolve is missing. The record is empty in a
   * comment that does not open with a stop or a go-ahead, and in one older than the `namesFrom` of
   * the read that returned it.
   */
  accounts: Accounts
}

/** How a tracker writes people's handles and mentions. Trackers differ in both, so only an adapter defines them. */
export interface People {
  /** Whether a person's account on this tracker can have this handle. False for a bot's handle. */
  isHandle(handle: string): boolean
  /** The text that mentions the person, and so notifies them. */
  mention(handle: string): string
}

export interface Tracker {
  readonly name: string
  readonly people: People
  /**
   * Whether the surface has a field naming who holds an item. Every claiming tracker has one, so
   * a claim is always the holder field plus the claim message.
   *
   * Which field it is stays inside the adapter. GitHub's is the Igor's `igor:<role>` label,
   * because an App's bot cannot be an assignee; Linear's is `delegate`, since an app identity
   * there may hold the latter and not the former.
   */
  readonly nativeHolderField: boolean
  readonly holderField: HolderField
  /** What the holder field shows when this Igor holds an item: `igor:<role>` on GitHub. */
  readonly holder: string

  /**
   * Who last put this Igor in the item's holder field, or `undefined` where it is not there.
   * Read from the tracker when asked, never from `candidate.holders`, which can be minutes old.
   * Tells a person handing the item over from the Igor's own claim, which matters because an
   * Igor that set the field and failed before its claim message also finds itself there.
   */
  holderSetBy(candidate: Candidate): Promise<HolderSetting | undefined>

  /** Open items in `repo` whose holder field names this Igor, wherever the role's query looks. */
  directed(repo: string): Promise<Candidate[]>

  /**
   * Open items this Igor has commented on, in every repository where it can act. `repos` are the
   * repositories the role's sources name. An item in one of those gets its repository's name spelled
   * as in `repos`, so that it has the same id as in a source's search.
   */
  commented(repos: readonly string[]): Promise<Candidate[]>

  /** The item as it stands now, read by its number and not from a search, which can lag. */
  read(candidate: Candidate): Promise<Candidate>

  /** Who this Igor is on this surface, for claiming and for reading its own claim back. */
  identity(): Promise<string>

  search(source: Source): Promise<Candidate[]>

  /**
   * Expresses a claim by setting the holder field. Returns what the surface recorded, read back,
   * which may not be what was asked.
   */
  claim(candidate: Candidate, as: string): Promise<boolean>

  /**
   * Re-reads the item to answer held / lost / stopped in one operation, rather than adding a
   * second one. `since` bounds the scan for a stop to what arrived after the claim.
   *
   * With `liftable`, a go-ahead after the latest stop in the comments lifts it, as it does for the
   * cycle's own stop gate. A directed claim and a mid-run checkpoint leave it off: only a new
   * hand-over restores a hand-over a stop cancelled, and a stop during a run ends that run.
   */
  verifyClaim(candidate: Candidate, as: string, since: string, options?: { liftable?: boolean }): Promise<ClaimVerdict>

  /**
   * What has been said on an item since a moment, so the loop can ask whether anyone answered a
   * comment the Igor left there. Distinct from `verifyClaim`, which reads comments to reach a verdict
   * and returns the verdict rather than the material.
   *
   * The comments arrive in creation order, which decides whether a go-ahead follows a stop where
   * the two share a timestamp.
   *
   * `namesFrom` is for a caller that looks for a stop or a go-ahead only in the newer part of what
   * it reads: names are resolved only in comments created from then on. Resolving one can cost a
   * request. Left out, names are resolved in every comment.
   */
  commentsSince(candidate: Candidate, since: string, namesFrom?: string): Promise<Comment[]>

  /**
   * Every edit made to an item at `since` or later, oldest first. A change that no record names an
   * editor for has no `login`.
   */
  editsSince(candidate: Candidate, since: string): Promise<Edit[]>

  /**
   * Says something on the item, and answers what the surface recorded — the posted comment's
   * identity, or `undefined` where the surface will not say.
   *
   * The same discipline as `claim`, and for the same reason. A write's only channel back to its
   * caller must not be whether it threw: a throw cannot separate *this did not happen* from
   * *this happened and the answer was lost on the way home*, and a caller that guesses between
   * them reconstructs remote state from a local boolean. `undefined` says the write may have
   * landed and the surface did not report it, which is the honest third answer.
   */
  report(candidate: Candidate, message: string): Promise<string | undefined>

  /**
   * Gives the claim up, removing only what names this Igor, and answers whether the holder field
   * is clear of it afterwards, read back.
   */
  release(candidate: Candidate, as: string, how?: ReleaseHow): Promise<boolean>

  /**
   * Whether an account may write to a repository, as the tracker's own permissions have it. Answers
   * false for an account that the tracker says does not exist. Throws where the tracker gave no
   * answer: the caller then knows neither that the account may write nor that it may not.
   */
  mayWrite(repo: string, login: string): Promise<boolean>

  /** An open item in `repo` whose description links `url`, as its link, or `undefined`. */
  findLinking(repo: string, url: string): Promise<string | undefined>

  /** Opens an item in `repo`, and answers its link. */
  createIssue(repo: string, title: string, body: string): Promise<string>

  /** How an artifact refers back to an item on this tracker — `Closes #12`, a branch name, … */
  linkage(candidate: Candidate): string
}

/** Why a claim is being given back, where that changes what the release removes. */
export interface ReleaseHow {
  /** A person stopped the Igor. A stop removes this Igor from the holder field, whoever put it there. */
  stop?: boolean
}

export interface ArtifactRequest {
  repo: string
  /** The branch to create. Where the repository holds one of that name, the host adds a number. */
  branch: string
  base?: string
  /**
   * The commit the artifact is laid over, where the caller knows it — the sha the worker's tree
   * was cut from. Left out, the host reads `base`'s head instead, which is the same sha only if
   * the branch did not move while the worker ran.
   */
  baseSha?: string
  title: string
  body: string
  files: { path: string; content: string; executable?: boolean }[]
  /**
   * Paths the work removed. Left out, the artifact looks complete to a reviewer and is not —
   * a refactor still carrying the module it removes, a rename with the file in two places.
   */
  deletions: readonly string[]
  reviewers?: string[]
  draft: boolean
  /**
   * Told the branch's name once the host has created it, which can be `branch` with a number added.
   * Called before the pull request is opened, so a caller knows where the work is if that fails.
   */
  onBranch?: (name: string) => void
}

export interface Artifact {
  kind: 'pull-request'
  ref: string
  url: string
}

/** What the host did when asked to bring an artifact's base into it. */
export type CatchUp =
  | { outcome: 'merged'; sha: string }
  | { outcome: 'already-current' }
  | { outcome: 'conflict' }

export interface CatchUpRequest {
  repo: string
  /** The artifact's own branch — what the base is merged *into*, never the other way round. */
  branch: string
  base: string
}

/**
 * A merge commit on a branch that already exists.
 *
 * Two parents, and both are load-bearing. A single-parent commit carrying resolved content
 * leaves the merge base where it was, so the host recomputes the same conflict and the
 * artifact goes on reporting that it cannot merge — a resolution that resolves nothing.
 */
export interface ResolutionRequest {
  repo: string
  branch: string
  /** The artifact's head, then the base it takes in. Order is the commit's parent order. */
  parents: readonly [string, string]
  files: { path: string; content: string; executable?: boolean }[]
  /**
   * Paths the merge removed. Carried rather than dropped, because this commit names the base
   * as a parent: a deletion left out of it is not a gap in the artifact, it is a revert of the
   * base's deletion that lands the moment the artifact merges.
   */
  deletions: readonly string[]
  message: string
}

export interface CodeHost {
  readonly name: string
  produce(request: ArtifactRequest): Promise<Artifact>

  /**
   * Asks the host to merge an artifact's base into it.
   *
   * Server-side because the host reports a conflict rather than producing one: the ordinary
   * case costs one request, no clone and no worker.
   */
  catchUp(request: CatchUpRequest): Promise<CatchUp>

  /** Puts a resolved merge on the artifact's existing branch, so its review survives. */
  resolve(request: ResolutionRequest): Promise<string>
}

export class AdapterError extends Error {}

const DAY = 24 * 60 * 60 * 1000

export function daysSince(iso: string, now: number = Date.now()): number {
  const then = Date.parse(iso)
  if (Number.isNaN(then)) return 0
  return Math.max(0, Math.floor((now - then) / DAY))
}

/**
 * Reads paths out of an item's text.
 *
 * Issues have no files, so a `paths.under` predicate would match nothing at all if paths came
 * only from a linked artifact — and items with a linked artifact are precisely the ones triage
 * skips as work in flight. Routing by area is a real thing an org wants ("the API Igor takes
 * anything mentioning `src/api/`"), so it is worth reading the text for.
 *
 * Deliberately conservative: a token must contain a slash and end in an extension, so prose
 * with a slash in it does not become a path.
 */
const PATH_PATTERN = /(?:^|[\s`'"(<[])((?:[\w.-]+\/)+[\w.-]+\.[A-Za-z][\w]{0,9})(?=$|[\s`'")>\],.:;])/g

export function extractPaths(...texts: string[]): string[] {
  const found = new Set<string>()
  for (const text of texts) {
    for (const match of text.matchAll(PATH_PATTERN)) {
      const path = match[1]
      if (path === undefined) continue
      // A URL's tail is not a path in the repository.
      if (/^https?:/.test(path) || path.includes('://')) continue
      found.add(path.replace(/^\.\//, ''))
    }
  }
  return [...found]
}

/** What part of an item holds a mention. */
export type MentionKind = 'comment' | 'line' | 'review' | 'body'

/** Enough to read a mention again by its id. The mentions source stores this for each mention not answered yet. */
export interface MentionRef {
  /**
   * Unique on the tracker, and the same after the repository is renamed. It is the kind, then the
   * tracker's id of the comment or review, such as `comment:123`, or for a mention in an item's body
   * the repository's id and the item's number, such as `body:9#12`.
   */
  id: string
  kind: MentionKind
  repo: string
  /** The tracker's id of the repository, which a rename keeps. */
  repoId: number
  /** The item's number. */
  native: string
  /** The link of the comment, the review or the item. */
  link: string
  /** When it was posted. */
  postedAt: string
}

/** A comment, a review or an item's body that names the Igor, with who wrote it. */
export interface Mention extends MentionRef {
  author: string
  authorId: number | undefined
  bot: boolean
  text: string
  /** When its text last changed. */
  changedAt: string
  /** What `isStop` and `isGoAhead` need to know of each name in `text`, as `Comment.accounts` holds it. */
  accounts: Accounts
}

/** The removal of this Igor's label from an item by anyone but the Igor. It is a stop where a run of the Igor was at work. */
export interface LabelRemoval {
  id: number
  at: string
  /** The login of whoever took the label off. Absent where the tracker no longer names that account. */
  by?: string
  /**
   * Set where the item shows that no run of this Igor held a claim on it then. A run that answers a
   * mention takes no claim, so one may still have been at work.
   */
  unclaimed?: true
}

/** Everything said on an item. */
export interface Discussion {
  item: Candidate
  /** Comments, reviews and line comments, in the order they were posted. */
  comments: Comment[]
  /** Oldest first. */
  removals: LabelRemoval[]
  /**
   * When a person put this Igor's label on the item, each time, oldest first. A time when a bot put it on is
   * left out, since that lifts no stop.
   */
  handedOver: string[]
}

/** What the mentions source and the runs that answer mentions ask of a tracker. */
export interface MentionSurface {
  /** The tracker's own time. */
  time(): Promise<string>
  /**
   * The repositories outside `sources` where this Igor's App opened an item, if that item is open or
   * was closed at `closedSince` or later. `oldest` is when the oldest of those items was
   * created. Only a repository in which the App can act, and whose owner also owns one of `sources`,
   * is returned.
   */
  repositoriesOpenedIn(sources: readonly string[], closedSince?: string): Promise<{ repo: string; oldest: string }[]>
  /**
   * The mentions of this Igor in `repo` whose text changed at `since` or later, or, given
   * `openItems`, those on open items that were posted at `since` or later.
   */
  mentionsSince(repo: string, since: string, only?: 'openItems'): Promise<Mention[]>
  /**
   * The mention as it stands now. A read that finds nothing throws, and so does one that
   * reaches a repository with another id than `ref.repoId`, as after a transfer.
   */
  readMention(ref: MentionRef): Promise<Mention>
  /** Everything said on the mention's item. Throws where any part of it could not be read. */
  discussion(ref: Pick<MentionRef, 'repo' | 'native'>): Promise<Discussion>
  /**
   * Whether the item is an open pull request in the repository `store` that changes a seat file, one of
   * those under `seats/` that say whose subscription pays for runs. No Igor may comment on such a pull request.
   */
  changesSeatFile(ref: Pick<MentionRef, 'repo' | 'repoId' | 'native'>, store: string): Promise<boolean>
  mayWrite(repo: string, login: string): Promise<boolean>
  /**
   * Whether commands may run on `head`, the commit checked out from the pull request. They may where
   * the pull request is not from a fork, and every commit `head` holds that is not on the default
   * branch is trusted, as the spec's *Which commits an answer trusts* says. False where any part of
   * that could not be read.
   */
  trusts(ref: Pick<MentionRef, 'repo' | 'native'>, head: string): Promise<boolean>
  /**
   * Posts a reply on the mention's item, rewording `body` so that no `@` in it notifies anybody, and
   * so that none of the accounts in `igors` reads it as a stop or a go-ahead. Throws where the reply
   * was not posted.
   *
   * A reply that is a handoff passes its `mentionLine`, which is posted above `body` as it is, so that it
   * still notifies the people on it. Never pass anything but what `mentionLine` in `handoff.ts` gives.
   */
  reply(ref: Pick<MentionRef, 'repo' | 'native'>, body: string, igors: readonly string[], mentionLine?: string): Promise<void>
}

/** The item a mention is on, as a candidate, with the mention as its `requester`. */
export interface MentionCandidate extends Candidate {
  requester: Mention
}

/** Its `updatedAt` is when the mention's text last changed, not when its item did. */
export function mentionCandidate(item: Candidate, mention: Mention, now: number = Date.now()): MentionCandidate {
  return { ...item, updatedAt: mention.changedAt, idleDays: daysSince(mention.changedAt, now), requester: mention }
}
