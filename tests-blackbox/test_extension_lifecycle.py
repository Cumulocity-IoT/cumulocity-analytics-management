"""Build an extension from a GitHub repository, upload it, find it on the tenant, delete it."""

import io
import uuid
import zipfile

import pytest

pytestmark = [pytest.mark.network, pytest.mark.mutating]


def test_build_returns_a_zip(tenant, temp_repository):
    body = {"extension_name": f"Blackbox{uuid.uuid4().hex[:6]}", "repository": {"id": temp_repository}}
    response = tenant.service("POST", "/extension/repository", json=body)
    assert response.status_code == 200, response.text
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        assert archive.namelist(), "the extension zip is empty"
        assert archive.testzip() is None


def test_upload_and_delete(tenant, temp_repository):
    name = f"Blackbox{uuid.uuid4().hex[:6]}"
    body = {"extension_name": name, "repository": {"id": temp_repository}, "upload": True, "deploy": False}
    response = tenant.service("POST", "/extension/repository", json=body)
    assert response.status_code == 201, response.text
    extension_id = response.json()["id"]
    try:
        stored = tenant.get(f"/inventory/managedObjects/{extension_id}")
        assert stored.status_code == 200, stored.text
    finally:
        deleted = tenant.service("DELETE", f"/extension/{extension_id}")
    assert deleted.status_code == 200, deleted.text
    assert tenant.get(f"/inventory/managedObjects/{extension_id}").status_code == 404
