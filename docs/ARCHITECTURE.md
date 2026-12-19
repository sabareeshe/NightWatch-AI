# NightWatch trust boundaries (design)

Omega owns scheduling, agent execution, workflow checkpoints and worker supervision. NightWatch owns authorization and reconciliation of external effects. A saved workflow step is not a transaction with GitHub or SonarCloud.

Scout reads issue evidence → deterministic admission → Surgeon requests a scoped Tirion edit in isolation → Guardian compares against immutable base, runs trusted checks and binds analysis to candidate SHA → publisher reconciles a deterministic PR head → Reporter summarizes persisted passports. No agent can waive missing evidence. No automatic merge.

The repair identity must not receive publisher credentials. A Git worktree is not an OS security boundary: isolate worker filesystem/process access before enabling live delegation. Never execute candidate code alongside write credentials. Quarantine an interrupted workspace until all writers are accounted for.
