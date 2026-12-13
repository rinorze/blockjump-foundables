import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BadgeCheck,
  FilePlus2,
  Inbox,
  ScanLine,
  Search,
  Stamp,
  GitPullRequestArrow,
} from "lucide-react";
import { api, date, useApp } from "../model";
import { paths } from "../navigation";
import {
  Chip,
  CType,
  Field,
  Layers,
  Role,
  Verification,
  roleName,
  state,
  useAct,
  useLabel,
  useV1,
} from "./kit";
import "./national.css";

type Row = {
  id: number;
  public_id: string;
  credential_type: string;
  status: string;
  state: string;
  current: number;
  revision: number;
  updated: string;
  holder: string;
  holder_ref: string;
  expires: string | null;
  waiting: number;
  drafter: number | null;
};
type Review = {
  id: number;
  public_id: string;
  credential_type: string;
  issuer: string;
  reference: string;
  purpose: string;
  version: number;
  trigger_version: number;
  change: string;
  opened: string;
  acknowledged: string | null;
  outcome: string | null;
  outcome_reason: string | null;
};
type Me = { user: { id: number; handle: string }; roles: Role[] };

export const STAFF = [
  "inst_admin",
  "issuer",
  "approver",
  "verifier",
  "auditor",
];

export function FieldInput({
  f,
  value,
  set,
}: {
  f: Field;
  value: unknown;
  set: (v: unknown) => void;
}) {
  const { t } = useApp();
  const label = useLabel();
  const id = "f-" + f.key;
  const title = (
    <>
      {label(f.label)}
      {!f.required && <small> · {t("optional", "opsionale")}</small>}
    </>
  );
  if (f.type === "boolean")
    return (
      <label className="nl-check" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          checked={value === true}
          onChange={(e) => set(e.target.checked)}
        />
        {title}
      </label>
    );
  if (f.type === "enum")
    return (
      <label htmlFor={id}>
        {title}
        <select
          id={id}
          value={(value as string) || ""}
          required={f.required}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">{t("Choose…", "Zgjidh…")}</option>
          {f.options!.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      </label>
    );
  return (
    <label htmlFor={id}>
      {title}
      <input
        id={id}
        type={
          f.type === "integer" ? "number" : f.type === "date" ? "date" : "text"
        }
        min={f.min}
        max={
          f.type === "date"
            ? new Date().toISOString().slice(0, 10)
            : f.type === "integer"
              ? f.max
              : undefined
        }
        maxLength={f.type === "string" ? f.max : undefined}
        pattern={f.pattern?.replace(/^\^|\$$/g, "")}
        required={f.required}
        value={value === undefined ? "" : String(value)}
        onChange={(e) =>
          set(
            f.type === "integer"
              ? e.target.value === ""
                ? undefined
                : Number(e.target.value)
              : e.target.value,
          )
        }
      />
    </label>
  );
}

export default function Issuance() {
  const { t } = useApp();
  const label = useLabel();
  const me = useV1<Me>("me");
  const catalog = useV1<CType[]>("catalog");
  const staff = useMemo(() => {
    const seen = new Map<number, Role & { roles: string[] }>();
    for (const r of me.data?.roles || [])
      if (STAFF.includes(r.role)) {
        const x = seen.get(r.institution) || { ...r, roles: [] };
        x.roles.push(r.role);
        seen.set(r.institution, x);
      }
    return [...seen.values()];
  }, [me.data]);
  const [chosen, choose] = useState<number>();
  const inst = staff.find((s) => s.institution === chosen) || staff[0];
  const [tab, setTab] = useState("list");
  const list = useV1<Row[]>(
    inst ? "credentials?institution=" + inst.institution : null,
  );
  const reviews = useV1<Review[]>(
    staff.some(
      (s) => s.roles.includes("verifier") || s.roles.includes("inst_admin"),
    )
      ? "reliance-reviews"
      : null,
  );
  const can = (r: string) => !!inst?.roles.includes(r);
  const issuable = (catalog.data || []).filter(
    (c) => inst && c.issuer_kinds.includes(inst.kind),
  );
  const waiting = (list.data || []).filter(
    (r) => r.waiting && r.drafter !== me.data?.user.id,
  );
  const open = (reviews.data || []).filter((r) => !r.outcome);
  if (me.data && !staff.length)
    return (
      <div className="nl-page">
        <h1>{t("Credentials", "Kredencialet")}</h1>
        <p className="empty">
          {t(
            "Your account has no role at an institution in the national register. An institution administrator can assign one.",
            "Llogaria juaj nuk ka rol në asnjë institucion të regjistrit kombëtar. Administratori i institucionit mund t'ju caktojë një.",
          )}
        </p>
      </div>
    );
  const tabs: [string, string, typeof Inbox, number?][] = [
    ["list", t("Credentials", "Kredencialet"), BadgeCheck],
    ...(can("issuer") && issuable.length
      ? [
          ["issue", t("Issue", "Lësho"), FilePlus2] as [
            string,
            string,
            typeof Inbox,
          ],
        ]
      : []),
    ...(can("approver")
      ? [
          ["approve", t("Approvals", "Miratimet"), Stamp, waiting.length] as [
            string,
            string,
            typeof Inbox,
            number,
          ],
        ]
      : []),
    ...(can("verifier") || can("inst_admin")
      ? [
          [
            "receive",
            t("Check a shared credential", "Kontrollo një kredencial të ndarë"),
            ScanLine,
          ] as [string, string, typeof Inbox],
        ]
      : []),
    ...(reviews.data
      ? [
          [
            "reviews",
            t("Reviews after changes", "Shqyrtimet pas ndryshimeve"),
            GitPullRequestArrow,
            open.length,
          ] as [string, string, typeof Inbox, number],
        ]
      : []),
  ];
  return (
    <div className="nl-page">
      <div className="nl-pagehead">
        <div>
          <h1>{t("Credentials", "Kredencialet")}</h1>
          <p>
            {inst && (
              <>
                {inst.name} · {inst.roles.map((r) => roleName(t, r)).join(", ")}
              </>
            )}
          </p>
        </div>
        {staff.length > 1 && (
          <select
            aria-label={t("Institution", "Institucioni")}
            value={inst?.institution}
            onChange={(e) => choose(Number(e.target.value))}
          >
            {staff.map((s) => (
              <option key={s.institution} value={s.institution}>
                {s.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {inst && inst.status !== "active" && (
        <div className="nl-banner warn">
          {t("This institution is", "Ky institucion është")}{" "}
          {state(t, inst.status).toLocaleLowerCase()}.{" "}
          {t(
            "It cannot issue or change credentials until a designated authority decides.",
            "Nuk mund të lëshojë apo ndryshojë kredenciale derisa të vendosë një autoritet i caktuar.",
          )}
        </div>
      )}
      <div className="nl-tabs" role="tablist">
        {tabs.map(([k, name, I, n]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
          >
            <I /> {name}
            {!!n && <b>{n}</b>}
          </button>
        ))}
      </div>
      {tab === "list" && <Listing rows={list.data} catalog={catalog.data} />}
      {tab === "issue" && inst && (
        <IssueForm
          institution={inst.institution}
          types={issuable}
          done={() => {
            list.reload();
            setTab("list");
          }}
        />
      )}
      {tab === "approve" && (
        <Listing
          rows={waiting}
          catalog={catalog.data}
          empty={t(
            "Nothing is waiting for your approval.",
            "Asgjë nuk pret miratimin tuaj.",
          )}
        />
      )}
      {tab === "receive" && (
        <Receive
          staff={staff.filter(
            (s) =>
              s.roles.includes("verifier") || s.roles.includes("inst_admin"),
          )}
          catalog={catalog.data}
        />
      )}
      {tab === "reviews" && (
        <Reviews
          rows={reviews.data || []}
          reload={reviews.reload}
          label={(c) =>
            label(catalog.data?.find((x) => x.code === c)?.names) || c
          }
        />
      )}
    </div>
  );
}

function Listing({
  rows,
  catalog,
  empty,
}: {
  rows?: Row[];
  catalog?: CType[];
  empty?: string;
}) {
  const { t } = useApp();
  const label = useLabel();
  const [query, search] = useState("");
  const [only, filter] = useState("all");
  const shown = (rows || []).filter(
    (r) =>
      (only === "all" ||
        r.state === only ||
        (only === "pending_approval" && r.waiting)) &&
      [r.public_id, r.holder, r.holder_ref, r.credential_type]
        .join(" ")
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <>
      <div className="tools">
        <label className="search">
          <Search />
          <input
            type="search"
            aria-label={t("Search", "Kërko")}
            placeholder={t(
              "ID, holder or reference…",
              "ID, mbajtësi ose referenca…",
            )}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label={t("Status", "Statusi")}
          value={only}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="all">{t("All statuses", "Të gjitha statuset")}</option>
          {[
            "active",
            "pending_approval",
            "suspended",
            "revoked",
            "expired",
            "archived",
          ].map((s) => (
            <option key={s} value={s}>
              {state(t, s)}
            </option>
          ))}
        </select>
      </div>
      <div className="nl-table" role="table">
        <div className="nl-tr head" role="row">
          <span role="columnheader">{t("Credential", "Kredenciali")}</span>
          <span role="columnheader">{t("Holder", "Mbajtësi")}</span>
          <span role="columnheader">{t("Version", "Versioni")}</span>
          <span role="columnheader">{t("Status", "Statusi")}</span>
        </div>
        {shown.map((r) => (
          <Link
            key={r.id}
            className="nl-tr"
            role="row"
            to={paths.issued.replace(":id", String(r.id))}
          >
            <span role="cell">
              <b>
                {label(
                  catalog?.find((c) => c.code === r.credential_type)?.names,
                ) || r.credential_type}
              </b>
              <small>{r.public_id}</small>
            </span>
            <span role="cell">
              {r.holder}
              <small>{r.holder_ref}</small>
            </span>
            <span role="cell">{r.current ? "v" + r.current : "—"}</span>
            <span role="cell">
              <Chip s={r.state} />
              {!!r.waiting && r.state !== "pending_approval" && (
                <Chip s="pending_approval" />
              )}
            </span>
          </Link>
        ))}
      </div>
      {rows && !shown.length && (
        <p className="empty">
          {empty ||
            t("No credentials match.", "Asnjë kredencial nuk përputhet.")}
        </p>
      )}
    </>
  );
}

function IssueForm({
  institution,
  types,
  done,
}: {
  institution: number;
  types: CType[];
  done: () => void;
}) {
  const { t } = useApp();
  const label = useLabel();
  const { act, busy, error } = useAct();
  const [code, setCode] = useState(types[0]?.code);
  const type = types.find((x) => x.code === code);
  const [holder, setHolder] = useState("");
  const [data, setData] = useState<Record<string, unknown>>({});
  useEffect(() => setData({}), [code]);
  if (!type) return null;
  return (
    <form
      className="nl-card nl-form"
      onSubmit={(e) => {
        e.preventDefault();
        act(async () => {
          await api("v1/credentials", {
            institution,
            credential_type: type.code,
            holder_ref: holder.trim().toUpperCase(),
            data: Object.fromEntries(
              Object.entries(data).filter(
                ([, v]) => v !== "" && v !== undefined,
              ),
            ),
          });
          done();
        });
      }}
    >
      <label>
        {t("Credential type", "Lloji i kredencialit")}
        <select value={code} onChange={(e) => setCode(e.target.value)}>
          {types.map((x) => (
            <option key={x.code} value={x.code}>
              {label(x.names)} · v{x.version}
            </option>
          ))}
        </select>
      </label>
      <p className="nl-hint">
        {type.approval.issue
          ? t(
              "A second person with the approver role must approve before it is registered.",
              "Një person i dytë me rolin e miratuesit duhet ta miratojë para regjistrimit.",
            )
          : t(
              "It is registered on the Compellio Registry as soon as you submit.",
              "Regjistrohet në Regjistrin Compellio sapo ta dërgoni.",
            )}{" "}
        {type.validity_months
          ? t("Valid for", "I vlefshëm për") +
            " " +
            type.validity_months +
            " " +
            t("months.", "muaj.")
          : t("No expiry.", "Pa afat skadimi.")}
      </p>
      <label>
        {t("Holder reference", "Referenca e mbajtësit")}
        <input
          value={holder}
          onChange={(e) => setHolder(e.target.value)}
          placeholder="JL-0A1B2C3D"
          pattern="[Jj][Ll]-[0-9A-Fa-f]{8}"
          required
          spellCheck={false}
        />
        <small>
          {t(
            "The holder gives you this reference. Names are never written to the Registry.",
            "Mbajtësi jua jep këtë referencë. Emrat nuk shkruhen kurrë në Regjistër.",
          )}
        </small>
      </label>
      <div className="nl-formgrid">
        {type.fields.map((f) => (
          <FieldInput
            key={f.key}
            f={f}
            value={data[f.key]}
            set={(v) => setData({ ...data, [f.key]: v })}
          />
        ))}
      </div>
      {error && (
        <p className="nl-errortext" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy}>
        <FilePlus2 />{" "}
        {type.approval.issue
          ? t("Submit for approval", "Dërgo për miratim")
          : t("Issue and register", "Lësho dhe regjistro")}
      </button>
    </form>
  );
}

function Receive({
  staff,
  catalog,
}: {
  staff: (Role & { roles: string[] })[];
  catalog?: CType[];
}) {
  const { t } = useApp();
  const { act, busy, error, done } = useAct();
  const [link, setLink] = useState("");
  const [result, set] = useState<Verification>();
  const [token, setToken] = useState("");
  const [inst, choose] = useState(staff[0]?.institution);
  const [reference, setReference] = useState("");
  const [purpose, setPurpose] = useState("");
  function parse() {
    try {
      const url = new URL(link.trim());
      const pid = url.pathname.split("/").pop() || "";
      const share = new URLSearchParams(url.hash.slice(1)).get("share") || "";
      return { pid, share };
    } catch {
      return { pid: "", share: "" };
    }
  }
  return (
    <div className="nl-stack">
      <form
        className="nl-card nl-form"
        onSubmit={(e) => {
          e.preventDefault();
          const { pid, share } = parse();
          set(undefined);
          act(async () => {
            set(await api<Verification>("v1/verify", { id: pid, share }));
            setToken(share);
          });
        }}
      >
        <label>
          {t("Sharing link from the holder", "Lidhja e ndarjes nga mbajtësi")}
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            required
            placeholder="https://…/verify/credential/JLC-…#share=…"
          />
          <small>
            {t(
              "Only the holder can create this link. It expires and can be withdrawn.",
              "Vetëm mbajtësi mund ta krijojë këtë lidhje. Ajo skadon dhe mund të tërhiqet.",
            )}
          </small>
        </label>
        <button className="primary" disabled={busy}>
          <ScanLine /> {t("Verify", "Verifiko")}
        </button>
        {error && !result && (
          <p className="nl-errortext" role="alert">
            {error}
          </p>
        )}
      </form>
      {result && (
        <section className="nl-card">
          <Layers
            v={result}
            fields={
              catalog?.find((c) => c.code === result.credential.type)?.fields
            }
          />
          {result.checks.validity.state === "active" && (
            <form
              className="nl-form nl-rely"
              onSubmit={(e) => {
                e.preventDefault();
                act(
                  () =>
                    api("v1/reliances", {
                      institution: inst,
                      share_token: token,
                      reference,
                      purpose,
                    }),
                  t(
                    "Recorded. If the issuer changes this credential, you will get a review.",
                    "U regjistrua. Nëse lëshuesi e ndryshon këtë kredencial, do të merrni një shqyrtim.",
                  ),
                );
              }}
            >
              <h3>
                {t(
                  "Record that your decision relies on this version",
                  "Regjistroni se vendimi juaj mbështetet në këtë version",
                )}
              </h3>
              {staff.length > 1 && (
                <select
                  value={inst}
                  onChange={(e) => choose(Number(e.target.value))}
                  aria-label={t("Institution", "Institucioni")}
                >
                  {staff.map((s) => (
                    <option key={s.institution} value={s.institution}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
              <label>
                {t("Your case reference", "Referenca e rastit tuaj")}
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  required
                  minLength={2}
                  maxLength={160}
                />
              </label>
              <label>
                {t("Purpose", "Qëllimi")}
                <input
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  required
                  minLength={2}
                  maxLength={160}
                />
              </label>
              {error && <p className="nl-errortext">{error}</p>}
              {done && <p className="nl-donetext">{done}</p>}
              <button className="primary" disabled={busy || !!done}>
                {t("Record reliance", "Regjistro mbështetjen")}
              </button>
            </form>
          )}
        </section>
      )}
    </div>
  );
}

function Reviews({
  rows,
  reload,
  label,
}: {
  rows: Review[];
  reload: () => void;
  label: (c: string) => string;
}) {
  const { t } = useApp();
  const { act, busy, error } = useAct();
  const [outcome, setOutcome] = useState<Record<number, string>>({});
  const [reason, setReason] = useState<Record<number, string>>({});
  if (!rows.length)
    return (
      <p className="empty">
        {t(
          "No reviews. You will see one here if a credential you relied on changes.",
          "Nuk ka shqyrtime. Do të shihni një këtu nëse ndryshon një kredencial në të cilin u mbështetët.",
        )}
      </p>
    );
  return (
    <div className="nl-reviews">
      {error && <p className="nl-errortext">{error}</p>}
      {rows.map((r) => (
        <article key={r.id} className="nl-card nl-review">
          <div className="nl-cardhead">
            <div>
              <small>
                {r.public_id} · {r.reference}
              </small>
              <h3>
                {label(r.credential_type)} · {r.issuer}
              </h3>
              <p>
                {t("You relied on version", "U mbështetët në versionin")}{" "}
                {r.version} {t("for", "për")} {r.purpose}.{" "}
                {t(
                  "The issuer registered version",
                  "Lëshuesi regjistroi versionin",
                )}{" "}
                {r.trigger_version}: {state(t, r.change).toLocaleLowerCase()} ·{" "}
                {date(r.opened)}.
              </p>
            </div>
            <Chip
              s={
                r.outcome ||
                (r.acknowledged ? "reassessment_due" : "awaiting_ack")
              }
            />
          </div>
          <ol className="nl-steps">
            <li className={r.acknowledged ? "done" : "now"}>
              {t("Acknowledge receipt", "Konfirmo marrjen")}
            </li>
            <li className={r.outcome ? "done" : r.acknowledged ? "now" : ""}>
              {t(
                "Reassess under your own rules",
                "Rivlerëso sipas rregullave tuaja",
              )}
            </li>
          </ol>
          {r.outcome ? (
            <p className="nl-muted">{r.outcome_reason}</p>
          ) : !r.acknowledged ? (
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                act(() =>
                  api("v1/reliance-reviews/" + r.id, { action: "acknowledge" }),
                ).then(reload)
              }
            >
              {t("Acknowledge", "Konfirmo")}
            </button>
          ) : (
            <form
              className="nl-form"
              onSubmit={(e) => {
                e.preventDefault();
                act(() =>
                  api("v1/reliance-reviews/" + r.id, {
                    action: "resolve",
                    outcome: outcome[r.id],
                    reason: reason[r.id],
                  }),
                ).then(reload);
              }}
            >
              <fieldset className="nl-radios">
                <legend>
                  {t(
                    "Your decision after review",
                    "Vendimi juaj pas shqyrtimit",
                  )}
                </legend>
                {["maintained", "changed", "withdrawn"].map((o) => (
                  <label key={o}>
                    <input
                      type="radio"
                      name={"o" + r.id}
                      value={o}
                      required
                      checked={outcome[r.id] === o}
                      onChange={() => setOutcome({ ...outcome, [r.id]: o })}
                    />
                    {state(t, o)}
                  </label>
                ))}
              </fieldset>
              <label>
                {t("Reason", "Arsyeja")}
                <textarea
                  required
                  minLength={8}
                  maxLength={600}
                  value={reason[r.id] || ""}
                  onChange={(e) =>
                    setReason({ ...reason, [r.id]: e.target.value })
                  }
                />
              </label>
              <button className="primary" disabled={busy}>
                {t("Record decision", "Regjistro vendimin")}
              </button>
            </form>
          )}
        </article>
      ))}
    </div>
  );
}
