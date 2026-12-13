import { useGo } from "./navigation";
import { useState, useRef, useEffect } from "react";
import { X, ArrowRight } from "lucide-react";
import {
  useApp,
  staff,
  permissions,
  fileDigest,
  api,
  code,
  active,
  types,
  status,
} from "./model";
export type Modal = { a: string; cid?: number; id?: number };
export function Forms({
  modal: { a, cid, id },
  close,
}: {
  modal: Modal;
  close: () => void;
}) {
  const go = useGo();
  const { error, data: d, t, w, busy, run, refresh } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const [org, choose] = useState(0);
  const c = d.cases.find((x) => x.id === cid),
    entry = d.entries.find((e) => e.id === id),
    user = d.user;
  const [kind, setKind] = useState(permissions[user.role]?.[0]);
  const assigned = d.assignments.filter((l) => l.cid === cid);
  const offices = d.orgs.filter((o) => staff.includes(o.role));
  const cases = d.cases.filter(
    (x) =>
      x.state === "open" &&
      d.assignments.some((l) => l.cid === x.id && l.org === user.org),
  );
  const [caseId, select] = useState(cid || cases[0]?.id);
  const current = d.cases.find((x) => x.id === caseId);
  const isVersion = ["renew", "correct", "revoke"].includes(a);
  const accounts = d.people.filter(
    (p) => !d.users.some((x) => x.person === p.id),
  );
  function options(list: { id: number; name: string }[]) {
    return list.map((x) => (
      <option key={x.id} value={x.id}>
        {x.name}
      </option>
    ));
  }
  const blank = <option value="">{t("Select…", "Zgjidh…")}</option>;
  function input(name: string, label: string, type = "text") {
    return (
      <label>
        {label}
        <input
          name={name}
          type={type}
          required
          minLength={type === "password" ? 12 : name === "handle" ? 3 : 2}
          maxLength={name === "handle" ? 40 : 82}
          autoComplete={type === "password" ? "new-password" : "off"}
        />
      </label>
    );
  }
  const priorities = (
    <label>
      {w("priority")}
      <select name="priority" defaultValue={c?.priority}>
        {["routine", "high", "urgent"].map((p) => (
          <option value={p} key={p}>
            {w(p)}
          </option>
        ))}
      </select>
    </label>
  );
  const task = d.reviews.find((r) => r.id === id);
  const replacement = d.entries.find((x) => x.id === task?.replacement);
  const requests = d.issues.filter(
    (i) => i.kind === "request" && !i.resolved && i.target === entry?.id,
  );
  const submissions = d.activity.filter(
    (x) => x.cid === caseId && x.action === "evidence",
  );
  const states =
    a === "reassess"
      ? c?.state === "disputed" ||
        (replacement &&
          ["revoked", "expired", "mismatch"].includes(
            status(replacement, d.entries),
          ))
        ? ["refer", "withdraw", "defer"]
        : ["amend", "retain", "withdraw", "refer", "defer"]
      : ["retain", "refer", "defer"];
  async function submit(f: FormData) {
    const body: Record<string, unknown> = {};
    const file = f.get("document");
    f.delete("document");
    if (file instanceof File && file.name) body.sha256 = await fileDigest(file);
    for (const [k, v] of f)
      if (v !== "")
        body[k] = [
          "org",
          "person",
          "owner",
          "target",
          "related",
          "evidence",
          "issue",
        ].includes(k)
          ? Number(v)
          : k === "confirm"
            ? true
            : v;
    const routes: Record<string, string> = {
      org: "orgs",
      user: "users",
      person: "people",
      create: "cases",
    };
    let path = routes[a];
    if (a === "create") {
      body.assigned = f.getAll("assigned").map(Number);
    }
    if (!path) {
      if (!current) throw Error("invalid");
      path = "cases/" + current.id;
      body.action = a;
      body.revision = current.revision;
      if (id)
        body[
          a === "ack" || a === "reassess"
            ? "review"
            : a === "dismiss"
              ? "issue"
              : "target"
        ] = id;
    }
    const response = await api(path, body);
    await refresh();
    close();
    if (a === "create") go("case/" + response.id);
    else if (
      a === "issue" ||
      isVersion ||
      ["ack", "decide", "reassess", "dismiss"].includes(a)
    )
      go("case/" + caseId);
    else if (a === "person") go("people");
  }
  return (
    <dialog
      ref={ref}
      aria-labelledby="operation"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="dialogTop">
        <h2 id="operation">{w(a)}</h2>
        <button
          className="icon"
          disabled={busy}
          onClick={close}
          aria-label={w("cancel")}
        >
          <X />
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          run(() => submit(f), t("Saved", "U ruajt"));
        }}
      >
        <div className="fields">
          {c && (
            <p className="context">
              {code(c.id)} · {c.name} · {c.ref}
            </p>
          )}
          {a === "person" && (
            <>
              {input("name", t("Fictional full name", "Emri imagjinar"))}
              {input("town", t("Municipality", "Komuna"))}
            </>
          )}
          {a === "org" && (
            <>
              {input("name", t("Office name", "Emri i zyrës"))}
              <label>
                {t("Office role", "Roli i zyrës")}
                <select name="role">
                  {[...staff, "citizen", "verifier", "admin"].map((o) => (
                    <option key={o} value={o}>
                      {w(o)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {a === "user" && (
            <>
              {input(
                "handle",
                t(
                  "Username · letters, numbers, . _ -",
                  "Emri · shkronja, numra, . _ -",
                ),
              )}
              {input(
                "password",
                t(
                  "Password · 12 or more characters",
                  "Fjalëkalimi · të paktën 12 shenja",
                ),
                "password",
              )}
              <label>
                {t("Organization", "Organizata")}
                <select
                  name="org"
                  required
                  onChange={(e) => choose(+e.target.value)}
                >
                  {blank}
                  {options(d.orgs)}
                </select>
              </label>
              {d.orgs.find((o) => o.id === org)?.role === "citizen" && (
                <label>
                  {w("citizen")}
                  <select name="person" required>
                    {blank}
                    {options(
                      accounts.map((x) => ({
                        ...x,
                        name: x.name + " · " + x.ref,
                      })),
                    )}
                  </select>
                </label>
              )}
            </>
          )}
          {a === "create" && (
            <>
              <label>
                {w("citizen")}
                <select required name="person" defaultValue={id || ""}>
                  {blank}
                  {options(
                    d.people.map((x) => ({
                      ...x,
                      name: x.name + " · " + x.ref,
                    })),
                  )}
                </select>
              </label>
              {input("title", t("Case title", "Titulli i rastit"))}
              {priorities}
              <label>
                {t("Lead office", "Zyra përgjegjëse")}
                <select required name="owner">
                  {options(
                    offices.filter((o) =>
                      user.role === "admin"
                        ? ["civil", "pension"].includes(o.role)
                        : o.id === user.org,
                    ),
                  )}
                </select>
              </label>
              <fieldset>
                <legend>
                  {t("Share case access with", "Jep qasje në rast për")}
                </legend>
                {offices
                  .filter((o) => o.id !== user.org)
                  .map((o) => (
                    <label className="check" key={o.id}>
                      <input type="checkbox" name="assigned" value={o.id} />
                      {o.name}
                    </label>
                  ))}
              </fieldset>
            </>
          )}
          {a === "officer" && (
            <label>
              {w("officer")}
              <select name="target" required>
                <option value="">—</option>
                {d.agents
                  .filter((u) => u.org === c?.owner)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.handle}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {a === "priority" && priorities}
          {["assign", "share", "unshare"].includes(a) && (
            <label>
              {a === "unshare"
                ? w("unshare")
                : t(
                    "Office receiving case access",
                    "Zyra që merr qasje në rast",
                  )}
              <select required name="org">
                {blank}
                {options(
                  (a !== "assign"
                    ? d.orgs.filter((x) => x.role === "verifier")
                    : offices
                  ).filter(
                    (o) =>
                      assigned.some((r) => r.org === o.id) ===
                      (a === "unshare"),
                  ),
                )}
              </select>
            </label>
          )}
          {a === "issue" && (
            <>
              {!cid && (
                <label>
                  {w("cases")}
                  <select
                    required
                    value={caseId}
                    onChange={(e) => select(+e.target.value)}
                  >
                    {options(
                      cases.map((x) => ({
                        ...x,
                        name: code(x.id) + " · " + x.name + " · " + x.ref,
                      })),
                    )}
                  </select>
                </label>
              )}
              <label>
                {t("Certificate type", "Lloji i certifikatës")}
                <select name="kind" onChange={(e) => setKind(e.target.value)}>
                  {permissions[user.role]?.map((k) => (
                    <option key={k} value={k}>
                      {w(k)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t(
                  "Related certificate (optional)",
                  "Certifikatë e lidhur (opsionale)",
                )}
                <select key={caseId} name="related">
                  {blank}
                  {d.entries
                    .filter(
                      (e) =>
                        e.cid === caseId &&
                        types.includes(e.kind) &&
                        e.kind !== "notice" &&
                        status(e, d.entries) === "current",
                    )
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {w(e.kind)} · #{e.id} · v{e.version}
                      </option>
                    ))}
                </select>
              </label>
            </>
          )}
          {(isVersion || a === "decide" || a === "request") && entry && (
            <strong>
              {w(entry.kind)} · #{entry.id} · v{entry.version}
            </strong>
          )}
          {a === "correct" && requests.length > 0 && (
            <label>
              {t(
                "Correction request addressed (optional)",
                "Kërkesa që zgjidhet (opsionale)",
              )}
              <select name="issue">
                {blank}
                {requests.map((i) => (
                  <option key={i.id} value={i.id}>
                    #{i.id} · {i.body.slice(0, 70)}
                  </option>
                ))}
              </select>
              <small>
                {t(
                  "Other requests and appeals stay open.",
                  "Kërkesat dhe ankesat e tjera mbeten të hapura.",
                )}
              </small>
            </label>
          )}
          {(a === "issue" || isVersion) && a !== "revoke" && (
            <>
              {(a === "issue" ? kind : entry?.kind) === "notice" && (
                <label>
                  {t(
                    "Reference on hospital notice",
                    "Referenca në njoftimin mjekësor",
                  )}
                  <input
                    required
                    name="ref"
                    minLength={3}
                    maxLength={40}
                    defaultValue={entry?.record.reference}
                  />
                  <small>
                    {t(
                      "A different reference opens an identity discrepancy. A match still requires review.",
                      "Referenca tjetër hap mospërputhje identiteti. Përputhja kërkon shqyrtim.",
                    )}
                  </small>
                </label>
              )}
              <label>
                {t("Expiry date", "Data e skadimit")}
                <input
                  name="expires"
                  type="date"
                  defaultValue={
                    a === "correct" ? entry?.record.expires : undefined
                  }
                  required={
                    a === "renew" ||
                    ["life", "foreign"].includes(
                      a === "issue" ? kind : entry?.kind || "",
                    )
                  }
                />
              </label>
            </>
          )}
          {["decide", "reassess"].includes(a) && (
            <label>
              {t("Office decision", "Vendimi i zyrës")}
              <select name="outcome" required>
                {blank}
                {states.map((k) => (
                  <option key={k} value={k}>
                    {w(k)}
                  </option>
                ))}
              </select>
              <small>
                {t(
                  "Administrative review only. No payment or entitlement changes.",
                  "Vetëm shqyrtim administrativ. Pagesat dhe të drejtat nuk ndryshojnë.",
                )}
              </small>
            </label>
          )}
          {a === "evidence" && (
            <label>
              {t(
                "File to fingerprint (optional)",
                "Skedar për gjurmë digjitale (opsionale)",
              )}
              <input name="document" type="file" />
              <small>
                {t(
                  "Up to 10 MB. The file stays on this device. Only its SHA-256 digest is saved alongside your statement.",
                  "Deri në 10 MB. Skedari mbetet në pajisje. Vetëm gjurma SHA-256 ruhet bashkë me deklaratën.",
                )}
              </small>
            </label>
          )}
          {submissions.length > 0 &&
            (isVersion ||
              ["issue", "dismiss", "decide", "reassess"].includes(a)) && (
              <label>
                {t(
                  "Cite submitted evidence (optional)",
                  "Cito dëshminë e dorëzuar (opsionale)",
                )}
                <select name="evidence" key={caseId}>
                  {blank}
                  {submissions.map((s) => (
                    <option key={s.id} value={s.id}>
                      #{s.id} · {s.body.slice(0, 65)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          {!["person", "user", "org", "create"].includes(a) && (
            <label>
              {a === "issue"
                ? t(
                    "Certified statement and evidence",
                    "Deklarata dhe dëshmitë",
                  )
                : a === "note"
                  ? t("Visible only to your office", "Vetëm për zyrën tënde")
                  : t(
                      "Reason or evidence for the case file",
                      "Arsye ose dëshmi për dosjen",
                    )}
              <textarea
                required
                name="body"
                minLength={3}
                maxLength={1500}
                rows={3}
              />
            </label>
          )}
          {isVersion && entry && (
            <div className="notice">
              <b>
                {t("Decisions to reassess", "Vendime për rishqyrtim")} ·{" "}
                {
                  d.entries.filter(
                    (e) => e.record.basis === entry.id && active(e, d.entries),
                  ).length
                }
              </b>
              {d.entries
                .filter(
                  (e) => e.record.basis === entry.id && active(e, d.entries),
                )
                .map((e) => (
                  <p key={e.id}>
                    {e.issuer} · #{e.id}
                  </p>
                ))}
              <small>
                {t(
                  "Only decisions citing this version will enter review.",
                  "Vetëm vendimet që citojnë këtë version do të rishqyrtohen.",
                )}
              </small>
            </div>
          )}
          {(isVersion || a === "dismiss") && (
            <label className="check">
              <input name="confirm" type="checkbox" required />
              {t(
                "I reviewed the sources and confirm this finding.",
                "Shqyrtova burimet dhe konfirmoj konstatimin.",
              )}
            </label>
          )}
          <small>
            {t(
              "Use fictional information only.",
              "Përdor vetëm të dhëna imagjinare.",
            )}
          </small>
        </div>
        {error && (
          <div className="notice amber" role="alert">
            {error}
          </div>
        )}
        <div className="dialogBottom">
          <button
            disabled={busy}
            type="button"
            className="outline"
            onClick={close}
          >
            {w("cancel")}
          </button>
          <button className="primary" disabled={busy}>
            {busy ? t("Saving…", "Duke ruajtur…") : w("save")}
            <ArrowRight />
          </button>
        </div>
      </form>
    </dialog>
  );
}
