import type { People } from './adapter.js'

/**
 * People on GitHub. A module of its own so that `role.ts`, which checks a login, does not import all of
 * the GitHub adapter.
 *
 * The pattern takes every login a person can have. It takes an underscore because GitHub puts one in the
 * login of an account that a company manages, and a hyphen at the end because some old accounts have
 * one (`foo-`, read from the API on 2027-01-01). A bot's login ends in `[bot]`, which it refuses.
 */
export const githubPeople: People = {
  isHandle: (handle) => /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(handle),
  mention: (login) => `@${login}`,
}
