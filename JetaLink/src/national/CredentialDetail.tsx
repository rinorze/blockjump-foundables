import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ExternalLink,
  FilePen,
  PauseCircle,
  PlayCircle,
  Ban,
  Stamp,
  ScrollText,
  Users,
  MessageSquareWarning,
} from "lucide-react";
import { api, date, time, useApp } from "../model";
import { paths } from "../navigation";
import {
  Chip,
  CType,
  Layers,
  Role,
  Value,
  Verification,
  kind,
  state,
  useAct,
  eventName,
  useLabel,
  useV1,
} from "./kit";
import { FieldInput } from "./Issuance";
import "./national.css";

type Version = {
  id: number;
  version: number;
  kind: string;
  data: Record<string, unknown>;
  commitment: string;
  tar: string;
  checksum: string;
  effective: string;
  expires: string | null;
  reason: string;
  stamp: string;
  drafted_by: string;
  approved_by: string | null;
};
type Detail = {
  id: number;
  public_id: string;
  status: string;
  state: string;
  current: number;
  revision: number;
  institution: number;
  type: { definition: CType; profile_tar: string | null };
  institution_info: { name: string; kind: string; status: string };
  holder_info: { name: string; ref: string; town: string };
  versions: Version[];
  draft: null | {
    kind: string;
    data: Record<string, unknown>;
    reason: string;
    drafted_by: number;
    stamp: string;
  };
  anchoring: {
    version: number;
    state: string;
    tar: string | null;
    attempts: number;
    last_error: string | null;
    updated: string;
    id?: number;
  }[];
  seals: {
    version: number;
    algorithm: string;
    public_key: string;
    status: string;
    qualified: number;
    provider: string;
  }[];
  events: {
    id: number;
    kind: string;
    body: string;
    stamp: string;
    handle: string | null;
    hash: string;
  }[];
  reliances: {
    id: number;
    version: number;
    purpose: string;
    stamp: string;
    institution: string;
    open: number;
  }[];
  requests: { id: number; kind: string; body: string; created: string }[];
};
type Me = { user: { id: number }; roles: Role[] };

export default function CredentialDetail() {
  const { t } = useApp();
  const label = useLabel();
  const { id = "" } = useParams();
  const me = useV1<Me>("me");
  const item = useV1<Detail>("credentials/" + id);
  const [check, setCheck] = useState<Verification>();
  const [mode, setMode] = useState<string>();
  const [reason, setReason] = useState("");
  const [data, setData] = useState<Record<string, unknown>>({});
  const [note, setNote] = useState("");
  const { act, busy, error } = useAct();
  async function recover(version: number, action: "retry" | "cancel") {
    const job = d?.anchoring.find((a) => a.version === version);
    if (!job?.id) return;
    const ok = await act(() =>
      api("v1/anchoring/jobs/" + job.id + "/recover", {
        action,
        reason: "Requested by the institution administrator",
      }),
    );
    if (ok) item.reload();
  }
  const d = item.data;
  const roles = (me.data?.roles || [])
    .filter((r) => r.institution === d?.institution)
    .map((r) => r.role);
  const current = d?.versions.find((v) => v.version === d.current);
  useEffect(() => {
    if (d?.current)
      api<Verification>("v1/verify", { id: d.public_id })
        .then(setCheck)
        .catch(() => setCheck(undefined));
  }, [d?.public_id, d?.current]);
  if (item.error)
    return (
      <p className="empty">
        {item.error === "forbidden"
          ? t(
              "You cannot open this credential.",
              "Nuk mund ta hapni këtë kredencial.",
            )
          : item.error}
      </p>
    );
  if (!d) return null;
  const def = d.type.definition;
  const field = (k: string) => def.fields.find((f) => f.key === k);
  async function submit(kind: string) {
    const ok = await act(() =>
      api("v1/credentials/" + d!.id + "/changes", {
        kind,
        revision: d!.revision,
        reason,
        ...(kind === "amend" ? { data } : {}),
      }),
    );
    if (ok) {
      setMode(undefined);
      setReason("");
      item.reload();
    }
  }
  const actions: [string, string, typeof Ban, string[]][] = [
    ["amend", t("Amend", "Ndrysho"), FilePen, ["active"]],
    ["suspend", t("Suspend", "Pezullo"), PauseCircle, ["active"]],
    ["reinstate", t("Reinstate", "Rikthe"), PlayCircle, ["suspended"]],
    ["revoke", t("Revoke", "Revoko"), Ban, ["active", "suspended"]],
  ];
  return (
    <div className="nl-page">
      <Link className="back" to={paths.issuance}>
        <ArrowLeft /> {t("Credentials", "Kredencialet")}
      </Link>
      <div className="nl-pagehead">
        <div>
          <small className="nl-muted">{d.public_id}</small>
          <h1>{label(def.names)}</h1>
          <p>
            {d.holder_info.name} · {d.holder_info.ref} ·{" "}
            {d.institution_info.name} ({kind(t, d.institution_info.kind)})
          </p>
        </div>
        <div className="nl-headactions">
          <Chip s={d.state} />
          {!!d.current && (
            <Link
              className="outline"
              to={paths.credential.replace(":pid", d.public_id)}
              target="_blank"
            >
              <ExternalLink /> {t("Public check", "Kontrolli publik")}
            </Link>
          )}
        </div>
      </div>
      {d.draft && (
        <section className="nl-card nl-draft">
          <h2>
            <Stamp /> {t("Waiting for approval", "Në pritje të miratimit")}:{" "}
            {state(t, d.draft.kind)}
          </h2>
          <p>
            {d.draft.reason} · {time(d.draft.stamp)}
          </p>
          <dl className="nl-fields">
            {def.fields.map((f) => {
              const before = current?.data[f.key];
              const after = d.draft!.data[f.key];
              const changed =
                d.draft!.kind === "amend" &&
                JSON.stringify(before) !== JSON.stringify(after);
              return (
                <div key={f.key} className={changed ? "changed" : ""}>
                  <dt>{label(f.label)}</dt>
                  <dd>
                    {changed && (
                      <s>
                        <Value f={f} v={before} />
                      </s>
                    )}{" "}
                    <Value f={f} v={after} />
                  </dd>
                </div>
              );
            })}
          </dl>
          {roles.includes("approver") &&
          d.draft.drafted_by !== me.data?.user.id ? (
            <div className="nl-form">
              <label>
                {t(
                  "Note (required to reject)",
                  "Shënim (i detyrueshëm për refuzim)",
                )}
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={600}
                />
              </label>
              <div className="actions">
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    act(() =>
                      api("v1/credentials/" + d.id + "/approval", {
                        revision: d.revision,
                        accept: true,
                        note,
                      }),
                    ).then((ok) => {
                      if (ok) item.reload();
                    })
                  }
                >
                  <Stamp /> {t("Approve and register", "Mirato dhe regjistro")}
                </button>
                <button
                  className="outline"
                  disabled={busy || note.trim().length < 8}
                  onClick={() =>
                    act(() =>
                      api("v1/credentials/" + d.id + "/approval", {
                        revision: d.revision,
                        accept: false,
                        note,
                      }),
                    ).then((ok) => {
                      if (ok) item.reload();
                    })
                  }
                >
                  {t("Reject", "Refuzo")}
                </button>
              </div>
            </div>
          ) : (
            <p className="nl-hint">
              {t(
                "A different person with the approver role must decide. The drafter cannot approve.",
                "Duhet të vendosë një person tjetër me rolin e miratuesit. Hartuesi nuk mund ta miratojë.",
              )}
            </p>
          )}
        </section>
      )}
      {roles.includes("issuer") && !d.draft && !!d.current && (
        <div className="nl-actionbar">
          {actions
            .filter(([, , , from]) => from.includes(d.status))
            .map(([k, name, I]) => (
              <button
                key={k}
                className={mode === k ? "primary" : "outline"}
                onClick={() => {
                  setMode(mode === k ? undefined : k);
                  setData(current?.data || {});
                }}
              >
                <I /> {name}
              </button>
            ))}
        </div>
      )}
      {mode && (
        <form
          className="nl-card nl-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit(mode);
          }}
        >
          <h2>{actions.find((a) => a[0] === mode)?.[1]}</h2>
          {mode === "amend" && (
            <div className="nl-formgrid">
              {def.fields.map((f) => (
                <FieldInput
                  key={f.key}
                  f={f}
                  value={data[f.key]}
                  set={(v) => setData({ ...data, [f.key]: v })}
                />
              ))}
            </div>
          )}
          <p className="nl-hint">
            {mode === "revoke"
              ? t(
                  "Revocation is final. Earlier versions stay readable for audit.",
                  "Revokimi është përfundimtar. Versionet e mëparshme mbeten të lexueshme për auditim.",
                )
              : t(
                  "This creates a new version. The previous version is kept unchanged.",
                  "Kjo krijon një version të ri. Versioni i mëparshëm ruhet i pandryshuar.",
                )}{" "}
            {def.approval[mode] &&
              t(
                "A second person must approve it.",
                "Një person i dytë duhet ta miratojë.",
              )}{" "}
            {mode !== "reinstate" &&
              !!d.reliances.length &&
              t(
                "Institutions that relied on an earlier version will receive a review.",
                "Institucionet që u mbështetën në një version të mëparshëm do të marrin një shqyrtim.",
              )}
          </p>
          <label>
            {t("Reason", "Arsyeja")}
            <textarea
              required
              minLength={8}
              maxLength={600}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          {error && <p className="nl-errortext">{error}</p>}
          <button className="primary" disabled={busy}>
            {t("Submit", "Dërgo")}
          </button>
        </form>
      )}
      {!mode && error && <p className="nl-errortext">{error}</p>}
      <div className="nl-grid">
        <div>
          {check && (
            <section className="nl-card">
              <h2>{t("Verification", "Verifikimi")}</h2>
              <Layers v={check} fields={def.fields} />
            </section>
          )}
          {d.anchoring.some(
            (a) => a.state !== "verified" && a.state !== "simulated",
          ) && (
            <section className="nl-card">
              <h2>{t("Registry registration", "Regjistrimi në Regjistër")}</h2>
              <p className="nl-hint">
                {t(
                  "A change is shown as registered only after the Registry and the smart contract confirm it.",
                  "Një ndryshim shfaqet i regjistruar vetëm pasi Regjistri dhe kontrata inteligjente ta konfirmojnë.",
                )}
              </p>
              <ul className="nl-plain">
                {d.anchoring
                  .filter(
                    (a) => a.state !== "verified" && a.state !== "simulated",
                  )
                  .map((a) => (
                    <li key={a.version}>
                      <span>
                        <b>v{a.version}</b> <Chip s={a.state} />
                        {a.last_error && <small>{a.last_error}</small>}
                      </span>
                      {roles.includes("inst_admin") &&
                        [
                          "failed",
                          "recovery_required",
                          "verification_pending",
                        ].includes(a.state) && (
                          <button
                            className="outline"
                            disabled={busy}
                            onClick={() => recover(a.version, "retry")}
                          >
                            {t("Retry safely", "Provo përsëri sigurt")}
                          </button>
                        )}
                    </li>
                  ))}
              </ul>
            </section>
          )}
          <section className="nl-card">
            <h2>{t("Versions", "Versionet")}</h2>
            <div className="nl-versions">
              {d.versions
                .slice()
                .reverse()
                .map((v) => {
                  const prev = d.versions.find(
                    (x) => x.version === v.version - 1,
                  );
                  return (
                    <article key={v.id}>
                      <header>
                        <b>v{v.version}</b> <Chip s={v.kind} />{" "}
                        <small>{time(v.stamp)}</small>
                      </header>
                      <p>
                        {v.reason} · {t("drafted by", "hartuar nga")}{" "}
                        {v.drafted_by}
                        {v.approved_by && (
                          <>
                            , {t("approved by", "miratuar nga")} {v.approved_by}
                          </>
                        )}
                      </p>
                      <dl className="nl-fields compact">
                        {Object.entries(v.data).map(([k, val]) => (
                          <div
                            key={k}
                            className={
                              prev &&
                              JSON.stringify(prev.data[k]) !==
                                JSON.stringify(val)
                                ? "changed"
                                : ""
                            }
                          >
                            <dt>{label(field(k)?.label)}</dt>
                            <dd>
                              <Value f={field(k)} v={val} />
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <code
                        title={t("Registry record (TAR)", "Regjistri (TAR)")}
                      >
                        {v.tar}
                      </code>
                      <code title={t("Commitment", "Angazhimi kriptografik")}>
                        {v.commitment.slice(0, 22)}…
                      </code>
                    </article>
                  );
                })}
            </div>
          </section>
        </div>
        <aside>
          <section className="nl-card nl-side">
            <h3>
              <Users />{" "}
              {t(
                "Institutions that relied on it",
                "Institucionet që u mbështetën",
              )}
            </h3>
            {d.reliances.length ? (
              <ul className="nl-plain">
                {d.reliances.map((r) => (
                  <li key={r.id}>
                    <b>{r.institution}</b> · v{r.version} · {r.purpose}
                    {!!r.open && <Chip s="pending_approval" />}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="nl-muted">
                {t("None recorded.", "Asnjë e regjistruar.")}
              </p>
            )}
          </section>
          {!!d.requests.length && (
            <section className="nl-card nl-side">
              <h3>
                <MessageSquareWarning />{" "}
                {t("Requests from the holder", "Kërkesat nga mbajtësi")}
              </h3>
              <ul className="nl-plain">
                {d.requests.map((r) => (
                  <li key={r.id}>
                    <b>
                      {r.kind === "correction"
                        ? t("Correction", "Korrigjim")
                        : t("Suspicious use", "Përdorim i dyshimtë")}
                    </b>{" "}
                    · {date(r.created)}
                    <p>{r.body}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="nl-card nl-side">
            <h3>
              <ScrollText /> {t("Audit trail", "Gjurma e auditimit")}
            </h3>
            <ol className="nl-timeline">
              {d.events.map((e) => (
                <li key={e.id}>
                  <b>{eventName(t, e.kind)}</b> {e.handle && <>· {e.handle}</>}
                  <small>
                    {time(e.stamp)} · <code>{e.hash.slice(0, 10)}</code>
                  </small>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}
