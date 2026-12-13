import { Guide } from "../../Landing";

import { useApp } from "../../model";
export default function ForInstitutions() {
  const { t } = useApp();
  return (
    <Guide
      page="institutions"
      items={[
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
      ]}
    />
  );
}
