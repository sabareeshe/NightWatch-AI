# What a SonarQube Cloud PR result proves

**Decision: observation only.** Do not promote, publish or merge based on the PR probe. A successful check attached to a GitHub head and a `FIXED` issue in a PR search are two observations, not proof that one specific analysis fixed that issue.

## Free-plan scope

The [subscription comparison](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans) says Free supports standalone analysis of the main branch and PR analysis **only if the target is main**. The separate OSS plan is not assumed. A qualifying open PR need not be merged to trigger automatic analysis. The [PR analysis guide](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/pull-request-analysis) says opening or updating a PR triggers analysis and several pushes during analysis may share one result. It compares source HEAD with the **most recent scan** of the target. The PR gate applies only new-code conditions. Neither a passing gate nor an empty PR issue list proves a selected main-branch issue was fixed; it might never have been reported in PR scope.

## Read-only probe (`src/integrations/sonarqube/pr.ts`)

- Checks the expected open PR number, same source/target repository, `main` target, and exact GitHub base and head SHAs. Requires one matching successful completed Sonar App check on the head, with a dashboard link for the expected project and PR. A GitHub check-run ID is not a Sonar analysis ID. A dashboard link identifies a PR, not an immutable report.
- Reads the selected issue by key and project with `pullRequest` and `resolved=true`; requires an explicit fixed result, not absence. A separate `resolved=false` PR query must return zero issues. These are current filtered views, not a before/after inventory of the project. The probe rechecks the GitHub check ID and PR identity; bracketing is not an atomic snapshot across services.
- Missing evidence, changed identity or ambiguous results block the probe. Even its best result has `promotionAuthorized: false`. No live repair, check, FIXED transition or verified PR is claimed here.

## Missing join

| Official Cloud endpoint | What it can establish | Limit for this decision |
| --- | --- | --- |
| [Issues search](https://api-docs.sonarsource.com/content/cloud/v1/openapi/apiissues/api_issues_search) | Query a project and PR, select issue keys and resolved/unresolved state. | No documented analysis ID or SCM revision selector. `createdAt` filters issue creation, not resolution by a particular analysis. |
| [Project analyses search](https://api-docs.sonarsource.com/content/cloud/v1/openapi/apiproject_analyses/api_project_analyses_search) | Project history, optionally scoped to a long-lived branch. | No documented PR selector. Do not substitute a main or branch analysis. |
| [PR list](https://api-docs.sonarsource.com/content/cloud/v1/openapi/apiproject_pull_requests/api_project_pull_requests_list) | Enumerate PRs for a project. | A matching PR summary cannot attribute a selected issue transition to an analysis. |
| [Quality gate status](https://api-docs.sonarsource.com/content/cloud/v1/openapi/apiqualitygates/api_qualitygates_project_status) | Obtain gate status for a known analysis ID. | Even an analysis-specific `OK` says nothing about the resolution of a particular issue. This v1 API is marked deprecated. |
| [Issue changelog](https://api-docs.sonarsource.com/content/cloud/v1/openapi/apiissues/api_issues_changelog) | Look up issue history by issue key. | Matching a change timestamp with a check or analysis time is not an analysis-ID join. |

Before any future evidence design could support promotion, require an eligible issue demonstrably open on the exact baseline; trusted Sonar evidence linking the expected project, PR, source revision and analyzed target baseline to a completed analysis; the required gate and regression checks; and an explicit `FIXED` transition for that same selected issue attributable to **that analysis**. Do not infer identity across scopes from rule/file/line, accept a manual classification, or open a PR solely to manufacture evidence. No such complete chain was established from the reviewed APIs. Until one is independently demonstrated, remain blocked; normal review and publication policy remain separate.
