import { Stamp } from "../../Landing";
import { useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Fingerprint,
  GitFork,
  Landmark,
  ScanLine,
  ShieldCheck,
  Users,
} from "lucide-react";
import { type Receipt, useApp } from "../../model";
import { Sequence, Showcase, Solutions } from "../../Tour";
import { useExamples } from "../../Public";

import { encodeReceipt, pathFor, paths, workspaceFor } from "../../navigation";
import { Link, useNavigate } from "react-router-dom";
import { Help } from "../../pages/public/Help";
export default function Home() {
  const { t, w, data } = useApp();
  const enter = workspaceFor(data?.user.role);
  const examples = useExamples();
  const navigate = useNavigate();
  const load = (r: Receipt) => navigate(pathFor("receipt/" + encodeReceipt(r)));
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
            <Link className="primary" to={pathFor(enter)}>
              {t("Open workspace", "Hap hapësirën")}
              <ArrowRight />
            </Link>
            <Link to={paths.verify} className="outline">
              <ScanLine />
              {w("verify")}
            </Link>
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
            <Link className="example" to={paths.how}>
              {w("how")}
              <ArrowRight />
            </Link>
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
          <Link to={paths.how}>
            {w("how")}
            <ArrowRight />
          </Link>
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
          <Link to={paths.pilot}>
            {t("Explore the Kosovo pilot", "Shiko pilotin në Kosovë")}
            <ArrowRight />
          </Link>
        </div>
        <div>
          {(["institutions", "residents", "trust"] as const).map((k, i) => {
            const I = [Landmark, Users, Fingerprint][i];
            return (
              <Link key={k} to={pathFor(k)}>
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
              </Link>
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
          <Link className="outline" to={paths.verify}>
            {w("verify")}
            <ArrowRight />
          </Link>
        </div>
      </section>
      <Help compact />
    </>
  );
}
