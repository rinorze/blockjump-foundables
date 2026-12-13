import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";
import { active, api, code, time, types, useApp } from "./model";
import { Item, Tag } from "./Records";
import { pathFor, paths } from "./navigation";
import { Link } from "react-router-dom";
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
            set(r.token);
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
          {t("Private invitation code", "Kodi privat i ftesës")}
          <span>{location.origin + paths.accept}</span>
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
      <Link className="back" to={office ? paths.team : paths.people}>
        ← {w(office ? "team" : "people")}
      </Link>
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
              <Link className="item" to={pathFor("case/" + c.id)} key={c.id}>
                <div>
                  <b>{c.title}</b>
                  <small>{code(c.id)}</small>
                </div>
                <Tag value={c.state} />
              </Link>
            ))}
          </div>
          <div className="deskPanel">
            <h2>{w("reviews")}</h2>
            {tasks.map((r) => (
              <Link
                className="item"
                to={pathFor("impact/" + r.replacement)}
                key={r.id}
              >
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
              </Link>
            ))}
            {d.issues
              .filter((i) => linked(i.cid))
              .map((i) => (
                <Link
                  className="item"
                  key={"i" + i.id}
                  to={pathFor("case/" + i.cid)}
                >
                  {w(i.kind)}
                  <Tag value={i.resolved ? "resolved" : "open"} />
                </Link>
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
              <Link
                to={pathFor("case/" + a.cid)}
                className="activity"
                key={a.id}
              >
                <Clock3 />
                <div>
                  {w("did_" + a.action)}
                  <small>
                    {time(a.stamp)} · {a.name}
                  </small>
                </div>
              </Link>
            ))}
            {!events.length && <p>{w("empty")}</p>}
          </section>
        </div>
      </div>
    </>
  );
}

export function useDesk(page: string) {
  const { t, w, data: d, run, busy, refresh } = useApp(),
    user = d.user;
  const [q, search] = useState(""),
    [filter, set] = useState(""),
    [start, offset] = useState(0);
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
  return {
    t,
    w,
    d,
    run,
    busy,
    refresh,
    user,
    filter,
    set,
    start,
    offset,
    match,
    header,
    query,
    pager,
  };
}
