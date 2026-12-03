# Black-box tests

HTTP tests against a deployed component (microservice and UI plugin) on a real tenant. They need no source
code access and do not mock anything. They are the base for the PostMerge and Staging test jobs.

| File | What it checks |
|---|---|
| `test_platform.py` | Microservice subscribed and healthy, UI plugin installed |
| `test_service_api.py` | Authorization, read endpoints, input validation |
| `test_extension_lifecycle.py` | Build from GitHub, upload, delete (marked `network` and `mutating`) |
| `test_apama_contract.py` | Apama API calls the component relies on, including `/service/cep/diagnostics/extensionNames` |

The tenant needs a per-tenant Apama (the `cep` microservice), the component deployed, and a user with
`ROLE_ANALYTICS_MANAGEMENT_ADMIN`, `ROLE_CEP_MANAGEMENT_ADMIN` and `ROLE_CEP_MANAGEMENT_READ`.

```sh
pip install -r requirements.txt
export BLACKBOX_BASEURL=https://<tenant-url> BLACKBOX_TENANT=<tenant-id> BLACKBOX_USER=<user> BLACKBOX_PASSWORD=<password>
pytest                        # everything
pytest -m "not mutating"      # read-only
pytest -m apama_contract      # only the Apama API checks (apama PostMerge environment)
pytest -m "not network"       # when the microservice cannot reach GitHub
```

The variables are named `BLACKBOX_*` on purpose: go-c8y-cli reads `C8Y_USER`, `C8Y_PASSWORD` and `C8Y_TENANT` too, so exporting those for the tests breaks the `c8y` command in the same shell.

The contract test for `extensionNames` is skipped (HTTP 403) unless the user has `ROLE_CEP_MANAGEMENT_READ` (the Apama controller requires it; `ROLE_APAMA_DIAGNOSTICS` may also be needed) and the tenant is the bootstrap tenant of Apama.

The lifecycle tests add a temporary repository entry and restore the previous configuration afterwards. Extensions
they upload are deleted, also when an assertion fails.
