import { Stamp } from "../../Landing";
import { useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  ScanLine,
  ShieldCheck,
} from "lucide-react";
import { api, useApp } from "../../model";
import { pathFor, paths, workspaceFor } from "../../navigation";
import { Link, useLocation, useNavigate } from "react-router-dom";
export default function SignIn() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { t, w, run, refresh, busy, error } = useApp();
  const [show, view] = useState(false);
  return (
    <div className="accessPage">
      <section className="accessArt">
        <Stamp wide />
        <span>
          <ShieldCheck /> JetaLink / Foundables
        </span>
        <div>
          <h2>{t("Follow the evidence.", "Ndiq dëshmitë.")}</h2>
          <p>
            {t(
              "One shared case history, with separate responsibilities for every office.",
              "Një historik i përbashkët me përgjegjësi të ndara për çdo zyrë.",
            )}
          </p>
        </div>
      </section>
      <section className="loginPanel">
        <div className="eyebrow">
          <LockKeyhole />
          {t("Controlled pilot", "Pilot i kontrolluar")}
        </div>
        <h1>{t("Sign in to JetaLink", "Hyr në JetaLink")}</h1>
        <p>
          {t(
            "Sign in with your institutional or resident account.",
            "Hyr me llogarinë e institucionit ose të banorit.",
          )}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              const account = await api("login", data);
              await refresh();
              if (pathname === paths.sign)
                navigate(pathFor(workspaceFor(account.role)), {
                  replace: true,
                });
            });
          }}
        >
          <label>
            {t("Username", "Përdoruesi")}
            <input
              autoComplete="username"
              name="handle"
              required
              maxLength={40}
            />
          </label>
          <div className="passbox">
            <label>
              {t("Password", "Fjalëkalimi")}
              <input
                autoComplete="current-password"
                name="password"
                type={show ? "text" : "password"}
                required
                maxLength={128}
              />
            </label>
            <button
              type="button"
              className="icon"
              aria-label={
                show
                  ? t("Hide password", "Fshih fjalëkalimin")
                  : t("Show password", "Shfaq fjalëkalimin")
              }
              onClick={() => view(!show)}
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {error && (
            <p role="alert" className="notice amber">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? t("Signing in…", "Duke hyrë…") : w("sign")}
            <ArrowRight />
          </button>
        </form>
        <details>
          <summary>{t("Need access?", "Të duhet qasje?")}</summary>
          <p>
            {t(
              "Use the invitation from your office or ask the pilot coordinator for a fictional account. Only the administrator can link a resident.",
              "Përdor ftesën nga zyra ose kërko llogari imagjinare nga koordinatori. Vetëm administratori mund të lidhë banorin.",
            )}
          </p>
        </details>
        <Link to={paths.accept}>
          {w("accept")} <ArrowRight />
        </Link>
        <br />
        <Link to={paths.verify}>
          <ScanLine />
          {t("Verify without signing in", "Verifiko pa hyrë në llogari")}
        </Link>
      </section>
    </div>
  );
}
