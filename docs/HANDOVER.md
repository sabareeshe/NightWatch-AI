# NightWatch AI — provider-switch handover

**Resume in `D:\NightWatch-AI`.** Open this folder as the next Tirion session's workspace. The C: checkout is an older copy. Switching the chat provider does not provision the isolated repair worker or authorize another model to receive source. Development is paused, not complete. No six-hour shift or automated merge is authorized.

## First task: prove one restricted worker write

1. Preserve the uncommitted files listed below. Do not reset, clean, re-clone over D:, create new repos, import Sonar projects, or repeat baseline scans simply to recover context.
2. Use the **existing** empty Git checkout and sibling runtime, not the GUID-based new-workspace setup in [TIRION.md](TIRION.md). The operator signs in from a new PowerShell terminal; do not read or copy credential stores:

   ```powershell
   $env:TIRION_HOME = 'D:\NightWatch-AI\.nightwatch\astra-marker\home'
   Set-Location 'D:\NightWatch-AI\.nightwatch\astra-marker\repo'
   tirion auth login --setup --local --device openai_codex
   ```

3. Use only the approved `openai_codex` / `gpt-6.2-astra` combination. Stop if unavailable. From that same isolated environment, confirm the checkout is still empty and has no remote. Run the **pinned restricted Build marker command** in [TIRION.md](TIRION.md), not an Ask-mode prompt. Keep the required shell sandbox, tool allowlist, fail-on-ask, request cap and timeout. Do not manually write the marker. Require a successful process exit and structured terminal result, then run `D:\NightWatch-AI\scripts\verify-marker.ps1 -Repo $PWD.Path` to check exact bytes, file type and checkout status. Keep only sanitized evidence. A failed or interrupted attempt is not permission to overwrite a previous marker or widen access.
4. Only after that result: verify an Omega-supervised Tirion write with a supervisor-owned isolated workspace and bounded worker identity/lifetime. A direct CLI write is not this second test. Capture real success/failure receipts before enabling an adapter. Then pursue one genuinely eligible target issue and independently verify it. If there is no issue, record idle; never seed a defect. Do not create a PR that is presented as verified merely to obtain a PR scan.

**Worker evidence to date:** Tirion `0.5.0.983+a793bae22837` Build probes failed before any model request or tool call. A private home solved the initial storage failure but lacked an admitted provider profile. Last isolated `tirion config show roles.build` returned default/unset; marker checkout status was clean. No successful worker sign-in, marker, supervised edit, repair commit or PR has been observed. Previous permission cards are not outstanding authorizations to replay after switching accounts. Human device sign-in is the immediate dependency; event gate confirmation and later paid-run approval are separate.

## On-disk and published state

| Git root | Branch and HEAD | Origin |
|---|---|---|
| `D:\NightWatch-AI` | `main` = local `origin/main`, `eb946e5274815a4a2d425876d57bed8a3765696e` | https://github.com/sabareeshe/NightWatch-AI |
| `D:\NightWatch-AI\nightwatch-target` | `main` = local `origin/main`, `616b6b79458faaf2e194bb0ef9f8ccdf738a7104` | https://github.com/sabareeshe/nightwatch-target |

Target working tree clean; independent Git history, intentionally ignored by coordinator. No staged coordinator changes at inventory. Local-only coordinator work: `docs/MAIN_BASELINES.md`, `src/integrations/sonarqube/pr.ts`, `tests/sonar/pr.test.ts`, plus modified `docs/PROGRESS.md` and new `docs/HANDOVER.md` from this handover. Git also reported an unexpected untracked root entry **`NUL`**. Origin/content unknown; left untouched. Do not stage it or use `git add .`. Review and stage intended paths explicitly. Nothing was committed or pushed for the handover. Private worker/runtime folders stay local, never in an evidence bundle. Last session task inventory: all 11 listed tasks completed, including the CI worker. No active session job required termination; this was not a machine-wide process shutdown.

## Verified integration and tests

- Windows: Node 24.11.0, npm.cmd 11.6.1, Git 2.51.2.windows.1, Omega CLI 1.5.0. Three pinned `@future-agi` 1.5.0 package roots imported. Use `.cmd` launchers where PowerShell shims fail; no policy change needed. CLI OAuth discovery is **not** proof of SDK authentication. [VERIFIED_APIS.md](VERIFIED_APIS.md) and [OMEGA_COOKBOOK.md](OMEGA_COOKBOOK.md) distinguish implementation, installed exports and upstream-only tests.
- Design: Omega owns durable workflow, scheduling and supervision; NightWatch owns deterministic admission, evidence and reconciliation. Recipes 39/41/52 cover superstep checkpoints, scheduled epochs and supervised CLI workers, respectively. Only the local Omega checkpoint fixture has demonstrated restart: a checkpointed effect ran once; interrupted work ran twice. No exactly-once external effects claim. See [ARCHITECTURE.md](ARCHITECTURE.md).
- One target, one repair worker; only Tirion may edit approved application source. Scout prioritization, budget admission and immutable-commit file checks exist, not production orchestration. Tests, CI, config and policy are outside repair scope. A worktree or diff check is not a sandbox. See [SCOPE.md](SCOPE.md).
- EU SonarCloud organization `sabareeshe` has two existing public projects with verified GitHub bindings: `sabareeshe_NightWatch-AI` and `sabareeshe_nightwatch-target`. Free plan; main and PRs targeting main supported, not arbitrary candidate branch analyses. Both use automatic analysis. GitHub Actions runs tests separately; its manual scan is not the source of the gate results. Do not enable competing scanners or purchase a plan. No scanner credential was read or exported for this handover.
- [Coordinator hosted CI](https://github.com/sabareeshe/NightWatch-AI/actions/runs/50479878431): 24 tests passed on published commit. [Target hosted CI](https://github.com/sabareeshe/nightwatch-target/actions/runs/50480054301): strict build and 3 tests passed; local LCOV recorded 22/22 lines in `src/coverage.ts`, not whole-project coverage. **Latest local coordinator `npm.cmd test`: 26 passed, zero failed** with the unpublished PR probe. No rerun for documentation only.
- [MAIN_BASELINES.md](MAIN_BASELINES.md) records main analysis IDs `ed42dd8e-9b49-4cd9-8c0c-b144b414542d` and `62971d6c-671a-4459-b920-7753bfadbaa4` respectively. Both exact-SHA gates **OK** on `Sonar way`; earlier scans returned NONE. Confirm the organizer's required gate separately. Do not change it.
- Read-only branch verifier polls `ce/task`, binds analysis ID/revision, checks `qualitygates/project_status` and paginates `issues/search`. For Free-plan PRs, Sonar issue search accepts `pullRequest`; analysis history does not. Local `pr.ts` cross-checks GitHub base/head, Sonar App check identity and explicitly fixed issue, rejects stale/main-only evidence, and always returns `promotionAuthorized: false` on success. Fixtures are not live acceptance. Last target query found no open PR. Obtain genuine analysis-bound resolution evidence before promotion; if unavailable, remain blocked. See [SONAR.md](SONAR.md).

## Remaining acceptance and submission

[PROGRESS.md](PROGRESS.md) is the phase ledger. Preflight is complete; no end-to-end release or submission is complete. Remaining work:

- Live Omega model smoke; supervised worker admission, timeout/cancellation, measured usage and orphan fencing; four specialist agents and durable state handoffs; trusted isolated tests/build and verification receipt; safe idempotent draft/review and publication policy. No auto-merge.
- Persist intent and reconcile discovery, worker, commit, pending analysis and PR creation across **five abrupt-kill tests**. Prevent duplicate publication, overlapping shifts and budget overruns. Complete negative tests and sensitive-output redaction.
- Repair Passports for successful and unsuccessful attempts, real JSONL evidence, reports in JSON/Markdown/HTML, measured usage/idle time, sanitized export, production CLI status/resume and scheduled shifts. Validate a short live shift first.
- Confirm event-assigned main gate, secure CI settings and any required external permissions; never use main analysis as PR verification. No exceptions or suppressed findings to pass a gate.
- Obtain explicit budget authorization **before** a genuine six-hour unattended run. Collect real logs and demonstrate pull-the-plug recovery within a three-minute video. Finish README/runbooks, demo and submission checklist by **December 23, 2026, 11:59 PM IST**. No live-run or demo evidence exists yet.
