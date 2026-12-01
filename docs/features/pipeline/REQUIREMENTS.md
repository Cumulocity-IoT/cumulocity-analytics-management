# CI pipeline integration: requirements and findings

**Status: Phase 1 drafted, not yet validated (updated 2026-11-30).** The compliance workflows exist but have not run. Helm chart, build descriptor and release delivery are not started. The CICD team answered the open questions (see "Decisions"). The statements about external repositories (`c8y-component-base`, `microservice-deployer`, the CICD guides) come from earlier research and were not checked again.

## Goal

Integrate this solution into the Cumulocity CI/CD pipeline:

- UI: `analytics-ui` (Angular, Cumulocity UI plugin)
- Microservice: `analytics-service` (Python)

## Background

The work follows this order:

1. **Compliance first.** Complete the compliance checks.
2. **Helm charts.** Before onboarding, build Helm charts that upload the microservice and the UI plugin to a tenant. Use [microservice-deployer](https://github.com/Cumulocity-IoT/microservice-deployer) as the starting point.
3. **Pipeline onboarding.** Contact the CICD team to onboard the component to the pipeline.

References:

- General instructions and reusable actions for all components: [c8y-component-base](https://github.com/Cumulocity-IoT/c8y-component-base)
- Compliance template (use this one): [c8y-compliance-actions-testing](https://github.com/Cumulocity-IoT/c8y-compliance-actions-testing)
- Compliance example from the UI team (earlier reference, superseded): [compliance.yml](https://github.com/Cumulocity-IoT/cumulocity-ui/blob/develop/.github/workflows/compliance.yml)

## Current state of this repo

- `.github/workflows/build-release.yml`: runs on `v*` tags and on manual dispatch. The UI job syncs `package.json` with the tag, then runs lint, unit tests, and the build (Node.js 22). The service job runs the `pytest` tests (Python 3.12) and `analytics-service/build.sh`. A release job attaches `c8y-pkg-analytics-extension-<version>.zip` and `analytics-ext-service.zip` to the GitHub release; tags with a suffix, such as `v2.8.0-rc.1`, become pre-releases. Tags are created by hand.
- `.github/workflows/check-push.yml`: runs on pushes to `main` and on pull requests. It checks spelling (`typos`), runs UI lint, naming rules, and tests, and runs the service tests.
- `analytics-service/Dockerfile`: starts from `public.ecr.aws/apama/apama-builder`, `apama-builder:latest` (Cloud/CD; maintenance lines use `<apama_major>-lts`), installs Python packages pinned in `requirements.txt`, and runs as the unprivileged `apama` user.
- `.github/workflows/compliance-build.yml`, `premerge-pr.yml`, `postmerge-release.yml`: drafted from the compliance template, not yet run.
- Missing: Helm chart (`helm/` does not exist), build descriptor, staging-resources upload.

## Findings from the referenced repos

### Compliance (UI team's `compliance.yml`)

A reusable workflow (`workflow_call`) with inputs `version`, `repackage-apps` and `repackage-repository-connect`. It takes the secrets `C8Y_TPSAFE_API_KEY` and `C8Y_TPSAFE_RULES_APP_PRIVATE_KEY`, and the org variable `C8Y_TPSAFE_CONFIG`. It runs on custom runners (`runs-on=<run_id>-compliance`, `runner=default`).

Steps, using `Cumulocity-IoT/c8y-component-base/.github/actions/compliance/<action>@compliance-v3`:

1. `third-party-compliance-setup`: needs `component-name` and `build-id` (the version).
2. Download the SBOM artifacts `sbom-<version>-*` (CycloneDX JSON, produced by the build jobs).
3. `third-party-upload`: uploads the BOM files (`.tmp/*-sbom.json`).
4. `third-party-licensing-check`: use `dry-run` while developing, for example with the PR label `tp-request-skip`.
5. `third-party-release-sbom`: publishes the build.
   - `dry-run` is true on PRs.
   - `publish-cloud-release` is true only for Cloud/CD releases.
   - `idata-version` is a legacy input; dropped (see Decisions).
6. Create a `LICENSE` file from the third-party licenses URL text and upload it as an artifact.
7. Repackage the app zips (and repository-connect zips) with `LICENSE`, `SBOM.json` and the third-party licenses file, then re-upload them.

### Pipeline framework (`c8y-component-base` guides)

A team must integrate three points:

1. Build and publish artifacts, and update the build descriptor.
2. PostMerge test job.
3. Staging test job.

Preparatory tasks (CICD team):

1. Review the build descriptor with the CICD team.
2. Get Harbor credentials for images and charts (CD Jira ticket).
3. For ZIP/RPM artifacts:
   - Create an SSH user via a PR against `c8y_user_keys`.
   - Request the `staging-resources` folder structure (CD Jira ticket).
4. Create the `<GA>.x/PostMerge-<component>-Ready` branch and its branch protection.
5. Create two CI test jobs (GitHub Actions or Jenkins).

Release stage:

- Tag the source snapshot, build, then bump the version.
- Publish zips to `staging-resources.cumulocity.com` under `sag/{component}/{version}/`:
  - `kubernetes-images/{artifact}.zip` for microservices
  - `webapps/{artifact}.zip` for webapps
- Publish Docker images to `registry.stage.c8y.io/{component}/{artifact}:{version}`.
- Publish Helm charts to `https://registry.stage.c8y.io/chartrepo/{component}`.
- Update `products/{component}` in `c8y-iot-build-pipeline` (build descriptor) on the `Ready` branch.
- Versioning: `{GA}.{minor}.{patch}`, such as `10.20.0.0`.

Test stages:

- PostMerge: automatic, roughly every 4 hours. Black-box functional tests run against a provisioned test tenant.
- Staging: e2e, smoke and contract tests against the full staging platform.

### Deployer (`microservice-deployer`)

- A Docker image built on `@c8y/toolkit`. The repo has a `chart/` directory to use as the Helm starting point.
- It uploads microservices (`--microservices`), webapps (`--applications`) and UI plugins (`--ui-plugins`) to a tenant.
- Required arguments: `--hostname`, `--username`, `--password`, `--resource-base-url`.
- Useful options:
  - `--tag-ui-plugins` and `--rolling-tag-ui-plugins`
  - `--install-ui-plugins <plugin>:<app1,app2>`
  - `--ui-plugins-availability`
  - `--revert`
  - `--skipSubscription`
- One download source per run.
- Since v6, the plugin name comes from `cumulocity.json`, not the file name.

## Decisions (CICD team answers, 2026-11-30)

| # | Topic | Decision |
|---|-------|----------|
| 1 | Components | One combined component (UI plugin and microservice), new and separate from the apama component. |
| 2 | Versioning | Plain semver that increases with each release. No GA scheme. The version and the component name must match the build descriptor. Builds get `-PR-<n>` or `-SNAPSHOT-<sha>` suffixes as build id. `idata-version` is dropped. |
| 2 | Compliance | Template: `c8y-compliance-actions-testing`. Pre-merge: build with `third-party-upload` (CycloneDX for npm, pip and the image), then `third-party-licensing-check` as a required PR status. Release: licensing check, then `third-party-release-sbom` with `publish-cloud-release: true` and `dry-run: true` until validated. Add the license file to both zips and the license URL text to the chart `LICENSE`. This replaces the custom license scripts. |
| 3 | Delivery | Streaming Analytics model: microservice zip to `staging-resources/sag/<component>/<version>/kubernetes-images/`, UI plugin zip to `.../webapps/`. A Helm chart on Harbor runs the `microservice-deployer` image as a post-install Job (`MICROSERVICE_URLS_STRING`, `UI_PLUGINS_URLS_STRING`, `UI_PLUGINS_AVAILABILITY`). The release updates the build descriptor. Reference: `apama-in-c8y/helm-charts` and `src/helm-charts.xpybuild.py`. |
| 4 | Org secrets, variables, runners | Standard org settings are sufficient. |
| 5 | Base image | Include image OS packages (Trivy CycloneDX SBOM via `third-party-upload`). Use `apama-builder:latest` for CD and `apama-builder:<apama_major>-lts` for maintenance lines. No digest pin. |
| 6 | Chart location | `helm/` in this repository. |
| 7 | PostMerge and Staging tests | The CICD team creates a PostMerge environment during onboarding. Request that Apama is provisioned there. The setup subscribes a per-tenant Apama to the test tenant. |
| 8 | CICD contact | **Not done.** No ticket exists. Open a CICD ticket (template: CICD-4456). CICD then assists with the build descriptor review, Harbor credentials, the `staging-resources` folder, SSH user setup and the `PostMerge-<component>-Ready` branch. |

Additional requirements:

- Multi-tenant Apama: not supported. The UI shows a hint in place of the extensions on the extensions page when the engine's microservice has `MULTI_TENANT` isolation (read from the application manifest; the name `apama-ctrl-*mt` is the fallback). The shell status bar was tried and dropped: older host shells (`@c8y/ngx-components` 1025.3) have no `StatusBarService`. Extensions cannot be deployed on a shared multi-tenant Apama, so the solution only works with a per-tenant (single-tenant) Apama. The CICD team's suggestion to disable the app with instructions on a shared Apama was dropped (decision 2026-11-30). Document the limit in the README and the release notes instead.
- Security: keep lock files for npm and pip, enable Dependabot (configured in `.github/dependabot.yml`) and code scanning. The licensing check fills GitHub's dependency graph.
- API contract: when PostMerge tests work, run the same tests in the apama PostMerge environment to catch Apama API regressions (including `/diagnostics/extensionNames`) before release.

## Plan

### Phase 1: Compliance (drafted)

1. Done (draft): `compliance-build.yml` decides the version, builds the image, creates CycloneDX SBOMs (npm, pip, Trivy image) and uploads them.
2. Done (draft): `premerge-pr.yml` runs the licensing check. Open: make `compliance_check` a required status on `main`.
3. Done (draft): `postmerge-release.yml` runs the check and `third-party-release-sbom` (`dry-run: true`), then adds the license file to both release zips and writes the chart `LICENSE`.
4. Open: run on a PR, fix findings, confirm the component name, set `dry-run: false`.
5. Open: remove the custom `generate-third-party-licenses.sh` and `THIRD-PARTY-LICENSES.md` handling in `build-release.yml` once the release SBOM works.
6. Open: enable code scanning.

### Phase 2: Helm chart (drafted)

1. Done (draft): `helm/` holds a lean chart based on `apama-in-c8y/helm-charts`. A post-install Job runs the deployer, with `MICROSERVICE_URLS_STRING` and `UI_PLUGINS_URLS_STRING` derived from the chart's app version and `UI_PLUGINS_AVAILABILITY: SHARED`. It was not linted or rendered, because `helm` is not installed on the dev machine.
2. Open: `helm lint` and `helm template`; check the deployer image name and tag (`tools/microservice-deployer:6.1.57`) with the CICD team.
3. Open: decide whether to add the pre-install version check, `helm test` and manifest overrides from the reference chart.
4. Open: package the chart (`helm package --version <v> --app-version <v>`) and publish it to Harbor in the release job (phase 3, needs credentials).

### Phase 3: Pipeline onboarding

1. Open the CICD ticket now (it has the longest lead time). Ask for the build descriptor review, Harbor credentials, the `staging-resources` folder, SSH user setup, the `PostMerge-<component>-Ready` branch, and a PostMerge environment with Apama.
2. Write the build descriptor with the CICD team.
3. Extend the release workflow: upload both zips, publish the chart, update the build descriptor.
4. Add PostMerge and Staging test jobs. Done: black-box tests in `tests-blackbox/` (17 tests) pass against a dev tenant with a per-tenant Apama (2026-11-30). The `extensionNames` contract test needs `ROLE_CEP_MANAGEMENT_READ`. Draft: `postmerge-test.yml` runs them against a tenant given by secrets. Open: tenant creation, per-tenant Apama subscription and chart deployment in the PostMerge environment, and a run in the apama PostMerge environment (`-m apama_contract`).
5. Done: hint in the UI and a note in the README. Open: mention the limit in the release notes.
