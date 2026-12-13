import { ShieldCheck } from "lucide-react";
import { useApp } from "../../model";
import { ResidentIntro } from "../../Impact";
import { Activity } from "../../Workspace";
export default function Portal() {
  const { t } = useApp();
  return (
    <>
      <div className="pageTitle">
        <div>
          <h1>{t("My records", "Dokumentet e mia")}</h1>
          <p>
            {t(
              "Open a case to add evidence or appeal a decision.",
              "Hap rastin për të shtuar dëshmi ose për t’u ankuar.",
            )}
          </p>
        </div>
      </div>{" "}
      <div className="notice">
        <ShieldCheck />
        {t(
          "Your records are fictional. This portal does not connect to eKosova or change benefits.",
          "Dokumentet janë imagjinare. Portali nuk lidhet me eKosova dhe nuk ndryshon përfitimet.",
        )}
      </div>
      <ResidentIntro />
      <Activity />
    </>
  );
}
