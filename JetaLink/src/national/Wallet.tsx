import { useState } from "react";
import { Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  Share2,
  Eye,
  History,
  MessageSquareWarning,
  Copy,
  XCircle,
  ExternalLink,
  Wallet as WalletIcon,
} from "lucide-react";
import { api, date, time, useApp } from "../model";
import { paths } from "../navigation";
import {
  Chip,
  Field,
  Names,
  Value,
  state,
  Notifications,
  useAct,
  useLabel,
  useV1,
} from "./kit";
import "./national.css";

type Item = {
  id: number;
  public_id: string;
  names: Names;
  fields: Field[];
  data: Record<string, unknown>;
  version: number;
  state: string;
  effective: string;
  expires: string | null;
  issuer: string;
  history: { version: number; kind: string; reason: string; stamp: string }[];
  shares: {
    id: number;
    purpose: string;
    recipient: string;
    fields: string;
    expires: string;
    revoked: string | null;
    created: string;
  }[];
  access: { version: number; level: string; outcome: string; stamp: string }[];
};

type Inst = { id: number; name: string; kind: string; status: string };

export default function Wallet() {
  const { t } = useApp();
  const wallet = useV1<Item[]>("wallet");
  const institutions = useV1<Inst[]>("institutions");
  return (
    <div className="nl-page">
      <div className="nl-pagehead">
        <div>
          <h1>
            <WalletIcon /> {t("My credentials", "Kredencialet e mia")}
          </h1>
          <p>
            {t(
              "Credentials issued to you by authorized institutions. You decide what to share, with whom and for how long.",
              "Kredencialet që ju kanë lëshuar institucionet e autorizuara. Ju vendosni çfarë të ndani, me kë dhe për sa kohë.",
            )}
          </p>
        </div>
      </div>
      {wallet.error && <p className="empty">{wallet.error}</p>}
      {wallet.data && !wallet.data.length && (
        <p className="empty">
          {t(
            "No credentials have been issued to you yet.",
            "Ende nuk ju është lëshuar asnjë kredencial.",
          )}
        </p>
      )}
      <section className="nl-card">
        <h2>{t("Notifications", "Njoftime")}</h2>
        <Notifications />
      </section>
      <PrivacyRequests />
      <div className="nl-wallet">
        {wallet.data?.map((c) => (
          <Card
            key={c.id}
            c={c}
            reload={wallet.reload}
            institutions={institutions.data || []}
          />
        ))}
      </div>
    </div>
  );
}

function Card({
  c,
  reload,
  institutions,
}: {
  c: Item;
  reload: () => void;
  institutions: Inst[];
}) {
  const { t } = useApp();
  const label = useLabel();
  const [panel, setPanel] = useState<string>();
  const { act, busy, error } = useAct();
  const [fields, setFields] = useState<string[]>([]);
  const [purpose, setPurpose] = useState("");
  const [recipient, setRecipient] = useState("");
  const receivers = institutions.filter(
    (i) =>
      i.status === "active" &&
      i.name !== c.issuer &&
      ![
        "platform",
        "education_authority",
        "health_authority",
        "civil_registration_authority",
      ].includes(i.kind),
  );
  const [days, setDays] = useState(7);
  const [link, setLink] = useState("");
  const [kindReq, setKindReq] = useState("correction");
  const [body, setBody] = useState("");
  const [sent, setSent] = useState(false);
  const levels: Record<string, string> = {
    public: t("Public check", "Kontroll publik"),
    holder_share: t(
      "Through your sharing link",
      "Përmes lidhjes suaj të ndarjes",
    ),
    issuer: t("By the issuing institution", "Nga institucioni lëshues"),
  };
  const choices = [
    {
      key: "holder_name",
      label: { en: "Your name", sq: "Emri juaj", sr: "Vaše ime" },
    },
    ...c.fields,
  ];
  return (
    <article className={"nl-credential " + c.state}>
      <div className="nl-credhead">
        <div>
          <small>{c.issuer}</small>
          <h2>{label(c.names)}</h2>
          <code>{c.public_id}</code>
        </div>
        <Chip s={c.state} />
      </div>
      <dl className="nl-fields">
        {c.fields.map((f) => (
          <div key={f.key}>
            <dt>{label(f.label)}</dt>
            <dd>
              <Value f={f} v={c.data[f.key]} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="nl-muted">
        v{c.version} · {t("Effective", "Efektiv nga")} {date(c.effective)} ·{" "}
        {c.expires
          ? t("Expires", "Skadon") + " " + date(c.expires)
          : t("No expiry", "Pa afat skadimi")}
        {c.version > 1 && <> · {t("Amended", "Ndryshuar")}</>}
      </p>
      <div className="nl-actionbar">
        {c.state === "active" && (
          <button
            className={panel === "share" ? "primary" : "outline"}
            onClick={() => setPanel(panel === "share" ? undefined : "share")}
          >
            <Share2 /> {t("Share", "Ndaj")}
          </button>
        )}
        <button
          className={panel === "history" ? "primary" : "outline"}
          onClick={() => setPanel(panel === "history" ? undefined : "history")}
        >
          <History /> {t("History and access", "Historiku dhe qasja")}
        </button>
        <button
          className={panel === "request" ? "primary" : "outline"}
          onClick={() => setPanel(panel === "request" ? undefined : "request")}
        >
          <MessageSquareWarning />{" "}
          {t("Report a problem", "Raporto një problem")}
        </button>
        <Link
          className="outline"
          to={paths.credential.replace(":pid", c.public_id)}
        >
          <ExternalLink /> {t("Public check", "Kontrolli publik")}
        </Link>
      </div>
      {panel === "share" && (
        <div className="nl-panel">
          {link ? (
            <div className="nl-sharelink">
              <QRCodeSVG value={link} size={148} />
              <div>
                <b>{t("Sharing link ready", "Lidhja e ndarjes është gati")}</b>
                <p className="nl-hint">
                  {t(
                    "Give it only to the recipient. Anyone with this link sees the fields you chose until it expires or you withdraw it.",
                    "Jepjani vetëm marrësit. Kushdo me këtë lidhje sheh fushat që zgjodhët derisa të skadojë ose ta tërhiqni.",
                  )}
                </p>
                <input
                  readOnly
                  value={link}
                  onFocus={(e) => e.target.select()}
                  aria-label={t("Sharing link", "Lidhja e ndarjes")}
                />
                <button
                  className="outline"
                  onClick={() => navigator.clipboard.writeText(link)}
                >
                  <Copy /> {t("Copy", "Kopjo")}
                </button>
              </div>
            </div>
          ) : (
            <form
              className="nl-form"
              onSubmit={(e) => {
                e.preventDefault();
                act(async () => {
                  const r = await api<{ token: string }>(
                    "v1/wallet/" + c.id + "/shares",
                    {
                      fields,
                      purpose,
                      recipient_institution: Number(recipient),
                      days,
                    },
                  );
                  setLink(
                    location.origin +
                      paths.credential.replace(":pid", c.public_id) +
                      "#share=" +
                      r.token,
                  );
                  reload();
                });
              }}
            >
              <fieldset className="nl-checks">
                <legend>
                  {t(
                    "What the recipient may see",
                    "Çfarë mund të shohë marrësi",
                  )}
                </legend>
                {choices.map((f) => (
                  <label key={f.key}>
                    <input
                      type="checkbox"
                      checked={fields.includes(f.key)}
                      onChange={(e) =>
                        setFields(
                          e.target.checked
                            ? [...fields, f.key]
                            : fields.filter((x) => x !== f.key),
                        )
                      }
                    />
                    {label(f.label)}
                  </label>
                ))}
              </fieldset>
              <div className="nl-formgrid">
                <label>
                  {t("Receiving institution", "Institucioni pranues")}
                  <select
                    required
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                  >
                    <option value="">{t("Choose…", "Zgjidh…")}</option>
                    {receivers.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  <small>
                    {t(
                      "Only this institution's verifiers can open the link.",
                      "Vetëm verifikuesit e këtij institucioni mund ta hapin lidhjen.",
                    )}
                  </small>
                </label>
                <label>
                  {t("Purpose", "Qëllimi")}
                  <input
                    required
                    minLength={2}
                    maxLength={160}
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                  />
                </label>
                <label>
                  {t("Valid for (days)", "E vlefshme për (ditë)")}
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={days}
                    onChange={(e) => setDays(Number(e.target.value))}
                  />
                </label>
              </div>
              {error && <p className="nl-errortext">{error}</p>}
              <button className="primary" disabled={busy || !fields.length}>
                <Share2 /> {t("Create sharing link", "Krijo lidhjen e ndarjes")}
              </button>
            </form>
          )}
          {!!c.shares.length && (
            <ul className="nl-plain nl-shares">
              {c.shares.map((s) => {
                const live = !s.revoked && s.expires > new Date().toISOString();
                return (
                  <li key={s.id}>
                    <div>
                      <b>{s.recipient}</b> · {s.purpose}
                      <small>
                        {JSON.parse(s.fields).length} {t("fields", "fusha")} ·{" "}
                        {s.revoked
                          ? t("Withdrawn", "Tërhequr")
                          : live
                            ? t("until", "deri më") + " " + date(s.expires)
                            : t("Expired", "Skaduar")}
                      </small>
                    </div>
                    {live && (
                      <button
                        className="outline"
                        disabled={busy}
                        onClick={() =>
                          act(() =>
                            api(
                              "v1/wallet/" +
                                c.id +
                                "/shares/" +
                                s.id +
                                "/revoke",
                              {},
                            ),
                          ).then(reload)
                        }
                      >
                        <XCircle /> {t("Withdraw", "Tërhiq")}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      {panel === "history" && (
        <div className="nl-panel nl-split">
          <div>
            <h3>{t("Versions", "Versionet")}</h3>
            <ol className="nl-timeline">
              {c.history
                .slice()
                .reverse()
                .map((h) => (
                  <li key={h.version}>
                    <b>v{h.version}</b> {state(t, h.kind)}
                    <small>
                      {time(h.stamp)} · {h.reason}
                    </small>
                  </li>
                ))}
            </ol>
          </div>
          <div>
            <h3>
              <Eye /> {t("Who checked it", "Kush e kontrolloi")}
            </h3>
            {c.access.length ? (
              <ol className="nl-timeline">
                {c.access.map((a, n) => (
                  <li key={n}>
                    <b>{levels[a.level] || a.level}</b> · v{a.version}
                    <small>{time(a.stamp)}</small>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="nl-muted">
                {t("No checks yet.", "Ende pa kontrolle.")}
              </p>
            )}
          </div>
        </div>
      )}
      {panel === "request" && (
        <form
          className="nl-panel nl-form"
          onSubmit={(e) => {
            e.preventDefault();
            act(() =>
              api("v1/wallet/" + c.id + "/requests", { kind: kindReq, body }),
            ).then((ok) => ok && setSent(true));
          }}
        >
          <fieldset className="nl-radios">
            <legend>{t("What is wrong?", "Çfarë nuk shkon?")}</legend>
            <label>
              <input
                type="radio"
                checked={kindReq === "correction"}
                onChange={() => setKindReq("correction")}
              />
              {t("Something on it is incorrect", "Diçka në të është e pasaktë")}
            </label>
            <label>
              <input
                type="radio"
                checked={kindReq === "suspicious"}
                onChange={() => setKindReq("suspicious")}
              />
              {t("Someone may be misusing it", "Dikush mund ta keqpërdorë")}
            </label>
          </fieldset>
          <label>
            {t(
              "Describe it for the issuing institution",
              "Përshkruajeni për institucionin lëshues",
            )}
            <textarea
              required
              minLength={8}
              maxLength={1500}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          {error && <p className="nl-errortext">{error}</p>}
          {sent ? (
            <p className="nl-donetext">
              {t(
                "Sent. The issuing institution decides on it under its own rules.",
                "U dërgua. Institucioni lëshues vendos sipas rregullave të veta.",
              )}
            </p>
          ) : (
            <button className="primary" disabled={busy}>
              {t("Send to the issuer", "Dërgoje te lëshuesi")}
            </button>
          )}
        </form>
      )}
    </article>
  );
}

type Req = {
  id: number;
  kind: string;
  body: string;
  state: string;
  decision: string | null;
  created: string;
};

function PrivacyRequests() {
  const { t } = useApp();
  const list = useV1<Req[]>("data-requests");
  const { act, busy, error } = useAct();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState("access");
  const [body, setBody] = useState("");
  const kinds: Record<string, string> = {
    access: t("See my data", "Shiko të dhënat e mia"),
    rectification: t("Correct my data", "Korrigjo të dhënat e mia"),
    erasure: t("Erase my data", "Fshi të dhënat e mia"),
    restriction: t("Restrict use", "Kufizo përdorimin"),
    objection: t("Object to use", "Kundërshto përdorimin"),
  };
  return (
    <section className="nl-card">
      <h2>{t("Your data rights", "Të drejtat e tua mbi të dhënat")}</h2>
      <p className="nl-hint">
        {t(
          "The institution that issued a credential decides your request under its own legal duties, for example archive rules. Every decision is recorded with a reason.",
          "Institucioni që lëshoi kredencialin vendos për kërkesën tuaj sipas detyrimeve të veta ligjore, p.sh. rregullat e arkivit. Çdo vendim regjistrohet me arsye.",
        )}
      </p>
      {list.data?.length ? (
        <ul className="nl-plain">
          {list.data.map((r) => (
            <li key={r.id}>
              <span>
                <b>{kinds[r.kind]}</b> ·{" "}
                {state(
                  t,
                  r.state === "received"
                    ? "pending"
                    : r.state === "in_review"
                      ? "pending_approval"
                      : r.state === "fulfilled"
                        ? "verified"
                        : "failed",
                )}
                {r.decision && <small>{r.decision}</small>}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {open ? (
        <form
          className="nl-form"
          onSubmit={(e) => {
            e.preventDefault();
            act(() => api("v1/data-requests", { kind, body })).then((ok) => {
              if (ok) {
                setOpen(false);
                setBody("");
                list.reload();
              }
            });
          }}
        >
          <label>
            {t("Request", "Kërkesa")}
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {Object.entries(kinds).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Describe it", "Përshkruajeni")}
            <textarea
              required
              minLength={8}
              maxLength={1500}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          {error && <p className="nl-errortext">{error}</p>}
          <button className="primary" disabled={busy}>
            {t("Send request", "Dërgo kërkesën")}
          </button>
        </form>
      ) : (
        <button className="outline" onClick={() => setOpen(true)}>
          {t("Make a request", "Bëj një kërkesë")}
        </button>
      )}
    </section>
  );
}
