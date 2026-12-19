# Integration evidence

Native Windows preflight: Node v24.11.0; Git 2.51.2.windows.1; npm.cmd 11.6.1; omega.cmd 1.5.0; Tirion 0.5.0.983+a793bae22837. Bare npm and omega PowerShell shims failed AuthorizationManager checks; their installed .cmd launchers worked without changing execution policy. gh was not on PATH.

`omega.cmd auth status` reported an OpenAI OAuth login. This is CLI discovery, not SDK authorization. Do not copy the CLI credential store. `omega.cmd subagent run --help` documents command, repeated argument, task on stdin, cwd, session store and admission limits. `omega.cmd help --all` lists durable-task schedule-plan/due-run and workflow get/resume. Help is not a successful recovery test.

Official cookbook index: https://github.com/future-agi/omega/blob/main/examples/cookbook/README.md . See companion integration notes as they become available. Do not use an example's workspace import as proof of a published export. All three pinned @future-agi Omega 1.5.0 package roots imported successfully on Windows via `npm.cmd run doctor`. See [Omega checkpoint, scheduler and supervisor](OMEGA_COOKBOOK.md), [Tirion worker probe](TIRION.md), and [Sonar analysis evidence](SONAR.md).
