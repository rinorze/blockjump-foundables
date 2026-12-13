import { useState } from "react";
import { ArrowRight, ChevronRight, Search, TriangleAlert } from "lucide-react";
import { code, useApp } from "../../model";
import { Task } from "../../Records";
import { pathFor } from "../../navigation";
import { Link } from "react-router-dom";
export default function Reconciliation() {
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
        <Link key={i.id} className="item" to={pathFor("case/" + i.cid)}>
          <TriangleAlert />
          <div>
            <b>
              {w(i.kind)} · {code(i.cid)}
            </b>
            <small>{i.body}</small>
          </div>
          <ChevronRight />
        </Link>
      ))}
      {subsets.map((id) => {
        const e = d.entries.find((x) => x.id === id)!;
        return (
          <section className="queueGroup" key={id}>
            <div className="rowtitle">
              <h2>
                {code(e.cid)} · {w(e.kind)} v{e.version}
              </h2>
              <Link to={pathFor("impact/" + id)}>
                {w("impact")}
                <ArrowRight />
              </Link>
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
