import { Guide } from "../../Landing";

import { useApp } from "../../model";
export default function Trust() {
  const { t } = useApp();
  return (
    <Guide
      page="trust"
      items={[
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
      ]}
    />
  );
}
