import { useEffect, useState } from "react";
import { ScanLine, ShieldCheck, Upload } from "lucide-react";
import { api, type Proof, type Receipt, useApp } from "../../model";
import { Result, useExamples } from "../../Public";
import { useParams } from "react-router-dom";
export default function Verify() {
  const { t, w, live, run, busy } = useApp();
  const examples = useExamples();
  const [value, edit] = useState(""),
    [result, show] = useState<Proof>();
  const { receipt } = useParams();
  useEffect(() => {
    if (receipt) {
      const fragment = receipt.replace(/-/g, "+").replace(/_/g, "/");
      try {
        const raw = atob(fragment);
        if (raw.length > 4096) throw Error();
        edit(raw);
      } catch {
        edit("");
        run(async () => {
          throw Error("receiptOnly");
        });
      }
    }
  }, [receipt]);
  function importFile(f?: File) {
    if (!f || busy) return;
    show(undefined);
    edit("");
    run(async () => {
      if (f.size > 4096 || !f.size) throw Error("receiptOnly");
      const raw = await f.text();
      try {
        const receipt = JSON.parse(raw);
        if (
          !receipt ||
          Object.keys(receipt).sort().join(",") !== "commitment,tar,version"
        )
          throw Error();
        fill(receipt);
      } catch {
        throw Error("receiptOnly");
      }
    });
  }
  function fill(receipt: Receipt) {
    edit(JSON.stringify(receipt, null, 2));
    show(undefined);
  }
  function test() {
    show(undefined);
    run(async () => {
      let receipt;
      try {
        receipt = JSON.parse(value);
      } catch {
        throw Error("invalid");
      }
      if (
        !receipt ||
        Object.keys(receipt).sort().join(",") !== "commitment,tar,version" ||
        typeof receipt.tar !== "string" ||
        !/^urn:tar:eip155\.31337:(0x)?[0-9a-f]{40}$/i.test(receipt.tar) ||
        !Number.isSafeInteger(receipt.version) ||
        receipt.version < 1 ||
        typeof receipt.commitment !== "string" ||
        !/^0x[0-9a-f]{64}$/.test(receipt.commitment)
      ) {
        throw Error("receiptOnly");
      }
      show(await api("public", receipt));
    });
  }
  return (
    <div className="narrow wide">
      <ScanLine className="bigIcon" />
      <h1>{w("verify")}</h1>
      <p>
        {t(
          "Choose a public receipt or try an example. We check whether it matches the registered version. No sign-in is needed.",
          "Zgjidh dëftesën publike ose provo shembullin. Verifikojmë nëse përputhet me versionin e regjistruar. Nuk duhet hyrje.",
        )}
      </p>
      {live ? (
        <>
          <label
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              importFile(e.dataTransfer.files[0]);
            }}
          >
            <Upload />
            {value
              ? t(
                  "Receipt loaded · Choose another",
                  "Dëftesa u ngarkua · Zgjidh tjetër",
                )
              : t(
                  "Drop a receipt here or browse",
                  "Tërhiq dëftesën ose zgjidh skedarin",
                )}
            <small>
              {t(
                "Public JSON receipt only · 4 KB maximum",
                "Vetëm dëftesë publike JSON · Maksimumi 4 KB",
              )}
            </small>
            <input
              type="file"
              accept=".json"
              disabled={busy}
              onChange={(e) => importFile(e.target.files?.[0])}
            />
          </label>
          <div className="actions">
            {examples.map((e) => (
              <button
                key={e.version}
                className="outline"
                aria-pressed={value.includes(e.commitment)}
                disabled={busy}
                onClick={() => fill(e)}
              >
                {t("Load example", "Hap shembullin")} v{e.version}
              </button>
            ))}
          </div>
          <details>
            <summary>{t("Enter manually", "Shkruaj manualisht")}</summary>
            <label>
              {t("Verification receipt", "Dëftesa për verifikim")} · JSON
              <textarea
                rows={6}
                disabled={busy}
                value={value}
                onChange={(e) => {
                  edit(e.target.value);
                  show(undefined);
                }}
              />
            </label>
          </details>
          <div className="actions">
            <button
              disabled={busy || !value}
              className="primary"
              onClick={test}
            >
              <ShieldCheck />
              {t("Check integrity", "Kontrollo integritetin")}
            </button>
          </div>
          {result && <Result proof={result} />}
        </>
      ) : (
        <p className="notice">{w("simulation")}</p>
      )}
    </div>
  );
}
