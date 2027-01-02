# visibility-guard: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: The lore store is no more visible than a worked repository.**
  An internal repository ranks between private and public, rather than counting as private, because
  its readers are a whole enterprise. An internal store beside a private repository would show that
  repository's content to every one of them.
  Evidence: every member of an enterprise's organizations can read all of the enterprise's internal repositories, [GitHub docs, about internal repositories](https://docs.github.com/en/enterprise-cloud@latest/repositories/creating-and-managing-repositories/about-repositories#about-internal-repositories)
- **Rationale: At start, another role's unseen source counts as internal.**
  An App's installation token can read a public repository the App is not installed on, so a 404
  means the repository is private, internal or gone. Counting it as private would refuse a sound
  setup, an internal store beside another role's internal repository.
  Evidence: `actions/checkout` needs another token for a second repository only where that repository is private or internal, [its README](https://github.com/actions/checkout#checkout-multiple-repos-private), and the token it uses by default is an App installation's, [GitHub docs on `GITHUB_TOKEN`](https://docs.github.com/en/actions/concepts/security/github_token)
  Evidence: GitHub answers a request for a private repository the caller cannot read with a 404, [GitHub docs, REST API troubleshooting](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api#404-not-found-for-an-existing-resource)
