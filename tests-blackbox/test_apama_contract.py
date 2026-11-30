"""Apama (cep) API calls that the component depends on.

Run the same tests against the apama PostMerge environment, to catch Apama changes
that would break this component before they are released.
"""

import pytest

pytestmark = pytest.mark.apama_contract


def test_apama_ctrl_status(tenant):
    response = tenant.get("/service/cep/diagnostics/apamaCtrlStatus")
    assert response.status_code == 200, response.text
    assert isinstance(response.json(), dict)


def test_extension_names(tenant):
    # Source: apama-in-c8y DiagnosticsExtensionsController. The UI uses this endpoint directly
    # (extension-enrichment.service.ts). The controller requires CEP_MANAGEMENT_READ and the bootstrap tenant.
    response = tenant.get("/service/cep/diagnostics/extensionNames")
    if response.status_code == 403:
        pytest.skip("403: the user needs ROLE_CEP_MANAGEMENT_READ (maybe also ROLE_APAMA_DIAGNOSTICS), and the tenant must be the bootstrap tenant of Apama")
    assert response.status_code == 200, response.text
    assert response.headers["Content-Type"].startswith("application/json")
    body = response.json()
    # { "<extension>.zip": {"contents": ["files/Block.mon", ...]} | {"error": "..."} }
    assert isinstance(body, dict)
    for name, entry in body.items():
        assert name.endswith(".zip")
        assert isinstance(entry, dict)
        assert isinstance(entry.get("contents", []), list)
