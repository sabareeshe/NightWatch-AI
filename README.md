# NightWatch AI

**You sleep. Your codebase improves.** An autonomous overnight code maintenance and recovery crew for one explicitly authorized Git repository.

## Development status

Not approved for unattended or production use. See [the execution ledger](docs/PROGRESS.md) for tested capabilities. The intended flow is Sonar discovery → Omega-supervised Tirion repair → independent verification → human-reviewed PR. Neither a model recommendation nor a main-branch gate is evidence that a candidate passed.

## Local preflight (Windows)

Use Node 24.11 or newer and the existing Omega and Tirion installations. From this directory run `npm.cmd ci --ignore-scripts`, then `npm.cmd run doctor`. The doctor imports the pinned packages and reports credential **presence**, not validity. Do not paste credentials into chat, logs, or the repository. No access token is needed for package preflight. See `.env.example` for future coordinator-only bindings.

## Offline presentation

From the project root, run **`npm.cmd start`** and open the loopback URL it prints. This starts the dashboard and morning report without credentials, model calls, or remote writes. Use `npm.cmd run report` for JSON. Scout admits findings, Surgeon proposes changes through fenced Tirion under Omega, Guardian validates candidates, and Reporter presents recorded results. See [submission instructions](docs/SUBMISSION_WALKTHROUGH.md). For a local HTML dashboard in PowerShell, run `node src/reporting/demo.ts | Set-Content -Encoding utf8 nightwatch-briefing.html` and open that file. The briefing reads a fixed set of local receipts without a server, credentials or provider access. It distinguishes the original monitored repository from the Toggly repair and displays missing evidence rather than substituting demo data. Do not publish `.nightwatch`.

## Evidence and safety

- [Verified interfaces and limitations](docs/VERIFIED_APIS.md)
- [Architecture and trust boundaries](docs/ARCHITECTURE.md)
- [Build and acceptance sequence](docs/BUILD_PLAN.md)

No automatic merge, paid shift, remote publication or event-quality-gate change is enabled. Fixture tests do not count as hackathon activity. MIT licensed.
