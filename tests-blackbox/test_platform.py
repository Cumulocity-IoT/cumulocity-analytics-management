"""The component is deployed: microservice subscribed and running, UI plugin installed."""

import json

from conftest import PLUGIN_CONTEXT_PATH, PLUGIN_NAME, SERVICE


def test_microservice_is_available(tenant):
    response = tenant.get(f"/application/applicationsByName/{SERVICE}")
    assert response.status_code == 200, response.text
    apps = response.json().get("applications", [])
    assert any(a.get("contextPath") == SERVICE for a in apps), "microservice is not on the tenant"


def test_microservice_answers_through_the_platform(tenant):
    response = tenant.service("GET", "/health")
    assert response.status_code == 200, response.text
    assert response.json() == {"status": "UP"}


def test_ui_plugin_is_installed(tenant):
    # A plugin package is an application of the tenant. Match on the context path, key or name, whatever the type.
    response = tenant.get("/application/applications", params={"pageSize": 2000})
    assert response.status_code == 200, response.text
    apps = response.json().get("applications", [])
    found = [
        a for a in apps
        if PLUGIN_CONTEXT_PATH in (a.get("contextPath"), (a.get("manifest") or {}).get("contextPath"))
        or a.get("key") == f"{PLUGIN_CONTEXT_PATH}-key"
        or a.get("name") == PLUGIN_NAME
    ]
    similar = [a.get("contextPath") for a in apps if "analytics" in json.dumps(a).lower()]
    assert found, f"UI plugin is not on the tenant. Applications mentioning 'analytics': {similar}"
