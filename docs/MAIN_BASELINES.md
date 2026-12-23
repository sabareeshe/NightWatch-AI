# Verified main baselines — EU / sabareeshe

Both projects already existed; no import or change to gate or subscription. Organization navigation reports `subscription: FREE`. Component navigation reports GitHub bindings to the matching sabareeshe repositories, `autoscanEnabled: true`, and `Sonar way` for each.

| Project | Exact main revision | Sonar analysis ID | Gate | GitHub Actions run |
|---|---|---|---|---|
| sabareeshe_NightWatch-AI | eb946e5274815a4a2d425876d57bed8a3765696e | ed42dd8e-9b49-4cd9-8c0c-b144b414542d | OK | 50479878431 |
| sabareeshe_nightwatch-target | 616b6b79458faaf2e194bb0ef9f8ccdf738a7104 | 62971d6c-671a-4459-b920-7753bfadbaa4 | OK | 50480054301 |

Verified via `api/project_analyses/search` for main then `api/qualitygates/project_status` by analysis ID, not by latest project badge. Earlier baseline analyses on eeac753 and 2e22047 returned NONE. GitHub ran tests; Sonar ran separate automatic analyses. The manual CI scanner was not dispatched. Do not enable parallel scanners. These results prove neither an organizer-specific gate assignment nor PR/candidate certification. Free supports PR analysis targeting main rather than arbitrary candidate branch analysis; see docs/SONAR.md. Do not use main as a candidate workaround.
