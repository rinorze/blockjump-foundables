import { useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  ChevronRight,
  Clock3,
  FileCheck2,
  GitFork,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { code, date, status, time, type Review, types, useApp } from "./model";
import { Tag, Task } from "./Records";
import { pathFor, paths } from "./navigation";
import { Link } from "react-router-dom";
export function ResponseLine({ r }: { r: Review }) {
  const { data: d, t, w } = useApp();
  const record = (id: number) => d.entries.find((e) => e.id === id)!;
  return (
    <div className="responseLine">
      <Link to={pathFor("entry/" + r.decision)}>
        <Building2 />
        <span>
          {record(r.decision).issuer}
          <small>
            {w("decision")} #{r.decision}
          </small>
        </span>
      </Link>
      {[r.acknowledgement, r.outcome].map((id, i) =>
        id ? (
          <Link key={i} to={pathFor("entry/" + id)}>
            <Check />
            <span>
              {i
                ? w(record(id).record.outcome || "decision")
                : w("acknowledged")}
              <small>{time(record(id).record.time)}</small>
            </span>
          </Link>
        ) : (
          <span key={i}>
            <Clock3 />
            {i
              ? t("Reassessment due", "Pritet rishqyrtimi")
              : t("Awaiting receipt", "Pritet konfirmimi")}
          </span>
        ),
      )}
    </div>
  );
}

import { Dependency } from "./Dependency";
export function Trace({
  id,
  compact = false,
}: {
  id: number;
  compact?: boolean;
}) {
  const { data: d, t, w } = useApp();
  const record = (key: number) => d.entries.find((e) => e.id === key)!;
  const rows = d.reviews.filter((r) => r.replacement === id);
  const next = record(id);
  const [selection, select] = useState(0);
  if (!rows.length || !next) return <p>{w("empty")}</p>;
  const first = record(rows[0].source),
    todo = rows.filter((r) => !r.outcome);
  const focus =
    rows.find((x) => x.id === selection) ||
    todo.find((r) => r.org === d.user.org) ||
    todo[0] ||
    rows[0];
  const unaffected = d.entries.filter(
    (e) =>
      e.cid === next.cid &&
      e.kind === "decision" &&
      e.id < next.id &&
      e.record.basis &&
      e.record.basis !== first.id &&
      !d.entries.some(
        (later) =>
          later.tar === e.tar &&
          later.version > e.version &&
          later.id < next.id,
      ),
  );
  const complete = rows.length - todo.length;
  const verified = d.checks.find(
    (v) => v.role === "verifier" && v.entry === id,
  );
  return (
    <section className={"trace " + (compact ? "compact" : "")}>
      <div className="rowtitle">
        <h2>
          <GitFork />
          {w("impact")}
        </h2>
        {compact ? (
          <Link to={pathFor("impact/" + id)}>
            {t("Inspect", "Shiko")}
            <ArrowUpRight />
          </Link>
        ) : (
          <Link to={pathFor("compare/" + id)}>
            <ArrowLeftRight />
            {w("compare")}
          </Link>
        )}
      </div>
      {compact ? (
        <div className="flowboard">
          <div className="sourceCard">
            <small>
              {code(next.cid)} · {w(next.kind)}
            </small>
            <Link to={pathFor("entry/" + first.id)}>
              v{first.version} · {w("historical")}
            </Link>
            <Link to={pathFor("entry/" + id)}>
              <FileCheck2 />v{next.version} · {w("did_" + next.action)}
            </Link>
            <small>{next.issuer}</small>
          </div>
          <div className="destinations">
            {(compact ? rows.slice(0, 3) : rows).map((r) => (
              <button
                key={r.id}
                aria-pressed={r.id === focus.id}
                onClick={() => select(r.id)}
              >
                <Building2 />
                <span>
                  {record(r.decision).issuer}
                  <small>
                    {w("decision")} #{r.decision} ·{" "}
                    {r.outcome
                      ? w("resolved")
                      : r.acknowledgement
                        ? w("acknowledged")
                        : t("Pending", "Në pritje")}
                  </small>
                </span>
                <i
                  className={
                    r.outcome ? "done" : r.acknowledgement ? "progress" : ""
                  }
                />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <Dependency
          next={next}
          rows={rows}
          focus={focus}
          select={select}
          outside={unaffected}
        />
      )}
      <div className="traceFoot">
        <div>
          <b>
            {complete}/{rows.length}
          </b>{" "}
          {t("reassessed", "të rishqyrtuara")} ·{" "}
          {rows.filter((x) => x.acknowledgement).length}{" "}
          {t("acknowledged", "të pranuara")}
        </div>
        <Link to={pathFor("entry/" + focus.decision)}>
          {w("decision")} #{focus.decision}
          <ArrowUpRight />
        </Link>
      </div>
      {compact ? (
        <p className="quote">{record(focus.decision).record.body}</p>
      ) : (
        <>
          <div className="notice">
            <ShieldCheck />
            {t("Independent verification", "Verifikimi i pavarur")} ·{" "}
            {verified
              ? w(verified.ok ? "matched" : "failed")
              : t("Not checked", "Pa verifikuar")}
          </div>
          <h2>{t("Institutional responses", "Përgjigjet e institucioneve")}</h2>
          {rows.map((r) => (
            <ResponseLine key={r.id} r={r} />
          ))}
          <div className="caption">
            {t("Selected decision", "Vendimi i zgjedhur")} #{focus.decision}
          </div>
          <Task r={focus} />
          {unaffected.length > 0 && (
            <div className="unchanged">
              <h2>
                {t("Outside this review", "Jashtë këtij shqyrtimi")} ·{" "}
                {unaffected.length}
              </h2>
              <p>
                {t(
                  "These decisions cited a different source when the certificate changed.",
                  "Këto vendime citonin një burim tjetër kur u ndryshua certifikata.",
                )}
              </p>
              {unaffected.map((e) => {
                const basis = record(e.record.basis!);
                return (
                  <Link
                    className="item"
                    to={pathFor("entry/" + e.id)}
                    key={e.id}
                  >
                    <FileCheck2 />
                    <div>
                      {e.issuer} · {w("decision")} #{e.id}
                      <small>
                        {w(basis.kind)} v{basis.version} · #{basis.id}
                      </small>
                    </div>
                    <ChevronRight />
                  </Link>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function Overview() {
  const [all, expand] = useState(false);
  const { data: d, t, w } = useApp();
  const pending = d.reviews.filter((r) => !r.outcome);
  const first =
    pending.find((r) => r.org === d.user.org) || pending[0] || d.reviews[0];
  const issues = d.issues.filter((i) => !i.resolved);
  const expiring = d.entries.filter(
    (e) =>
      types.includes(e.kind) &&
      e.record.expires &&
      status(e, d.entries) === "current" &&
      Date.parse(e.record.expires) - Date.now() < 30 * 86400000,
  );
  const actions = [
    ...pending.map((r) => ({
      href: pathFor(
        (r.org === d.user.org ? "entry/" : "impact/") + r.replacement,
      ),
      label:
        r.org === d.user.org
          ? w(r.acknowledgement ? "reassess" : "ack")
          : r.acknowledgement
            ? t("Awaiting decision", "Në pritje të vendimit")
            : t("Awaiting receipt", "Në pritje të konfirmimit"),
      note: d.entries.find((e) => e.id === r.decision)?.issuer,
      cid: r.cid,
      I: GitFork,
    })),
    ...issues.map((i) => ({
      href: pathFor("case/" + i.cid),
      label: w(i.kind),
      note: d.cases.find((c) => c.id === i.cid)?.name,
      cid: i.cid,
      I: TriangleAlert,
    })),
    ...expiring.map((e) => ({
      href: pathFor("entry/" + e.id),
      label: w(e.kind),
      note: t("Expires", "Skadon") + " " + date(e.record.expires!),
      cid: e.cid,
      I: Clock3,
    })),
  ];
  return (
    <div className="overview">
      {first ? (
        <Trace compact id={first.replacement} />
      ) : (
        <div className="trace">
          <h2>
            <GitFork />
            {w("impact")}
          </h2>
          <p className="empty">
            {t(
              "When a decision’s source changes, the affected offices appear here.",
              "Kur ndryshon burimi i vendimit, zyrat e prekura shfaqen këtu.",
            )}
          </p>
          <Link to={paths.certificates}>
            {w("certificates")}
            <ArrowRight />
          </Link>
        </div>
      )}
      <section className="worklist">
        <div className="rowtitle">
          <h2>
            {t("Needs attention", "Kërkon vëmendje")}{" "}
            <span className="tag">{actions.length}</span>
          </h2>
          <Link to={paths.reviews}>
            {w("reviews")}
            <ChevronRight />
          </Link>
        </div>
        {actions
          .slice(0, all ? actions.length : 4)
          .map(({ I, href, label, note, cid }, i) => (
            <Link className="item" to={href} key={i}>
              <I />
              <div>
                <b>{label}</b>
                <small>
                  {code(cid)} · {note}
                </small>
              </div>
              <ChevronRight />
            </Link>
          ))}
        {actions.length > 4 && (
          <button
            className="text"
            aria-expanded={all}
            onClick={() => expand(!all)}
          >
            {all
              ? t("Show fewer", "Shfaq më pak")
              : t("Show all", "Shfaq të gjitha") + " (" + actions.length + ")"}
          </button>
        )}
        {!actions.length && <p className="empty">{w("empty")}</p>}
      </section>
    </div>
  );
}

export function ResidentIntro() {
  const { data: d, w, t } = useApp();
  const [selected, set] = useState(0);
  const file = d.cases.find((c) => c.id === selected) || d.cases[0];
  if (!file)
    return (
      <p className="notice">
        {t(
          "Your assigned cases will appear here.",
          "Rastet e tua do të shfaqen këtu.",
        )}
      </p>
    );
  const count = d.issues.filter((i) => i.cid === file.id && !i.resolved).length;
  const tasks = d.reviews.filter((r) => r.cid === file.id && !r.outcome);
  return (
    <section className="residentIntro">
      <div className="rowtitle">
        <h2>{file.name}</h2>
        <select
          aria-label={w("cases")}
          value={file.id}
          onChange={(e) => set(+e.target.value)}
        >
          {d.cases.map((c) => (
            <option key={c.id} value={c.id}>
              {code(c.id)} · {c.title}
            </option>
          ))}
        </select>
      </div>
      <Tag value={file.state} />
      <ol className="myJourney">
        {[
          [w("created"), true],
          [
            t("Evidence on file", "Dëshmia në dosje"),
            d.entries.some((e) => e.cid === file.id),
          ],
          [
            t("Issues cleared", "Çështjet u zgjidhën"),
            !count && d.issues.some((i) => i.cid === file.id),
          ],
          [
            t("Decision recorded", "Vendimi u regjistrua"),
            d.entries.some((e) => e.cid === file.id && e.kind === "decision"),
          ],
          [w("resolved"), ["resolved", "archived"].includes(file.state)],
        ].map(([label, ok], i) =>
          i === 2 && !d.issues.some((v) => v.cid === file.id) ? null : (
            <li key={i} className={ok ? "isDone" : ""}>
              <span>{ok ? "✓" : "○"}</span>
              {label}
            </li>
          ),
        )}
      </ol>
      {tasks.map((r) => (
        <Link
          className="item"
          key={r.id}
          to={pathFor("impact/" + r.replacement)}
        >
          {d.entries.find((e) => e.id === r.decision)?.issuer} ·{" "}
          {r.acknowledgement
            ? t("Your decision is being reviewed", "Vendimi yt po rishikohet")
            : t("Waiting for the office", "Në pritje të zyrës")}
          <ArrowRight />
        </Link>
      ))}
      {d.reviews
        .filter((r) => r.cid === file.id && r.outcome)
        .map((r) => {
          const outcome = d.entries.find((e) => e.id === r.outcome)!;
          return (
            <Link
              className="item"
              key={r.id}
              to={pathFor("entry/" + outcome.id)}
            >
              <div>
                {outcome.issuer} · {w(outcome.record.outcome!)}
                <small>{outcome.record.body}</small>
              </div>
              <ArrowRight />
            </Link>
          );
        })}
      <p>
        {count
          ? t(
              "An officer must review conflicting information or a request. No benefit has been changed here.",
              "Një zyrtar duhet të shqyrtojë informacionin ose kërkesën. Këtu nuk ka ndryshuar asnjë përfitim.",
            )
          : tasks.length
            ? t(
                "An office is reviewing a changed certificate. You can follow each response.",
                "Zyra po shqyrton certifikatën e ndryshuar. Mund të ndjekësh çdo përgjigje.",
              )
            : t(
                "Check your case history for decisions. You can appeal from the case page.",
                "Kontrollo historikun për vendimet. Mund të ankohesh nga faqja e rastit.",
              )}
      </p>
      <div className="actions">
        <Link to={pathFor("case/" + file.id)} className="primary">
          {w("details")}
          <ArrowRight />
        </Link>
        <Link to={paths.residents}>
          {t("How to request a correction", "Si të kërkosh korrigjim")}
        </Link>
      </div>
    </section>
  );
}
