import { paths } from "./navigation";
import { Link } from "react-router-dom";
import { useState } from "react";
import {
  FileCheck2,
  Database,
  ScanLine,
  Landmark,
  FilePenLine,
  GitFork,
  Bell,
  ClipboardCheck,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import { useApp } from "./model";
import "./tour.css";

export function Sequence() {
  const { t } = useApp(),
    [index, pick] = useState(5);
  const steps = [
    [
      t("Issue", "Lësho"),
      t(
        "A home visit confirms proof of life.",
        "Një vizitë në shtëpi konfirmon dëshminë e jetës.",
      ),
      t(
        "An authorized pension officer records the visit and its expiry. The supporting file stays on the device.",
        "Zyrtari i pensioneve regjistron vizitën dhe skadimin. Dokumenti mbetet në pajisje.",
      ),
    ],
    [
      t("Register", "Regjistro"),
      t("Give the record a fingerprint.", "Çdo dokument merr një gjurmë."),
      t(
        "Compellio registers a blinded commitment. The name and visit notes stay off the chain.",
        "Compellio regjistron gjurmën e fshehur. Emri dhe shënimet mbeten jashtë zinxhirit.",
      ),
    ],
    [
      t("Verify", "Verifiko"),
      t("Compare three checksums.", "Krahaso tri gjurmë."),
      t(
        "The verifier compares the copy with the Registry and the Anvil contract. A match says the evidence is unchanged.",
        "Verifikuesi krahason kopjen me regjistrin dhe kontratën në Anvil. Përputhja tregon se dëshmia nuk ka ndryshuar.",
      ),
    ],
    [
      t("Decide", "Vendos"),
      t("Two offices use version one.", "Dy zyra përdorin versionin e parë."),
      t(
        "Pension and family services cite that exact version. A separate housing decision uses a residence certificate.",
        "Pensionet dhe shërbimet familjare citojnë këtë version. Vendimi për banim përdor një dëshmi vendbanimi.",
      ),
    ],
    [
      t("Correct", "Korrigjo"),
      t(
        "The visit date needs a correction.",
        "Data e vizitës duhet korrigjuar.",
      ),
      t(
        "After checking the source, the issuing office registers version two. The original is still available for comparison.",
        "Pas kontrollit, zyra lëshuese regjistron versionin e dytë. Origjinali ruhet për krahasim.",
      ),
    ],
    [
      t("Trace", "Gjurmo"),
      t(
        "Two decisions need review. One stays clear.",
        "Dy vendime kërkojnë shqyrtim. Njëri mbetet i paprekur.",
      ),
      t(
        "Only current decisions citing the previous version receive tasks. The housing decision uses different evidence.",
        "Vetëm vendimet aktive që citojnë versionin e mëparshëm marrin detyra. Vendimi për banim përdor dëshmi tjetër.",
      ),
    ],
    [
      t("Acknowledge", "Konfirmo"),
      t("Each office confirms receipt.", "Çdo zyrë konfirmon pranimin."),
      t(
        "Opening a message leaves the task open. Each officer checks the replacement and records a separate receipt.",
        "Leximi i njoftimit nuk mbyll detyrën. Çdo zyrtar verifikon zëvendësimin dhe regjistron pranimin.",
      ),
    ],
    [
      t("Reassess", "Rivlerëso"),
      t("People decide what changes.", "Njerëzit vendosin çfarë ndryshon."),
      t(
        "Officers can reach different outcomes. The resident sees the reasons and can appeal. No benefit changes automatically.",
        "Zyrtarët mund të vendosin ndryshe. Banori sheh arsyet dhe mund të ankohet. Përfitimet nuk ndryshojnë automatikisht.",
      ),
    ],
  ];
  const Icon = [
    FileCheck2,
    Database,
    ScanLine,
    Landmark,
    FilePenLine,
    GitFork,
    Bell,
    ClipboardCheck,
  ][index];
  return (
    <section className="journey">
      <div className="rowtitle">
        <h2>{t("Follow a proof of life", "Ndiq një dëshmi jete")}</h2>
        <small>
          {t("Illustrative workflow", "Shembull ilustrues")} · 0{index + 1} / 08
        </small>
      </div>
      <div className="journeyTabs">
        {steps.map(([name], i) => (
          <button key={i} aria-pressed={i === index} onClick={() => pick(i)}>
            <span>0{i + 1}</span>
            {name}
          </button>
        ))}
      </div>
      <div className="scene">
        <div aria-live="polite">
          <Icon />
          <h3>{steps[index][1]}</h3>
          <p>{steps[index][2]}</p>
          <div className="actions">
            <button
              className="outline"
              disabled={!index}
              onClick={() => pick(index - 1)}
              aria-label={t("Previous step", "Hapi i mëparshëm")}
            >
              <ArrowLeft />
            </button>
            <button className="primary" onClick={() => pick((index + 1) % 8)}>
              {index === 7
                ? t("Start again", "Fillo prapë")
                : steps[index + 1][0]}
              <ArrowRight />
            </button>
          </div>
        </div>
        <div className="mockPath">
          <div>
            <FileCheck2 />
            {t("Proof of life", "Dëshmi jete")} ·{" "}
            {index >= 4 ? "v1 → v2" : "v1"}
          </div>
          {index < 3 ? (
            <div>
              <Icon />
              {steps[index][0]}
            </div>
          ) : (
            [
              t("Pension office", "Zyra e pensioneve"),
              t("Family services", "Shërbimet familjare"),
              t("Housing", "Banimi"),
            ].map((s, i) => (
              <div key={i}>
                <Landmark />
                <b>{s}</b>
                <small>
                  {i === 2
                    ? t("Different source", "Burim tjetër")
                    : index < 5
                      ? "v1"
                      : index === 5
                        ? t("Review due", "Për shqyrtim")
                        : index === 6
                          ? t("Received", "Pranuar")
                          : i
                            ? t("Amended", "Ndryshuar")
                            : t("Retained", "Ruajtur")}
                </small>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
export function Showcase() {
  const { t, w } = useApp(),
    [i, set] = useState(0);
  const pages = [
    "dashboard",
    "case",
    "entry",
    "impact",
    "reviews",
    "citizen",
    "verify",
  ];
  return (
    <section className="showcase">
      <div className="eyebrow">
        {t(
          "Inside JetaLink · Fictional examples",
          "Brenda JetaLink · Shembuj imagjinarë",
        )}
      </div>
      <h2>{t("See the workspace", "Shiko hapësirën e punës")}</h2>
      <div className="actions">
        {pages.map((p, n) => (
          <button aria-pressed={i === n} key={p} onClick={() => set(n)}>
            {w(p)}
          </button>
        ))}
      </div>
      <Link to={i === 6 ? paths.verify : paths.sign}>
        <img
          loading="eager"
          src={"/tour/" + pages[i] + ".webp"}
          width="1366"
          height="800"
          alt={w(pages[i]) + " · " + t("Example screen", "Shembull")}
        />
      </Link>
    </section>
  );
}
export function Solutions() {
  const { t, w } = useApp(),
    [i, set] = useState(1);
  const items = [
    [
      w("civil"),
      t(
        "Compare conflicting references and record a finding. Correct a civil extract without losing the earlier version.",
        "Krahaso referencat dhe regjistro konstatimin. Korrigjo ekstraktin pa humbur versionin e vjetër.",
      ),
    ],
    [
      w("pension"),
      t(
        "Issue time-limited proof of life. If a visit record changes, see which decisions used that version and request a human review.",
        "Lësho dëshmi jete me afat. Kur ndryshon vizita, shiko vendimet që përdorën atë version dhe kërko shqyrtim.",
      ),
    ],
    [
      w("social"),
      t(
        "Verify evidence before recording a decision, acknowledge a change and explain whether the decision stands.",
        "Verifiko dëshmitë para vendimit, konfirmo ndryshimin dhe arsyeto nëse vendimi mbetet.",
      ),
    ],
    [
      w("health"),
      t(
        "Record a conflicting notice in an assigned file. A registrar checks the reference before the dispute is closed.",
        "Regjistro një njoftim kundërshtues. Zyrtari civil kontrollon referencën para mbylljes.",
      ),
    ],
    [
      w("consular"),
      t(
        "Record proof from abroad with a validity date. Domestic recognition remains a separate human decision.",
        "Regjistro dëshminë nga jashtë me afat. Njohja vendore kërkon vendim të veçantë.",
      ),
    ],
    [
      t("Municipalities", "Komunat"),
      t(
        "A housing team could review eligibility after a corrected address. A municipal workflow would need its own rules.",
        "Ekipi i banimit mund të rivlerësojë kriteret pas korrigjimit të adresës. Nevojiten rregulla komunale.",
      ),
    ],
    [
      t("Universities", "Universitetet"),
      t(
        "An admissions office could revisit offers based on corrected transcripts. Academic certificate types would need approval.",
        "Zyra e pranimit mund të rishqyrtojë ofertat pas korrigjimit të notave. Llojet e reja kërkojnë miratim.",
      ),
    ],
  ];
  return (
    <section className="sectors">
      <h2>{t("Who needs to respond?", "Kush duhet të përgjigjet?")}</h2>
      <div>
        <nav>
          {items.map(([k], n) => (
            <button key={k} aria-pressed={i === n} onClick={() => set(n)}>
              {k}
              <ArrowRight />
            </button>
          ))}
        </nav>
        <article aria-live="polite">
          <Landmark />
          <small>
            {i < 5
              ? t("Available in the fictional pilot", "Në pilotin imagjinar")
              : t("Potential use · Future scope", "Mundësi për të ardhmen")}
          </small>
          <h3>{items[i][0]}</h3>
          <p>{items[i][1]}</p>
          <Link to={paths.pilot}>
            {w("pilot")}
            <ArrowRight />
          </Link>
        </article>
      </div>
    </section>
  );
}
