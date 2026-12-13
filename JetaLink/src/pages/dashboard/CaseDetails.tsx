import { useState } from "react";
import { ArrowLeft, ArrowRight, Download, TriangleAlert } from "lucide-react";
import {
  code,
  download,
  manager,
  permissions,
  staff,
  time,
  type Case,
  useApp,
} from "../../model";
import { CaseGraph, Item, Tag, Task, Timeline } from "../../Records";
import { pathFor, paths } from "../../navigation";
import { Link, useParams } from "react-router-dom";
export default function CaseDetails() {
  const id = Number(useParams().id);
  const { data, w } = useApp();
  const record = data.cases.find((x) => x.id === id);
  return record ? <FilePage c={record} /> : <p>{w("missing")}</p>;
}
function FilePage({ c }: { c: Case }) {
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
      <Link className="back" to={paths.cases}>
        <ArrowLeft />
        {w("cases")} / {code(c.id)}
      </Link>
      <div className="pageTitle">
        <div>
          <h1>{c.title}</h1>
          <p>
            {d.people.some((p) => p.id === c.person) ? (
              <Link to={pathFor("directory/" + c.person)}>{c.name}</Link>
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
                <Link to={pathFor("entry/" + i.resolved)}>
                  {w("resolved")} #{i.resolved}
                </Link>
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
                    <Link to={pathFor("entry/" + i.target)}>
                      #{i.target}
                      <ArrowRight />
                    </Link>
                  )}
                </div>
                <p>{i.body}</p>
                {i.resolved ? (
                  <Link to={pathFor("entry/" + i.resolved)}>
                    {w("resolved")} · #{i.resolved}
                  </Link>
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
