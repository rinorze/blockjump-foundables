import { Guide } from "../../Landing";
import { useApp } from "../../model";
export function Help({ compact = false }: { compact?: boolean }) {
  const { t } = useApp();
  return (
    <Guide
      page="help"
      compact={compact}
      items={[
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
      ]}
    />
  );
}
export default Help;
