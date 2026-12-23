# Maintainer handoff: fenced initialization on Windows

**Build:** Tirion `0.6.0.998+810b44006d6a`, invoked via the verified versioned executable, not the updater shim. **Expected:** a restricted `/help` initialization exits successfully, with zero model steps/tool calls and observed process membership in the Windows Job Object.

**Observed once:** clean, detached, remote-free checkout; Windows kill-on-close job controller → Omega supervisor → Tirion with required shell sandbox, workspace-only access, and fail-on-ask. Controller reported `supervisor exited 1; verified Tirion job member: False`. Sanitized terminal aggregate: Omega `failed`, Tirion `failed`, exit `1`, zero model steps and tool calls, no diagnostic hint, no exit classification, no outcome reason. The previous `no such table: instances` error was **not** reported in this attempt. Failure cause and whether the process exited before membership could be observed are unconfirmed. No repair was attempted.

**Request:** Is there a supported way to collect a sanitized initialization failure reason and confirm containment for rapidly terminating workers on this build, without relaxing the fence? Please provide a supported procedure or compatible fixed release. No credentials, private paths, or raw transcripts are included. Prepared for forwarding; not sent.
