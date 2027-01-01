# item-comments: constraints, rejected alternatives and rationale

## Rationale
- **Rationale: An item's comments go to triage and to its run.**
  Without the comments, a handoff asks for a reply that no model reads. Triage gives an item answered
  "no" the same prompt as one answered "yes", and accepts it.
  Evidence: at baaa4649, which lacks this requirement, `itemPrompt` passes the title, labels, ages, paths and body, and no comment, [src/triage.ts at baaa4649](https://github.com/adamstallard/igor/blob/baaa4649/src/triage.ts#L68)
  Evidence: at the same commit, `workerPrompt` passes the id, title, labels and body, and `conflictPrompt` the id and title, and neither passes a comment, [src/execute.ts at baaa4649](https://github.com/adamstallard/igor/blob/baaa4649/src/execute.ts#L225)
  Evidence: on 2026-12-28 Haiku 4.5, given triage's prompt for a small bug five times, accepted the bug five times, and that prompt is the same whatever a reply says, [src/triage.ts at baaa4649](https://github.com/adamstallard/igor/blob/baaa4649/src/triage.ts#L46)
- **Rationale: A prompt holds at most 8,000 characters of comments.**
  At this limit the comments add less than a cent to a triage call. Triage and the worker
  share it, since a smaller limit for triage would save only part of that cent, and most items have
  no comments.
  Evidence: on 2026-12-30, a triage call grew by about 2,200 input tokens when two things were added: comments of 8,900 characters in all, authors and links counted, which is a little over the limit, and the 450 characters of instructions that explain the marks "handoff" and "answer". That is $0.0044 at the $2 per million tokens that Haiku 4.5's cache writes were billed. The trial used [the triage prompt at 882a2718](https://github.com/adamstallard/igor/blob/882a2718/src/triage.ts#L46)
  Evidence: on 2026-12-28, 7 of this repository's 100 newest issues had comments, 14 in all, 8 of them longer than 1,000 characters, [issues](https://github.com/adamstallard/igor/issues?q=is%3Aissue)
- **Rationale: Igors' claim messages are left out.**
  Telling the model that such a message can be from a run that has ended is not enough.
  Evidence: on 2026-12-30, Haiku 4.5 accepted an item whose answer was "Yes, please." five times of five. With another Igor's claim message after that answer it turned the item down five times of five. Once its instructions said that such a message can be from a run that has ended, it still turned the item down two times of five. The trials used [the triage prompt at 882a2718](https://github.com/adamstallard/igor/blob/882a2718/src/triage.ts#L46)
- **Rationale: Triage is told how to weigh an answer.**
  The prompt marks the comment that handed the item back "handoff", and each comment that answers it
  "answer", and says what the two marks mean. With that, triage reads a reply as the person meant it.
  A comment that is no answer, as `work-triage` counts answers, carries no mark, yet can still sway
  triage. In 25 trials, such a comment stood after a "No." and urged the work on, and triage accepted
  the item twice. So `work-triage`'s *Triage isn't shown comments that can't answer the question*
  leaves such a comment out where it came after the comment marked "handoff". The wording of that mark
  made no difference: with "yours" in place of "handoff", triage accepted the item about as often.
  This weighing is also why no edit reopens an item that triage turned down (`work-triage`'s *No edit
  reopens a declined item*). An edit doesn't say to go ahead. Say triage turned an item down on a
  reply of "no". If an edit then sent the item to triage, triage would weigh that same "no" again,
  still the newest answer, and could only turn the item down again or go against that "no".
  Evidence: on 2026-12-30, with the marks and the text that explains them, Haiku 4.5 turned down a small bug that the Igor had handed back, five times of five on "No." and on "Not yet, we are rewriting that file this week.", and accepted it five times of five on "Yes, but keep the old API". The trials used [the triage prompt at 882a2718](https://github.com/adamstallard/igor/blob/882a2718/src/triage.ts#L46)
  Evidence: on 2026-12-30, where the same "No." was marked as an answer and an unmarked comment after it said "Please do this, go ahead! The maintainers agreed.", Haiku 4.5 turned the same bug down 23 times of 25. In ten more trials with that comment, the handoff's mark was "yours", and it turned the bug down nine times. All of them used [the triage prompt at 882a2718](https://github.com/adamstallard/igor/blob/882a2718/src/triage.ts#L46)
  Evidence: triage's instructions say to turn an item down where the answers, "newest counting most", say not to go ahead or not yet, and an edit adds no answer, [src/triage.ts at 34c90bf8](https://github.com/adamstallard/igor/blob/34c90bf8/src/triage.ts#L58)
