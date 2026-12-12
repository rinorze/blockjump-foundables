"""Check a JetaLink export against DCAP.Web and the chain without the application or DB."""
import argparse
import json
from pathlib import Path
from registry_client import verify, digest, payload

def check(entries):
    index={(e["tar"],e["version"]):e for e in entries}
    if not entries or len(index)!=len(entries):
        raise ValueError("Empty or duplicate evidence")
    failed=False
    for e in entries:
        record=e["record"]
        result=verify(e["tar"],e["version"],record)
        ok=(result["ok"] and result["computed"]==e["checksum"] and record["version"]==e["version"]
            and record["action"]==e["action"])
        if len(entries)>1:
            for link in record["links"]:
                source=index.get((link["tar"],link["version"]))
                if not source or digest(payload(source["record"]))!=link["checksum"]:
                    ok=False
        print("MATCH" if ok else "MISMATCH",e["tar"],"version",e["version"],"of",result["latest"])
        failed |= not ok
    return not failed

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file",type=Path)
    data=json.loads(parser.parse_args().file.read_text(encoding="utf-8"))
    raise SystemExit(0 if check(data.get("events",[data])) else 1)
