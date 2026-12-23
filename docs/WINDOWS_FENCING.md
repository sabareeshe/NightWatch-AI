# Windows Job Object fencing fixture

These standalone Windows checks do not launch Tirion, access the network, inspect a target, or run repairs. The default mode uses only copies of the locally compiled fixture (controller, supervisor, root, and leaf). The optional Omega mode loads the locally installed Omega library in a fixed Node supervisor and launches a synthetic Node leaf. Neither mode exercises real NightWatch launch or recovery wiring.

## Native baseline

Run from the repository root on Windows 10 or later using Windows PowerShell 5.1 and its .NET Framework C# compiler:

```powershell
powershell.exe -NoProfile -NonInteractive -File scripts/fencing/windows-job-fixture.ps1
```

The script compiles the fixture in a unique temporary directory and removes that directory on exit. The supervisor opens one unnamed, non-inheritable Job Object and sets `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` without either breakaway flag. `CreateProcess` assigns the root atomically via `PROC_THREAD_ATTRIBUTE_JOB_LIST` and creates its initial thread suspended; the supervisor resumes it only after creation succeeds. The leaf inherits job membership. The supervisor confirms the two job members and duplicates only their waitable **process handles** into the controller. It does not transfer the job handle.

The controller checks that both handles are unsignaled (the processes are still alive), forcibly terminates only the supervisor, then waits for the supervisor and both retained handles to signal. It never kills either job member directly, and does not use PID polling to prove exit. Success prints `PASS: supervisor killed; both previously live job members exited (retained handles)`.

Readiness and exit waits are bounded. On failure the controller attempts to terminate only its own supervisor; the supervisor has a 45-second watchdog after readiness and each workload process has a two-minute sleep limit. A failing Job Object operation reports the operation and Win32 error and exits nonzero. A restrictive parent job or execution policy may prevent the fixture from running; leave those protections in place. There is no breakaway, elevation, or fallback that launches the root outside the job.

## Node Omega boundary

With the repository's Node version and `@future-agi/omega-core` already installed locally, run:

```powershell
powershell.exe -NoProfile -NonInteractive -File scripts/fencing/windows-job-fixture.ps1 -Omega
```

The same suspended/atomic launch puts `node.exe` in the job before its initial thread can execute. The native controller, not the Node supervisor, owns the only handle to the outer job. The fixed supervisor uses Omega's `SubagentSupervisor` and `LocalSandbox` to start a Node leaf with `--permission`, disabled environment inheritance, a private scratch directory, and synthetic stdin. It reports readiness only after the leaf echoes acceptance and its PID. The native controller verifies that PID belongs to the job and retains process handles for all members observed at readiness, including any additional processes. The wrapper accepts no command, worker script, or target from the caller.

The mode runs two independent trials against fresh jobs:

1. Force-kill only the Node supervisor by handle. Observe whether the leaf exits while the controller still holds the job open. Then close the job and verify all retained process handles signal. An early leaf exit is evidence of what happened after supervisor kill, **not** proof that it was caused by the controller-owned Job Object.
2. Leave the Node supervisor and leaf alive and close only the controller's job handle. Require the supervisor, leaf, and all additional observed members to exit by retained handles. This directly tests the controller-owned job's kill-on-close behavior with the actual Omega library launch path.

Verification on Node `v24.11.0` and Omega Core `1.5.0`: both trials and the native baseline passed. In trial 1, the leaf exited with code `0` while the controller still held the job open; the fixture does not attribute that exit to the outer job or infer its cause. One additional job member was observed and verified exited in each trial. The runner reported a managed Windows process-tree job but no OS sandbox backend for this invocation, so this is not deployment-sandbox evidence. No sandbox or execution-policy settings were changed.

## Restricted Omega–Tirion marker

```powershell
powershell.exe -NoProfile -NonInteractive -File scripts/fencing/windows-job-fixture.ps1 -TirionMarker
```

This live mode is opt-in and host-specific. It preserves the audited `src/integrations/tirion/marker.ts` launch (pinned Tirion binary, `--shell-sandbox required`, workspace-only access, only `write_file`, fail-on-ask, no subagents, no auto-save, and at most three model requests). It can contact the configured model provider; it does not contact Git remotes or repair a target. The native launcher rejects any byte change in that marker source before launch. The marker itself validates the executable digest and uses a fresh template-free repository without remotes; existing fixtures and worktrees are not reused. The marker's own sanitized receipt remains in its disposable run directory as in the unfenced marker mode.

The native controller assigns the Node supervisor to the job before resuming it. It captures a retained handle for the pinned Tirion image and checks its membership via `IsProcessInJob`. A pass requires both a successful existing marker verifier and observed Tirion job membership. The controller then closes the job, checks the process handles, and fails closed on timeout or failure. It does not kill a running model request to simulate a crash: that boundary is covered by the synthetic Omega trials. A native launch error includes the Win32 operation and code; no fallback weakens either job or inner sandbox. The existing marker deliberately does not emit raw provider or Tirion diagnostics.

Live verification passed after one-time operator approval. The fenced Node supervisor exited 0, the existing restricted marker verifier passed, `IsProcessInJob` confirmed membership for the pinned Tirion image, and both retained process handles were signaled by the end of cleanup. The runner reported a managed Windows process-tree job but no outer OS sandbox backend for this invocation. Tirion's required inner sandbox and approval restrictions remained in force. This verifies the live fixed-marker path on this host, not compatibility with a deployment sandbox or forced termination of a live Tirion worker.

## First local S8786 repair attempt

The fixed `-TogglyS8786` mode pins the repair source, baseline `8275a6c8f7466553215e1623155074b890a66a4e`, issue `AaKToqDTcw2ZqsRfJFjF`, Tirion binary, and a single edit in `src/client/store.ts`. It admits only `read_slice` and `apply_patch`; the sandbox is required, approval mode is fail-on-ask, and there is no crash injection. There is no generic command or repository parameter. The separate candidate verifier requires exact expected source bytes, independently compares the other worktree bytes against the trusted baseline, checks normalization equivalence, and runs the unchanged Vitest suite only after those checks pass.

The first attempt failed closed. The native controller reported `fixed local Toggly S8786 repair supervisor exited 1; verified Tirion job member: False`. The sanitized receipt reported `failed; exit=1; timeout=false; cancelled=false; Tirion did not complete`; no more specific Tirion failure is established. The detached no-remote checkout at `D:\NightWatch-AI\.nightwatch\toggly-s8786-candidate\repo` remained clean at the pinned baseline. Offline lockfile dependency staging passed, but there was no changed candidate to test. The dispatch sentinel prevents retrying in this checkout. There is no publishable patch or live repair containment evidence from this attempt.

Offline follow-up checked the installed CLI help and the successful marker's launch flags: repeated `--allow-tool` is supported and the shared restricted flags match. The repair prompt now supplies the exact `apply_patch` JSON (`search_replace`, one path, no follow-up command). Future failures classify the structured result before discarding stdout/stderr and retain only allowlisted status/category fields, bounded counts and fixed diagnostic hints; the first attempt's raw result was not retained and cannot be reconstructed. These hardening changes did not establish the cause of the first failure.

A separately authorized, single instrumented attempt used the fresh no-remote checkout at `D:\NightWatch-AI\.nightwatch\toggly-s8786-instrumented\repo`. It failed closed again: the native controller reported supervisor exit `1` and no observed Tirion job membership; the sanitized receipt classified `failed-with-aggregate` (both Omega and Tirion `failed`, exit `1`, zero model steps and zero tool calls, diagnostic hint `none`). This narrows the problem to a failure before any recorded model or tool activity, but does not establish the exact cause. The checkout remained clean at the pinned baseline, so no candidate tests ran. Both failed receipts and sentinels were retained, and this attempt was not repeated.

Before promoting this to production, separately verify the deployed owner and launch boundary, handle inheritance, nested jobs in the real sandbox, and supervised recovery. In particular, do not assume that killing a supervisor will close a job handle that a surviving controller owns.
