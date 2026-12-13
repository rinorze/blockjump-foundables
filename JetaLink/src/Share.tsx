import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { useApp, type Entry } from "./model";
import { Link2 } from "lucide-react";
export function ShareReceipt({ e }: { e: Entry }) {
  const { t } = useApp(),
    [copied, set] = useState(false);
  const url =
    location.origin +
    "/#verify/" +
    btoa(
      JSON.stringify({
        tar: e.tar,
        version: e.version,
        commitment: e.commitment,
      }),
    );
  return (
    <details className="qr">
      <summary>
        {t("Verification link & QR", "Lidhja e verifikimit dhe QR")}
      </summary>
      <QRCodeSVG
        value={url}
        size={196}
        marginSize={4}
        title={t("Scan to check this receipt", "Skano për verifikim")}
      />
      <p>
        {t(
          "Anyone with the link can check this version. No name or case details are included.",
          "Kushdo me lidhjen mund të verifikojë këtë version. Emri dhe rasti nuk përfshihen.",
        )}
      </p>
      <a href={url}>{t("Open receipt", "Hap dëftesën")}</a>
      <button
        type="button"
        className="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            set(true);
          } catch {
            window.prompt(t("Copy link", "Kopjo lidhjen"), url);
          }
        }}
      >
        <Link2 />
        {copied ? t("Copied", "U kopjua") : t("Copy link", "Kopjo lidhjen")}
      </button>
    </details>
  );
}
