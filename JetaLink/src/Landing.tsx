import { Sequence, Solutions, Showcase } from "./Tour";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDown,
  Landmark,
  Users,
  ShieldCheck,
  Fingerprint,
  GitFork,
  Eye,
  EyeOff,
  LockKeyhole,
  Menu,
  X,
  ScanLine,
  CircleHelp,
} from "lucide-react";
import { useApp, api, go, type Receipt } from "./model";
import { Logo } from "./Public";

export function Stamp({ wide = false }: { wide?: boolean }) {
  return (
    <svg
      className={wide ? "engraving" : "stamp"}
      viewBox="-150 -150 300 300"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      {Array.from({ length: 44 }, (_, i) => (
        <ellipse
          key={i}
          cx="0"
          cy="0"
          rx={132 - i * 0.64}
          ry={62 + i * 0.72}
          transform={"rotate(" + i * 8.18 + ")"}
          strokeWidth=".55"
        />
      ))}
      {[47, 51, 55, 142].map((r) => (
        <circle
          key={r}
          r={r}
          strokeWidth=".8"
          strokeDasharray={r === 51 ? "1 3" : undefined}
        />
      ))}
      <path
        d="M-25 -9 0 -24 25 -9 0 6Z M-25 3 0 18 25 3 M-25 15 0 30 25 15"
        strokeWidth="4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Header({
  language,
  enter,
  page,
}: {
  language: React.ReactNode;
  enter: string;
  page: string;
}) {
  const { w, t } = useApp();
  const [show, set] = useState(false);
  const links = [
    "product",
    "solutions",
    "how",
    "verify",
    "developers",
    "pilot",
    "trust",
  ];
  return (
    <header
      onKeyDown={(e) => {
        if (e.key === "Escape") set(false);
      }}
    >
      <div className="wrap publicnav">
        <Logo />
        <nav
          className={show ? "visibleNav" : ""}
          aria-label={t("Main navigation", "Menyja kryesore")}
        >
          {links.map((k) => (
            <a
              aria-current={page === k ? "page" : undefined}
              key={k}
              href={"#" + k}
              onClick={() => set(false)}
            >
              {k === "verify" ? t("Verify", "Verifiko") : w(k)}
            </a>
          ))}
        </nav>
        {language}
        {page !== "sign" && (
          <a className="dark" href={"#" + enter}>
            {w(enter)}
            <ArrowUpRight />
          </a>
        )}
        <button
          type="button"
          className="navToggle icon"
          aria-label={t("Menu", "Menyja")}
          aria-expanded={show}
          onClick={() => set(!show)}
        >
          {show ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}

export function Footer() {
  const { t, w, live } = useApp();
  const columns = [
    [t("Platform", "Platforma"), "product", "how", "verify", "developers"],
    [
      t("For people & offices", "Për banorë dhe zyra"),
      "institutions",
      "residents",
      "solutions",
      "pilot",
    ],
    [t("Resources", "Burime"), "trust", "monitor", "help", "contact"],
    ["Foundables", "about", "privacy", "terms", "sign"],
  ];
  return (
    <footer className="siteEnd">
      <div className="wrap">
        <div className="endNav">
          <div>
            <Logo />
            <p>
              {t(
                "Trace a certificate from its first issue to the last decision that used it.",
                "Ndiq certifikatën nga lëshimi deri te vendimi i fundit që e përdori.",
              )}
            </p>
            <a className="endProof" href="#verify">
              <ScanLine />
              {w("verify")}
              <ArrowUpRight />
            </a>
          </div>
          {columns.map(([name, ...keys]) => (
            <div key={name}>
              <h3>{name}</h3>
              {keys.map((k) => (
                <a href={"#" + k} key={k}>
                  {w(k)}
                </a>
              ))}
            </div>
          ))}
        </div>
        <div className="endLine">
          <span>
            © 2026 Foundables · {t("Built in Kosovo", "Krijuar në Kosovë")}
          </span>
          <span>
            {t(
              "Fictional records · Independent prototype",
              "Të dhëna imagjinare · Prototip i pavarur",
            )}{" "}
            · {live ? "Compellio / Anvil" : t("Simulation", "Simulim")}
          </span>
          <button
            onClick={() => {
              window.scrollTo(0, 0);
              document.querySelector<HTMLElement>("header .brand")?.focus();
            }}
          >
            {t("Back to top", "Kthehu lart")} ↑
          </button>
        </div>
      </div>
    </footer>
  );
}

export function Home({
  examples,
  enter,
  load,
}: {
  examples: Receipt[];
  enter: string;
  load: (e: Receipt) => void;
}) {
  const { t, w } = useApp();
  const [v, set] = useState(1);
  const sample = examples[v];
  return (
    <>
      <section className="hero">
        <div>
          <div className="eyebrow">
            <GitFork />
            {t("Certificate reconciliation", "Pajtimi i certifikatave")}
          </div>
          <h1>
            {t("A certificate changed.", "Certifikata ndryshoi.")}
            <span>{t("Who relied on it?", "Kush e përdori?")}</span>
          </h1>
          <p>
            {t(
              "When a certificate changes, JetaLink finds the decisions that used it. Each office reviews its decision and residents can follow the outcome.",
              "Kur ndryshon një certifikatë, JetaLink gjen vendimet që e përdorën. Çdo zyrë rishqyrton vendimin dhe banorët ndjekin rezultatin.",
            )}
          </p>
          <div className="actions">
            <a className="primary" href={"#" + enter}>
              {t("Open workspace", "Hap hapësirën")}
              <ArrowRight />
            </a>
            <a href="#verify" className="outline">
              <ScanLine />
              {w("verify")}
            </a>
          </div>
          <small className="heroNote">
            {t(
              "Fictional records · Built in Kosovo by Foundables",
              "Dokumente imagjinare · Krijuar në Kosovë nga Foundables",
            )}
          </small>
        </div>
        <div className="specimen">
          <div className="specHead">
            <span>
              <GitFork />
              {t("Version explorer", "Versionet")}
            </span>
            <small>{t("Illustrative case", "Rast ilustrues")}</small>
          </div>
          <div className="sheet">
            <Stamp />
            <div className="folio">
              <Landmark />
              {w("civil")}
            </div>
            <h2>{w("residence")}</h2>
            <code>
              {sample
                ? sample.tar.slice(0, 22) + "…" + sample.tar.slice(-8)
                : t("Illustration only", "Vetëm ilustrim")}
            </code>
            <div className="seg">
              {[0, 1].map((n) => (
                <button key={n} aria-pressed={v === n} onClick={() => set(n)}>
                  v{n + 1} ·{" "}
                  {n
                    ? t("Corrected", "Korrigjuar")
                    : t("Original", "Origjinal")}
                </button>
              ))}
            </div>
          </div>
          <div className="thread">
            <ArrowDown />
          </div>
          <div className="recipient" aria-live="polite">
            <Users />
            <div>
              <b>{w("social")}</b>
              <small>
                {v
                  ? t(
                      "Reassess the decision citing v1",
                      "Rishqyrto vendimin që citon v1",
                    )
                  : t(
                      "Decision based on this version",
                      "Vendim bazuar në këtë version",
                    )}
              </small>
            </div>
            <span className={"tag " + (v ? "amber" : "green")}>
              {v ? t("Review", "Shqyrto") : t("Used", "Përdorur")}
            </span>
          </div>
          {sample ? (
            <button className="example" onClick={() => load(sample)}>
              <ShieldCheck />
              {t("Inspect Registry proof", "Kontrollo provën në regjistër")} · v
              {sample.version}
              <ArrowUpRight />
            </button>
          ) : (
            <a className="example" href="#how">
              {w("how")}
              <ArrowRight />
            </a>
          )}
        </div>
      </section>
      <Sequence />
      <section className="sequence">
        <div className="rowtitle">
          <h2>
            {t(
              "What happens after a correction?",
              "Çfarë ndodh pas korrigjimit?",
            )}
          </h2>
          <a href="#how">
            {w("how")}
            <ArrowRight />
          </a>
        </div>
        <div className="steps">
          {[
            [
              t("Trace the original", "Gjurmo origjinalin"),
              t(
                "Each decision records the exact certificate version an office used.",
                "Çdo vendim ruan versionin e saktë që përdori zyra.",
              ),
            ],
            [
              t("Notify affected offices", "Njofto zyrat e prekura"),
              t(
                "A change creates a review for each decision that still relies on the old version.",
                "Ndryshimi hap një shqyrtim për çdo vendim që ende mbështetet në versionin e vjetër.",
              ),
            ],
            [
              t("Record the response", "Regjistro përgjigjen"),
              t(
                "Each office confirms receipt and records its reasoning. Earlier evidence stays accessible.",
                "Çdo zyrë konfirmon pranimin dhe arsyeton vendimin. Dëshmitë e vjetra mbeten të qasshme.",
              ),
            ],
          ].map(([h, p], i) => (
            <article key={h}>
              <span>0{i + 1}</span>
              <h3>{h}</h3>
              <p>{p}</p>
            </article>
          ))}
        </div>
      </section>
      <Showcase />
      <section className="focusStory">
        <div>
          <div className="eyebrow">
            {t("Pension evidence · Kosovo", "Dëshmitë e pensioneve · Kosovë")}
          </div>
          <h2>
            {t(
              "When two records disagree",
              "Kur dy dokumente kundërshtojnë njëri-tjetrin",
            )}
          </h2>
          <p>
            {t(
              "A home visit confirms proof of life. Later, a medical notice arrives with a different reference. A registrar must check who the notice belongs to before offices rely on it.",
              "Vizita në shtëpi konfirmon dëshminë e jetës. Më vonë arrin një njoftim me referencë tjetër. Zyrtari duhet të sqarojë kujt i përket njoftimi.",
            )}
          </p>
          <p>
            {t(
              "Kosovo’s National Audit Office documented gaps between pension systems. This example illustrates the risk of missing a decision when evidence changes.",
              "Zyra Kombëtare e Auditimit dokumentoi mangësi mes sistemeve pensionale. Shembulli ilustron rrezikun e anashkalimit të një vendimi pas ndryshimit të dëshmive.",
            )}{" "}
            <a
              href="https://zka-rks.org/News/NewsArticle/7131"
              target="_blank"
              rel="noreferrer"
            >
              {t("Read the audit", "Lexo auditimin")} ↗
            </a>
          </p>
          <a href="#pilot">
            {t("Explore the Kosovo pilot", "Shiko pilotin në Kosovë")}
            <ArrowRight />
          </a>
        </div>
        <div>
          {(["institutions", "residents", "trust"] as const).map((k, i) => {
            const I = [Landmark, Users, Fingerprint][i];
            return (
              <a key={k} href={"#" + k}>
                <I />
                <div>
                  {w(k)}
                  <small>
                    {
                      [
                        t(
                          "Review corrections across offices",
                          "Shqyrto korrigjimet mes zyrave",
                        ),
                        t(
                          "Submit evidence or challenge a decision",
                          "Shto dëshmi ose kundërshto vendimin",
                        ),
                        t(
                          "Understand what a checksum can prove",
                          "Mëso çfarë vërteton gjurma",
                        ),
                      ][i]
                    }
                  </small>
                </div>
                <ArrowUpRight />
              </a>
            );
          })}
        </div>
      </section>
      <Solutions />
      <section className="trustBand">
        <Stamp wide />
        <div>
          <ShieldCheck />
          <h2>
            {t("Check a receipt privately.", "Verifiko dëftesën privatisht.")}
          </h2>
          <p>
            {t(
              "Compare the receipt with the Compellio Registry and the local blockchain. No resident name, sign-in or case number is needed.",
              "Krahaso dëftesën me regjistrin Compellio dhe zinxhirin lokal. Nuk nevojitet emri, hyrja në llogari ose numri i rastit.",
            )}
          </p>
          <a className="outline" href="#verify">
            {w("verify")}
            <ArrowRight />
          </a>
        </div>
      </section>
      <Guide page="help" compact />
    </>
  );
}

export function SignIn() {
  const { t, w, run, refresh, busy, error } = useApp();
  const [show, view] = useState(false);
  return (
    <div className="accessPage">
      <section className="accessArt">
        <Stamp wide />
        <span>
          <ShieldCheck /> JetaLink / Foundables
        </span>
        <div>
          <h2>{t("Follow the evidence.", "Ndiq dëshmitë.")}</h2>
          <p>
            {t(
              "One shared case history, with separate responsibilities for every office.",
              "Një historik i përbashkët me përgjegjësi të ndara për çdo zyrë.",
            )}
          </p>
        </div>
      </section>
      <section className="loginPanel">
        <div className="eyebrow">
          <LockKeyhole />
          {t("Controlled pilot", "Pilot i kontrolluar")}
        </div>
        <h1>{t("Sign in to JetaLink", "Hyr në JetaLink")}</h1>
        <p>
          {t(
            "Sign in with your institutional or resident account.",
            "Hyr me llogarinë e institucionit ose të banorit.",
          )}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              await api("login", data);
              await refresh();
              if (location.hash === "#sign") go("dashboard");
            });
          }}
        >
          <label>
            {t("Username", "Përdoruesi")}
            <input
              autoComplete="username"
              name="handle"
              required
              maxLength={40}
            />
          </label>
          <div className="passbox">
            <label>
              {t("Password", "Fjalëkalimi")}
              <input
                autoComplete="current-password"
                name="password"
                type={show ? "text" : "password"}
                required
                maxLength={128}
              />
            </label>
            <button
              type="button"
              className="icon"
              aria-label={
                show
                  ? t("Hide password", "Fshih fjalëkalimin")
                  : t("Show password", "Shfaq fjalëkalimin")
              }
              onClick={() => view(!show)}
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {error && (
            <p role="alert" className="notice amber">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? t("Signing in…", "Duke hyrë…") : w("sign")}
            <ArrowRight />
          </button>
        </form>
        <details>
          <summary>{t("Need access?", "Të duhet qasje?")}</summary>
          <p>
            {t(
              "Use the invitation from your office or ask the pilot coordinator for a fictional account. Only the administrator can link a resident.",
              "Përdor ftesën nga zyra ose kërko llogari imagjinare nga koordinatori. Vetëm administratori mund të lidhë banorin.",
            )}
          </p>
        </details>
        <a href="#accept">
          {w("accept")} <ArrowRight />
        </a>
        <br />
        <a href="#verify">
          <ScanLine />
          {t("Verify without signing in", "Verifiko pa hyrë në llogari")}
        </a>
      </section>
    </div>
  );
}

export function Guide({
  page,
  compact = false,
}: {
  page: string;
  compact?: boolean;
}) {
  const { w, t, data } = useApp();
  const guides: Record<string, string[][]> = {
    help: [
      [
        t(
          "Can I use a real pension file?",
          "A mund të përdor dosje reale pensioni?",
        ),
        t(
          "Use fictional data only. This pilot is separate from eKosova and cannot change benefits.",
          "Përdor vetëm të dhëna imagjinare. Ky pilot është i ndarë nga eKosova dhe nuk ndryshon përfitimet.",
        ),
      ],
      [
        t("What does a match prove?", "Çfarë vërteton përputhja?"),
        t(
          "The receipt matches a registered version. An office must still establish authority and factual accuracy.",
          "Dëftesa përputhet me versionin e regjistruar. Zyra duhet të konfirmojë autoritetin dhe saktësinë e të dhënave.",
        ),
      ],
      [
        t(
          "What happens to earlier versions?",
          "Çfarë ndodh me versionet e mëparshme?",
        ),
        t(
          "They remain verifiable. Open Version history to compare the original wording, dates, evidence and checksums.",
          "Ato mbeten të verifikueshme. Hap historikun për të krahasuar tekstin, datat, dëshmitë dhe gjurmët.",
        ),
      ],
      [
        t("How do I get an account?", "Si të marr një llogari?"),
        t(
          "A pilot administrator creates an account for your office or links a resident account to your record. Public receipt checks are open to everyone.",
          "Administratori krijon llogarinë e zyrës ose lidh llogarinë e banorit me dosjen tënde. Dëftesat publike verifikohen nga të gjithë.",
        ),
      ],
    ],
    residents: [
      [
        t("Find your records", "Gjej dokumentet e tua"),
        t(
          "Sign in and select a case. Your timeline shows submitted evidence, office actions and decisions. Office notes stay private.",
          "Hyr dhe zgjidh një rast. Historiku tregon dëshmitë, veprimet e zyrave dhe vendimet. Shënimet e zyrave janë private.",
        ),
      ],
      [
        t("Correct an error", "Korrigjo një gabim"),
        t(
          "Open the latest certificate and choose Request correction. Explain what is wrong. Add evidence from the case page and keep your original file.",
          "Hap certifikatën e fundit dhe kërko korrigjim. Shpjego gabimin. Shto dëshmi te rasti dhe ruaj skedarin origjinal.",
        ),
      ],
      [
        t("Challenge a decision", "Kundërshto vendimin"),
        t(
          "Choose File appeal on your case, even after archival. Check the inbox and open the reconciliation tab to see each response.",
          "Paraqit ankesë te rasti edhe pas arkivimit. Kontrollo njoftimet dhe hap pajtimin për të parë përgjigjet.",
        ),
      ],
    ],
    institutions: [
      [
        t("Issuing office", "Zyra lëshuese"),
        t(
          "Record a certificate or amend your own office’s latest version. Inspect the affected decisions before confirming a change.",
          "Regjistro certifikatën ose ndrysho versionin e fundit të zyrës sate. Shiko vendimet e prekura para konfirmimit.",
        ),
      ],
      [
        t("Reviewing office", "Zyra shqyrtuese"),
        t(
          "Verify the replacement, acknowledge receipt, then record a new decision. Each action has its own Registry record in live mode.",
          "Verifiko zëvendësimin, konfirmo pranimin dhe regjistro vendimin e ri. Në modalitetin aktiv secili veprim ka regjistrimin e vet.",
        ),
      ],
      [
        t("Civil registrar", "Zyrtari i gjendjes civile"),
        t(
          "Check conflicting evidence and record a reasoned finding. Resolve the file only after all pending responses arrive.",
          "Kontrollo dëshmitë kundërthënëse dhe arsyeto konstatimin. Zgjidh rastin pasi të vijnë të gjitha përgjigjet.",
        ),
      ],
    ],
    trust: [
      [
        t("Public receipt", "Dëftesa publike"),
        t(
          "The receipt contains a TAR identifier, version and blinded commitment. Only this commitment and a format label are registered with Compellio.",
          "Dëftesa përmban identifikuesin TAR, versionin dhe gjurmën e fshehur. Vetëm gjurma dhe formati regjistrohen në Compellio.",
        ),
      ],
      [
        t("Independent integrity check", "Kontroll i pavarur i integritetit"),
        t(
          "JetaLink compares a fresh checksum with DCAP.Web and the local Anvil contract. Registry version 1 corresponds to contract index 0. A superseded version can still match.",
          "JetaLink krahason gjurmën e rillogaritur me DCAP.Web dhe kontratën lokale Anvil. Versioni 1 ka indeksin 0. Edhe versioni i zëvendësuar mund të përputhet.",
        ),
      ],
      [
        t("Private evidence", "Dëshmitë private"),
        t(
          "Only people with case access can export the record. Check a private package with verify.py against the same chain. Keep it separate from public receipts.",
          "Vetëm personat me qasje mund të eksportojnë dokumentin. Verifiko paketën private me verify.py në të njëjtin zinxhir. Mbaje veç dëftesave publike.",
        ),
      ],
    ],
  };
  return (
    <section className={compact ? "questions" : "guide"}>
      <div>
        <div className="eyebrow">
          <CircleHelp />
          JetaLink / {w(page)}
        </div>
        {compact ? (
          <h2>{t("Common questions", "Pyetje të shpeshta")}</h2>
        ) : (
          <h1>{w(page)}</h1>
        )}
        <a
          href={
            compact
              ? "#help"
              : page === "trust"
                ? "#verify"
                : data
                  ? "#dashboard"
                  : "#sign"
          }
        >
          {compact
            ? t("Help centre", "Qendra e ndihmës")
            : page === "trust"
              ? w("verify")
              : data
                ? w("dashboard")
                : w("sign")}
          <ArrowRight />
        </a>
      </div>
      <div>
        {guides[page].map(([q, a], i) =>
          page === "help" ? (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ) : (
            <article key={q}>
              <small>0{i + 1}</small>
              <h2>{q}</h2>
              <p>{a}</p>
            </article>
          ),
        )}
      </div>
    </section>
  );
}
