## 1. Tests

- [x] 1.1 Tag the cases of `test/deferred-store.test.ts` that check this change's scenarios. Take *The
      record is a cache, not a source of truth* out of `openspec/spec-trace-baseline.txt`, the list of
      scenarios no test tags, because a test now tags it
- [ ] 1.2 Test *Content that is not JSON* in `test/deferred-store.test.ts`: a cycle's read and a handoff
      both throw, and `deferred.json` is unchanged. Only the test is missing: `readStateForUpdate` in
      `src/state.ts` already throws on such content

## 2. Archive

- [ ] 2.1 Once the spec is approved and 1.2 is done, archive this change on the branch that holds its code, before that
      branch merges
