# Lending a seat to your team's Igors

Anthropic's [Consumer Terms](https://www.anthropic.com/legal/consumer-terms) (effective October 8, 2025), which cover Free, Pro, Max and Ultra plans, say: "You may not share your Account login information, Anthropic API key, or Account credentials with anyone else. You also may not make your Account available to anyone else." Your team's Igor server runs *Igors*, AI teammates that work through Claude, and lending it a *seat* means letting it use your Claude subscription. Igor is built on its own reading that lending a seat to your team's Igor server is still your own use of that seat. Anthropic has not confirmed that reading, and any enforcement would fall on your Claude account. Read those terms and Claude Code's [legal and compliance page](https://code.claude.com/docs/en/legal-and-compliance) before you lend.

This page is for the person lending. If you run the server, see [`deployment.md`](deployment.md).

Somebody's Claude subscription pays for each call an Igor makes. You lend yours with one command,
[`igor seat add`](#lending-it), which opens a pull request holding your terms and your encrypted
token.

## Before you lend

**You set the terms, in your own pull request.** Your seat is one file in your team's lore
repository, the repository that holds the Igors' configuration. It says which *roles*, the kinds
of Igor work, your seat pays for, and how much of your usage Igors try to leave you, the
[*reserve*](#the-reserve).

**You trust whoever runs the server.** They can use your token for anything your subscription
allows, and they can edit your seat file after it merges. Four things bound that trust:

- **The token is encrypted.** It travels in a file that anyone may be able to read, and only the
  server's private key opens it. The operator keeps that key where only they and the service can
  read it.
- **The token reaches little besides your usage.** Your token lets Igor make model requests on your plan. When we tried such a token, it could also read the list of models and the account's Claude Code policy limits. It was refused the account's details, files, connectors and cloud sessions. If your account belongs to an organization that manages its Claude Code settings, the token may be able to read those settings, which we have not tested. We only tried reading: we did not test whether a token can create or change anything.
- **The reserve limits Igor's share,** though not what the operator could do with the token
  outside Igor.
- **You can see your usage** at [claude.ai](https://claude.ai), everything Igors spend included.

**You are told when a pull request changes your seat file,** as long as the file's `owner` is your
GitHub login. A workflow mentions you on the pull request when it is opened and at each push that
changes the file. It doesn't mention you for what you do yourself on a pull request you opened,
or for what another workflow does with its `GITHUB_TOKEN`.

**Revoking your token at Anthropic, through the claude.ai web interface, is how you withdraw.** Sign
in there with the account whose seat you lent. This guide can't tell you which page has it. Revoking
is also the only objection that needs nobody else to act: once Anthropic refuses the token, Igor
can run nothing new on the seat, whatever any file says. The one time we tried it, a revoked token
was refused on the next call. Nobody has tested what happens to a run already under way when its
token is revoked.

## Getting the token

`igor seat add` prints these steps too, when it is ready for the token:

1. In your own terminal, run `claude setup-token`, once. It needs
   [Claude Code](https://code.claude.com/docs) installed.
2. Sign in with the Claude account whose subscription you are lending. It has to be a
   subscription: an API key won't do, because Igor measures how full a subscription's usage
   windows are.
3. Copy the token it prints. It is shown once.
4. Paste it when `igor seat add` asks for it.

**Never put the token in chat, in email or in a file unencrypted.** Anyone who can read that place,
now or later, could use your subscription until the token expires or you revoke it. A plain token
pasted into a pull request can be read by everyone who can see the repository as soon as it is
pushed, before Igor can refuse it. If that
happens, revoke it at once.

## Lending it

You need [Node](https://nodejs.org) 26 or later, and [`gh`](https://cli.github.com) installed and
signed in to your GitHub account (`gh auth login`). Your operator tells you the lore repository's
name. Then pick a name for your seat, such as `bob`, in lowercase letters, digits and hyphens, and run:

```sh
npx igor-agent@0.1.0 seat add bob --lore <owner/repo>
```

It asks for three things:

- **the reserve**, from 0 to 1, as [below](#the-reserve);
- **the roles** your seat serves, from a list of those your team has defined;
- **the token**, which it doesn't show as you paste it, and encrypts before anything leaves your
  machine.

It then opens the pull request through `gh`, from a fork of yours if you can't push to the lore
repository. Your seat takes effect once the pull request is merged and the operator updates the
server and restarts Igor.

**This release's `igor serve` leaves your token encrypted and your seat unused.** It runs its
workers, the processes that do the Igors' work, as the same operating-system user as itself, so a
worker could read the key that opens every token. Igor spends lent seats only where each worker has
a user of its own ([#175](https://github.com/adamstallard/igor/issues/175)).

**Without a GitHub account,** you lend through the operator. They run the command on their machine,
and you paste the token there yourself, so that you never send it to anyone. Their login
becomes the file's `owner`, so they are the one mentioned when the file changes. Agree with them
how they will tell you.

This is the file the pull request adds:

```yaml igor:seat
owner: bob
reserve: 0.5
roles: [generalist]
encrypted_token: YWdlLWVuY3J5cHRpb24ub3JnL3YxCi0+IFgyNTUxOSB...
```

## The reserve

**At any moment, an Igor leaves `reserve` × the part of your window still to come.** At `0.5` it
leaves half of what remains: half the window just after it resets, a quarter halfway through, and
nothing at the reset itself, when anything unused would be lost anyway. Put the other way, an Igor
starts no new work once your seat, counting everything you have used, reaches a point called the
seat's *line*. This table gives the line, as how full the seat is:

| reserve | just after a reset | a day into a week | halfway | 10% left | at the reset |
|---|---|---|---|---|---|
| 0 | 100% | 100% | 100% | 100% | 100% |
| 0.3 | 70% | 74% | 85% | 97% | 100% |
| 0.5 | 50% | 57% | 75% | 95% | 100% |
| 1 | 0% | 14% | 50% | 90% | 100% |

The same line applies to the five-hour window and to the week, or to the week alone if your account
has no five-hour limit.

**Work already running when your seat reaches the line finishes.** So each worker using your seat
can go past the line by about one run.

**If an Igor is taking too much, or you tend to use Claude late in the window, raise your reserve.**
It is a share of the time still to come, not a fixed slice set aside at the start, so it suits use
spread across the window.

**Your window covers everything you do with Claude.** Claude Code draws on the same allowance as
Claude on the web, your desktop app and your phone.

### What the floor rests on

**Anthropic's own reading of your seat.** Anthropic reports how full your seat is, your own use
included, in the output of every run an Igor makes on it, and the line is checked against that
reading. So:

- A seat with a reserve that nothing has read yet is **passed over** until the server reads it with
  one small call on your token. No figure is guessed.
- While your seat is full or at its line, no Igor works on it, so no run reports its usage. The
  server makes that same small call at most once an hour, because Anthropic sometimes resets usage
  early. It makes none while your seat is spending extra usage, the paid use past your
  subscription's limit, because the call could cost you money.
- These small calls can start your five-hour window before you do, if your account has one. That
  helps you: the window resets, and your allowance is fresh again, sooner after you start work.
- If Anthropic stops sending that reading, a seat with a reserve goes idle rather than being spent
  blind.
- A seat with **no** reserve, used by roles that declare none either, is spent with no reading, on
  purpose. Its line is the whole window, so only Anthropic's own limit stops it.

Nothing of Igor's keeps running on your machine after `igor seat add` ends, and nothing reads your
seat through your own login.

## Afterwards

**Watch your usage at [claude.ai](https://claude.ai).** It counts everything spent on your
subscription, whoever spent it.

**If you are mentioned on a pull request that changes your seat file,** read what it changes. If you
object, say so there. If it merges anyway, revoke your token.

### Changing your mind

- **To replace the token,** run `npx igor-agent@0.1.0 seat add <id> --lore <owner/repo>` again. It
  opens a pull request that changes only `encrypted_token`.
- **To change the roles or the reserve,** open a pull request that edits your file,
  `seats/<id>.yaml`.
- **To withdraw, or to object to how your seat is used,** revoke the token at Anthropic, through
  claude.ai. Then tell the operator, who can remove the file.

**The token expires after one year,** and nothing warns you beforehand
([#145](https://github.com/adamstallard/igor/issues/145)). Igor then reports to the
operator that your seat's credential is refused, and you replace the token as above.

**Removing your seat file:** Revoking your token at Anthropic is the only real withdrawal. Removing your seat file only stops Igor's own use of your token.

## Several people, one fleet

Each person lends their own seat, and nobody needs anybody else's token. A role draws on the seats
whose files list it. Of those it can use now, an Igor takes the one with the most *headroom*: the
gap between the seat's line and its reading, in whichever window has less. A reserve lowers the
line, so between two equally used seats the one with the smaller reserve is spent first. A seat
bought for the team, with no reserve, usually goes before yours.

**Roles can hold back more than your reserve, never less.** A role may declare a `reserve` of its
own, and on every seat it draws on, the larger of yours and the role's applies. Teams use it to
give one role priority over another on the same seat. Say `frontend` and `generalist` may both use
a seat with no reserve, `roles/frontend.yaml` has `reserve: 0.3`, and `roles/generalist.yaml` has
none. Then `frontend` stops starting work at its line, 70% just after a reset and rising to 100% at
the reset, while `generalist` carries on to the whole window.

That is a priority, not a guaranteed share. A `generalist` that always has work can keep the seat so
full that it stays at `frontend`'s line for most of a window, and `frontend` starts little. Where that matters, keep a seat that only `frontend` may use,
or add seats.
