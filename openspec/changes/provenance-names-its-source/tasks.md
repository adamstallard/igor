Each test carries an `@scenario` tag naming the scenario it checks, as the `spec-trace` skill says.

## 1. The lore repository

- [x] 1.1 Before this change's code merges, add `source: github:adamstallard/igor` to each of the 11
      provenance items that have a `url`, in 7 of the 8 entries of `adamstallard/igor-lore`. Edit them
      by hand and land them by pull request. Every one of those links is in `adamstallard/igor`, so
      each item passes *A GitHub link and its source name one repository*. The merge is the deadline
      because `igor-lore`'s `reconcile-on-merge.yml` runs igor's `main`. Code without this change
      accepts the new field. With this change, an entry holding an item with a `url` and no `source`
      is invalid, and `loreFor` in `src/wiring.ts` leaves an invalid entry out of a worker's lore
      without reporting it
- [x] 1.2 In the same pull request, remove or rename any field of a provenance item in
      `adamstallard/igor-lore` other than `author`, `at`, `url` and `source`. With this change's code, such an item makes
      its whole entry invalid

## 2. The field

- [x] 2.1 `ProvenanceItem` in `src/entry.ts` gains an optional `source`, and `validateProvenance`
      requires it wherever `url` is present. Tests for *A provenance item with a url names its source*
- [x] 2.2 `validateProvenance` checks the form of `source`. Tests for *A source names a host and an
      identifier*
- [x] 2.3 `validateProvenance` compares the repository named in a GitHub link with its `source`, as text. Tests for
      *A GitHub link and its source name one repository*, *Which links are in a GitHub repository*,
      including a link without `https://`, and *A mismatch error says how to fix the item*. Run them
      with no GitHub client available, so that a network call would fail them
- [x] 2.4 `validateProvenance` rejects an item that has any field other than `author`, `at`, `url` and
      `source`. Test for *Validation rejects a provenance item with an unknown field*
- [x] 2.5 `create` takes `--source`, and `provenanceFromCitations` pairs each with its `--author`. Tests for
      *`create` pairs each source with an author* and *A source is recorded, never read back from a
      url*

## 3. The check

- [x] 3.1 `checkProvenanceVisibility` in `src/propose.ts` reads `source`; remove `repoOf`. Ask GitHub
      once per distinct source. Count a repository as public only where its `visibility` is `public`.
      Tests for *A public destination refuses privately-sourced entries*, *One refused candidate
      stops the whole proposal* and *The visibility check reads each item's source*
- [x] 3.2 Catch the `GhError` a failed read raises, and list that source in the same refusal as every other
      source not known to be public. Tests for
      *A refusal says why a source's visibility is unknown*
- [x] 3.3 Add `publicSources` to `CONFIG_KEYS` and `Config` in `src/config.ts`. Tests for
      *Configuration may declare a source public*, including the refusal of a `github:` source, and
      for *A malformed `publicSources` value is refused*
- [x] 3.4 `pullRequestBody` in `src/propose.ts` shows an item's `source` where the item has no `url`. Test for *A
      proposal shows a citation that has no link by its source*

## 4. Documentation

- [x] 4.1 `docs/architecture.md` §3.1: a provenance item with a `url` carries a `source`; when the
      link is in a GitHub repository, the `source` names that repository; and a source's visibility is looked up
      when an entry is proposed, never stored
- [x] 4.2 `README.md`: what `igor propose` refuses for a public lore repository, and `--source` on
      `create`
- [x] 4.3 `igor.config.example.yaml`: `publicSources`, commented out, with when to use it. `igor init` copies
      this file into a new lore repository, so a live example would declare a source public there
