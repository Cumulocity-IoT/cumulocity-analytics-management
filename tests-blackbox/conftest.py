"""Black-box tests for the deployed component: they only use HTTP against a Cumulocity tenant.

Configuration (environment variables):
  BLACKBOX_BASEURL   tenant URL, for example https://mytenant.example.com   (required)
  BLACKBOX_TENANT    tenant id (required)
  BLACKBOX_USER      user with ROLE_ANALYTICS_MANAGEMENT_ADMIN and ROLE_CEP_MANAGEMENT_ADMIN and ROLE_CEP_MANAGEMENT_READ (required)
  BLACKBOX_PASSWORD  its password (required)
  BLACKBOX_REPO_URL  GitHub tree URL with .mon files for the build test
                     (default: the sample blocks of this repository)
"""

import os
import uuid

import pytest
import requests

SERVICE = "analytics-ext-service"
PLUGIN_CONTEXT_PATH = "c8y-pkg-analytics-extension"
PLUGIN_NAME = "Analytics Builder Management"
DEFAULT_REPO_URL = (
    "https://github.com/Cumulocity-IoT/cumulocity-analytics-management/tree/main/repository/blocks"
)


class Tenant:
    """Minimal authenticated client for one tenant."""

    def __init__(self, base_url, tenant, user, password):
        self.base_url = base_url.rstrip("/")
        self.session = requests.Session()
        self.session.auth = (f"{tenant}/{user}", password)
        self.session.headers["Accept"] = "application/json"

    def request(self, method, path, **kwargs):
        kwargs.setdefault("timeout", 120)
        return self.session.request(method, f"{self.base_url}{path}", **kwargs)

    def get(self, path, **kwargs):
        return self.request("GET", path, **kwargs)

    def service(self, method, path, **kwargs):
        """Call the microservice through the platform."""
        return self.request(method, f"/service/{SERVICE}{path}", **kwargs)

    def anonymous(self, method, path, **kwargs):
        kwargs.setdefault("timeout", 60)
        return requests.request(method, f"{self.base_url}{path}", **kwargs)


@pytest.fixture(scope="session")
def tenant():
    missing = [v for v in ("BLACKBOX_BASEURL", "BLACKBOX_TENANT", "BLACKBOX_USER", "BLACKBOX_PASSWORD") if not os.environ.get(v)]
    if missing:
        pytest.exit(f"Missing environment variables: {', '.join(missing)}", returncode=2)
    return Tenant(
        os.environ["BLACKBOX_BASEURL"], os.environ["BLACKBOX_TENANT"], os.environ["BLACKBOX_USER"], os.environ["BLACKBOX_PASSWORD"]
    )


@pytest.fixture(scope="session")
def repo_url():
    return os.environ.get("BLACKBOX_REPO_URL", DEFAULT_REPO_URL)


@pytest.fixture()
def temp_repository(tenant, repo_url):
    """Adds a repository entry for one test and restores the previous configuration afterwards."""
    before = tenant.service("GET", "/repository/configuration")
    assert before.status_code == 200, before.text
    original = before.json()  # access tokens come back as a dummy value, which keeps the stored token
    repo_id = f"blackbox-{uuid.uuid4().hex[:8]}"
    added = original + [{"id": repo_id, "name": "Black-box test", "url": repo_url}]
    response = tenant.service("POST", "/repository/configuration", json=added)
    assert response.status_code == 200, response.text
    try:
        yield repo_id
    finally:
        tenant.service("POST", "/repository/configuration", json=original)
