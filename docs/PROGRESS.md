# Development ledger

| Phase | Status | Evidence / next acceptance |
|---|---|---|
| 0 Preflight | IN_PROGRESS | Empty application workspace; see VERIFIED_APIS.md. Finish cookbook and package checks. |
| 1 Foundation | BLOCKED | Package imports and abrupt checkpoint recovery passed; isolated Tirion home needs approved provider authentication before marker edit. |
| 2 Integrations | IN_PROGRESS | Read-only branch Sonar verifier implemented. Requires an authorized target and real analysis. |
| 3 Workflow | NOT_STARTED | Require exact-revision verified repair. |
| 4 Recovery | NOT_STARTED | Require five abrupt termination cases. |
| 5 Scheduling/report | NOT_STARTED | Require short genuine shift. |
| 6 CI | NOT_STARTED | Require authorized project binding and main gate. |
| 7 Submission | NOT_STARTED | No publication or six-hour shift authorized. |

Phase 0 commands: `node --version`, `npm --version`, `git --version`, `omega --version`, `tirion --version`, `gh --version`, `npm.cmd --version`, `omega.cmd --version`, `npm.cmd root -g`, `omega.cmd --help`, `omega.cmd auth status`, `omega.cmd subagent run --help`, `omega.cmd help --all`. Results and limitations in VERIFIED_APIS.md. Created this ledger, ARCHITECTURE.md, BUILD_PLAN.md and VERIFIED_APIS.md. Initial checkpoint only; subsequent tests below.

Phase 0 update: reviewed the actual three recipe implementations and tests (docs/OMEGA_COOKBOOK.md). See docs/TIRION.md and docs/SONAR.md for probe details and plan limitations. Actual account plan, SDK model access and worker success output remain unknown.

Foundation: `npm.cmd view` confirmed 1.5.0 packages; `npm.cmd install --ignore-scripts --no-audit --no-fund` installed dependencies. Created package manifest, lockfile, doctor, ignore rules, example environment, README and MIT license. `npm.cmd run doctor` imported all three packages on Windows. No coordinator credential variables present. `git init -b main` and local dependency commit `48d7a4e`; no remote. Both restricted worker probes failed before model calls. Next: provision approved worker-only authentication outside chat; repeat exact probe in docs/TIRION.md.

Core and recovery: added src/integrations/sonarqube/index.ts, tests/sonar/evidence.test.ts, src/integrations/omega/checkpoint-fixture.ts and tests/recovery/checkpoint.test.ts. `npm.cmd test` passed 8 Sonar fixture checks before the recovery test was added; `node --test tests/recovery/checkpoint.test.ts` independently passed the Windows process-kill fixture. No upstream fixture execution is counted as live agent activity. No main quality gate, PR or six-hour shift evidence exists.

Sonar follow-up: implemented bounded pagination, CE polling, deadline, transient retry cap and permanent authentication failure handling. Added tests/sonar/polling.test.ts. The combined Sonar tests passed (18 offline tests). This is not a live scan.

### Local integration target and marker retry

- Phase 1 remains BLOCKED for a live worker. Scoped Tirion config queries did not resolve the launching session's model alias inside the nested CLI. The pinned isolated Build probe exited before authentication because `provider_profiles.openai_codex` was absent. Zero model requests, no marker. See docs/TIRION.md for exact interactive provisioning and retry instructions.
- Phase 2 local fixture: created separate `nightwatch-target/` Git repository (ignored in coordinator), no remote. Shift coverage application, protected tests, TypeScript 5.9.3 pinned. Local tip `f665918`; strict build and all three target tests passed. Only src/ is eligible; never target the coordinator. No live repair permission until remote and Sonar binding supplied.
- Added deterministic issue admission/prioritization and immutable candidate scope checks in src/policies, tests/scout and tests/policies. `npm.cmd test`: 22 passed, 0 failed, including the real process-kill checkpoint fixture. Omega warns interrupted tool calls can replay without a durable tool journal; production side effects still require reconciliation. No worker sandbox claim from diff inspection.
- Added docs/SCOPE.md and docs/CONNECT.md. Next: independently validate restricted marker bytes after worker setup, isolate worker OS access, bind these components in Omega and verify external side effects before enabling promotion. No push, account changes or live Sonar scans.
