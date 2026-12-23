# Local nightly admission with Omega

This is the **queue** half of [official cookbook 41](https://docs.futureagi.com/docs/omega/cookbook/41-nightly-scheduled-agent/). NightWatch creates a daily schedule and an `echo` agent spec. Each invocation of `admit` starts the installed Omega CLI in the job directory. **Omega** determines whether the epoch is due and whether its run is already queued, and persists the result in SQLite. The timestamp passed to `--now` simulates a clock, not an Omega receipt.

## Reproduce without credentials

Use Node 24.11+ and the separately installed npm CLI package `@future-agi/omega` **1.5.0** (`omega --version`). The SDK dependency alone does not install the CLI. The adapter looks for the global npm package along PATH; for a nonstandard installation, set `NIGHTWATCH_OMEGA_CLI_ROOT` to the absolute trusted package directory containing `package.json` and `omega-launch.cjs`. No installer runs. CLI subprocesses get a private home and temp directory, not the caller's provider or telemetry credentials.

```sh
node src/scheduler/admission.ts
node --test tests/scheduler/admission.test.ts
```

The demo invokes `omega durable-task due-run --spec omega.agent.json --schedule-file nightly.schedule.json --run-store runs.sqlite --input-template "NightWatch local admission: {taskId} {epochId}" --now <ISO> --json` and then `omega runs list --status queued --run-store runs.sqlite --json`. All calls share a new temporary job; the demo removes it at exit. The integration test explicitly skips when the CLI isn't installed. A skipped test is **not** verification; with the CLI installed, both tests should pass without skips.

| Simulated UTC time on September 23, 2026 | Expected receipt |
| --- | --- |
| 01:59:59 | `not_due`, zero queued |
| 02:00:04 | `interval_elapsed`, one queued for `scout-20260923T020000Z` |
| 02:15:00 | `alreadyQueued: 1`, zero new, same epoch and run ID |

The test opens the same SQLite store in another CLI process and checks that exactly one queued run exists and hasn't started. `createJob(dir, now)` requires a new directory under an existing trusted parent. It seeds `lastRunAt` to the latest 02:00 UTC at or before `now`, rather than importing a stale replay cursor.

## Boundaries

- No cron, OS task, daemon, hosted trigger or background worker is installed. Call `admit(dir)` explicitly for a real-clock admission. Admission does **not** authorize a repair, spend, launch an agent, or advance the cursor.
- The demo never drains the queue. A night stays due until a trusted consumer has actually completed it and reconciled `lastRunAt` to that epoch's due time. Simply firing again tomorrow does not prove a second night completed. The cookbook's drain and failed-run retry examples are not local test results.
- The deduplication observation is for **serial** calls on a shared store with a stable cursor. It proves neither simultaneous admission safety nor exactly-once external effects. Filesystem ownership, process isolation, worker recovery, budget gates and remote publication are separate concerns. Use only coordinator-owned job directories and CLI binaries.
