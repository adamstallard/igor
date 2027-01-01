import picomatch from 'picomatch'
import { githubRepo, githubRepoInLink, quoted, sourceProblem } from './source.js'

export const STATUSES = ['provisional', 'active', 'deprecated'] as const
export type Status = (typeof STATUSES)[number]

/** Derived at read time, never stored. Rejected if present in frontmatter. */
/** Computed from provenance on every read, so an entry carrying one is rejected: a count
 * written in September is wrong the moment somebody adds a citation. */
export const DERIVED_FIELDS = ['support'] as const

export interface ProvenanceItem {
  /** Absent when the entry was authored directly rather than mined. */
  url?: string
  /**
   * The place the content came from, as `<host>:<identifier>`. Required beside a `url`, and never
   * worked out from one.
   */
  source?: string
  author: string
  /** ISO date, YYYY-MM-DD. */
  at: string
}

export interface Conditions {
  /** Glob predicates. Absent when a cluster's sources shared no common pattern. */
  paths?: string[]
  prose: string
}

export interface Reviewed {
  by: string
  at: string
}

export interface Entry {
  id: string
  claim: string
  scope: string
  status: Status
  conditions: Conditions
  provenance: ProvenanceItem[]
  supersedes: string[]
  reviewed?: Reviewed
  /** Markdown after the frontmatter: reasoning and exceptions. */
  body: string
}

export interface ValidationError {
  field: string
  message: string
}

const SCOPE_PATTERN = /^(global|role:[a-z0-9][a-z0-9-]*|project:[a-z0-9][a-z0-9-]*)$/
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0
}

function validDate(v: unknown): boolean {
  return typeof v === 'string' && ISO_DATE.test(v) && !Number.isNaN(Date.parse(v))
}

/** Every field a provenance item may have. */
const PROVENANCE_FIELDS = ['author', 'at', 'url', 'source']

/**
 * Checks one item's `source`, and its `url` against it.
 *
 * The two repository names are compared as text, ignoring letter case, and GitHub is never asked
 * about a rename. So an item that passes when it is written passes whenever it is read later, with
 * or without a network.
 */
function validateSource(item: Record<string, unknown>, at: string, errors: ValidationError[]): void {
  const field = `${at}.source`
  const { url, source } = item
  if (source === undefined) {
    if (url !== undefined) {
      errors.push({ field, message: 'is required beside a url, and names the place the url points into' })
    }
    return
  }
  const problem = sourceProblem(source)
  if (problem !== undefined) {
    errors.push({ field, message: typeof source === 'string' ? `${problem}, and is ${quoted(source)}` : problem })
    return
  }
  const linked = typeof url === 'string' ? githubRepoInLink(url) : undefined
  if (linked === undefined || linked.toLowerCase() === githubRepo(source as string)?.toLowerCase()) return
  errors.push({
    field,
    message:
      `is ${quoted(source as string)}, but the url points into ${quoted(linked)} on GitHub. Correct the ` +
      `source if it is wrong. Otherwise drop the url, or link to the place the source names`,
  })
}

function validateProvenance(raw: unknown, errors: ValidationError[]): void {
  if (!Array.isArray(raw)) {
    errors.push({ field: 'provenance', message: 'must be an array' })
    return
  }
  if (raw.length === 0) {
    errors.push({
      field: 'provenance',
      message:
        'must not be empty — an entry records where it came from even when the answer is that someone wrote it',
    })
    return
  }
  raw.forEach((item, i) => {
    const at = `provenance[${i}]`
    if (!isRecord(item)) {
      errors.push({ field: at, message: 'must be an object' })
      return
    }
    // Reported before any missing field: for a misspelt `source`, the misspelling is the cause.
    for (const key of Object.keys(item)) {
      if (!PROVENANCE_FIELDS.includes(key)) {
        errors.push({
          field: at,
          message: `names ${quoted(key)}, which is not a provenance field: ${PROVENANCE_FIELDS.join(', ')}`,
        })
      }
    }
    if (!isNonEmptyString(item['author'])) {
      errors.push({ field: `${at}.author`, message: 'is required' })
    }
    if (!validDate(item['at'])) {
      errors.push({ field: `${at}.at`, message: 'must be an ISO date (YYYY-MM-DD)' })
    }
    if (item['url'] !== undefined && !isNonEmptyString(item['url'])) {
      errors.push({ field: `${at}.url`, message: 'must be a non-empty string when present' })
    }
    validateSource(item, at, errors)
  })
}

function validateConditions(raw: unknown, errors: ValidationError[]): void {
  if (!isRecord(raw)) {
    errors.push({ field: 'conditions', message: 'must be an object' })
    return
  }
  if (!isNonEmptyString(raw['prose'])) {
    errors.push({ field: 'conditions.prose', message: 'is required and must be non-empty' })
  }
  const paths = raw['paths']
  if (paths === undefined) return
  if (!Array.isArray(paths) || paths.length === 0) {
    errors.push({ field: 'conditions.paths', message: 'must be a non-empty array when present' })
    return
  }
  paths.forEach((p, i) => {
    if (!isNonEmptyString(p)) {
      errors.push({ field: `conditions.paths[${i}]`, message: 'must be a non-empty string' })
      return
    }
    try {
      picomatch(p)
    } catch {
      errors.push({ field: `conditions.paths[${i}]`, message: `is not a valid glob: ${p}` })
    }
  })
}

/**
 * `reviewed` is required only for active entries. A provisional entry has not been
 * reviewed by definition, so requiring it would make a freshly created entry invalid.
 */
function validateReviewed(raw: unknown, status: unknown, errors: ValidationError[]): void {
  if (raw === undefined) {
    if (status === 'active') {
      errors.push({ field: 'reviewed', message: 'is required when status is active' })
    }
    return
  }
  if (!isRecord(raw)) {
    errors.push({ field: 'reviewed', message: 'must be an object' })
    return
  }
  if (!isNonEmptyString(raw['by'])) {
    errors.push({ field: 'reviewed.by', message: 'is required' })
  }
  if (!validDate(raw['at'])) {
    errors.push({ field: 'reviewed.at', message: 'must be an ISO date (YYYY-MM-DD)' })
  }
}

/**
 * Validates parsed frontmatter. Returns every problem found rather than stopping at the
 * first, so `validate` can report a whole store in one pass.
 */
export function validateFrontmatter(data: unknown): ValidationError[] {
  const errors: ValidationError[] = []
  if (!isRecord(data)) {
    return [{ field: '', message: 'frontmatter must be a mapping' }]
  }

  for (const field of DERIVED_FIELDS) {
    if (field in data) {
      errors.push({
        field,
        message: `is derived from provenance and must not be stored — it would desync as soon as time passed`,
      })
    }
  }

  if (!isNonEmptyString(data['id'])) {
    errors.push({ field: 'id', message: 'is required' })
  } else if (!ID_PATTERN.test(data['id'])) {
    errors.push({ field: 'id', message: 'must be a kebab-case slug' })
  }

  if (!isNonEmptyString(data['claim'])) {
    errors.push({ field: 'claim', message: 'is required' })
  }

  if (!isNonEmptyString(data['scope'])) {
    errors.push({ field: 'scope', message: 'is required' })
  } else if (!SCOPE_PATTERN.test(data['scope'])) {
    errors.push({
      field: 'scope',
      message: `must be global, role:<name>, or project:<name> — got "${data['scope']}"`,
    })
  }

  if (!isNonEmptyString(data['status'])) {
    errors.push({ field: 'status', message: 'is required' })
  } else if (!(STATUSES as readonly string[]).includes(data['status'])) {
    errors.push({ field: 'status', message: `must be one of ${STATUSES.join(', ')}` })
  }

  validateConditions(data['conditions'], errors)
  validateProvenance(data['provenance'], errors)
  validateReviewed(data['reviewed'], data['status'], errors)

  const supersedes = data['supersedes']
  if (!Array.isArray(supersedes)) {
    errors.push({ field: 'supersedes', message: 'must be an array (empty is fine)' })
  } else if (supersedes.some((s) => !isNonEmptyString(s))) {
    errors.push({ field: 'supersedes', message: 'must contain only entry ids' })
  }

  return errors
}

/** Scope is a label, not a reference: `role:frontend` needs no role to exist. */
export function isValidScope(scope: string): boolean {
  return SCOPE_PATTERN.test(scope)
}

export class ProvenanceInputError extends Error {}

/**
 * Builds provenance items from `create`'s parallel CLI arrays: one item per author, with
 * `url`, `at` and `source` paired to it positionally. Each of `--url`, `--at` and `--source` must
 * be given once per author or not at all — partial pairing would silently attach a value to the
 * wrong author, so that case is rejected rather than guessed at. An author with no `--at` gets
 * `today`. An author with a `--url` and no `--source` gets no source here, and the entry is then
 * refused when it is written: nothing works a source out of a url.
 */
export function provenanceFromCitations(
  authors: readonly string[],
  urls: readonly string[] | undefined,
  ats: readonly string[] | undefined,
  today: string,
  sources?: readonly string[],
): ProvenanceItem[] {
  if (urls !== undefined && urls.length !== authors.length) {
    throw new ProvenanceInputError(
      `got ${urls.length} --url value(s) for ${authors.length} --author value(s) — ` +
        `give one --url per --author, or omit --url entirely`,
    )
  }
  if (ats !== undefined && ats.length !== authors.length) {
    throw new ProvenanceInputError(
      `got ${ats.length} --at value(s) for ${authors.length} --author value(s) — ` +
        `give one --at per --author, or omit --at entirely`,
    )
  }
  if (sources !== undefined && sources.length !== authors.length) {
    throw new ProvenanceInputError(
      `got ${sources.length} --source value(s) for ${authors.length} --author value(s) — ` +
        `give one --source per --author, or omit --source entirely`,
    )
  }
  return authors.map((author, i) => {
    const url = urls?.[i]
    const source = sources?.[i]
    return {
      author,
      at: ats?.[i] ?? today,
      ...(url === undefined ? {} : { url }),
      ...(source === undefined ? {} : { source }),
    }
  })
}
