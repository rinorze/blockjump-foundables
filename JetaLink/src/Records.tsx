import { useState, useEffect } from "react";
import {
  ArrowRight,
  ChevronRight,
  FileCheck2,
  ShieldCheck,
  GitBranch,
  CheckCircle2,
  Download,
  Building2,
  TriangleAlert,
  ArrowLeft,
} from "lucide-react";
import {
  useApp,
  type Entry,
  fileDigest,
  type Review,
  type Case,
  type Proof,
  api,
  code,
  manager,
  staff,
  active,
  status,
  time,
  date,
  types,
  permissions,
  download,
} from "./model";
import { Result } from "./Public";

import { ShareReceipt } from "./Share";
export function Tag({ value }: { value: string }) {
  const { w } = useApp();
  return (
    <span
      className={
        "tag " +
        (["urgent", "disputed", "revoked", "expired", "mismatch"].includes(
          value,
        )
          ? "rose"
          : ["review", "high", "pending", "acknowledged"].includes(value)
            ? "amber"
            : ["resolved", "current", "matched"].includes(value)
              ? "green"
              : "")
      }
    >
      {w(value)}
    </span>
  );
}
export function Item({ e }: { e: Entry }) {
  const { w, data: d } = useApp();
  return (
    <a className="item" href={"#entry/" + e.id}>
      <FileCheck2 />
      <div>
        <b>
          {w(e.kind)} · v{e.version}
        </b>
        <small>
          #{e.id} · {e.issuer} · {date(e.record.time)}
        </small>
      </div>
      <Tag
        value={
          d.reviews.some((r) => r.decision === e.id && !r.outcome)
            ? "review"
            : status(e, d.entries)
        }
      />
      <ChevronRight />
    </a>
  );
}
function CompareFile({ digest }: { digest: string }) {
  const { w, t } = useApp();
  const [result, set] = useState("");
  const [pending, wait] = useState(false);
  return (
    <details>
      <summary>{t("Compare a file", "Krahaso një skedar")}</summary>
      <small>SHA-256</small>
      <code>{digest}</code>
      <label>
        {t(
          "Check locally · up to 10 MB",
          "Verifiko në pajisje · deri në 10 MB",
        )}
        <input
          type="file"
          disabled={pending}
          onChange={async (event) => {
            set("");
            const file = event.target.files?.[0];
            if (!file) return;
            wait(true);
            try {
              set((await fileDigest(file)) === digest ? "matched" : "failed");
            } catch {
              set("fileSize");
            } finally {
              wait(false);
            }
          }}
        />
      </label>
      <strong role="status">
        {pending ? t("Checking…", "Duke verifikuar…") : w(result)}
      </strong>
    </details>
  );
}
export function Timeline({ cid }: { cid: number }) {
  const { data: d, w } = useApp();
  return (
    <div className="timeline">
      {d.activity
        .filter((x) => x.cid === cid)
        .map((x) => (
          <article key={x.id}>
            <small>{time(x.stamp)}</small>
            <b>
              {w("did_" + x.action)} · {x.name}
            </b>
            <p>{x.body}</p>
            {x.sha256 && <CompareFile digest={x.sha256} />}
          </article>
        ))}
    </div>
  );
}
export function CaseGraph({ c }: { c: Case }) {
  const { data: d, w, t } = useApp(),
    rows = d.entries.filter((e) => e.cid === c.id);
  const [focus, choose] = useState(0);
  const node =
    rows.find((e) => e.id === focus) ||
    rows.find((e) => d.reviews.some((r) => r.source === e.id)) ||
    rows.find((e) => rows.some((x) => x.record.basis === e.id)) ||
    rows.find((e) => types.includes(e.kind)) ||
    rows[0];
  if (!node) return <p>{w("empty")}</p>;
  const parents = rows.filter((e) =>
    node.record.links.some((l) => l.id === e.id),
  );
  const children = rows.filter((e) =>
    e.record.links.some((l) => l.id === node.id),
  );
  function render(e: Entry) {
    return (
      <button
        key={e.id}
        className={"node " + (e === node ? "chosen" : "")}
        onClick={() => choose(e.id)}
      >
        <span>
          <b>
            {w(e.kind)} · v{e.version}
          </b>
          <small>
            #{e.id} · {e.issuer}
          </small>
        </span>
        <Tag
          value={
            d.reviews.some((r) => r.decision === e.id && !r.outcome)
              ? "review"
              : status(e, rows)
          }
        />
      </button>
    );
  }
  return (
    <>
      <div className="rowtitle">
        <h2>
          <GitBranch />
          {w("map")}
        </h2>
        <select
          aria-label={w("certificates")}
          value={node.id}
          onChange={(e) => choose(+e.target.value)}
        >
          {rows.map((e) => (
            <option value={e.id} key={e.id}>
              #{e.id} · {w(e.kind)} v{e.version}
            </option>
          ))}
        </select>
      </div>
      <div className="actions graphTools">
        {rows
          .filter((e) => d.reviews.some((r) => r.replacement === e.id))
          .map((e) => (
            <a className="outline" href={"#impact/" + e.id} key={e.id}>
              {w("impact")} · #{e.id} v{e.version}
              <ArrowRight />
            </a>
          ))}
        {rows.some((e) => e.tar === node.tar && e.id !== node.id) && (
          <a href={"#compare/" + node.id}>{w("compare")}</a>
        )}
      </div>
      <div className="graph">
        <div>
          <b>{t("Based on", "Mbështetet në")}</b>
          {parents.map(render)}
          {!parents.length && (
            <small>{t("Original source", "Burim origjinal")}</small>
          )}
        </div>
        <ArrowRight />
        <div>
          <b>{t("Selected version", "Versioni i zgjedhur")}</b>
          {render(node)}
          <a href={"#entry/" + node.id}>
            {w("verify")}
            <ChevronRight />
          </a>
        </div>
        <ArrowRight />
        <div>
          <b>{t("Used by", "Përdoret nga")}</b>
          {children.map(render)}
          {!children.length && <small>{t("No dependants", "Pa varësi")}</small>}
        </div>
      </div>
      <p className="sub">
        {t(
          "Select a connected record to follow its evidence. Only direct, version-specific links appear.",
          "Zgjidh një dokument të lidhur për të ndjekur dëshmitë. Shihen vetëm lidhjet direkte të versionit.",
        )}
      </p>
    </>
  );
}

function VerificationStatus({ e }: { e: Entry }) {
  const { data: d, t, w } = useApp();
  const result = d.checks.find(
    (v) => v.entry === e.id && v.role === "verifier" && v.org !== e.org,
  );
  return (
    <div className="checkline">
      <ShieldCheck />
      <span>
        {t("Independent check", "Verifikimi i pavarur")} ·{" "}
        {result
          ? w(result.ok ? "matched" : "failed")
          : t("Not checked", "Pa verifikuar")}
        {result && (
          <small>
            {result.name} · {time(result.stamp)}
          </small>
        )}
      </span>
    </div>
  );
}
export function Task({ r }: { r: Review }) {
  const { data: d, t, w, open } = useApp();
  const replacement = d.entries.find((x) => x.id === r.replacement)!;
  const own = r.org === d.user.org,
    confirmed = d.checks.find(
      (x) => x.actor === d.user.id && x.entry === r.replacement,
    )?.ok;
  const decision = d.entries.find((x) => x.id === r.decision)!;
  const key = r.outcome
    ? "resolved"
    : r.acknowledgement
      ? "acknowledged"
      : "pending";
  return (
    <article className="task">
      <div className="rowtitle">
        <h3>
          <Building2 />
          {decision.issuer}
        </h3>
        <Tag value={key} />
      </div>
      <div className="chain">
        <a href={"#case/" + r.cid}>{code(r.cid)}</a>
        <a href={"#entry/" + r.decision}>
          {w("decision")} #{r.decision}
        </a>
        <a href={"#entry/" + r.source}>
          {w(replacement.kind)} v{replacement.version - 1}
        </a>
        <ArrowRight />
        <a href={"#entry/" + r.replacement}>
          v{replacement.version} · {w("did_" + replacement.action)}
        </a>
      </div>
      <p>{decision.record.body}</p>
      <div className="checkline">
        <Building2 />
        <span>
          {r.delivered === null
            ? t("Review assigned", "Shqyrtimi u caktua")
            : r.delivered
              ? t(
                  "Office marked notice as read",
                  "Zyra shënoi njoftimin si të lexuar",
                )
              : t("Sent to office inbox", "Dërguar në kutinë e zyrës")}
        </span>
      </div>
      <VerificationStatus e={replacement} />
      <div className="actions">
        {r.acknowledgement && (
          <a href={"#entry/" + r.acknowledgement}>
            <CheckCircle2 />
            {w("receipt")} #{r.acknowledgement}
          </a>
        )}
        {r.outcome ? (
          <a href={"#entry/" + r.outcome}>
            {w(
              d.entries.find((x) => x.id === r.outcome)?.record.outcome ||
                "decision",
            )}{" "}
            #{r.outcome}
            <ChevronRight />
          </a>
        ) : own && confirmed ? (
          <button
            className="primary"
            onClick={() =>
              open(r.acknowledgement ? "reassess" : "ack", r.cid, r.id)
            }
          >
            {w(r.acknowledgement ? "reassess" : "ack")}
          </button>
        ) : location.hash === "#entry/" + r.replacement ? (
          <button
            className="outline"
            onClick={() => document.getElementById("verify-copy")?.focus()}
          >
            <ShieldCheck />
            {w("verifyFirst")}
          </button>
        ) : (
          <a className="outline" href={"#entry/" + r.replacement}>
            <ShieldCheck />
            {t("Verify replacement", "Verifiko versionin e ri")}
          </a>
        )}
      </div>
    </article>
  );
}

export function FilePage({ c }: { c: Case }) {
  const { data: d, t, w, open } = useApp(),
    u = d.user;
  const [tab, set] = useState("details");
  const rows = d.entries.filter((x) => x.cid === c.id),
    issues = d.issues.filter((x) => x.cid === c.id),
    tasks = d.reviews.filter((x) => x.cid === c.id);
  const unresolved = issues.filter((x) => !x.resolved);
  const owner = manager(u, c),
    locked = ["resolved", "archived"].includes(c.state),
    officers = staff.includes(u.role);
  const assigned = d.assignments.filter((x) => x.cid === c.id);
  const button = (a: string, primary = false) => (
    <button
      key={a}
      className={primary ? "primary" : "outline"}
      onClick={() => open(a, c.id)}
    >
      {w(a)}
    </button>
  );
  return (
    <>
      <a className="back" href="#cases">
        <ArrowLeft />
        {w("cases")} / {code(c.id)}
      </a>
      <div className="pageTitle">
        <div>
          <h1>{c.title}</h1>
          <p>
            {d.people.some((p) => p.id === c.person) ? (
              <a href={"#directory/" + c.person}>{c.name}</a>
            ) : (
              c.name
            )}{" "}
            · {c.ref} · {c.town}
            {d.owners
              .filter((o) => o.cid === c.id)
              .map((o) => (
                <span key={o.id}>
                  {" "}
                  · {t("Assigned to", "Caktuar për")}{" "}
                  <strong>{o.handle}</strong>{" "}
                  {!o.enabled && t("(disabled)", "(joaktiv)")}
                </span>
              ))}
          </p>
        </div>
        <div className="actions">
          <Tag value={c.state} />
          <Tag value={c.priority} />
        </div>
      </div>
      <div className="tabs">
        {["details", "map", "reviews", "history"].map((x) => (
          <button aria-pressed={tab === x} key={x} onClick={() => set(x)}>
            {w(x)}
            {x === "reviews"
              ? " " +
                (tasks.filter((r) => !r.outcome).length + unresolved.length)
              : ""}
          </button>
        ))}
      </div>
      {tab === "map" ? (
        <CaseGraph c={c} />
      ) : tab === "history" ? (
        <Timeline cid={c.id} />
      ) : tab === "reviews" ? (
        <>
          {issues.map((i) => (
            <div className="issue" key={i.id}>
              <h3>
                {w(i.kind)} <Tag value={i.resolved ? "resolved" : "pending"} />
              </h3>
              <p>{i.body}</p>
              {i.resolved ? (
                <a href={"#entry/" + i.resolved}>
                  {w("resolved")} #{i.resolved}
                </a>
              ) : (
                <button className="text" onClick={() => set("details")}>
                  {w("details")}
                  <ArrowRight />
                </button>
              )}
            </div>
          ))}
          {tasks.map((r) => (
            <Task key={r.id} r={r} />
          ))}
          {!issues.length && !tasks.length && <p>{w("empty")}</p>}
        </>
      ) : (
        <div className="caseGrid">
          <div>
            {unresolved.length > 0 && (
              <div className="notice amber">
                <h3>
                  <TriangleAlert />
                  {t("Human review required", "Duhet shqyrtim njerëzor")}
                </h3>
                <p>
                  {t(
                    "New reliance is blocked. No automated payment or eligibility changes.",
                    "Vendimet e reja janë bllokuar. Nuk ndryshojnë pagesat ose të drejtat automatikisht.",
                  )}
                </p>
              </div>
            )}
            {issues.map((i) => (
              <div className="issue" key={i.id}>
                <div className="rowtitle">
                  <h3>{w(i.kind)}</h3>
                  {i.target && (
                    <a href={"#entry/" + i.target}>
                      #{i.target}
                      <ArrowRight />
                    </a>
                  )}
                </div>
                <p>{i.body}</p>
                {i.resolved ? (
                  <a href={"#entry/" + i.resolved}>
                    {w("resolved")} · #{i.resolved}
                  </a>
                ) : (
                  u.role === "civil" && (
                    <button
                      className="outline"
                      onClick={() => open("dismiss", c.id, i.id)}
                    >
                      {w("dismiss")}
                    </button>
                  )
                )}
              </div>
            ))}
            {tasks
              .filter((r) => !r.outcome)
              .map((r) => (
                <Task key={r.id} r={r} />
              ))}
            <div className="rowtitle">
              <h2>{t("Evidence & decisions", "Dëshmitë dhe vendimet")}</h2>
              {!locked && permissions[u.role] && button("issue", true)}
            </div>
            {rows.map((e) => (
              <Item key={e.id} e={e} />
            ))}
            {!rows.length && (
              <p className="empty">
                {t(
                  "No certifications yet. Assign an issuing office to get started.",
                  "Ende pa certifikata. Cakto zyrën lëshuese për të filluar.",
                )}
              </p>
            )}
            {rows.length > 0 && (
              <button
                className="text"
                onClick={() => download({ events: rows }, code(c.id))}
              >
                <Download />
                {t("Export evidence package", "Eksporto paketën e dëshmive")}
              </button>
            )}
          </div>
          <aside className="sidepanel">
            <h3>{t("Case actions", "Veprimet")}</h3>
            <div className="actions">
              {(officers || u.role === "citizen") && (
                <>
                  {button("appeal")}
                  {c.state !== "archived" && button("evidence")}
                </>
              )}
              {!locked && (officers || owner) && button("note")}
              {owner &&
                (!locked ? (
                  <>
                    {button("priority")}
                    {button("officer")}
                    {rows.length > 0 &&
                      !unresolved.length &&
                      !tasks.some((r) => !r.outcome) &&
                      button("resolve")}
                  </>
                ) : (
                  <>
                    {button("reopen")}
                    {c.state === "resolved" && button("archive")}
                  </>
                ))}
            </div>
            {owner &&
              !locked &&
              (unresolved.length > 0 || tasks.some((r) => !r.outcome)) && (
                <p>
                  {t(
                    "Record a finding for each open issue and finish all reviews before resolving this case.",
                    "Regjistro konstatimet për çështjet e hapura dhe përfundo shqyrtimet para mbylljes.",
                  )}
                </p>
              )}
            {u.role === "verifier" && (
              <p>
                {t(
                  "Read-only access. Open any version to check its integrity.",
                  "Vetëm lexim. Hap versionin për të verifikuar integritetin.",
                )}
              </p>
            )}
            <hr />
            <h3>{t("Responsible offices", "Zyrat përgjegjëse")}</h3>
            <p>
              {c.organization} · {t("Lead", "Përgjegjëse")}
            </p>
            {assigned
              .filter((x) => x.org !== c.owner)
              .map((x) => (
                <p key={x.org}>
                  {d.orgs.find((o) => o.id === x.org)?.name ||
                    rows.find((e) => e.org === x.org)?.issuer ||
                    t("Assigned office", "Zyrë e caktuar")}
                </p>
              ))}
            {owner &&
              assigned.some((x) =>
                d.orgs.some((o) => o.id === x.org && o.role === "verifier"),
              ) &&
              button("unshare")}
            {owner && !locked && (
              <div className="actions">
                {["assign", "share"]
                  .filter((a) =>
                    d.orgs.some(
                      (o) =>
                        (a === "assign"
                          ? staff.includes(o.role)
                          : o.role === "verifier") &&
                        !assigned.some((x) => x.org === o.id),
                    ),
                  )
                  .map((a) => button(a))}
              </div>
            )}
            <hr />
            <small>{t("Last update", "Përditësimi i fundit")}</small>
            <p>{time(c.updated)}</p>
            <button className="text" onClick={() => set("history")}>
              {w("history")}
              <ArrowRight />
            </button>
          </aside>
        </div>
      )}
    </>
  );
}

export function RecordPage({ e }: { e: Entry }) {
  const { data: d, t, w, open, run, busy, refresh, live } = useApp();
  const [value, edit] = useState(JSON.stringify(e.record, null, 2)),
    [proof, show] = useState<Proof>();
  const u = d.user,
    c = d.cases.find((x) => x.id === e.cid)!,
    current = active(e, d.entries),
    valid = status(e, d.entries) === "current";
  const versions = d.entries.filter((x) => x.tar === e.tar);
  useEffect(() => {
    show(undefined);
  }, [versions.length]);
  const own = e.org === u.org && permissions[u.role]?.includes(e.kind),
    closed = ["archived", "resolved"].includes(c.state);
  const decisions = d.entries.filter(
    (x) => x.record.basis === e.id && active(x, d.entries),
  );
  const canDecide =
    !closed &&
    staff.includes(u.role) &&
    valid &&
    types.includes(e.kind) &&
    e.kind !== "notice" &&
    c.state !== "disputed" &&
    !d.reviews.some(
      (x) => x.org === u.org && x.replacement === e.id && !x.outcome,
    ) &&
    !decisions.some((x) => x.org === u.org);
  const checks = d.checks.filter((x) => x.entry === e.id);
  const ok = checks.find((x) => x.actor === u.id)?.ok;
  function update(v: string) {
    edit(v);
    show(undefined);
  }
  return (
    <>
      <a className="back" href={"#case/" + e.cid}>
        <ArrowLeft />
        {code(c.id)} / {c.title}
      </a>
      <div className="pageTitle">
        <div>
          <h1>
            {w(e.kind)} · v{e.version}
          </h1>
          <p>
            {e.issuer} · {c.name} · #{e.id}
          </p>
        </div>
        <div className="actions">
          {versions.length > 1 && (
            <a href={"#compare/" + e.id} className="outline">
              {w("compare")}
            </a>
          )}
          {d.reviews
            .filter((r) => r.replacement === e.id || r.source === e.id)
            .map((r) => r.replacement)
            .filter((x, i, arr) => arr.indexOf(x) === i)
            .map((x) => (
              <a className="outline" href={"#impact/" + x} key={x}>
                <GitBranch />
                {w("impact")} v{d.entries.find((v) => v.id === x)?.version}
              </a>
            ))}
          <Tag
            value={
              d.reviews.some((r) => r.decision === e.id && !r.outcome)
                ? "review"
                : status(e, d.entries)
            }
          />
        </div>
      </div>
      <div className="caseGrid">
        <div>
          <div className="certificate">
            <div className="rowtitle">
              <span className="seal">
                <FileCheck2 />
              </span>
              <strong>{code(e.id, "JL")}</strong>
            </div>
            <h2>{w(e.kind)}</h2>
            <p>{e.record.body}</p>
            {e.record.evidence && (
              <div className="issue">
                <b>
                  {t("Supporting evidence", "Dëshmia mbështetëse")} #
                  {e.record.evidence.id}
                </b>
                <small>{time(e.record.evidence.stamp)}</small>
                <p>{e.record.evidence.body}</p>
                {e.record.evidence.sha256 && (
                  <CompareFile digest={e.record.evidence.sha256} />
                )}
              </div>
            )}
            {e.record.outcome && <b>{w(e.record.outcome)}</b>}
            <dl>
              <dt>{t("Issuer", "Lëshuesi")}</dt>
              <dd>
                {e.issuer} · {w(e.record.role)}
              </dd>
              <dt>{t("Issued", "Lëshuar")}</dt>
              <dd>{time(e.record.time)}</dd>
              {e.record.reference && (
                <>
                  <dt>{t("Reference", "Referenca")}</dt>
                  <dd>
                    {e.record.reference}{" "}
                    {e.record.mismatch && <Tag value="mismatch" />}
                  </dd>
                </>
              )}
              {e.record.expires && (
                <>
                  <dt>{t("Expires", "Skadon")}</dt>
                  <dd>{date(e.record.expires)}</dd>
                </>
              )}
            </dl>
            <small>{live ? "TAR" : "SQLite"}</small>
            <code>{e.tar}</code>
            <small>SHA-256</small>
            <code>{e.checksum}</code>
          </div>
          <div className="actions">
            <button
              id="verify-copy"
              className="primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  show(undefined);
                  let record;
                  try {
                    record = JSON.parse(value);
                  } catch {
                    throw Error("invalid");
                  }
                  show(await api("verify", { entry: e.id, record }));
                  await refresh();
                })
              }
            >
              <ShieldCheck />
              {live
                ? t("Check on chain", "Verifiko në zinxhir")
                : t("Compare locally", "Krahaso lokalisht")}
            </button>
            <button
              className="outline"
              disabled={busy}
              onClick={() =>
                update(
                  JSON.stringify(
                    { ...e.record, body: e.record.body + "!" },
                    null,
                    2,
                  ),
                )
              }
            >
              {t("Alter a copy", "Ndrysho kopjen")}
            </button>
            <button
              className="text"
              disabled={busy}
              onClick={() => update(JSON.stringify(e.record, null, 2))}
            >
              {t("Restore", "Rikthe")}
            </button>
          </div>
          {proof && <Result proof={proof} />}
          {live && <ShareReceipt e={e} />}
          <details>
            <summary>
              {t("Inspect the submitted copy", "Shiko kopjen e dorëzuar")}
            </summary>
            <textarea
              aria-label="JSON"
              rows={10}
              disabled={busy}
              value={value}
              onChange={(x) => update(x.target.value)}
            />
          </details>
          <div className="actions">
            {live && (
              <button
                className="text"
                onClick={() =>
                  download(
                    {
                      tar: e.tar,
                      version: e.version,
                      commitment: e.commitment,
                    },
                    "receipt-" + e.id,
                  )
                }
              >
                <Download />
                {t("Public receipt", "Dëftesa publike")}
              </button>
            )}
            <button
              className="text"
              onClick={() => download(e, "evidence-" + e.id)}
            >
              <Download />
              {t("Private evidence", "Dëshmi private")}
            </button>
          </div>
        </div>
        <aside className="sidepanel">
          <h3>{t("Actions", "Veprimet")}</h3>
          {own &&
            d.reviews.some((x) => x.replacement === e.id && !x.outcome) && (
              <p>
                {t(
                  "Finish the pending office reviews before issuing another version.",
                  "Përfundo shqyrtimet e zyrave para lëshimit të versionit tjetër.",
                )}
              </p>
            )}
          {canDecide && !ok && <p>{w("verifyFirst")}</p>}
          <div className="actions">
            {canDecide && (
              <button
                className="primary"
                disabled={!ok || busy}
                onClick={() => open("decide", c.id, e.id)}
              >
                {w("decide")}
              </button>
            )}
            {current &&
              own &&
              c.state !== "archived" &&
              e.action !== "revoke" &&
              !d.reviews.some((x) => x.replacement === e.id && !x.outcome) &&
              ["correct", "renew", "revoke"].map((a) => (
                <button
                  className="outline"
                  key={a}
                  onClick={() => open(a, c.id, e.id)}
                >
                  {w(a)}
                </button>
              ))}
            {current && (u.role === "citizen" || staff.includes(u.role)) && (
              <button
                className="outline"
                onClick={() => open("request", c.id, e.id)}
              >
                {w("request")}
              </button>
            )}
            <a className="outline" href={"#case/" + c.id}>
              {w("details")}
              <ArrowRight />
            </a>
          </div>
          {d.reviews
            .filter(
              (x) => x.replacement === e.id && x.org === u.org && !x.outcome,
            )
            .map((r) => (
              <Task key={r.id} r={r} />
            ))}
          <hr />
          <h3>{t("Version history", "Historiku i versioneve")}</h3>
          {versions.map((v) => (
            <a
              className="version"
              key={v.id}
              href={"#entry/" + v.id}
              aria-current={v.id === e.id ? "page" : undefined}
            >
              v{v.version} · {w("did_" + v.action)}
              <ChevronRight />
            </a>
          ))}
          {e.record.links.length > 0 && (
            <>
              <hr />
              <h3>{t("Source records", "Burimet")}</h3>
              {e.record.links.map((l) => (
                <a className="version" key={l.id} href={"#entry/" + l.id}>
                  #{l.id} ·{" "}
                  {w(d.entries.find((x) => x.id === l.id)?.kind || "")} v
                  {l.version}
                  <ChevronRight />
                </a>
              ))}
            </>
          )}
          {types.includes(e.kind) && (
            <>
              <hr />
              <h3>
                {t("Dependent decisions", "Vendime të varura")} ·{" "}
                {decisions.length}
              </h3>
              {decisions.map((v) => (
                <a key={v.id} className="version" href={"#entry/" + v.id}>
                  {v.issuer}
                  <ChevronRight />
                </a>
              ))}
            </>
          )}
          <hr />
          <h3>{t("Verification history", "Historiku i verifikimit")}</h3>
          <VerificationStatus e={e} />
          {checks.slice(0, 6).map((x) => (
            <p key={x.id}>
              {w(x.ok ? "matched" : "failed")}
              <small>
                {x.name} · {time(x.stamp)}
              </small>
            </p>
          ))}
        </aside>
      </div>
    </>
  );
}
