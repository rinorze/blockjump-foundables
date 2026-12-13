import { useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  GitFork,
  Check,
  FileCheck2,
  ArrowLeftRight,
  ChevronRight,
  Clock3,
  ShieldCheck,
  Search,
  TriangleAlert,
} from "lucide-react";
import {
  useApp,
  type Entry,
  type Review,
  code,
  date,
  time,
  status,
  types,
} from "./model";
import { Tag, Task } from "./Records";

export function Compare({ id }: { id: number }) {
  const { data: d, t, w } = useApp();
  const start = d.entries.find((x) => x.id === id);
  const versions = d.entries.filter((x) => x.tar === start?.tar);
  const [left, L] = useState(
    start?.version === 1
      ? start.id
      : versions.find((x) => x.version === (start?.version || 0) - 1)?.id,
  );
  const [right, R] = useState(start?.version === 1 ? versions[0]?.id : id);
  const before = d.entries.find((x) => x.id === left);
  const after = d.entries.find((x) => x.id === right);
  const [changed, toggle] = useState(false);
  if (!start || versions.length < 2 || !after || !before)
    return <p>{w("missing")}</p>;
  const pair = [before, after];
  const rows: [string, (e: Entry) => string][] = [
    [t("Statement", "Deklarata"), (e) => e.record.body],
    [t("Action", "Veprimi"), (e) => w("did_" + e.action)],
    [t("Lifecycle", "Gjendja"), (e) => w(status(e, d.entries))],
    [t("Issued", "Lëshuar"), (e) => time(e.record.time)],
    [t("Expiry date", "Data e skadimit"), (e) => e.record.expires || "—"],
    [t("Issuer", "Lëshuesi"), (e) => e.issuer],
    [t("Reference", "Referenca"), (e) => e.record.reference || "—"],
    [
      t("Outcome", "Rezultati"),
      (e) => (e.record.outcome ? w(e.record.outcome) : "—"),
    ],
    [
      t("Cited evidence", "Dëshmitë e cituara"),
      (e) =>
        e.record.evidence
          ? "#" + e.record.evidence.id + " · " + e.record.evidence.body
          : "—",
    ],
    [
      t("Document digest", "Gjurma e dokumentit"),
      (e) => e.record.evidence?.sha256 || "—",
    ],
    [
      t("Source records", "Burimet"),
      (e) =>
        e.record.links.map((l) => "#" + l.id + " v" + l.version).join(", ") ||
        "—",
    ],
    [
      t("Decisions citing this version", "Vendimet që citojnë këtë version"),
      (e) =>
        d.entries
          .filter((x) => x.record.basis === e.id)
          .map((x) => x.issuer + " #" + x.id)
          .join(", ") || "—",
    ],
    ["SHA-256", (e) => e.checksum],
  ];
  const diff = rows.filter(([, fn]) => fn(before) !== fn(after));
  return (
    <>
      <a className="back" href={"#entry/" + id}>
        <ArrowLeft />
        {w(start.kind)} · {code(start.cid)}
      </a>
      <div className="pageTitle">
        <div>
          <h1>{w("compare")}</h1>
          <p>
            {start.issuer} · {diff.length}{" "}
            {t("fields differ", "fusha ndryshojnë")}
          </p>
        </div>
        <button
          className="outline"
          aria-pressed={changed}
          onClick={() => toggle(!changed)}
        >
          {changed
            ? t("All fields", "Të gjitha fushat")
            : t("Changes only", "Vetëm ndryshimet")}
        </button>
      </div>
      <code className="tarLine">{start.tar}</code>
      <div className="comparison">
        <div className="compareHead">
          {pair.map((e, i) => (
            <div key={i}>
              <select
                aria-label={
                  i
                    ? t("Right version", "Versioni djathtas")
                    : t("Left version", "Versioni majtas")
                }
                value={e.id}
                onChange={(ev) => (i ? R : L)(+ev.target.value)}
              >
                {versions.map((v) => (
                  <option
                    disabled={v.id === pair[1 - i].id}
                    value={v.id}
                    key={v.id}
                  >
                    v{v.version} · {w("did_" + v.action)}
                  </option>
                ))}
              </select>
              <a href={"#entry/" + e.id}>
                {t("Open", "Hap")} v{e.version}
                <ArrowUpRight />
              </a>
            </div>
          ))}
        </div>
        {(changed ? diff : rows).map(([field, fn]) => (
          <div
            key={field}
            className={
              "fieldCompare " + (fn(before) !== fn(after) ? "delta" : "")
            }
          >
            <b>
              {field}
              {fn(before) !== fn(after) && (
                <span>{t("Changed", "Ndryshuar")}</span>
              )}
            </b>
            {pair.map((e) => (
              <div key={e.id}>
                <small>v{e.version}</small>
                {fn(e)}
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

function ResponseLine({ r }: { r: Review }) {
  const { data: d, t, w } = useApp();
  const record = (id: number) => d.entries.find((e) => e.id === id)!;
  return (
    <div className="responseLine">
      <a href={"#entry/" + r.decision}>
        <Building2 />
        <span>
          {record(r.decision).issuer}
          <small>
            {w("decision")} #{r.decision}
          </small>
        </span>
      </a>
      {[r.acknowledgement, r.outcome].map((id, i) =>
        id ? (
          <a key={i} href={"#entry/" + id}>
            <Check />
            <span>
              {i
                ? w(record(id).record.outcome || "decision")
                : w("acknowledged")}
              <small>{time(record(id).record.time)}</small>
            </span>
          </a>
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
          <a href={"#impact/" + id}>
            {t("Inspect", "Shiko")}
            <ArrowUpRight />
          </a>
        ) : (
          <a href={"#compare/" + id}>
            <ArrowLeftRight />
            {w("compare")}
          </a>
        )}
      </div>
      {compact ? (
        <div className="flowboard">
          <div className="sourceCard">
            <small>
              {code(next.cid)} · {w(next.kind)}
            </small>
            <a href={"#entry/" + first.id}>
              v{first.version} · {w("historical")}
            </a>
            <a href={"#entry/" + id}>
              <FileCheck2 />v{next.version} · {w("did_" + next.action)}
            </a>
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
        <a href={"#entry/" + focus.decision}>
          {w("decision")} #{focus.decision}
          <ArrowUpRight />
        </a>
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
                  <a className="item" href={"#entry/" + e.id} key={e.id}>
                    <FileCheck2 />
                    <div>
                      {e.issuer} · {w("decision")} #{e.id}
                      <small>
                        {w(basis.kind)} v{basis.version} · #{basis.id}
                      </small>
                    </div>
                    <ChevronRight />
                  </a>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function Queue() {
  const { data: d, w, t } = useApp();
  const [filter, set] = useState("all"),
    [query, search] = useState(""),
    [order, sort] = useState("new");
  const ids = Array.from(new Set(d.reviews.map((r) => r.replacement)));
  const match = (cid: number, txt: string) => {
    const c = d.cases.find((x) => x.id === cid)!;
    return [code(cid), c.title, c.name, c.ref, txt]
      .join(" ")
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase());
  };
  const visible = d.reviews.filter(
    (r) =>
      match(r.cid, d.entries.find((e) => e.id === r.decision)?.issuer || "") &&
      (filter === "all" ||
        (filter === "mine" && r.org === d.user.org && !r.outcome) ||
        (filter === "receipt" && !r.acknowledgement) ||
        (filter === "assess" && r.acknowledgement && !r.outcome) ||
        (filter === "resolved" && r.outcome)),
  );
  const issues = d.issues.filter(
    (i) =>
      !i.resolved &&
      ["all", "disputed"].includes(filter) &&
      match(i.cid, i.body + " " + w(i.kind)),
  );
  const subsets = ids.filter((id) => visible.some((r) => r.replacement === id));
  if (order === "old") {
    subsets.reverse();
    issues.reverse();
  }
  return (
    <>
      <div className="pageTitle">
        <div>
          <h1>{w("reviews")}</h1>
          <p>
            {t(
              "Each change is grouped by replacement version. Select an office to inspect its decision.",
              "Ndryshimet grupohen sipas versionit të ri. Zgjidh zyrën për të parë vendimin.",
            )}
          </p>
        </div>
      </div>
      <div className="reviewCounts">
        {(
          [
            [
              "disputed",
              t("Open issues", "Çështje të hapura"),
              d.issues.filter((i) => !i.resolved).length,
            ],
            [
              "receipt",
              t("Awaiting receipt", "Në pritje të pranimit"),
              d.reviews.filter((r) => !r.acknowledgement).length,
            ],
            [
              "assess",
              t("Reassessment due", "Në rishqyrtim"),
              d.reviews.filter((r) => r.acknowledgement && !r.outcome).length,
            ],
            [
              "resolved",
              t("Reassessed", "Rishqyrtuar"),
              d.reviews.filter((r) => r.outcome).length,
            ],
          ] as const
        ).map(([key, name, n]) => (
          <button
            key={key}
            aria-pressed={filter === key}
            onClick={() => set(filter === key ? "all" : key)}
          >
            <small>{name}</small>
            <b>{n}</b>
            <i
              style={{
                width:
                  (100 * n) /
                    Math.max(
                      1,
                      d.reviews.length +
                        d.issues.filter((i) => !i.resolved).length,
                    ) +
                  "%",
              }}
            />
          </button>
        ))}
      </div>
      <div className="tools">
        <label className="search">
          <Search />
          <input
            type="search"
            aria-label={t("Search", "Kërko")}
            placeholder={t(
              "Case, resident or office…",
              "Rasti, banori ose zyra…",
            )}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label={t("Review stage", "Faza")}
          value={filter}
          onChange={(e) => set(e.target.value)}
        >
          {[
            ["all", t("All stages", "Të gjitha fazat")],
            ["disputed", t("Unresolved issues", "Çështje të hapura")],
            ["mine", t("My office", "Zyra ime")],
            ["receipt", t("Awaiting receipt", "Në pritje të pranimit")],
            ["assess", t("Reassessment due", "Pritet rishqyrtimi")],
            ["resolved", w("resolved")],
          ].map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label={t("Sort", "Rendit")}
          value={order}
          onChange={(e) => sort(e.target.value)}
        >
          <option value="new">{t("Newest first", "Të fundit")}</option>
          <option value="old">{t("Oldest first", "Më të vjetrat")}</option>
        </select>
      </div>
      {issues.map((i) => (
        <a key={i.id} className="item" href={"#case/" + i.cid}>
          <TriangleAlert />
          <div>
            <b>
              {w(i.kind)} · {code(i.cid)}
            </b>
            <small>{i.body}</small>
          </div>
          <ChevronRight />
        </a>
      ))}
      {subsets.map((id) => {
        const e = d.entries.find((x) => x.id === id)!;
        return (
          <section className="queueGroup" key={id}>
            <div className="rowtitle">
              <h2>
                {code(e.cid)} · {w(e.kind)} v{e.version}
              </h2>
              <a href={"#impact/" + id}>
                {w("impact")}
                <ArrowRight />
              </a>
            </div>
            {visible
              .filter((x) => x.replacement === id)
              .map((r) => (
                <Task r={r} key={r.id} />
              ))}
          </section>
        );
      })}
      {!subsets.length && !issues.length && (
        <p className="empty">{w("empty")}</p>
      )}
    </>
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
      href: (r.org === d.user.org ? "#entry/" : "#impact/") + r.replacement,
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
      href: "#case/" + i.cid,
      label: w(i.kind),
      note: d.cases.find((c) => c.id === i.cid)?.name,
      cid: i.cid,
      I: TriangleAlert,
    })),
    ...expiring.map((e) => ({
      href: "#entry/" + e.id,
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
          <a href="#certificates">
            {w("certificates")}
            <ArrowRight />
          </a>
        </div>
      )}
      <section className="worklist">
        <div className="rowtitle">
          <h2>
            {t("Needs attention", "Kërkon vëmendje")}{" "}
            <span className="tag">{actions.length}</span>
          </h2>
          <a href="#reviews">
            {w("reviews")}
            <ChevronRight />
          </a>
        </div>
        {actions
          .slice(0, all ? actions.length : 4)
          .map(({ I, href, label, note, cid }, i) => (
            <a className="item" href={href} key={i}>
              <I />
              <div>
                <b>{label}</b>
                <small>
                  {code(cid)} · {note}
                </small>
              </div>
              <ChevronRight />
            </a>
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

export function Analytics() {
  const { data: d, t, w } = useApp();
  const [scope, set] = useState(0);
  const rows = d.reviews.filter((r) => !scope || r.org === scope);
  const offices = d.orgs.filter((o) => d.reviews.some((r) => r.org === o.id));
  const stamps = rows.flatMap((r) =>
    r.outcome
      ? [
          (Date.parse(d.entries.find((x) => x.id === r.outcome)!.record.time) -
            Date.parse(
              d.entries.find((x) => x.id === r.replacement)!.record.time,
            )) /
            60000,
        ]
      : [],
  );
  const [days, range] = useState(7);
  const dates = Array.from({ length: days }, (_, i) =>
    new Date(Date.now() - (days - 1 - i) * 86400000).toISOString().slice(0, 10),
  );
  const [day, pick] = useState(dates.at(-1)!);
  const values = dates.map((key) =>
    d.checks.filter((x) => x.stamp.slice(0, 10) === key),
  );
  const max = Math.max(1, ...values.map((v) => v.length));
  const flat = values.flat();
  return (
    <>
      <div className="pageTitle">
        <div>
          <h1>{w("insights")}</h1>
          <p>
            {t(
              "Based on cases you can access. All times are UTC.",
              "Bazuar në rastet ku ke qasje. Orari është UTC.",
            )}
          </p>
        </div>
      </div>
      <section className="analysisBlock">
        <div className="rowtitle">
          <h2>{t("Office responses", "Përgjigjet e zyrave")}</h2>
          <select
            value={scope}
            aria-label={t("Office", "Zyra")}
            onChange={(e) => set(+e.target.value)}
          >
            <option value={0}>{t("All offices", "Të gjitha zyrat")}</option>
            {offices.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </div>
        <div className="numbers">
          {[
            [t("Affected decisions", "Vendime të prekura"), rows.length],
            [
              t("Receipts", "Konfirmime"),
              rows.filter((r) => r.acknowledgement).length,
            ],
            [t("Reassessed", "Rishqyrtuar"), stamps.length],
            [
              t("Mean time to decision", "Koha mesatare deri në vendim"),
              stamps.length
                ? (stamps.reduce((a, b) => a + b, 0) / stamps.length).toFixed(
                    1,
                  ) + " min"
                : "—",
            ],
          ].map(([label, n]) => (
            <div key={label}>
              <small>{label}</small>
              <strong>{n}</strong>
            </div>
          ))}
        </div>
        {rows.map((r) => (
          <a href={"#impact/" + r.replacement} className="item" key={r.id}>
            <Building2 />
            <div>
              {d.entries.find((e) => e.id === r.decision)?.issuer}
              <small>
                {code(r.cid)} · {w("decision")} #{r.decision}
              </small>
            </div>
            <Tag
              value={
                r.outcome
                  ? "resolved"
                  : r.acknowledgement
                    ? "acknowledged"
                    : "pending"
              }
            />
            <ChevronRight />
          </a>
        ))}
        {!rows.length && <p>{w("empty")}</p>}
      </section>
      <section className="analysisBlock">
        <div className="rowtitle">
          <h2>{t("Verification activity", "Aktiviteti i verifikimit")}</h2>
          <select
            value={days}
            aria-label={t("Period", "Periudha")}
            onChange={(e) => {
              range(+e.target.value);
              pick(dates.at(-1)!);
            }}
          >
            {[7, 14, 30].map((n) => (
              <option key={n} value={n}>
                {n} {t("days", "ditë")}
              </option>
            ))}
          </select>
        </div>
        <p>
          {flat.filter((v) => v.ok).length} {t("matches", "përputhje")} ·{" "}
          {flat.filter((v) => !v.ok).length} {t("mismatches", "mospërputhje")}
        </p>
        <div className="bars">
          {dates.map((key, i) => (
            <button
              key={key}
              aria-pressed={key === day}
              onClick={() => pick(key)}
              aria-label={date(key) + " · " + values[i].length}
            >
              <i style={{ height: (100 * values[i].length) / max + "%" }} />
              <small>{days < 15 ? +key.slice(-2) : ""}</small>
            </button>
          ))}
        </div>
        <b>
          {date(day)} · {values[dates.indexOf(day)]?.length || 0}
        </b>
        {(values[dates.indexOf(day)] || []).map((v) => (
          <a className="item" key={v.id} href={"#entry/" + v.entry}>
            <ShieldCheck />
            <div>
              #{v.entry} · {v.name}
              <small>{time(v.stamp)}</small>
            </div>
            <Tag value={v.ok ? "matched" : "failed"} />
          </a>
        ))}
      </section>
    </>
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
        <a className="item" key={r.id} href={"#impact/" + r.replacement}>
          {d.entries.find((e) => e.id === r.decision)?.issuer} ·{" "}
          {r.acknowledgement
            ? t("Your decision is being reviewed", "Vendimi yt po rishikohet")
            : t("Waiting for the office", "Në pritje të zyrës")}
          <ArrowRight />
        </a>
      ))}
      {d.reviews
        .filter((r) => r.cid === file.id && r.outcome)
        .map((r) => {
          const outcome = d.entries.find((e) => e.id === r.outcome)!;
          return (
            <a className="item" key={r.id} href={"#entry/" + outcome.id}>
              <div>
                {outcome.issuer} · {w(outcome.record.outcome!)}
                <small>{outcome.record.body}</small>
              </div>
              <ArrowRight />
            </a>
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
        <a href={"#case/" + file.id} className="primary">
          {w("details")}
          <ArrowRight />
        </a>
        <a href="#residents">
          {t("How to request a correction", "Si të kërkosh korrigjim")}
        </a>
      </div>
    </section>
  );
}
