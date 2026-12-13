from test_flow import env, client, create, change, work
from core import db
import registry_client as registry


def test_registry_unavailable(env, monkeypatch):
    civil = client(env, "civil")
    cid = create(env, civil)
    monkeypatch.setattr(db, "MODE", "live")
    monkeypatch.setattr(registry, "TAR", "http://127.0.0.1:1/api/v1/TAR")
    monkeypatch.setattr(registry, "rpc", lambda *args: hex(31337))
    change(civil, cid, "issue", 503, kind="civil")
    assert work(civil)["entries"] == []
