"""Only for the local challenge stack. Fetch the official published Anvil fixture."""

from pathlib import Path
import os, re, subprocess, sys, time
import httpx

source = "https://raw.githubusercontent.com/compellio/DCAP.Web/341ddd7a9b171c89b0411ce63199cb0b41623379/docker-compose.yml"
fixture = Path(__file__).parent / "registry/.env"
# Attach to the running challenge stack without recreating either service.
try:
    from registry_client import status, RegistryError

    status()
    print("Existing local Registry and chain are available")
    sys.exit(0)
except (httpx.HTTPError, RegistryError, ValueError):
    pass
if not fixture.exists():
    sample = httpx.get(source, timeout=25).raise_for_status().text
    key = re.search(r"DCAP__PrivateKey:.*?(0x[0-9a-fA-F]{64})", sample)
    if not key:
        sys.exit("No Anvil fixture found")
    fixture.write_text("LOCAL_ANVIL_FIXTURE=" + key[1] + "\n")
subprocess.run(
    ["docker", "compose", "-f", "registry/compose.yaml", "up", "-d"], check=True
)
for _ in range(40):
    try:
        httpx.get(
            "http://127.0.0.1:8080/swagger/index.html", timeout=2
        ).raise_for_status()
        print("Registry ready at http://127.0.0.1:8080/swagger")
        break
    except httpx.HTTPError:
        time.sleep(1)
else:
    sys.exit("Registry startup timed out")
