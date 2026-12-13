import { Library } from "./Library";
import { Header, Footer, Home, Guide, SignIn } from "./Landing";
import { useEffect, useState } from "react";
import {
  ScanLine,
  ShieldCheck,
  CheckCircle2,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { api, go, useApp, type Proof, type Receipt } from "./model";

export function Logo() {
  return (
    <a className="brand" href="#home">
      <svg viewBox="0 0 40 40" width="36" height="36" fill="none" aria-hidden>
        <path d="M3 13 20 3l17 10-17 10Z" fill="#2457ef" />
        <path
          d="m3 21 17 10 17-10M3 29l17 10 17-10"
          stroke="#2457ef"
          strokeWidth="4.4"
          strokeLinejoin="round"
        />
        <path d="m14 13 4 3 8-6" stroke="white" strokeWidth="2.8" />
      </svg>
      JetaLink
    </a>
  );
}

export function Result({ proof: p }: { proof: Proof }) {
  const { t, w } = useApp();
  return (
    <div className={"proof " + (!p.ok ? "bad" : "")} role="status">
      <h3>
        {p.ok ? <CheckCircle2 /> : <TriangleAlert />}
        {w(p.ok ? "matched" : "failed")}
      </h3>
      <p>
        {p.contract
          ? t("Local chain", "Zinxhir lokal")
          : t(
              "Local comparison only · no chain",
              "Vetëm krahasim lokal · pa zinxhir",
            )}{" "}
        ·{" "}
        {p.version < p.latest
          ? w("historical")
          : t("Latest version", "Versioni i fundit")}{" "}
        · v{p.version}/{p.latest}
      </p>
      <p>
        {!p.ok
          ? t(
              "Do not rely on this copy. Ask the issuing office for a fresh receipt.",
              "Mos u mbështet në këtë kopje. Kërko dëftesë të re nga zyra.",
            )
          : p.version < p.latest
            ? t(
                "A newer version exists. Ask for it before making a decision.",
                "Ekziston version më i ri. Kërkoje para vendimit.",
              )
            : t(
                "The copy matches the latest registered version. Check expiry and revocation with the issuer.",
                "Kopja përputhet me versionin më të ri të regjistruar. Kontrollo skadimin dhe revokimin me lëshuesin.",
              )}
      </p>
      <details>
        <summary>{t("Technical details", "Hollësi teknike")}</summary>
        <div className="hash">
          <b>TAR · v{p.version}</b>
          <code>{p.tar}</code>
        </div>
        <small>
          {p.contract ? "Anvil 31337 · " : ""}
          {p.checkedAt}
        </small>
        {[
          [t("Computed", "Llogaritur"), p.computed],
          [p.contract ? "Compellio" : "SQLite", p.registry],
          ["getChecksum(" + (p.version - 1) + ")", p.contract],
        ].map(
          ([key, value]) =>
            value && (
              <div className="hash" key={key}>
                <b>{key}</b>
                <code>{value}</code>
              </div>
            ),
        )}
      </details>
      <p>
        {t(
          "A match confirms integrity. It cannot prove the issuer’s authority, eligibility or the truth of an event.",
          "Përputhja konfirmon integritetin. Nuk provon autoritetin e lëshuesit, të drejtën ose vërtetësinë e ngjarjes.",
        )}
      </p>
    </div>
  );
}
export function Public({
  page,
  language,
  logged,
}: {
  page: string;
  language: React.ReactNode;
  logged: boolean;
}) {
  const { t, w, live, run, busy } = useApp();
  const [examples, set] = useState<Receipt[]>([]),
    [value, edit] = useState(""),
    [result, show] = useState<Proof>();
  useEffect(() => {
    api("example")
      .then(set)
      .catch(() => set([]));
  }, []);
  useEffect(() => {
    show(undefined);
    window.scrollTo(0, 0);
  }, [page, location.hash]);
  const fragment = location.hash.split("/")[1];
  useEffect(() => {
    if (page === "verify" && fragment) {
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
  }, [page, fragment]);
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

  const enter = logged ? "dashboard" : "sign";
  return (
    <div className="public">
      <Header page={page} enter={enter} language={language} />
      <main className="wrap">
        {page === "home" ? (
          <Home
            enter={enter}
            examples={examples}
            load={(r) => {
              fill(r);
              go("verify");
            }}
          />
        ) : ["institutions", "trust", "help", "residents"].includes(page) ? (
          <Guide page={page} />
        ) : page === "sign" ? (
          <SignIn />
        ) : page === "verify" ? (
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
        ) : (
          <Library page={page} key={page} />
        )}
      </main>
      <Footer />
    </div>
  );
}
