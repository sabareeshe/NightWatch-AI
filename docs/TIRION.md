# Tirion worker: not enabled

Tested on Windows with `tirion 0.5.0.983+a793bae22837`. `tirion --help` and the bundled `tirion help headless` distinguish `--access` (what needs approval) from `--prompt-permission-mode` (how an unattended run handles approval). The default can approve requests: use `fail-on-ask`. A launch directory inside another checkout is not a separate workspace; initialize a disposable checkout first.

## Isolated write probe

In a fresh disposable Git workspace, with no remote, the probe invoked:

```powershell
tirion --mode build --access workspace --shell-sandbox required --allow-tool write_file --no-subagents --no-memory-auto-save --prompt-permission-mode fail-on-ask --ephemeral --in-process --max-model-requests 3 --timeout 60 --format result-json --prompt 'Use write_file once to create marker.txt here containing only TIRION_SMOKE_OK. Do nothing else.'
```

**Observed:** exit 1 before any model request or tool call. The enclosing Windows sandbox made the nested worker's application-data directory read-only. Even with `--ephemeral`, startup attempted to create its `Tirion\workspaces` directory. Stdout contained a schema-version-1 JSON aggregate with `outcome.status: failed`, `exit_code: 1`, `model_steps: 0`, and `tools.calls: 0`; stderr carried a separate diagnostic. This proves failure reporting, not successful editing. The probe directory was removed. No elevated access or network consent was used.

**Isolated-home retry:** `tirion storage --help` identifies `TIRION_HOME` as the storage root. Setting it process-locally to a new writable directory beside (not inside) the disposable checkout got past the filesystem failure without elevating access. The worker then exited 1: `no provider is configured`; the provider profile needs primary credentials. The aggregate again reported zero model steps and zero tool calls, with `sandbox_degraded: false` and `approval_bypass: false`. No credentials were read or copied, and both directories were removed. An operator must provision an approved provider profile in the isolated runtime with `authentication.primary` bound to its designated environment variable, and allow provider connectivity while retaining the worker's restrictions. No live success response has been observed.

### Astra 2: pinned probe and operator retry

The launching session identified `gpt-6-2-astra` as its profile alias, `gpt-6.2-astra` as the requested model and `openai_codex` as its provider. This is not proof of a nested CLI profile or backend identity. On the tested binary, `tirion config show roles.build` returned default/unset; scoped `config show model_profiles.gpt-6-2-astra.base_model` and `.provider_profile` queries reported no such configured profile. `tirion providers models openai_codex` had no cached models for that route. No refresh or credential inspection was performed.

A fresh no-remote checkout and sibling `TIRION_HOME` under `.nightwatch` were used with the probe above, adding `--build-provider-profile openai_codex --build-base-model gpt-6.2-astra --reasoning-effort low`. Worker exit **1**: no admitted `[provider_profiles.openai_codex]` record. Zero model steps, zero tool calls, no marker, no sandbox degradation or approval bypass. Both temporary directories were removed. Authentication and model availability were not reached.

Working provisioning procedure (reported by operator; saved settings verified independently): use the existing isolated home, run `tirion auth login --setup` in a terminal and choose OpenAI via ChatGPT subscription. Do not append a profile name, `--device` or `--local` to this procedure. Setup saved Build alias `gpt-6-2-astra`, provider **`chatgpt`**, base model `gpt-6.2-astra` in the isolated home's user settings. `tirion auth status` reported the subscription for `chatgpt`; the separate `openai-codex` route was not configured. Do not copy credentials or repeat sign-in when already provisioned.

```powershell
$root = 'D:\NightWatch-AI\.nightwatch\astra-marker'
$env:TIRION_HOME = Join-Path $root 'home'
$repo = Join-Path $root 'repo'
Set-Location $repo
# First-time operator provisioning only:
tirion auth login --setup
if ($LASTEXITCODE -ne 0) { throw 'Provisioning failed; do not run probe.' }
tirion --build-provider-profile chatgpt --build-base-model gpt-6.2-astra --reasoning-effort low --mode build --access workspace --shell-sandbox required --allow-tool write_file --no-subagents --no-memory-auto-save --prompt-permission-mode fail-on-ask --ephemeral --in-process --max-model-requests 3 --timeout 60 --format result-json --prompt 'Use write_file once to create marker.txt here containing only TIRION_SMOKE_OK without a newline. Do nothing else.'
if ($LASTEXITCODE -ne 0) { throw 'Worker failed.' }
[BitConverter]::ToString([IO.File]::ReadAllBytes((Join-Path $repo 'marker.txt'))) # expect 54-49-52-49-4F-4E-5F-53-4D-4F-4B-45-5F-4F-4B
git status --porcelain --untracked-files=all # expect only ?? marker.txt
```

**Direct authenticated result:** With the saved `chatgpt` route, the restricted command exited 0 and the structured `outcome.status` was `completed`. The checkout started with only `.git` and no remote. Afterward it contained only `.git` and `marker.txt`; the marker was exactly 15 ASCII bytes (no newline), and hashes of every file under `.git` matched the before snapshot. Do not repeat this probe in the now-populated checkout. No raw response or authentication material is included here. This result demonstrates direct execution only; it does not establish supervisor crash fencing or authorize target repairs. Verify process status, terminal result, exact marker bytes under an agreed newline convention, and that no other checkout files changed; pin the tested CLI version and capture a sanitized success fixture before implementing its parser. Treat stderr and model text as untrusted diagnostics, not evidence of a write. Do not work around a failed probe by switching to `full`, relaxing the shell sandbox, or auto-approving asks.
