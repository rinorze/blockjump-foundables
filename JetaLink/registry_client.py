"""Compellio DCAP.Web and independent DCAPv2 read-only calls on local Anvil."""

import hashlib
import os
import re
import secrets
import httpx
import rfc8785

TAR = os.getenv("TAR_URL", "http://127.0.0.1:8080/api/v1/TAR")
RPC = os.getenv("RPC_URL", "http://127.0.0.1:8545")
ADDRESS = re.compile(r"urn:tar:eip155\.31337:(?:0x)?([0-9a-fA-F]{40})")
client = httpx.Client(
    timeout=25, trust_env=False, transport=httpx.HTTPTransport(retries=1)
)


class RegistryError(Exception):
    pass


def digest(value):
    return "0x" + hashlib.sha256(rfc8785.dumps(value)).hexdigest()


def payload(record):
    # Links and the random per-version blinding value are inside the commitment.
    return {"format": "JetaLink/1", "commitment": digest(record)}


def rpc(method, params):
    reply = client.post(
        RPC, json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params}
    )
    result = reply.raise_for_status().json().get("result")
    if not isinstance(result, str) or not result.startswith("0x"):
        raise RegistryError("RPC unavailable")
    return result.lower()


def address(tar):
    match = ADDRESS.fullmatch(tar)
    if not match:
        raise RegistryError("Unknown network or contract")
    return "0x" + match[1]


def contract(tar, selector):
    result = rpc("eth_call", [{"to": address(tar), "data": selector}, "latest"])
    if len(result) != 66:
        raise RegistryError("Missing contract")
    return result


def status():
    if int(rpc("eth_chainId", []), 16) != 31337:
        raise RegistryError("Chain ID mismatch")
    response = client.get(TAR.split("/api/")[0] + "/swagger/index.html")
    response.raise_for_status()
    return {"chain": 31337, "block": int(rpc("eth_blockNumber", []), 16)}


def read(tar, version=None):
    address(tar)
    route = f"/version/{tar}:{version}" if version else "/" + tar
    row = client.get(TAR + route).raise_for_status().json()
    if row["id"] != tar or (version and row["version"] != version):
        raise RegistryError("Unexpected version")
    return row


def verify(tar, version, record):
    return verify_payload(tar, version, payload(record))


def verify_payload(tar, version, body):
    if int(rpc("eth_chainId", []), 16) != 31337:
        raise RegistryError("Wrong chain")
    row = read(tar, version)
    latest = read(tar)
    total = int(contract(tar, "0x0644f83a"), 16)  # totalVersions()
    proof = contract(
        tar, "0x4c9c2757" + format(version - 1, "064x")
    )  # getChecksum(uint256)
    calculated = digest(body)
    registry = row["checksum"].lower()
    ok = (
        calculated == registry == proof == digest(row["data"])
        and total == latest["version"]
        and total >= version
    )
    return dict(
        ok=ok,
        computed=calculated,
        registry=registry,
        contract=proof,
        latest=total,
        receipt=row["receipt"],
        tar=tar,
        version=version,
    )


def anchor_body(live, body, version, prior=None):
    """Register an exact JSON body as a TAR version. Success only after the
    Registry answer, the recomputed checksum and the contract read all agree."""
    if not live:
        # Simulation: no Registry call is made and the id says so.
        return {
            "id": prior or "demo:" + secrets.token_hex(12),
            "checksum": digest(body),
            "simulated": True,
        }
    status()
    if prior and read(prior)["version"] != version - 1:
        raise RegistryError("Registry ahead of local state")
    response = client.request(
        "PUT" if prior else "POST",
        TAR + ("/" + prior if prior else ""),
        headers={"Content-Type": "application/json"},
        content=rfc8785.dumps(body),
    )
    response.raise_for_status()
    row = response.json()
    if (
        response.status_code != 201
        or row["version"] != version
        or (prior and row["id"] != prior)
        or row["checksum"].lower() != digest(body)
        or not verify_payload(row["id"], version, body)["ok"]
    ):
        raise RegistryError("Unconfirmed anchor")
    return row


def anchor(live, record, prior=None):
    version = record["version"]
    body = payload(record)
    if not live:
        return {
            "id": prior or "demo:" + secrets.token_hex(12),
            "checksum": digest(body),
        }
    status()
    if prior and read(prior)["version"] != version - 1:
        raise RegistryError("Registry ahead of local state")
    response = client.request(
        "PUT" if prior else "POST",
        TAR + ("/" + prior if prior else ""),
        headers={"Content-Type": "application/json"},
        content=rfc8785.dumps(body),
    )
    response.raise_for_status()
    row = response.json()
    if (
        response.status_code != 201
        or row["version"] != version
        or (prior and row["id"] != prior)
        or row["checksum"].lower() != digest(body)
        or not verify(row["id"], version, record)["ok"]
    ):
        raise RegistryError("Unconfirmed anchor")
    return row
