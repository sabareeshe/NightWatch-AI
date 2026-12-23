# Execution path

```text
Tirion (development)
  └─ NightWatch TypeScript coordinator
      Scout: SonarCloud finding + pinned Git head → admit or withhold
        ↓
      Surgeon: Omega → NVIDIA Nemotron Lightning → structured plan
        ↓ persist accepted proposal; apply only admitted source edit
      Guardian: Windows Job Object → baseline tree comparison + Vitest
        ↓ checked receipt, human publication approval
      Reporter: Repair Passport → dashboard / morning report
        ↓
      GitHub PR → SonarCloud exact-head gate; no automatic merge
```

The model cannot choose a command, repository, credential, or PR destination. The separate optional runtime Tirion worker is not used as evidence for the BETTER repair.
