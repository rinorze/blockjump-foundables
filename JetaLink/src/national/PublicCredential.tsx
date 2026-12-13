import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { History, Search, ShieldCheck } from "lucide-react";
import { api, date, useApp } from "../model";
import { paths } from "../navigation";
import {
  Chip,
  CType,
  Layers,
  Verification,
  kind,
  state,
  useExplain,
  useLabel,
  useV1,
} from "./kit";
import "./national.css";

export default function PublicCredential() {
  const { t } = useApp();
  const label = useLabel();
  const explain = useExplain();
  const { pid = "" } = useParams();
  const [version, setVersion] = useState<number>();
  const [result, set] = useState<Verification>();
  const [error, fail] = useState("");
  const catalog = useV1<CType[]>("catalog");
  useEffect(() => {
    // The share token stays in the fragment: browsers never send it to servers or logs.
    const token = new URLSearchParams(location.hash.slice(1)).get("share");
    set(undefined);
    fail("");
    (token
      ? api<Verification>("v1/verify", {
          id: pid,
          share: token,
          ...(version ? { version } : {}),
        })
      : api<Verification>(
          "v1/verify/" +
            encodeURIComponent(pid) +
            (version ? "?version=" + version : ""),
        )
    )
      .then(set)
      .catch((e) => fail(explain((e as Error).message)));
  }, [pid, version]);
  const type = catalog.data?.find((x) => x.code === result?.credential.type);
  const link = location.origin + paths.credential.replace(":pid", pid);
  return (
    <div className="nl-public">
      <div className="nl-hero">
        <div className="eyebrow">
          <ShieldCheck />{" "}
          {t("Credential verification", "Verifikimi i kredencialit")}
        </div>
        <h1>
          {result
            ? label(result.credential.names)
            : t("Checking credential…", "Duke kontrolluar kredencialin…")}
        </h1>
        <p>
          {t(
            "We check the record against the Compellio Registry and the issuing institution's authorization. Personal data is shown only if the holder shared it with you.",
            "E kontrollojmë dokumentin në Regjistrin Compellio dhe autorizimin e institucionit lëshues. Të dhënat personale shfaqen vetëm nëse mbajtësi i ndau me ju.",
          )}
        </p>
      </div>
      {error && (
        <div className="nl-card nl-error" role="alert">
          <b>{t("Could not verify", "Nuk u verifikua dot")}</b>
          <p>{error}</p>
          <Link to={paths.lookup}>
            <Search />{" "}
            {t(
              "Try another credential ID",
              "Provoni një ID tjetër kredenciali",
            )}
          </Link>
        </div>
      )}
      {result && (
        <div className="nl-grid">
          <section className="nl-card">
            <div className="nl-cardhead">
              <div>
                <small>{result.credential.id}</small>
                <h2>{result.credential.issuer.name}</h2>
                <span className="nl-muted">
                  {kind(t, result.credential.issuer.kind)}
                  {result.credential.issuer.fictional &&
                    " · " + t("Fictional institution", "Institucion fiktiv")}
                </span>
              </div>
              <Chip s={result.checks.validity.state} />
            </div>
            <Layers v={result} fields={type?.fields} />
          </section>
          <aside className="nl-card nl-side">
            <h3>
              <History /> {t("Version history", "Historiku i versioneve")}
            </h3>
            <ol className="nl-timeline">
              {result.history
                .slice()
                .reverse()
                .map((h) => (
                  <li
                    key={h.version}
                    aria-current={
                      h.version === result.credential.version || undefined
                    }
                  >
                    <button
                      onClick={() =>
                        setVersion(
                          h.version === result.credential.latest_version
                            ? undefined
                            : h.version,
                        )
                      }
                    >
                      <b>v{h.version}</b> {state(t, h.change)}
                      <small>{date(h.stamp)}</small>
                    </button>
                  </li>
                ))}
            </ol>
            <dl className="nl-meta">
              <div>
                <dt>{t("Effective", "Efektiv nga")}</dt>
                <dd>{date(result.credential.effective)}</dd>
              </div>
              <div>
                <dt>{t("Expires", "Skadon")}</dt>
                <dd>
                  {result.credential.expires
                    ? date(result.credential.expires)
                    : t("No expiry", "Pa afat skadimi")}
                </dd>
              </div>
              <div>
                <dt>
                  {t(
                    "Legal status of this profile",
                    "Statusi ligjor i këtij profili",
                  )}
                </dt>
                <dd>
                  {t("Requires legal confirmation", "Kërkon konfirmim ligjor")}
                </dd>
              </div>
            </dl>
            <div className="nl-qr">
              <QRCodeSVG value={link} size={132} />
              <small>
                {t(
                  "Public link. It never contains shared data.",
                  "Lidhje publike. Nuk përmban kurrë të dhëna të ndara.",
                )}
              </small>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

export function CredentialLookup() {
  const { t } = useApp();
  const navigate = useNavigate();
  const [id, set] = useState("");
  const ok = /^JLC-[0-9A-F]{12}$/.test(id.trim().toUpperCase());
  return (
    <div className="nl-public">
      <div className="nl-hero">
        <div className="eyebrow">
          <ShieldCheck />{" "}
          {t("Credential verification", "Verifikimi i kredencialit")}
        </div>
        <h1>
          {t(
            "Verify a credential by its ID",
            "Verifikoni një kredencial me ID-në e tij",
          )}
        </h1>
        <p>
          {t(
            "Enter the ID printed on the credential, or scan its QR code. The public check shows the issuer, status and integrity, never personal data.",
            "Shkruani ID-në e shtypur në kredencial ose skanoni kodin QR. Kontrolli publik tregon lëshuesin, statusin dhe integritetin, kurrë të dhëna personale.",
          )}
        </p>
      </div>
      <form
        className="nl-card nl-lookup"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok)
            navigate(paths.credential.replace(":pid", id.trim().toUpperCase()));
        }}
      >
        <label>
          {t("Credential ID", "ID e kredencialit")}
          <input
            value={id}
            onChange={(e) => set(e.target.value)}
            placeholder="JLC-0A1B2C3D4E5F"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <button className="primary" disabled={!ok}>
          <Search /> {t("Verify", "Verifiko")}
        </button>
      </form>
    </div>
  );
}
