import { Header, Footer, Home, Guide, SignIn } from "./Landing";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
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
        <path d="M3 13 20 3l17 10-17 10Z" fill="#007469" />
        <path
          d="m3 21 17 10 17-10M3 29l17 10 17-10"
          stroke="#007469"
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
  }, [page]);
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
                "Check a private commitment against Compellio and the local blockchain. No resident details are needed.",
                "Krahaso gjurmën me Compellio dhe zinxhirin lokal. Nuk duhen të dhëna personale.",
              )}
            </p>
            {live ? (
              <>
                <p className="notice">
                  {t(
                    "Use a public receipt only. To verify the contents of a document, check the private evidence package separately.",
                    "Përdor vetëm dëftesën publike. Për përmbajtjen e dokumentit verifiko veçmas paketën private të dëshmive.",
                  )}
                </p>
                <div className="actions">
                  {examples.map((e) => (
                    <button
                      key={e.version}
                      className="outline"
                      disabled={busy}
                      onClick={() => fill(e)}
                    >
                      {t("Load example", "Hap shembullin")} v{e.version}
                    </button>
                  ))}
                </div>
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
                <div className="actions">
                  <button
                    disabled={busy || !value}
                    className="primary"
                    onClick={test}
                  >
                    <ShieldCheck />
                    {t("Check integrity", "Kontrollo integritetin")}
                  </button>
                  <label className="outline file">
                    <Upload /> {t("Import receipt", "Ngarko dëftesën")}
                    <input
                      type="file"
                      accept=".json"
                      disabled={busy}
                      onChange={(e) => {
                        let f = e.target.files?.[0];
                        if (f)
                          run(async () => {
                            if (f.size > 4096) throw Error("invalid");
                            edit(await f.text());
                            show(undefined);
                          });
                      }}
                    />
                  </label>
                </div>
                {result && <Result proof={result} />}
              </>
            ) : (
              <p className="notice">{w("simulation")}</p>
            )}
          </div>
        ) : (
          <div className="narrow wide">
            <div className="eyebrow">Foundables · Kosovo</div>
            <h1>
              {page === "pilot"
                ? t("A pilot for public offices", "Pilot për zyrat publike")
                : t(
                    "From a correction to a decision",
                    "Nga korrigjimi te vendimi",
                  )}
            </h1>
            <p>
              {t(
                "Kosovo’s national audit identified gaps in pension verification and decision tracking. A hospital notice can also arrive after a legitimate proof of life. The two records need human review.",
                "Auditimi kombëtar gjeti mangësi në verifikimin e pensioneve dhe gjurmimin e vendimeve. Një njoftim mjekësor mund të vijë pas dëshmisë së jetës. Të dy dokumentet kërkojnë shqyrtim njerëzor.",
              )}
            </p>
            <a
              href="https://zka-rks.org/News/NewsArticle/7131"
              target="_blank"
              rel="noreferrer"
            >
              {t("Read the audit summary", "Lexo përmbledhjen e auditimit")}
              <ArrowUpRight />
            </a>
            {(page === "pilot"
              ? [
                  [
                    t("Bring three desks together", "Bashko tri zyra"),
                    t(
                      "Invite a registrar, pension officer and social worker to compare fictional cases with their current process.",
                      "Fto zyrtarin civil, të pensioneve dhe punëtorin social për të krahasuar raste imagjinare me procesin e sotëm.",
                    ),
                  ],
                  [
                    t("Measure the difference", "Mat ndryshimin"),
                    t(
                      "Track missed responses, elapsed review time and repeated documents. No benefits or real records are changed.",
                      "Mat përgjigjet e munguara, kohën dhe dokumentet e përsëritura. Asnjë përfitim apo regjistër real nuk ndryshon.",
                    ),
                  ],
                  [
                    t(
                      "Set access with the coordinator",
                      "Cakto qasjen me koordinatorin",
                    ),
                    t(
                      "A Foundables pilot administrator creates each office and assigns local accounts. Agency agreements and privacy review are required before any live government use.",
                      "Administratori krijon zyrat dhe llogaritë lokale. Para përdorimit zyrtar duhen marrëveshje dhe shqyrtim i privatësisë.",
                    ),
                  ],
                ]
              : [
                  [
                    t("Issue and verify", "Lësho dhe verifiko"),
                    t(
                      "A signed-in officer records evidence. Only its blinded commitment and format go to the Registry. A verifier checks the checksum against the contract.",
                      "Zyrtari regjistron provat. Vetëm gjurma e fshehur dhe formati dërgohen në regjistër. Verifikuesi krahason gjurmën me kontratën.",
                    ),
                  ],
                  [
                    t("Find who relied on it", "Gjej kush e përdori"),
                    t(
                      "Decisions cite an exact version. Corrections open tasks for offices that used it. Earlier evidence remains readable.",
                      "Vendimet lidhen me një version. Korrigjimet u hapin detyra zyrave që e përdorën. Provat e hershme ruhen.",
                    ),
                  ],
                  [
                    t("Respond and appeal", "Përgjigju dhe ankohu"),
                    t(
                      "Each office acknowledges and reassesses independently. A resident can add evidence and challenge the outcome. JetaLink cannot suspend a pension.",
                      "Çdo zyrë konfirmon dhe rishqyrton veçmas. Banori shton dëshmi dhe mund të ankohet. JetaLink nuk mund të ndalë pensionin.",
                    ),
                  ],
                ]
            ).map(([a, b]) => (
              <section className="explain" key={a}>
                <h2>{a}</h2>
                <p>{b}</p>
              </section>
            ))}
            <a className="primary" href={"#" + enter}>
              {w(enter)}
              <ArrowRight />
            </a>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
