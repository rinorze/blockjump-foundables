import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { KeyRound, Monitor, ShieldCheck, LogOut } from "lucide-react";
import { api, time, useApp } from "../model";
import { useAct, useV1 } from "./kit";
import "./national.css";

type Info = {
  mfa: boolean;
  mfa_required: boolean;
  recovery_codes_left: number;
  sessions: {
    id: string;
    created: string;
    seen: string;
    agent: string;
    mfa: boolean;
    current: boolean;
  }[];
};

export default function Security() {
  const { t } = useApp();
  const info = useV1<Info>("account/security");
  const d = info.data;
  return (
    <div className="nl-page">
      <div className="nl-pagehead">
        <div>
          <h1>
            <ShieldCheck /> {t("Security", "Siguria")}
          </h1>
          <p>
            {t(
              "Two-factor sign-in, your signed-in devices and your password.",
              "Hyrja me dy faktorë, pajisjet e hyra dhe fjalëkalimi juaj.",
            )}
          </p>
        </div>
      </div>
      {d?.mfa_required && !d.mfa && (
        <div className="nl-banner warn" role="alert">
          {t(
            "Your role requires two-factor sign-in before you can make changes. Set it up below.",
            "Roli juaj kërkon hyrje me dy faktorë para se të bëni ndryshime. Vendoseni më poshtë.",
          )}
        </div>
      )}
      {d && <TwoFactor info={d} reload={info.reload} />}
      {d && <Sessions info={d} reload={info.reload} />}
      <Password reload={info.reload} />
    </div>
  );
}

function TwoFactor({ info, reload }: { info: Info; reload: () => void }) {
  const { t } = useApp();
  const { act, busy, error } = useAct();
  const [setup, setSetup] = useState<{ secret: string; uri: string }>();
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[]>();
  return (
    <section className="nl-card">
      <h2>
        <KeyRound /> {t("Two-factor sign-in", "Hyrja me dy faktorë")}
      </h2>
      {codes ? (
        <div className="nl-form">
          <p className="nl-donetext">
            {t(
              "Two-factor sign-in is on. Save these recovery codes now: each works once and they are shown only here.",
              "Hyrja me dy faktorë është aktive. Ruajini këto kode rikuperimi tani: secili vlen një herë dhe shfaqen vetëm këtu.",
            )}
          </p>
          <div className="nl-codes">
            {codes.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
          <button
            className="outline"
            onClick={() => {
              setCodes(undefined);
              reload();
            }}
          >
            {t("I saved them", "I ruajta")}
          </button>
        </div>
      ) : info.mfa ? (
        <div className="nl-form">
          <p>
            {t("On.", "Aktive.")}{" "}
            {t("Recovery codes left:", "Kode rikuperimi të mbetur:")}{" "}
            {info.recovery_codes_left}
          </p>
          {!info.mfa_required && (
            <form
              className="nl-form"
              onSubmit={(e) => {
                e.preventDefault();
                act(() => api("v1/account/mfa/disable", { code })).then(
                  (ok) => ok && reload(),
                );
              }}
            >
              <label>
                {t("Code to turn it off", "Kodi për ta çaktivizuar")}
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  inputMode="numeric"
                  required
                  minLength={6}
                  maxLength={20}
                  autoComplete="one-time-code"
                />
              </label>
              <button className="outline" disabled={busy}>
                {t("Turn off", "Çaktivizo")}
              </button>
            </form>
          )}
        </div>
      ) : setup ? (
        <form
          className="nl-form"
          onSubmit={(e) => {
            e.preventDefault();
            act(async () => {
              const r = await api<{ recovery_codes: string[] }>(
                "v1/account/mfa/confirm",
                { code },
              );
              setCodes(r.recovery_codes);
              setSetup(undefined);
              setCode("");
            });
          }}
        >
          <p className="nl-hint">
            {t(
              "Scan this with an authenticator app, or type the key. Then enter the 6-digit code it shows.",
              "Skanojeni me një aplikacion autentikimi, ose shkruani çelësin. Pastaj shkruani kodin 6-shifror që shfaq.",
            )}
          </p>
          <QRCodeSVG value={setup.uri} size={148} className="nl-qrinline" />
          <code className="nl-secret">{setup.secret}</code>
          <label>
            {t("6-digit code", "Kodi 6-shifror")}
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              required
              minLength={6}
              maxLength={8}
              autoComplete="one-time-code"
            />
          </label>
          {error && (
            <p className="nl-errortext" role="alert">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {t("Turn on", "Aktivizo")}
          </button>
        </form>
      ) : (
        <>
          <p>
            {t(
              "Off. A second factor protects your account if your password is stolen.",
              "Joaktive. Faktori i dytë e mbron llogarinë nëse vidhet fjalëkalimi.",
            )}
          </p>
          {error && <p className="nl-errortext">{error}</p>}
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              act(async () => setSetup(await api("v1/account/mfa/enroll", {})))
            }
          >
            {t("Set up", "Vendos")}
          </button>
        </>
      )}
    </section>
  );
}

function Sessions({ info, reload }: { info: Info; reload: () => void }) {
  const { t } = useApp();
  const { act, busy } = useAct();
  return (
    <section className="nl-card">
      <h2>
        <Monitor /> {t("Signed-in devices", "Pajisjet e hyra")}
      </h2>
      <ul className="nl-plain">
        {info.sessions.map((s) => (
          <li key={s.id}>
            <span>
              <b>
                {s.current
                  ? t("This device", "Kjo pajisje")
                  : t("Another device", "Një pajisje tjetër")}
              </b>
              <small>
                {time(s.created)} · {s.agent.slice(0, 60) || "—"}{" "}
                {s.mfa && "· " + t("two-factor", "dy faktorë")}
              </small>
            </span>
            {!s.current && (
              <button
                className="outline"
                disabled={busy}
                onClick={() =>
                  act(() =>
                    api("v1/account/sessions/" + s.id + "/revoke", {}),
                  ).then(reload)
                }
              >
                <LogOut /> {t("Sign out", "Dil")}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Password({ reload }: { reload: () => void }) {
  const { t } = useApp();
  const { act, busy, error, done } = useAct();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  return (
    <section className="nl-card">
      <h2>{t("Change password", "Ndrysho fjalëkalimin")}</h2>
      <form
        className="nl-form"
        onSubmit={(e) => {
          e.preventDefault();
          act(
            async () => {
              await api("v1/account/password", { current, new: next });
              setCurrent("");
              setNext("");
              reload();
            },
            t(
              "Changed. Your other devices were signed out.",
              "U ndryshua. Pajisjet e tjera u çkyçën.",
            ),
          );
        }}
      >
        <label>
          {t("Current password", "Fjalëkalimi aktual")}
          <input
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            required
            autoComplete="current-password"
          />
        </label>
        <label>
          {t(
            "New password (at least 12 characters)",
            "Fjalëkalimi i ri (të paktën 12 karaktere)",
          )}
          <input
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
          />
        </label>
        {error && (
          <p className="nl-errortext" role="alert">
            {error}
          </p>
        )}
        {done && (
          <p className="nl-donetext" role="status">
            {done}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {t("Change password", "Ndrysho fjalëkalimin")}
        </button>
      </form>
    </section>
  );
}
