# Evidence ledger — 2026-12-23

| Observation | Evidence |
|---|---|
| Authorized finding | `AaKToqDTcw2ZqsRfJFjF`, TypeScript S8786, `src/client/store.ts`; baseline `8275a6c8f7466553215e1623155074b890a66a4e` |
| Live assignment | `omega-lightning-structured`; Omega called Nemotron Lightning once and saved the accepted two-ended scan plan before applying it |
| Guardian | 425/425 trusted tests, 19,608 normalization cases, unchanged protected files. Receipt SHA-256 `21f1297def8d84dc462a3291b91ee7405088695437083d8b02fa09746f39c70e` |
| Published repair | PR #1, head `fe21e487ac6510be171510a0da4d3b9ebaf193aa`, base `main` |
| PR verification | SonarCloud PR listing identifies that exact head and gate `OK` at `2026-12-23T10:40:00+0000`. Original issue absent from PR search, no changelog event; analysis-task endpoint required authentication. **Resolution unverified** |
| Coordinator main | Final published main `6dddf13fd485f4eb7c25ff99b05f7f849f5694c5`; exact-revision analysis `f5a6d0cd-f054-4dc2-80e2-e79b5dae522d` returned gate `OK` with no failed conditions |
| Live pull-the-plug | Terminated a live Omega discovery child after workflow checkpoint and before receipt. Confirmed receipt absent; recovered it from terminal checkpoint without invoking inference or discovery again. Run `966569ec-3404-4785-9cda-df04cb31f329`; analysis `9a934325-e6be-4425-9a1a-f5963c80b184`; observed `2026-12-23T10:43:20.204Z`, zero unresolved issues. Read-only discovery, not recovery during a repair |
| Six hours | Not started. No completed six-hour maintenance log; no claim based on idle observation or elapsed wall time between attempts |
