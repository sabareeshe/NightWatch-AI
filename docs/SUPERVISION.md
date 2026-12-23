# Offline external-worker supervision

From `D:\NightWatch-AI`, run `node --test tests/supervision/supervision.test.ts`. To keep a store for inspection instead of deleting the fixture at test teardown, run `node src/integrations/omega/supervision.ts`. The latter prints the private scratch location (under the system temp directory), session IDs and terminal statuses. Delete the generated directory after inspection. Neither command invokes Tirion, reads model credentials, modifies a target checkout or contacts a remote service.

## What the Windows smoke proves

On Windows with Node 24.11.0 and `@future-agi/omega-core` 1.5.0, Omega launched a separate Node executable for each row, wrote a fixed synthetic task to its stdin, and recorded each terminal outcome in `sessions.json` outside the worker's cwd. The worker has no filesystem grants under Node's permission model, spawns no children and makes no network requests. `inheritEnv: false` excludes the test's non-secret parent canary; the task and absence of the canary must both match before the child reports readiness and its PID.

| Probe | Observed at the supervisor |
| --- | --- |
| Non-zero exit | `failed`, exit 7 |
| Waiting leaf with 2.5 s deadline | `timed_out`, `result.timedOut === true` |
| Waiting leaf cancelled after stdout readiness | `cancelled`, cancellation request timestamp and `result.cancelled === true` |
| New invocation after the failures | `succeeded`, exit 0, distinct session ID |

The test checks that each directly observed leaf PID no longer exists when `wait` returns and that the worker directory remains empty. Each launch constructs a fresh supervisor. A fresh store reads the matching session ID, status and stdout evidence; at the end a separate Node process opens the store and verifies all four receipts. A retry here means explicitly starting **new** read-only work, not continuing a dead process or automatically rerunning a side effect.

## Evidence and boundaries

The [cookbook 52 implementation](https://github.com/future-agi/omega/blob/9526fd88f8b9/examples/cookbook/52-supervise-cli-subagents/index.mjs) and [its tests](https://github.com/future-agi/omega/blob/9526fd88f8b9/examples/cookbook/52-supervise-cli-subagents/index.test.mjs) distinguish terminal session evidence from mailbox redelivery. This adapter exercises the library path using the installed public root exports `createShellSubagentProfile`, `LocalSandbox`, `SubagentSupervisor`, `FileSubagentSessionStore`, and `createSubagentSessionReplay`. No private dist import, upstream helper, CLI or SDK model is needed.

- The adapter accepts a fixed probe mode, not an arbitrary executable, command string, input task, environment or target. Use only a newly created, supervisor-owned temp directory. Output is capped at 2 KiB and the worker emits only synthetic data. The underlying store can contain full command paths, arguments and output: it is not a sanitized production audit log.
- A local cwd and a filtered environment are not OS-level isolation. This does **not** establish network denial, an untrusted agent's filesystem boundary, descendant termination, parent-crash fencing or exclusive worker identity. The PID check is only an immediate observation about a known leaf, not a process-tree guarantee.
- No mailbox recovery plan, idempotent redelivery, abrupt supervisor termination, concurrent store contention, real usage accounting or remote-effect reconciliation was tested. Session replay reads persisted history; it does not authorize another run. See [the cookbook notes](OMEGA_COOKBOOK.md) for the separate mailbox protocol.
- Do not enable Tirion repairs on this evidence. A separately authorized isolated marker run, an Omega-supervised write under enforced OS restrictions, and evidence of cancellation/orphan handling for the actual worker are still required.
