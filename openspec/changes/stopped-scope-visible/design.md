## Open Questions

- **Whether a restart by compose's restart policy keeps the environment the container was
  created with.** Task 1.9 measures it. Only task 4.2's sentence in the deployment guide rests
  on it: if such a restart rereads `.env`, the guide says a fix there takes effect at the next
  such restart as well as when the container is recreated.
- **Whether a restart by compose's restart policy keeps the count of failed starts.** Task 1.9
  measures it. The requirement *A failed start's wait doubles, up to 30 minutes* rests on the
  file that holds the count, in the container's writable layer, surviving a restart under
  `unless-stopped`. It also rests on that file going when the container is recreated, so that
  a recreated container starts from a first wait. If a restart loses the file, the software
  waits 30 seconds at every failed start, and the requirement and its scenarios would be
  rewritten to a fixed 30 seconds.
