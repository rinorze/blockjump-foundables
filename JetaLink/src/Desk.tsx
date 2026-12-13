import { useState, useEffect } from "react";
import {
  Clock3,
  CheckCheck,
  ArrowRight,
  ShieldCheck,
  Landmark,
  GitFork,
} from "lucide-react";
import { useApp, api, time, code, permissions, active, types } from "./model";
import { Item, Tag, CaseGraph } from "./Records";
import { Trace } from "./Impact";
import "./desk.css";

export function Health() {
  const { t, w } = useApp();
  const [message, show] = useState("");
  const check = () => {
    show("");
    api("registry")
      .then((info) =>
        show(
          info.chain
            ? "Compellio · Anvil " +
                info.chain +
                " · " +
                t("Block", "Blloku") +
                " " +
                info.block
            : w("simulation"),
        ),
      )
      .catch(() => show(w("offline")));
  };
  useEffect(check, [t("en", "sq")]);
  return (
    <section className="deskPanel">
      <h2>{w("monitor")}</h2>
      <p role="status">{message || t("Checking…", "Po verifikohet…")}</p>
      <button className="outline" onClick={check} disabled={!message}>
        {t("Check again", "Verifiko përsëri")}
      </button>
    </section>
  );
}
export function Invite({ org }: { org: number }) {
  const { t, w, data: d, run, busy } = useApp();
  const [link, set] = useState("");
  return (
    <details className="invite">
      <summary>{w("invite")}</summary>
      <p>
        {t(
          "Share privately. This invitation works once and expires in 30 minutes.",
          "Ndaje privatisht. Ftesa përdoret një herë dhe skadon për 30 minuta.",
        )}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const manager = new FormData(e.currentTarget).has("manager");
          run(async () => {
            const r = await api("invite", { org, manager });
            set(location.origin + "/#accept/" + r.token);
          });
        }}
      >
        {d.user.role === "admin" && (
          <label className="inlineCheck">
            <input type="checkbox" name="manager" />
            {t("Manage office members", "Menaxho anëtarët e zyrës")}
          </label>
        )}
        <button className="outline" disabled={busy}>
          {t("Create invitation", "Krijo ftesën")}
        </button>
      </form>
      {link && (
        <label>
          {t("Private invitation link", "Lidhja private e ftesës")}
          <input value={link} readOnly onFocus={(e) => e.target.select()} />
        </label>
      )}
    </details>
  );
}
export function Directory({ id, office }: { id: number; office: boolean }) {
  const { data: d, t, w, open } = useApp();
  const person = d.people.find((p) => p.id === id),
    org = d.orgs.find((o) => o.id === id);
  if (
    office
      ? !org ||
        !(d.user.role === "admin" || (d.user.manager && id === d.user.org))
      : !person
  )
    return <p>{w("missing")}</p>;
  const cases = d.cases.filter((c) =>
    office
      ? d.assignments.some((a) => a.cid === c.id && a.org === id)
      : c.person === id,
  );
  const linked = (cid: number) => cases.some((c) => c.id === cid);
  const records = d.entries.filter((e) =>
    office ? e.org === id : linked(e.cid),
  );
  const tasks = d.reviews.filter((r) =>
    office ? r.org === id : linked(r.cid),
  );
  const events = d.activity.filter((a) =>
    office ? a.name === org?.name : linked(a.cid),
  );
  return (
    <>
      <a className="back" href={office ? "#team" : "#people"}>
        ← {w(office ? "team" : "people")}
      </a>
      <section className="directory">
        <div className="eyebrow">
          {office ? w(org!.role) : person!.ref + " · " + person!.town}
        </div>
        <h1>{office ? org!.name : person!.name}</h1>
        <div className="counts">
          {[
            [cases.length, w("cases")],
            [
              records.filter(
                (e) => types.includes(e.kind) && active(e, d.entries),
              ).length,
              w("certificates"),
            ],
            [tasks.filter((r) => r.acknowledgement).length, w("acknowledged")],
            [
              tasks.filter((r) => !r.outcome).length,
              t("Pending reviews", "Shqyrtime në pritje"),
            ],
          ].map(([n, k]) => (
            <div key={k}>
              <strong>{n}</strong>
              {k}
            </div>
          ))}
        </div>
      </section>
      <div className="columns">
        <div>
          {office ? (
            <div className="deskPanel">
              <h2>{t("Members", "Anëtarët")}</h2>
              {d.users
                .filter((u) => u.org === id)
                .map((u) => (
                  <div className="item" key={u.id}>
                    <b>{u.handle}</b>
                    {u.manager
                      ? t("Office manager", "Menaxher i zyrës")
                      : w(u.role)}
                    <small>
                      {u.enabled
                        ? t("Enabled", "Aktiv")
                        : t("Disabled", "Joaktiv")}
                    </small>
                  </div>
                ))}
              {!["admin", "citizen"].includes(org!.role) && <Invite org={id} />}
            </div>
          ) : (
            <button
              className="primary"
              onClick={() => open("create", undefined, id)}
            >
              {w("create")}
            </button>
          )}
          <div className="deskPanel">
            <h2>{w("cases")}</h2>
            {!cases.length && <p>{w("empty")}</p>}
            {cases.map((c) => (
              <a className="item" href={"#case/" + c.id} key={c.id}>
                <div>
                  <b>{c.title}</b>
                  <small>{code(c.id)}</small>
                </div>
                <Tag value={c.state} />
              </a>
            ))}
          </div>
          <div className="deskPanel">
            <h2>{w("reviews")}</h2>
            {tasks.map((r) => (
              <a className="item" href={"#impact/" + r.replacement} key={r.id}>
                #{r.decision} ·{" "}
                {d.entries.find((e) => e.id === r.decision)?.issuer}
                <Tag
                  value={
                    r.outcome
                      ? "resolved"
                      : r.acknowledgement
                        ? "acknowledged"
                        : "review"
                  }
                />
              </a>
            ))}
            {d.issues
              .filter((i) => linked(i.cid))
              .map((i) => (
                <a className="item" key={"i" + i.id} href={"#case/" + i.cid}>
                  {w(i.kind)}
                  <Tag value={i.resolved ? "resolved" : "open"} />
                </a>
              ))}
            {!tasks.length && !d.issues.some((i) => linked(i.cid)) && (
              <p>{w("empty")}</p>
            )}
          </div>
        </div>
        <div>
          <section className="deskPanel">
            <h2>
              {t("Certificates & decisions", "Certifikatat dhe vendimet")}
            </h2>
            {records.map((e) => (
              <Item e={e} key={e.id} />
            ))}
            {!records.length && <p>{w("empty")}</p>}
          </section>
          <section className="deskPanel">
            <h2>{w("history")}</h2>
            {events.map((a) => (
              <a href={"#case/" + a.cid} className="activity" key={a.id}>
                <Clock3 />
                <div>
                  {w("did_" + a.action)}
                  <small>
                    {time(a.stamp)} · {a.name}
                  </small>
                </div>
              </a>
            ))}
            {!events.length && <p>{w("empty")}</p>}
          </section>
        </div>
      </div>
    </>
  );
}

export function Desk({ page }: { page: string }) {
  const { t, w, data: d, run, busy, refresh } = useApp(),
    user = d.user;
  const [q, search] = useState(""),
    [filter, set] = useState(""),
    [start, offset] = useState(0),
    [caseId, choose] = useState(d.reviews[0]?.cid || d.cases[0]?.id);
  const match = (...all: unknown[]) =>
    q
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .every((k) => all.join(" ").toLowerCase().includes(k));
  const header = (
    <div className="pageTitle">
      <h1>{w(page)}</h1>
    </div>
  );
  const query = (
    <input
      className="deskQuery"
      type="search"
      aria-label={t("Search", "Kërko")}
      placeholder={t("Search…", "Kërko…")}
      value={q}
      onChange={(e) => {
        search(e.target.value);
        offset(0);
      }}
    />
  );
  const pager = (n: number) =>
    !n ? (
      <p className="empty">{w("empty")}</p>
    ) : (
      <div className="pager">
        <small>
          {start + 1}–{Math.min(n, start + 10)} / {n}
        </small>
        <button disabled={!start} onClick={() => offset(start - 10)}>
          {t("Previous", "Kthehu")}
        </button>
        <button disabled={start + 10 >= n} onClick={() => offset(start + 10)}>
          {t("Next", "Vazhdo")}
        </button>
      </div>
    );
  if (page === "alerts") {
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
          <a href={r ? "#impact/" + r.replacement : "#case/" + c.id}>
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
          </a>
          <div>
            {r && (
              <a href={"#entry/" + r.replacement}>
                {r.outcome
                  ? w("resolved")
                  : w(r.acknowledgement ? "reassess" : "ack")}{" "}
                <ArrowRight />
              </a>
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
  if (page === "audit" && user.role === "admin") {
    const rows = d.security.filter((x) =>
      match(x.action, d.users.find((u) => u.id === x.actor)?.handle, x.stamp),
    );
    return (
      <>
        {header}
        {query}
        <section className="deskPanel">
          {rows.slice(start, start + 10).map((a, i) => (
            <div className="item" key={i}>
              <ShieldCheck />
              <div>
                <b>{w(a.action === "signin" ? "signinEvent" : a.action)}</b>
                <small>{time(a.stamp)}</small>
              </div>
              {d.users.find((u) => u.id === a.actor)?.handle || "—"}
            </div>
          ))}
          {pager(rows.length)}
        </section>
      </>
    );
  }
  if (page === "network" && user.role !== "citizen") {
    const c = d.cases.find((c) => c.id === caseId),
      change = d.reviews.find((r) => r.cid === caseId);
    return (
      <>
        {header}
        <label>
          {w("cases")}
          <select value={caseId} onChange={(e) => choose(+e.target.value)}>
            {d.cases.map((c) => (
              <option key={c.id} value={c.id}>
                {code(c.id)} · {c.title}
              </option>
            ))}
          </select>
        </label>
        {c ? (
          <>
            <div className="rowtitle">
              <a href={"#case/" + c.id}>
                {c.name} · {c.title}
                <ArrowRight />
              </a>
            </div>
            {change && (
              <Trace key={change.replacement} id={change.replacement} />
            )}
            <section className="deskPanel">
              <h2>{t("All record links", "Të gjitha lidhjet")}</h2>
              <CaseGraph key={c.id} c={c} />
            </section>
          </>
        ) : (
          <p>{w("empty")}</p>
        )}
      </>
    );
  }
  if (page === "registry" && user.role !== "citizen") {
    const rows = d.entries.filter((e) =>
      match(
        e.tar,
        e.checksum,
        e.issuer,
        w(e.kind),
        code(e.cid),
        "v" + e.version,
      ),
    );
    return (
      <>
        {header}
        <Health />
        {query}
        <div className="deskPanel">
          {rows.slice(start, start + 10).map((e) => {
            const checks = d.checks.filter((v) => v.entry === e.id);
            return (
              <a className="item regLine" href={"#entry/" + e.id} key={e.id}>
                <div>
                  <b>
                    {code(e.cid)} · {w(e.kind)} · v{e.version}
                  </b>
                  <code>{e.tar}</code>
                  <small>
                    {e.issuer} · {time(e.record.time)}
                  </small>
                </div>
                {checks.length ? (
                  <Tag value={checks[0].ok ? "matched" : "failed"} />
                ) : (
                  t("No checks", "Pa verifikim")
                )}
                <ArrowRight />
              </a>
            );
          })}
          {pager(rows.length)}
        </div>
      </>
    );
  }
  if (page === "documents") {
    const rows = d.activity.filter((a) => a.action === "evidence");
    return (
      <>
        {header}
        <section className="deskPanel">
          {rows.map((a) => (
            <a className="item regLine" href={"#case/" + a.cid} key={a.id}>
              <div>
                {code(a.cid)} · {a.body}
                <small>{time(a.stamp)}</small>
                <code>{a.sha256}</code>
              </div>
            </a>
          ))}
          {!rows.length && <p>{w("empty")}</p>}
        </section>
        <a href="#cases">
          {t(
            "Choose a case to add evidence",
            "Zgjidh një rast për të shtuar dëshmi",
          )}
          <ArrowRight />
        </a>
      </>
    );
  }
  if (page === "settings")
    return (
      <>
        {header}
        <section className="directory">
          <h1>{user.handle}</h1>
          <p>
            {user.organization} · {w(user.role)}
          </p>
        </section>
        <div className="deskPanel">
          <h2>{t("Your access", "Qasja jote")}</h2>
          <p>
            {user.role === "citizen"
              ? t(
                  "You can view your cases, add evidence and challenge a decision.",
                  "Mund të shohësh rastet e tua, të shtosh dëshmi dhe të kundërshtosh një vendim.",
                )
              : user.role === "admin"
                ? w("team")
                : t("Assigned cases only", "Vetëm rastet e caktuara")}
          </p>
          <p>{permissions[user.role]?.map(w).join(" · ")}</p>
          <a href="#sign">
            {t("Sign in with another account", "Hyr me një llogari tjetër")}
          </a>{" "}
          · <a href="#help">{w("help")}</a>
        </div>
        <Health />
      </>
    );
  return <p>{w("missing")}</p>;
}
