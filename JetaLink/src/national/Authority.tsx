import { useState } from "react";
import {
  Building2,
  Gavel,
  ShieldCheck,
  UserCog,
  Plus,
  Link2,
  KeyRound,
} from "lucide-react";
import { api, date, useApp } from "../model";
import {
  Chip,
  CType,
  Role,
  kind,
  roleName,
  state,
  useAct,
  useLabel,
  useV1,
} from "./kit";
import "./national.css";

type Inst = {
  id: number;
  code: string;
  name: string;
  kind: string;
  municipality: string;
  status: string;
  parent: number | null;
  grants: {
    credential_type: string;
    status: string;
    valid_until: string | null;
  }[];
};
type Me = { user: { id: number }; roles: Role[] };
type Audit = {
  level: string;
  checkpoints: number;
  intact: boolean;
  problems: string[];
};
type Chain = Record<
  string,
  { rows: number; intact: boolean; first_broken: number | null; head: string }
>;
type Member = { id: number; handle: string; enabled: number; roles: string[] };

const KINDS = [
  "university",
  "vet_provider",
  "school",
  "civil_registry",
  "hospital",
  "licensing_body",
  "ministry",
  "agency",
  "municipality",
  "employer",
  "department",
];

export default function Authority() {
  const { t } = useApp();
  const label = useLabel();
  const me = useV1<Me>("me");
  const list = useV1<Inst[]>("institutions");
  const catalog = useV1<CType[]>("catalog");
  const roles = me.data?.roles || [];
  const authorityKinds = roles
    .filter((r) => r.role === "authorization_reviewer" && r.status === "active")
    .map((r) => r.kind);
  const platform = roles.some((r) => r.role === "platform_admin");
  const admins = roles.filter((r) => r.role === "inst_admin");
  const auditor = roles.some((r) =>
    ["platform_admin", "platform_auditor", "auditor", "inst_admin"].includes(
      r.role,
    ),
  );
  const chain = useV1<Audit>(auditor ? "audit/verification" : null);
  const typeName = (c: string) =>
    label(catalog.data?.find((x) => x.code === c)?.names) || c;
  // Types this reviewer's authority may decide, and the institution kinds that may hold them.
  const decidable = (catalog.data || []).filter((c) =>
    c.authority_kinds.some((k) => authorityKinds.includes(k)),
  );
  const relevant = (list.data || []).filter(
    (i) =>
      platform ||
      decidable.some((c) => c.issuer_kinds.includes(i.kind)) ||
      admins.some((a) => a.institution === i.id || a.institution === i.parent),
  );
  return (
    <div className="nl-page">
      <div className="nl-pagehead">
        <div>
          <h1>
            {t("Institutions and authority", "Institucionet dhe autoriteti")}
          </h1>
          <p>
            {authorityKinds.length
              ? t(
                  "You review authorizations for:",
                  "Ju shqyrtoni autorizimet për:",
                ) +
                " " +
                authorityKinds.map((k) => kind(t, k)).join(", ")
              : platform
                ? t(
                    "Platform operator: you can register institutions and place a security hold. You cannot grant authority.",
                    "Operator i platformës: mund të regjistroni institucione dhe të vendosni pezullim sigurie. Nuk mund të jepni autoritet.",
                  )
                : t(
                    "You manage roles in your own institution.",
                    "Ju menaxhoni rolet në institucionin tuaj.",
                  )}
          </p>
        </div>
      </div>
      {chain.data && (
        <div
          className={
            "nl-banner " +
            (chain.data.intact
              ? chain.data.level === "independent"
                ? "good"
                : "warn"
              : "bad")
          }
          role="status"
        >
          <ShieldCheck />
          <span>
            {!chain.data.intact
              ? t(
                  "The audit trail does not match its records: ",
                  "Gjurma e auditimit nuk përputhet me regjistrimet: ",
                ) + chain.data.problems.join("; ")
              : chain.data.level === "independent"
                ? t(
                    "Audit trail independently verified against ",
                    "Gjurma e auditimit u verifikua në mënyrë të pavarur kundrejt ",
                  ) +
                  chain.data.checkpoints +
                  t(
                    " signed checkpoints.",
                    " pikave të kontrollit të nënshkruara.",
                  )
                : t(
                    "Local hash-chain check only: no signed checkpoint exists yet, so this is not independent verification.",
                    "Vetëm kontroll lokal i zinxhirit: nuk ka ende pikë kontrolli të nënshkruar, pra kjo nuk është verifikim i pavarur.",
                  )}
            {(platform || roles.some((r) => r.role === "platform_auditor")) && (
              <button
                className="outline"
                style={{ marginLeft: 12 }}
                onClick={() =>
                  api("v1/audit/checkpoints", {})
                    .then(chain.reload)
                    .catch(() => window.dispatchEvent(new Event("jl-stepup")))
                }
              >
                {t(
                  "Create signed checkpoint",
                  "Krijo pikë kontrolli të nënshkruar",
                )}
              </button>
            )}
          </span>
        </div>
      )}
      {admins.length > 0 && <DataRequests />}
      {platform && <Register reload={list.reload} parents={list.data || []} />}
      <div className="nl-instlist">
        {relevant.map((i) => (
          <InstitutionCard
            key={i.id}
            i={i}
            types={decidable.filter((c) => c.issuer_kinds.includes(i.kind))}
            canDecideStatus={
              platform || decidable.some((c) => c.issuer_kinds.includes(i.kind))
            }
            admin={admins.some(
              (a) => a.institution === i.id || a.institution === i.parent,
            )}
            typeName={typeName}
            reload={list.reload}
          />
        ))}
      </div>
    </div>
  );
}

function Register({
  reload,
  parents,
}: {
  reload: () => void;
  parents: Inst[];
}) {
  const { t } = useApp();
  const { act, busy, error, done } = useAct();
  const [open, setOpen] = useState(false);
  const [f, set] = useState({
    code: "",
    name: "",
    kind: "university",
    municipality: "",
    legal_id: "",
    contact: "",
    evidence: "",
    parent: "",
  });
  const bind = (k: keyof typeof f) => ({
    value: f[k],
    onChange: (e: { target: { value: string } }) =>
      set({ ...f, [k]: e.target.value }),
  });
  if (!open)
    return (
      <button className="outline nl-add" onClick={() => setOpen(true)}>
        <Plus /> {t("Register an institution", "Regjistro një institucion")}
      </button>
    );
  return (
    <form
      className="nl-card nl-form"
      onSubmit={(e) => {
        e.preventDefault();
        act(
          async () => {
            await api("v1/institutions", {
              ...f,
              code: f.code.toUpperCase(),
              parent: f.parent ? Number(f.parent) : null,
            });
            reload();
          },
          t(
            "Registered. It stays pending until its authority decides.",
            "U regjistrua. Mbetet në pritje derisa të vendosë autoriteti i tij.",
          ),
        );
      }}
    >
      <h2>
        <Building2 />{" "}
        {t("Register an institution", "Regjistro një institucion")}
      </h2>
      <p className="nl-hint">
        {t(
          "Registration records identity only. It gives no power to issue.",
          "Regjistrimi ruan vetëm identitetin. Nuk jep të drejtë lëshimi.",
        )}
      </p>
      <div className="nl-formgrid">
        <label>
          {t("Code", "Kodi")}
          <input required pattern="[A-Za-z0-9-]{3,24}" {...bind("code")} />
        </label>
        <label>
          {t("Official name", "Emri zyrtar")}
          <input required minLength={2} maxLength={160} {...bind("name")} />
        </label>
        <label>
          {t("Kind", "Lloji")}
          <select {...bind("kind")}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {kind(t, k)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Parent institution", "Institucioni prind")}
          <select {...bind("parent")}>
            <option value="">{t("None", "Asnjë")}</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Municipality", "Komuna")}
          <input
            required
            minLength={2}
            maxLength={160}
            {...bind("municipality")}
          />
        </label>
        <label>
          {t("Legal identifier", "Identifikuesi ligjor")}
          <input required minLength={2} maxLength={160} {...bind("legal_id")} />
        </label>
        <label>
          {t("Official contact", "Kontakti zyrtar")}
          <input required minLength={2} maxLength={160} {...bind("contact")} />
        </label>
        <label>
          {t("Registration evidence", "Dëshmia e regjistrimit")}
          <input maxLength={600} {...bind("evidence")} />
        </label>
      </div>
      {error && <p className="nl-errortext">{error}</p>}
      {done && <p className="nl-donetext">{done}</p>}
      <div className="actions">
        <button className="primary" disabled={busy}>
          {t("Register", "Regjistro")}
        </button>
        <button
          type="button"
          className="outline"
          onClick={() => setOpen(false)}
        >
          {t("Close", "Mbyll")}
        </button>
      </div>
    </form>
  );
}

function InstitutionCard({
  i,
  types,
  canDecideStatus,
  admin,
  typeName,
  reload,
}: {
  i: Inst;
  types: CType[];
  canDecideStatus: boolean;
  admin: boolean;
  typeName: (c: string) => string;
  reload: () => void;
}) {
  const { t } = useApp();
  const { act, busy, error } = useAct();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState("");
  const [decision, setDecision] = useState("grant");
  const [evidence, setEvidence] = useState("");
  const [reason, setReason] = useState("");
  const [until, setUntil] = useState("");
  const options = target
    ? (() => {
        const g = i.grants.find((x) => x.credential_type === target);
        return !g || g.status === "revoked"
          ? ["grant"]
          : g.status === "active"
            ? ["suspend", "revoke"]
            : ["reinstate", "revoke"];
      })()
    : (
        {
          pending_authorization: ["grant", "reject"],
          pending_registration: ["grant", "reject"],
          active: ["suspend", "revoke"],
          suspended: ["reinstate", "revoke", "archive"],
          revoked: [],
          archived: [],
        } as Record<string, string[]>
      )[i.status] || [];
  return (
    <article className="nl-card nl-inst open">
      <div className="nl-insthead static">
        <div>
          <small>{i.code}</small>
          <b>{i.name}</b>
          <span className="nl-muted">
            {kind(t, i.kind)} · {i.municipality}
          </span>
        </div>
        <Chip s={i.status} />
      </div>
      {!!i.grants.length && (
        <ul className="nl-grants">
          {i.grants.map((g) => (
            <li key={g.credential_type}>
              <Chip s={g.status} /> {typeName(g.credential_type)}
              {g.valid_until && <small> · {date(g.valid_until)}</small>}
            </li>
          ))}
        </ul>
      )}
      <div className="actions">
        {(canDecideStatus || types.length > 0) && (
          <button
            className="outline"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
          >
            <Gavel /> {t("Record a decision", "Regjistro një vendim")}
          </button>
        )}
      </div>
      {open && (
        <form
          className="nl-form"
          onSubmit={(e) => {
            e.preventDefault();
            act(async () => {
              await api("v1/institutions/" + i.id + "/decisions", {
                decision: options.includes(decision) ? decision : options[0],
                credential_type: target || null,
                evidence,
                reason,
                valid_until: target && until ? until : null,
              });
              setOpen(false);
              reload();
            });
          }}
        >
          <div className="nl-formgrid">
            <label>
              {t("Applies to", "Vlen për")}
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                {canDecideStatus && (
                  <option value="">
                    {t("The institution itself", "Vetë institucionin")}
                  </option>
                )}
                {types.map((c) => (
                  <option key={c.code} value={c.code}>
                    {typeName(c.code)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("Decision", "Vendimi")}
              <select
                value={options.includes(decision) ? decision : options[0]}
                onChange={(e) => setDecision(e.target.value)}
              >
                {options.map((o) => (
                  <option key={o} value={o}>
                    {state(t, o)}
                  </option>
                ))}
              </select>
            </label>
            {target && (
              <label>
                {t("Valid until", "E vlefshme deri më")}
                <input
                  type="date"
                  value={until}
                  onChange={(e) => setUntil(e.target.value)}
                />
              </label>
            )}
            <label>
              {t("Evidence reference", "Referenca e dëshmisë")}
              <input
                required
                minLength={8}
                maxLength={600}
                value={evidence}
                onChange={(e) => setEvidence(e.target.value)}
              />
            </label>
          </div>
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
          <button className="primary" disabled={busy || !options.length}>
            {t("Record decision", "Regjistro vendimin")}
          </button>
        </form>
      )}
      {admin && <Members iid={i.id} />}
      {admin && <SigningIdentities iid={i.id} />}
    </article>
  );
}

function Members({ iid }: { iid: number }) {
  const { t } = useApp();
  const members = useV1<Member[]>("institutions/" + iid + "/members");
  const { act, busy, error } = useAct();
  const [role, setRole] = useState<Record<number, string>>({});
  if (!members.data) return null;
  return (
    <div className="nl-members">
      <h3>
        <UserCog /> {t("Members and roles", "Anëtarët dhe rolet")}
      </h3>
      {error && <p className="nl-errortext">{error}</p>}
      <ul className="nl-plain">
        {members.data.map((m) => (
          <li key={m.id}>
            <b>{m.handle}</b>{" "}
            {m.roles.map((r) => roleName(t, r)).join(", ") || (
              <span className="nl-muted">{t("No role", "Pa rol")}</span>
            )}
            <span className="nl-inline">
              <select
                aria-label={t("Role", "Roli")}
                value={role[m.id] || "issuer"}
                onChange={(e) => setRole({ ...role, [m.id]: e.target.value })}
              >
                {[
                  "issuer",
                  "approver",
                  "verifier",
                  "auditor",
                  "inst_admin",
                ].map((r) => (
                  <option key={r} value={r}>
                    {roleName(t, r)}
                  </option>
                ))}
              </select>
              <button
                className="outline"
                disabled={busy}
                onClick={() =>
                  act(() =>
                    api("v1/institutions/" + iid + "/roles", {
                      uid: m.id,
                      role: role[m.id] || "issuer",
                    }),
                  ).then(members.reload)
                }
              >
                <Link2 /> {t("Assign", "Cakto")}
              </button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type Identity = {
  id: number;
  provider: string;
  public_key: string;
  qualified: number;
  status: string;
  created: string;
  revoked: string | null;
  revocation_reason: string | null;
};

function SigningIdentities({ iid }: { iid: number }) {
  const { t } = useApp();
  const list = useV1<Identity[]>("institutions/" + iid + "/signing-identities");
  const { act, busy, error } = useAct();
  const [why, setWhy] = useState<Record<number, string>>({});
  if (!list.data) return null;
  return (
    <div className="nl-members">
      <h3>
        <KeyRound /> {t("Signing identity", "Identiteti i nënshkrimit")}
      </h3>
      <p className="nl-hint">
        {t(
          "Each credential version is sealed with this institution's own key. The key is held by a signing provider, never in the database. A seal here is not a qualified electronic signature unless a trust-service provider certifies it.",
          "Çdo version kredenciali vuloset me çelësin e vetë institucionit. Çelësi mbahet nga një ofrues nënshkrimi, kurrë në bazën e të dhënave. Vula këtu nuk është nënshkrim elektronik i kualifikuar nëse nuk e çertifikon një ofrues shërbimesh besimi.",
        )}
      </p>
      {error && <p className="nl-errortext">{error}</p>}
      <ul className="nl-plain">
        {list.data.map((k) => (
          <li key={k.id}>
            <span>
              <Chip
                s={
                  k.status === "rotated"
                    ? "superseded"
                    : k.status === "active"
                      ? "active"
                      : "revoked"
                }
              />{" "}
              {k.provider} · <code>{k.public_key.slice(0, 12)}…</code>
              <small>
                {k.qualified
                  ? t(
                      "Certified as qualified by its provider",
                      "I çertifikuar si i kualifikuar nga ofruesi",
                    )
                  : t("Not qualified", "Jo i kualifikuar")}
              </small>
            </span>
            {k.status === "active" && (
              <span className="nl-inline">
                <input
                  aria-label={t("Reason", "Arsyeja")}
                  placeholder={t("Reason to revoke", "Arsyeja e revokimit")}
                  value={why[k.id] || ""}
                  onChange={(e) => setWhy({ ...why, [k.id]: e.target.value })}
                />
                <button
                  className="outline"
                  disabled={busy || (why[k.id] || "").length < 8}
                  onClick={() =>
                    act(() =>
                      api(
                        "v1/institutions/" +
                          iid +
                          "/signing-identities/" +
                          k.id +
                          "/revoke",
                        { reason: why[k.id] },
                      ),
                    ).then(list.reload)
                  }
                >
                  {t("Revoke", "Revoko")}
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
      <button
        className="outline"
        disabled={busy}
        onClick={() =>
          act(() =>
            api("v1/institutions/" + iid + "/signing-identities", {}),
          ).then(list.reload)
        }
      >
        {t("Create or rotate key", "Krijo ose rrotullo çelësin")}
      </button>
    </div>
  );
}

type Req = {
  id: number;
  kind: string;
  body: string;
  state: string;
  decision: string | null;
  created: string;
  holder_ref: string;
};

function DataRequests() {
  const { t } = useApp();
  const list = useV1<Req[]>("data-requests");
  const { act, busy, error } = useAct();
  const [why, setWhy] = useState<Record<number, string>>({});
  const open = (list.data || []).filter(
    (r) => !["fulfilled", "refused"].includes(r.state),
  );
  if (!open.length) return null;
  return (
    <section className="nl-card">
      <h2>
        {t("Data requests from holders", "Kërkesa për të dhëna nga mbajtësit")}
      </h2>
      {error && <p className="nl-errortext">{error}</p>}
      <ul className="nl-plain">
        {open.map((r) => (
          <li key={r.id}>
            <span>
              <b>{r.kind}</b> · {r.holder_ref} · {date(r.created)}
              <small>{r.body}</small>
            </span>
            <span className="nl-inline">
              <input
                aria-label={t("Decision and reason", "Vendimi dhe arsyeja")}
                placeholder={t("Decision and reason", "Vendimi dhe arsyeja")}
                value={why[r.id] || ""}
                onChange={(e) => setWhy({ ...why, [r.id]: e.target.value })}
              />
              {(["fulfilled", "refused"] as const).map((st) => (
                <button
                  key={st}
                  className="outline"
                  disabled={busy || (why[r.id] || "").length < 8}
                  onClick={() =>
                    act(() =>
                      api("v1/data-requests/" + r.id + "/decision", {
                        state: st,
                        decision: why[r.id],
                      }),
                    ).then(list.reload)
                  }
                >
                  {st === "fulfilled"
                    ? t("Fulfil", "Përmbush")
                    : t("Refuse", "Refuzo")}
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
