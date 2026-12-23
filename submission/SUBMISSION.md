# NightWatch AI — BETTER integration

NightWatch turns a SonarQube Cloud finding into a bounded maintenance assignment. Built with Tirion, it runs its repair workflow on Omega using NVIDIA Nemotron Lightning. The model selects a structured repair plan; trusted code applies only the admitted change. Guardian checks scope, behavior and the unchanged test suite before a human approves publication.

Our demonstration repaired quote normalization in the Toggly Astro package. All 425 tests and 19,608 equivalence cases passed. The published PR’s exact head passed its SonarCloud gate. The original issue’s resolution was not independently bound to that analysis. A separate live discovery process was interrupted and recovered from its completed checkpoint without a second observation or model request.

Limitations: no six-hour autonomous maintenance log; no claim of recovery during a mutating repair. No automatic merge. See SUBMISSION_LINKS.md for project links and EVIDENCE.md for reproducible identifiers. Record and attach the demo video separately.
