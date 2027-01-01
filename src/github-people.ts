import type { People } from './adapter.js'

/**
 * People on GitHub. A module of its own so that `role.ts`, which checks a login, does not import all of
 * the GitHub adapter.
 *
 * The pattern takes an underscore because GitHub puts one in the login of an account that a company
 * manages, as in `olivia_acme`. It takes a hyphen at the end, and two in a row, because some old accounts
 * have them, as in `foo-` and `john--doe`. A letter or digit must follow each underscore, or Markdown could
 * turn part of a mention into emphasis and notify someone else: `@bob-_x_` shows as `@bob-` and an italic
 * `x`. It refuses a bot's login, which ends in `[bot]`. It also leaves out the few old logins that start with a
 * hyphen, because it is not known whether GitHub links a mention of one.
 */
export const githubPeople: People = {
  isHandle: (handle) => /^[A-Za-z0-9](_?[A-Za-z0-9]|-)*$/.test(handle),
  mention: (login) => `@${login}`,
}
