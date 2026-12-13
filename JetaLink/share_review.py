"""Opt-in HTTPS for a fictional database. Never attach the local or pilot DB."""

from pathlib import Path
import argparse
import os
import re
import secrets
import socket
import subprocess
import sys
import threading


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--fresh",
        action="store_true",
        help="Start a separate fictional dataset and new credentials",
    )
    args = parser.parse_args()
    os.chdir(Path(__file__).parent)
    folder = Path(".local")
    folder.mkdir(exist_ok=True)
    exe = folder / "cloudflared.exe"
    if not exe.is_file() or not Path("dist/main.js").is_file():
        sys.exit("Build the client and install .local/cloudflared.exe first")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 8138))
    name = "review-" + secrets.token_hex(6) if args.fresh else "review-live"
    env = dict(
        os.environ,
        APP_ENV="review",
        REGISTRY_MODE="live",
        DB_PATH=str(folder / (name + ".sqlite")),
    )
    env.pop("TAR_URL", None)
    env.pop("RPC_URL", None)
    subprocess.run([sys.executable, "start_registry.py"], env=env, check=True)
    for file in ["seed.py", "practice.py"]:
        subprocess.run([sys.executable, file], env=env, check=True)
    reviewers = folder / (name + "-accounts.txt")
    lines = reviewers.read_text(encoding="utf8").splitlines()[2:]
    access = folder / "reviewers.txt"
    access.write_text(
        "Fictional review only. Share one account privately per role.\nUsername     Password               Office\n"
        + "\n".join(s for s in lines if s and s.split()[0] != "admin")
        + "\n",
        encoding="utf8",
    )
    tunnel = subprocess.Popen(
        [
            str(exe),
            "tunnel",
            "--no-autoupdate",
            "--protocol",
            "http2",
            "--url",
            "http://127.0.0.1:8138",
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    server = None
    try:
        for line in tunnel.stdout:
            url = re.search(r"https://([a-z0-9-]+\.trycloudflare\.com)", line)
            if url:
                env["JL_PUBLIC_HOST"] = url[1]
                break
        else:
            sys.exit("Cloudflare did not return a tunnel address")
        threading.Thread(target=lambda: list_drain(tunnel.stdout), daemon=True).start()
        server = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "app:app",
                "--host",
                "127.0.0.1",
                "--port",
                "8138",
                "--no-proxy-headers",
                "--no-access-log",
            ],
            env=env,
        )
        (folder / "review-host.txt").write_text(url[1], encoding="ascii")
        print("Review address", url[0], "\nLocal reviewer file", access, flush=True)
        while tunnel.poll() is None and server.poll() is None:
            try:
                server.wait(timeout=2)
            except subprocess.TimeoutExpired:
                pass
    except KeyboardInterrupt:
        pass
    finally:
        for process in (tunnel, server):
            if process and process.poll() is None:
                process.terminate()
                process.wait()


def list_drain(stream):
    for _ in stream:
        pass


if __name__ == "__main__":
    main()
