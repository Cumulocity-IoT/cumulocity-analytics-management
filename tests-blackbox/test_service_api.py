"""REST API of the microservice: authorization, read endpoints and input validation."""

import pytest


def test_requests_without_credentials_are_rejected(tenant):
    response = tenant.anonymous("GET", "/service/analytics-ext-service/repository/configuration")
    assert response.status_code == 401


def test_cep_id(tenant):
    response = tenant.service("GET", "/cep/id")
    assert response.status_code == 200, response.text
    assert response.json().get("id"), "no managed object id of the Apama microservice"


def test_cep_status(tenant):
    response = tenant.service("GET", "/cep/status")
    assert response.status_code == 200, response.text
    body = response.json()
    # The UI reads these two fields to find the Apama managed object (cep-status.service.ts).
    # The payload has no "status" field; the engine state is on the managed object.
    assert body.get("microservice_name")
    assert body.get("microservice_application_id")
    if "is_safe_mode" in body:
        assert isinstance(body["is_safe_mode"], bool)


def test_repository_configuration_is_a_list(tenant):
    response = tenant.service("GET", "/repository/configuration")
    assert response.status_code == 200, response.text
    repos = response.json()
    assert isinstance(repos, list)
    for repo in repos:
        assert {"id", "name", "url"} <= repo.keys()
        assert repo.get("accessToken") in (None, "", "_DUMMY_ACCESS_CODE_"), "access token must not be returned"


@pytest.mark.parametrize(
    "path, body",
    [
        ("/extension/repository", {}),
        ("/extension/repository", {"extension_name": "x", "repository": {}}),
        ("/extension/list", {"extension_name": "x", "monitors": [], "repository": {"id": "r"}}),
        ("/repository/configuration", {"not": "a list"}),
    ],
)
def test_invalid_requests_return_400(tenant, path, body):
    response = tenant.service("POST", path, json=body)
    assert response.status_code == 400, response.text


def test_unknown_repository_returns_404(tenant):
    body = {"extension_name": "BlackboxMissing", "repository": {"id": "does-not-exist"}}
    response = tenant.service("POST", "/extension/repository", json=body)
    assert response.status_code == 404, response.text


def test_delete_requires_numeric_id(tenant):
    response = tenant.service("DELETE", "/extension/not-a-number")
    assert response.status_code == 400, response.text
