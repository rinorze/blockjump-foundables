import {
  ArrowRight,
  CheckCheck,
  Clock3,
  GitFork,
  Landmark,
  ShieldCheck,
} from "lucide-react";
import { api, code, time } from "../../model";
import { useDesk } from "../../Desk";
import { Tag } from "../../Records";
import { pathFor } from "../../navigation";
import { Link } from "react-router-dom";
export default function Inbox() {
  const {
    t,
    w,
    d,
    run,
    busy,
    refresh,
    filter,
    set,
    start,
    offset,
    match,
    query,
    pager,
  } = useDesk("alerts");
  const unread = d.alerts.filter((a) => !a.seen).length;
  const categories = [
    t("All", "Të gjitha"),
    t("Unread", "Të palexuara"),
    w("reviews"),
    w("certificates"),
    w("cases"),
  ];
  const see = (id?: number) =>
    run(async () => {
      await api(id ? "seen/" + id : "seen", {});
      await refresh();
      offset(0);
    });
  const rows = d.alerts.flatMap((a) => {
    const c = d.cases.find((c) => c.id === a.cid);
    if (!c) return [];
    const r = d.reviews.find((r) => r.id === a.review);
    const k = ["ack", "reassess", "request", "affected", "appeal"].includes(
      a.action,
    )
      ? 2
      : ["issue", "correct", "renew", "revoke", "decide"].includes(a.action)
        ? 3
        : 4;
    if (
      (+filter === 1 && a.seen) ||
      (+filter >= 2 && +filter !== k) ||
      !match(
        c.name,
        c.title,
        c.organization,
        w("did_" + a.action),
        code(c.id),
        w(c.priority),
      )
    )
      return [];
    const Icon = [Clock3, Clock3, GitFork, ShieldCheck, Landmark][k];
    return [
      <div key={a.id} className={"mail " + (!a.seen ? "fresh" : "")}>
        <Link
          to={r ? pathFor("impact/" + r.replacement) : pathFor("case/" + c.id)}
        >
          <Icon />
          <div>
            <small>
              {code(c.id)} · {c.organization}
            </small>
            <b>
              {w("did_" + a.action)} · {c.title}
            </b>
            <small>
              {c.name} · {time(a.stamp)}
            </small>
          </div>
          <Tag value={c.priority} />
        </Link>
        <div>
          {r && (
            <Link to={pathFor("entry/" + r.replacement)}>
              {r.outcome
                ? w("resolved")
                : w(r.acknowledgement ? "reassess" : "ack")}{" "}
              <ArrowRight />
            </Link>
          )}
          {!a.seen && (
            <button disabled={busy} onClick={() => see(a.id)}>
              {t("Mark read", "Shëno të lexuar")}
            </button>
          )}
        </div>
      </div>,
    ];
  });
  return (
    <>
      <div className="pageTitle">
        <h1>
          {w("alerts")} <span className="tag">{unread}</span>
        </h1>
        <button
          className="outline"
          disabled={busy || !unread}
          onClick={() => see()}
        >
          <CheckCheck />
          {t("Mark all read", "Shëno të lexuara")}
        </button>
      </div>
      <div className="tools">
        {query}
        <select
          aria-label={t("Category", "Kategoria")}
          value={filter}
          onChange={(e) => {
            set(e.target.value);
            offset(0);
          }}
        >
          {categories.map((k, i) => (
            <option key={k} value={i}>
              {k}
            </option>
          ))}
        </select>
      </div>
      <p>
        {t(
          "Reading a message leaves the office review open.",
          "Leximi i njoftimit nuk mbyll shqyrtimin e zyrës.",
        )}
      </p>
      <section className="deskPanel mailroom">
        {rows.slice(start, start + 10)}
      </section>
      {pager(rows.length)}
    </>
  );
}
