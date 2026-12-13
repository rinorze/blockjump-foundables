import { Article } from "../../Library";
import { useApp } from "../../model";
import { Sequence } from "../../Tour";
export default function Pilot() {
  const { t } = useApp();
  return (
    <Article
      page="pilot"
      notes={[
        t(
          "Test a correction across three offices",
          "Provo një korrigjim në tri zyra",
        ),
        t(
          "A proposed exercise for a municipality, pension administrators and social services in Kosovo. No partnership has been agreed.",
          "Propozim për një komunë, administratën e pensioneve dhe shërbimet sociale në Kosovë. Nuk ka partneritete të konfirmuara.",
        ),
      ]}
    >
      {" "}
      <>
        <div className="steps">
          {[
            [
              t("Prepare", "Përgatit"),
              t(
                "A municipal service director or pension programme owner could sponsor a small exercise. Agree who can issue, contest and review each record. Use fictional files only.",
                "Drejtoria komunale ose drejtuesi i pensioneve mund të mbështesë provën. Përcakto të drejtat për lëshim, kundërshtim e shqyrtim. Përdor vetëm dosje imagjinare.",
              ),
            ],
            [
              t("Run in parallel", "Provo paralelisht"),
              t(
                "Replay the same cases with the current process and JetaLink. Include a wrong reference, a valid correction and an unrelated decision. Ask an independent reviewer to verify both versions.",
                "Provo rastet me procesin aktual dhe JetaLink. Përfshi referencën e gabuar, korrigjimin dhe një vendim të palidhur. Kërko verifikim të pavarur të dy versioneve.",
              ),
            ],
            [
              t("Decide together", "Vendosni së bashku"),
              t(
                "Compare missed receipts, repeated evidence requests, time to reassessment and wrongly flagged decisions. Any real rollout requires security, legal and privacy review plus institutional agreements.",
                "Krahaso konfirmimet e humbura, kërkesat e përsëritura, kohën deri te vendimi dhe sinjalizimet e gabuara. Zbatimi kërkon shqyrtim ligjor, privatësie e sigurie dhe marrëveshje.",
              ),
            ],
          ].map(([k, v], i) => (
            <article key={k}>
              <span>0{i + 1}</span>
              <h3>{k}</h3>
              <p>{v}</p>
            </article>
          ))}
        </div>
        <Sequence />
      </>
    </Article>
  );
}
