from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health() -> None:
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_auth_required() -> None:
    res = client.get("/api/items")
    assert res.status_code == 401


def test_tenant_isolation_and_rbac() -> None:
    t1 = {"x-tenant-id": "tenant-a", "x-user-id": "user-1", "x-role": "member"}
    t1_other = {"x-tenant-id": "tenant-a", "x-user-id": "user-2", "x-role": "member"}
    t2 = {"x-tenant-id": "tenant-b", "x-user-id": "user-9", "x-role": "admin"}

    created = client.post("/api/items", json={"title": "Scoped Item"}, headers=t1)
    assert created.status_code == 201
    item_id = created.json()["id"]

    # Another tenant cannot see or delete it (IDOR guard)
    listed_t2 = client.get("/api/items", headers=t2)
    assert listed_t2.status_code == 200
    assert all(i["id"] != item_id for i in listed_t2.json()["items"])
    assert client.delete(f"/api/items/{item_id}", headers=t2).status_code == 404

    # Non-owner member in same tenant gets 403
    assert client.delete(f"/api/items/{item_id}", headers=t1_other).status_code == 403

    # Owner can delete
    assert client.delete(f"/api/items/{item_id}", headers=t1).status_code == 204
