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
    response = tenant.get("/service/cep/diagnostics/extensionNames")
    assert response.status_code == 200, response.text
    body = response.json()
    assert isinstance(body, (list, dict))
