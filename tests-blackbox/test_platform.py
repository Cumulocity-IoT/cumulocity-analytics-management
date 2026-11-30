"""The component is deployed: microservice subscribed and running, UI plugin installed."""

from conftest import PLUGIN_CONTEXT_PATH, SERVICE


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
    response = tenant.get("/application/applications", params={"pageSize": 2000, "type": "HOSTED"})
    assert response.status_code == 200, response.text
    paths = [a.get("contextPath") for a in response.json().get("applications", [])]
    assert PLUGIN_CONTEXT_PATH in paths, "UI plugin is not on the tenant"
