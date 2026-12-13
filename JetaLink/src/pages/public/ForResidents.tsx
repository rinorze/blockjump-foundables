import { Guide } from "../../Landing";

import { useApp } from "../../model";
export default function ForResidents() {
  const { t } = useApp();
  return (
    <Guide
      page="residents"
      items={[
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
      ]}
    />
  );
}
