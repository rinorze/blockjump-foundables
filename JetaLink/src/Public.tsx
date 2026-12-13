import { useEffect, useState } from "react";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { api, type Proof, type Receipt, useApp } from "./model";
import { paths } from "./navigation";
import { Link } from "react-router-dom";
export function Logo() {
  return (
    <Link className="brand" to={paths.home}>
      <svg viewBox="0 0 40 40" width="36" height="36" fill="none" aria-hidden>
        <path d="M3 13 20 3l17 10-17 10Z" fill="#2457ef" />
        <path
          d="m3 21 17 10 17-10M3 29l17 10 17-10"
          stroke="#2457ef"
          strokeWidth="4.4"
          strokeLinejoin="round"
        />
        <path d="m14 13 4 3 8-6" stroke="white" strokeWidth="2.8" />
      </svg>
      JetaLink
    </Link>
  );
}

export function Result({ proof: p }: { proof: Proof }) {
  const { t, w } = useApp();
  return (
    <div className={"proof " + (!p.ok ? "bad" : "")} role="status">
      <h3>
        {p.ok ? <CheckCircle2 /> : <TriangleAlert />}
        {w(p.ok ? "matched" : "failed")}
      </h3>
      <p>
        {p.contract
          ? t("Local chain", "Zinxhir lokal")
          : t(
              "Local comparison only · no chain",
              "Vetëm krahasim lokal · pa zinxhir",
            )}{" "}
        ·{" "}
        {p.version < p.latest
          ? w("historical")
          : t("Latest version", "Versioni i fundit")}{" "}
        · v{p.version}/{p.latest}
      </p>
      <p>
        {!p.ok
          ? t(
              "Do not rely on this copy. Ask the issuing office for a fresh receipt.",
              "Mos u mbështet në këtë kopje. Kërko dëftesë të re nga zyra.",
            )
          : p.version < p.latest
            ? t(
                "A newer version exists. Ask for it before making a decision.",
                "Ekziston version më i ri. Kërkoje para vendimit.",
              )
            : t(
                "The copy matches the latest registered version. Check expiry and revocation with the issuer.",
                "Kopja përputhet me versionin më të ri të regjistruar. Kontrollo skadimin dhe revokimin me lëshuesin.",
              )}
      </p>
      <details>
        <summary>{t("Technical details", "Hollësi teknike")}</summary>
        <div className="hash">
          <b>TAR · v{p.version}</b>
          <code>{p.tar}</code>
        </div>
        <small>
          {p.contract ? "Anvil 31337 · " : ""}
          {p.checkedAt}
        </small>
        {[
          [t("Computed", "Llogaritur"), p.computed],
          [p.contract ? "Compellio" : "SQLite", p.registry],
          ["getChecksum(" + (p.version - 1) + ")", p.contract],
        ].map(
          ([key, value]) =>
            value && (
              <div className="hash" key={key}>
                <b>{key}</b>
                <code>{value}</code>
              </div>
            ),
        )}
      </details>
      <p>
        {t(
          "A match confirms integrity. It cannot prove the issuer’s authority, eligibility or the truth of an event.",
          "Përputhja konfirmon integritetin. Nuk provon autoritetin e lëshuesit, të drejtën ose vërtetësinë e ngjarjes.",
        )}
      </p>
    </div>
  );
}
export function useExamples() {
  const [examples, set] = useState<Receipt[]>([]);
  useEffect(() => {
    api("example")
      .then(set)
      .catch(() => set([]));
  }, []);
  return examples;
}
