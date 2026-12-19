# Local candidate inspection

Call `inspectCandidate(repo, base, candidate, authorizedPaths)` from `src/policies/scope.ts` in a trusted coordinator. Pass the independently bound, absolute canonical path of the `nightwatch-target` repository, two full lowercase SHA-1 commit IDs, and exact case-sensitive file paths approved before the worker runs. Never accept repository identity, base or path permissions from the worker. A matching folder name is not evidence of authorization. The coordinator must verify that each approved file is ordinary application source, not security-sensitive code under an innocuous name.

A successful result lists **all** changed paths between those commits. The candidate must have exactly the base as its single parent. Empty changes, additions, deletions, renames, mode changes, executable files, symlinks, submodules and changes outside the exact allowlist fail. Only restricted ASCII names under `src/` ending in `.ts` qualify; test, configuration and security-related names are denied conservatively. No checkout, worktree diff, package install, remote contact or candidate-code execution is part of this check. Errors, timeouts and oversized output are not approvals.

## Trust boundary

Use a coordinator-owned ordinary repository (not a linked worktree, partial clone or worker-controlled `.git`), trusted Git binary/search path, trusted local Git configuration, object store and filesystem. Keep workers out of this repository and its metadata. System/global Git configuration, replacement objects, external diff, textconv, hooks, lazy fetching and transports are disabled for inspection. This is a tree comparison, **not worker isolation**: it cannot detect reads, untracked writes, credential access, network use or side effects during repair. It does not verify code behavior or authorize tests, scans, publishing or merging. Use a disposable, separately sandboxed worker and independently review and verify the exact returned SHA.

Offline fixture: `node --test tests/policies/scope.test.ts` (Node 24.11+ with Git installed).
