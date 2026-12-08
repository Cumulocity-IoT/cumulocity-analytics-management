# Analytics Management Helm chart

Deploys the combined component to a Cumulocity tenant. A post-install, post-upgrade and post-rollback Job runs the
`microservice-deployer` image. It uploads and subscribes the `analytics-ext-service` microservice and uploads the
`c8y-pkg-analytics-extension` UI plugin, both from the resource server (`staging-resources`).

| Deployer variable | Value |
|---|---|
| `MICROSERVICE_URLS_STRING` | `/sag/<component>/<appVersion>/kubernetes-images/analytics-ext-service.zip` |
| `UI_PLUGINS_URLS_STRING` | `/sag/<component>/<appVersion>/webapps/c8y-pkg-analytics-extension-<appVersion>.zip` |
| `UI_PLUGINS_AVAILABILITY` | `SHARED` (set in `deploy.env`) |

The URLs are relative to the resource base URL, which comes from the system secret `deploy.systemEnvSecretName`
(tenant URL, credentials, resource base URL). `<appVersion>` is set at release time with
`helm package --version <v> --app-version <v>`. `deploy.env` entries override the derived values.

## Not included yet

The reference chart (`apama-in-c8y/helm-charts`) also has a pre-install version check, a `helm test` and manifest
overrides. They are not copied. Add them when the CICD team asks for them.

## Local check

```sh
helm lint helm
helm template test helm --namespace demo --set-string deploy.systemEnvSecretName=sys
```

The `LICENSE` file is written by `postmerge-release.yml` at release time.
