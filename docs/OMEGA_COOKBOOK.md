# Omega cookbook: what survives a restart?

The [official cookbook index](https://docs.futureagi.com/docs/omega/cookbook/) identifies three different recovery units: a **workflow superstep** (39), a **scheduled run epoch** (41), and a **mailbox delivery** (52). None promises exactly-once execution of arbitrary external effects. Links labelled *published* describe upstream behavior; code and tests below are pinned to `9526fd88f8b9`, the revision named by the published index. Function calls show the arguments used by those examples, not exhaustive SDK types. Recipe helpers are not package exports.

## 39 · Resume a checkpointed workflow

[Published recipe](https://docs.futureagi.com/docs/omega/cookbook/39-crash-safe-workflow/) · [README][39r] · [runnable source][39s] · [tests][39t]

The runner awaits `onEvent(event)`. The recipe's `checkpointSaver(dir)` handles `workflow.checkpointed`: it writes `{ workflowRunId, checkpoint }` to a temporary file, renames it over the latest checkpoint, then appends a summary to a JSONL history. The checkpoint, not the history, supplies the input and saved outputs. A saver that throws fails the run instead of allowing the next superstep to start. This is application-owned plain-text storage, not an automatic database backup. The CLI's `omega workflow run` saves after return; a killed CLI run alone does not demonstrate mid-run durability.

`resumeFromDisk(dir, options?)` rebuilds the runtime and calls `runner.resume(orderWorkflow(model), { input: checkpoint.state.input }, { checkpoint })`. Keep compatible step/edge IDs, tools and models: a checkpoint stores data, not executable code. The tests kill the child during courier booking, *after* the charge is checkpointed. Stock and charge do not run again; booking does. A failed checkpoint can also retry the failed node. Nodes in the same superstep are checkpointed together: even a completed sibling can repeat. Use a stable idempotency key for each external effect, including the call that was in flight when the process died.

## 41 · Queue a nightly epoch, then drain it

[Published recipe](https://docs.futureagi.com/docs/omega/cookbook/41-nightly-scheduled-agent/) · [README][41r] · [runnable source][41s] · [tests][41t]

Omega does not wake the job. Cron or another external scheduler invokes `node index.mjs tick <dir>`; `tick(dir, { now } = {})` calls `schedule(dir, { now })` then `drain(dir)`. `--now` simulates time in tests. The source uses these two separate CLI operations in the job directory:

```sh
omega durable-task due-run --spec omega.agent.json --schedule-file nightly.schedule.json --run-store .omega/runs.sqlite --input-template 'Write the digest for {epochId}.' --json
omega worker --run-store .omega/runs.sqlite --max-runs 10 --json
```

`nightly.schedule.json` identifies the task, schedule, daily cadence and `lastRunAt`; SQLite holds the queued runs. The epoch is the **due time**, not the late cron firing time. A second serial firing while that epoch is queued reports `alreadyQueued`; a worker outage need not lose the queued run. The recipe, not the CLI, writes the newest successful due time for **this schedule** back to the schedule file. That write is separate from worker completion. The test is not proof of transactional cursor updates or deduplication across simultaneous schedulers.

For a new job use `node index.mjs init <dir>`: it seeds the latest 02:00 UTC at or before now and refuses to overwrite the schedule. Copying the replay fixture instead catches up from September 2026, one missed night per tick, oldest first. Without an explicit cursor the run store supplies the anchor and counts failed runs; without cadence the schedule is manual. With the recipe cursor a failed epoch stays due for up to **three runs total**. Forcing creates a different epoch without `nextRunAt`; operator reconciliation of the cursor is then needed. The CLI worker uses stub implementations for declared project tools; workers executing real tool code need the application runtime.

## 52 · Supervise a process; recover a delegation

[Published recipe](https://docs.futureagi.com/docs/omega/cookbook/52-supervise-cli-subagents/) · [README][52r] · [runnable source][52s] · [tests][52t]

`new CommandSubagentRunner().run({ task, profile, sandbox, trace, parent: { agentId: "lead" } })` writes the task to the process's stdin and returns status, exit code, output and bounded evidence. The recipe opts out of parent environment inheritance with `new LocalSandbox({ mode: "local", root, inheritEnv: false })`. This is environment control, not a claim of OS isolation. For durable session records it constructs `new SubagentSupervisor({ store: new FileSubagentSessionStore(storePath) })`, calls `start({ task, profile, sandbox })`, `cancel(id, reason)` and `wait(id)`. A fresh store can list completed sessions; `createSubagentSessionReplay(session)` and `compareSubagentSessionReplays(a, b, options)` compare stored evidence, not live processes. The tests distinguish failure, timeout and cancellation.

Mailbox recovery is separate from session replay:

1. Persist the mailbox and snapshot interactive work with `omega delegated-work interactive-session-save <session> --mailbox-store <mailbox> --store <sessions>`. Save before a possible crash; without a saved interactive session the planner cannot infer one.
2. `omega workers recovery-plan --sessions <sessions> --mailbox-store <mailbox> --session-store <recovery> --at <time> --out <plan>` inspects without changing deliveries. In the example, one minute after the latest turn the active session is marked `resume`; after ten minutes (default staleness five minutes) it is marked `restart` with its unacknowledged delegation listed for redelivery. A 60-second mailbox claim lease is **not** the worker staleness threshold.
3. `omega workers apply-recovery --plan <plan> --mailbox-store <mailbox> --session-store <recovery>` queues a copy referencing the original in `metadata.recoveryRedeliveredFrom`. Applying the same plan again adds no copy. The restarted worker claims and acknowledges the copy with evidence, then explicitly acknowledges the original as superseded. Apply does not retire the original, and claim skips it once its copy exists, even after lease expiry. This tests idempotent **redelivery**, not resumption of a dead OS process or exactly-once task effects.

### Verification scope

The recipe summaries above describe upstream source and test assertions. Separately, `node --test tests/recovery/checkpoint.test.ts` passed on Windows with Node 24.11.0 and installed `@future-agi/omega-core` 1.5.0. Our [fixture](../src/integrations/omega/checkpoint-fixture.ts) uses only published root exports. The [local test](../tests/recovery/checkpoint.test.ts) waits for a forked child to enter the booking tool, forcibly terminates it, waits for exit, and resumes from its on-disk checkpoint in a new runner. The saved frontier is `book`; the resumed run succeeds and the effect log reads `charge, book, book`. No model, payment, courier, or network is involved. Omega warns that there is no durable tool journal: the repeated in-flight booking is intentional. This is a process-termination test, not a power-loss or exactly-once guarantee. Recipes 41 and 52 were not exercised by this test. In a built upstream checkout, each linked `index.mjs` is runnable with `node`; each adjacent test file uses `node --test <path-to-index.test.mjs>`. No Omega dependency or credential is needed to read this note.

[39r]: https://github.com/future-agi/omega/blob/9526fd88f8b9/examples/cookbook/39-crash-safe-workflow/README.md
[39s]: https://github.com/future-agi/omega/blob/9526fd88f8b9/examples/cookbook/39-crash-safe-workflow/index.mjs
[39t]: https://github.com/future-agi/omega/blob/9526fd88f8b9/examples/cookbook/39-crash-safe-workflow/index.test.mjs
[41r]: https://github.com/future-agi/omega/blob/9526fd88f8b9/examples/cookbook/41-nightly-scheduled-agent/README.md
[41s]: https://github.com/future-agi/omega/blob/9526fd88f8b9/examples/cookbook/41-nightly-scheduled-agent/index.mjs
[41t]: https://github.com/future-agi/omega/blob/9526fd88f8b9/examples/cookbook/41-nightly-scheduled-agent/index.test.mjs
[52r]: https://github.com/future-agi/omega/blob/9526fd88f8b9/examples/cookbook/52-supervise-cli-subagents/README.md
[52s]: https://github.com/future-agi/omega/blob/9526fd88f8b9/examples/cookbook/52-supervise-cli-subagents/index.mjs
[52t]: https://github.com/future-agi/omega/blob/9526fd88f8b9/examples/cookbook/52-supervise-cli-subagents/index.test.mjs
