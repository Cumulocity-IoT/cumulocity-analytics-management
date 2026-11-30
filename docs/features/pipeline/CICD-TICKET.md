# CICD ticket draft: onboard Analytics Management to the CI pipeline

Paste into Jira. Template ticket: CICD-4456 (Streaming Analytics onboarding). Check the component name, the repository URL and the Apama requirement below before sending.

**Title:** Onboard component "analytics-management" (UI plugin and microservice) to the CI pipeline

## Summary

Please onboard the Analytics Management solution as a new component. It is separate from the apama component. It has two deliverables built from one repository:

- UI plugin: `c8y-pkg-analytics-extension` (Angular, zip)
- Microservice: `analytics-ext-service` (Python on `apama-builder`, zip with a Docker image)

Repository: https://github.com/Cumulocity-IoT/cumulocity-analytics-management

The component follows the Cloud/CD model, like Streaming Analytics:

1. The release job uploads the microservice zip to `staging-resources/sag/analytics-management/<version>/kubernetes-images/` and the UI plugin zip to `.../webapps/`.
2. It publishes a Helm chart (`helm/` in the repository) to Harbor. The chart runs the microservice-deployer image as a post-install Job.
3. It updates the build descriptor in `c8y-iot-build-pipeline`.

Versions use plain semantic versioning (major.minor.patch) that increases with each release. The component name and version match the build descriptor.

## What we ask the CICD team for

1. **Build descriptor review.** We will provide a draft `products/analytics-management` entry. Please confirm the component name and the artifact list.
2. **Harbor credentials** for images and charts under `registry.stage.c8y.io/analytics-management`.
3. **`staging-resources` folder** structure `sag/analytics-management/`.
4. **SSH user** for the zip upload (we will open the PR against `c8y_user_keys` if you tell us the process).
5. **`PostMerge-analytics-management-Ready` branch** and its branch protection.
6. **PostMerge environment with Apama provisioned.** Our tests need a per-tenant Apama that can be subscribed to a generated test tenant. Please confirm this is possible and how many tenants we can create.
7. **Staging test job.** Please tell us how to register it once the tests exist.

## Status

- Compliance workflows (pre-merge check, post-merge release SBOM in dry-run) are in the repository on a feature branch and not yet validated. They follow `c8y-compliance-actions-testing`.
- The Helm chart is drafted.
- Black-box tests for PostMerge and Staging do not exist yet. We will write them. They will also run in the apama PostMerge environment to catch Apama API regressions.

## Open questions

- Is the deployer image `tools/microservice-deployer` on `registry.c8y.io` at tag 6.1.57 the right one to reference?
- Do you need the pre-install version check and `helm test` from the Streaming Analytics chart?

## Contacts

Christof Strack (christof.strack@cumulocity.com). Apama side: Sandeep.
