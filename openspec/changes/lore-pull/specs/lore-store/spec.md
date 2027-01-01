## MODIFIED Requirements

### Requirement: The lore destination is configured and bounded

The store SHALL read a configured **destination**: the path of the repository that entries are
written to, at whose root the store sits (*Entry files are markdown with frontmatter, named by
id*). That repository SHALL be the git checkout that holds `igor.config.yaml`, whichever
repositories Igor works, so lore from every one of them goes to the one repository that configures
the team's Igors. The tool SHALL refuse to start when
the destination resolves inside Igor's own repository.

#### Scenario: Destination independent of other configuration

- **WHEN** the destination is the repository that holds `igor.config.yaml`, and the repositories
  Igor works are others
- **THEN** entries are written to the destination
- **AND** no entry is written to a repository merely because Igor works it

#### Scenario: Destination in another repository refused

- **WHEN** `igor.config.yaml` sets `destination` to the root of a repository other than the one
  that holds the file
- **THEN** the configuration fails to load
- **AND** the error names `destination`, the path it resolves to, and the root of the repository
  that holds `igor.config.yaml`

#### Scenario: Destination inside the Igor installation refused

- **WHEN** the configured destination resolves inside the Igor tool's own repository
- **THEN** the configuration fails to load, so the run does not start
- **AND** the error states that lore belongs to the operating team, not to Igor

#### Scenario: Destination not configured

- **WHEN** no destination is configured
- **THEN** the configuration fails to load, and the tool chooses no destination itself

#### Scenario: Destination below the repository root refused

- **WHEN** the configured `destination` resolves to a subdirectory of a repository rather than to
  its root
- **THEN** the configuration fails to load
- **AND** the error names the path the destination sits at within that repository
- **AND** the error states that a store nested in a repository kept for something else takes that
  repository's access, visibility and lifecycle, which is why a store may sit only at the root of
  a repository of its own
