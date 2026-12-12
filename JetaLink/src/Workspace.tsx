import {
  Analytics,
  Compare,
  Overview,
  Trace,
  Queue,
  ResidentIntro,
} from "./Impact";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  FolderOpen,
  GitBranch,
  Search,
  ShieldCheck,
  Users,
  Plus,
  Landmark,
} from "lucide-react";
import {
  useApp,
  canCreate,
  types,
  permissions,
  active,
  status,
  api,
  code,
  date,
  time,
  type Case,
  type Entry,
} from "./model";
import { Item, Tag, FilePage, RecordPage } from "./Records";

function Cases({ rows }: { rows: Case[] }) {
  const { t, w } = useApp();
  return (
    <div className="table">
      <div className="tr head">
        <span>{t("Case / resident", "Rasti / banori")}</span>
        <span>{w("priority")}</span>
        <span>{t("Status", "Gjendja")}</span>
        <span>{t("Updated", "Përditësuar")}</span>
      </div>
      {rows.map((c) => (
        <a className="tr" href={"#case/" + c.id} key={c.id}>
          <div>
            <b>{c.title}</b>
            <small>
              {code(c.id)} · {c.name}
            </small>
          </div>
          <Tag value={c.priority} />
          <Tag value={c.state} />
          <small>{date(c.updated)}</small>
          <ChevronRight />
        </a>
      ))}
      {!rows.length && <p className="empty">{w("empty")}</p>}
    </div>
  );
}

export function Workspace({ page, id }: { page: string; id: number }) {
  const { data: d, t, w, open, run, refresh } = useApp();
  const [query, search] = useState(""),
    [filter, select] = useState(() =>
      page === "cases" ? location.hash.split("/")[1] || "" : "",
    ),
    [secondary, narrow] = useState(""),
    [sort, order] = useState("updated"),
    [offset, step] = useState(0);
  const user = d.user,
    admin = user.role === "admin",
    citizen = user.role === "citizen",
    issues = d.issues.filter((x) => !x.resolved),
    certs = d.entries.filter(
      (e) => types.includes(e.kind) && active(e, d.entries),
    ),
    residentName = (e: Entry) =>
      d.cases.find((c) => c.id === e.cid)?.name || "";
  const eligible =
    permissions[user.role] &&
    d.cases.some(
      (x) =>
        x.state === "open" &&
        d.assignments.some((l) => l.cid === x.id && l.org === user.org),
    );
  const action = (a: string) => (
    <button className="primary" onClick={() => open(a)}>
      <Plus />
      {w(a)}
    </button>
  );
  const add =
    canCreate(user) && d.people.length
      ? action("create")
      : canCreate(user)
        ? action("person")
        : eligible
          ? action("issue")
          : null;
  const find = (...items: unknown[]) =>
    query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((x) => items.join(" ").toLowerCase().includes(x));
  function tools(options: string[], sorting = false) {
    return (
      <div className="tools">
        <label className="search">
          <Search />
          <input
            type="search"
            placeholder={t("Search records…", "Kërko dokumente…")}
            aria-label={t("Search", "Kërko")}
            value={query}
            onChange={(e) => {
              search(e.target.value);
              step(0);
            }}
          />
        </label>
        {options.length > 0 && (
          <select
            aria-label={t("Filter", "Filtro")}
            value={filter}
            onChange={(e) => {
              select(e.target.value);
              step(0);
            }}
          >
            <option value="">{t("All records", "Të gjitha")}</option>
            {options.map((k) => (
              <option key={k} value={k}>
                {w(k)}
              </option>
            ))}
          </select>
        )}
        {sorting && (
          <select
            aria-label={
              page === "cases"
                ? w("priority")
                : t("Record status", "Gjendja e dokumentit")
            }
            value={secondary}
            onChange={(e) => {
              narrow(e.target.value);
              step(0);
            }}
          >
            <option value="">
              {page === "cases"
                ? t("All priorities", "Të gjitha prioritetet")
                : t("All statuses", "Të gjitha gjendjet")}
            </option>
            {(page === "cases"
              ? ["urgent", "high", "routine"]
              : [
                  "current",
                  "historical",
                  "revoked",
                  "expired",
                  "mismatch",
                  "review",
                ]
            ).map((k) => (
              <option key={k} value={k}>
                {w(k)}
              </option>
            ))}
          </select>
        )}
        {sorting && (
          <select
            aria-label={t("Sort", "Rendit")}
            value={sort}
            onChange={(e) => {
              order(e.target.value);
              step(0);
            }}
          >
            <option value="updated">{t("Last updated", "Të fundit")}</option>
            <option value="name">{t("Resident A–Z", "Banori A–Z")}</option>
            {page === "certificates" ? (
              <>
                <option value="issuer">
                  {t("Issuer A–Z", "Lëshuesi A–Z")}
                </option>
                <option value="expiry">
                  {t("Earliest expiry", "Skadimi më i afërt")}
                </option>
                <option value="old">
                  {t("Oldest first", "Më të vjetrat")}
                </option>
              </>
            ) : (
              <option value="priority">{w("priority")}</option>
            )}
          </select>
        )}
      </div>
    );
  }
  function pages(count: number) {
    return (
      <div className="pager">
        <small>
          {count ? offset + 1 : 0}–{Math.min(offset + 8, count)} / {count}
        </small>
        <button
          className="icon"
          aria-label={t("Previous", "Para")}
          disabled={!offset}
          onClick={() => step(offset - 8)}
        >
          <ChevronLeft />
        </button>
        <button
          className="icon"
          aria-label={t("Next", "Pas")}
          disabled={offset + 8 >= count}
          onClick={() => step(offset + 8)}
        >
          <ChevronRight />
        </button>
      </div>
    );
  }
  const title = (button?: React.ReactNode) => (
    <div className="pageTitle">
      <h1>{w(page)}</h1>
      <div className="actions">{button}</div>
    </div>
  );
  if (page === "case") {
    let c = d.cases.find((x) => x.id === id);
    return c ? <FilePage c={c} /> : <p>{w("missing")}</p>;
  }
  if (page === "entry") {
    let e = d.entries.find((x) => x.id === id);
    return e ? <RecordPage e={e} /> : <p>{w("missing")}</p>;
  }
  if (page === "cases") {
    const ranks = ["urgent", "high", "routine"];
    const rows = d.cases
      .filter(
        (c) =>
          (!filter || c.state === filter) &&
          (!secondary || secondary === c.priority) &&
          find(c.title, c.name, c.town, c.ref, c.organization, code(c.id)),
      )
      .sort((a, b) =>
        sort === "name"
          ? a.name.localeCompare(b.name)
          : sort === "priority"
            ? ranks.indexOf(a.priority) - ranks.indexOf(b.priority)
            : 0,
      );
    return (
      <>
        {title(canCreate(user) && add)}
        {tools(["open", "disputed", "review", "resolved", "archived"], true)}
        <Cases rows={rows.slice(offset, offset + 8)} />
        {pages(rows.length)}
      </>
    );
  }
  if (page === "certificates") {
    const phase = (e: Entry) =>
      d.reviews.some((r) => r.decision === e.id && !r.outcome)
        ? "review"
        : status(e, d.entries);
    const rows = d.entries
      .filter(
        (e) =>
          (!filter || e.kind === filter) &&
          (!secondary || phase(e) === secondary) &&
          find(
            e.issuer,
            e.tar,
            e.checksum,
            code(e.cid),
            e.kind,
            w(e.kind),
            residentName(e),
            e.record.body,
            "#" + e.id,
            "v" + e.version,
          ),
      )
      .sort((a, b) =>
        sort === "name"
          ? residentName(a).localeCompare(residentName(b))
          : sort === "issuer"
            ? a.issuer.localeCompare(b.issuer)
            : sort === "expiry"
              ? (a.record.expires || "9999").localeCompare(
                  b.record.expires || "9999",
                )
              : sort === "old"
                ? a.id - b.id
                : b.id - a.id,
      );
    return (
      <>
        {title(eligible && action("issue"))}
        {tools([...types, "decision", "receipt", "finding"], true)}
        <div className="table ledger">
          <div className="tr head">
            <span>{t("Document / issuer", "Dokumenti / lëshuesi")}</span>
            <span>{w("citizen")}</span>
            <span>{t("Status", "Gjendja")}</span>
            <span>{t("Expires", "Skadon")}</span>
          </div>
          {rows.slice(offset, offset + 8).map((e) => (
            <a key={e.id} className="tr" href={"#entry/" + e.id}>
              <div>
                <b>
                  {w(e.kind)} · v{e.version}
                </b>
                <small>
                  #{e.id} · {e.issuer} · {date(e.record.time)}
                </small>
              </div>
              <div className="holder">
                {residentName(e)}
                <small>{code(e.cid)}</small>
              </div>
              <Tag value={phase(e)} />
              <small>{e.record.expires ? date(e.record.expires) : "—"}</small>
              <ChevronRight />
            </a>
          ))}
        </div>
        {!rows.length && <p className="empty">{w("empty")}</p>}
        {pages(rows.length)}
      </>
    );
  }
  if (page === "reviews") return <Queue />;
  if (page === "insights" && !citizen) return <Analytics />;
  if (page === "compare") return <Compare id={id} />;
  if (page === "impact")
    return (
      <>
        <a href="#reviews" className="back">
          {w("reviews")} / {w("impact")}
        </a>
        <h1>{w("reviews")}</h1>
        <Trace id={id} />
      </>
    );
  if (page === "people" && canCreate(user)) {
    const rows = d.people.filter((x) => find(x.name, x.ref, x.town));
    return (
      <>
        {title(action("person"))}
        {tools([])}
        {rows.slice(offset, offset + 8).map((p) => (
          <div className="item" key={p.id}>
            <span className="avatar">{p.name[0]}</span>
            <div>
              <b>{p.name}</b>
              <small>
                {p.ref} · {p.town}
              </small>
            </div>
            <button
              className="outline"
              onClick={() => open("create", undefined, p.id)}
            >
              {w("create")}
            </button>
          </div>
        ))}
        {pages(rows.length)}
      </>
    );
  }
  if (page === "team" && admin)
    return (
      <>
        {title(
          <>
            {action("org")}
            {action("user")}
          </>,
        )}
        {tools([])}
        {d.orgs
          .filter((o) =>
            find(
              o.name,
              w(o.role),
              ...d.users.filter((u) => u.org === o.id).map((u) => u.handle),
            ),
          )
          .map((o) => (
            <section className="office" key={o.id}>
              <h3>
                <Landmark />
                {o.name} · {w(o.role)}
              </h3>
              <p className="abilities">
                {permissions[o.role]?.length
                  ? t("Can issue", "Mund të lëshojë") +
                    " · " +
                    permissions[o.role].map(w).join(", ")
                  : o.role === "admin"
                    ? t(
                        "Accounts, organizations and case assignments",
                        "Llogaritë, organizatat dhe caktimet",
                      )
                    : o.role === "verifier"
                      ? t(
                          "Read and verify assigned cases",
                          "Lexon dhe verifikon rastet e caktuara",
                        )
                      : o.role === "citizen"
                        ? t(
                            "Personal records, evidence and appeals",
                            "Dokumentet personale, dëshmitë dhe ankesat",
                          )
                        : t(
                            "Decisions and reviews for assigned cases",
                            "Vendime dhe shqyrtime të rasteve të caktuara",
                          )}
              </p>
              {d.users
                .filter((u) => u.org === o.id)
                .map((u) => (
                  <div key={u.id} className="item">
                    <span className="avatar">
                      {u.handle.charAt(0).toUpperCase()}
                    </span>
                    <b>{u.handle}</b>
                    <span className={u.enabled ? "tag green" : "tag rose"}>
                      {u.enabled
                        ? t("Enabled", "Aktive")
                        : t("Disabled", "Joaktive")}
                    </span>
                    {u.id !== user.id && (
                      <button
                        className="outline"
                        onClick={() => {
                          if (
                            confirm(
                              t(
                                "Change access and end active sessions?",
                                "Ndrysho qasjen dhe mbyll seancat?",
                              ),
                            )
                          )
                            run(async () => {
                              await api("access", {
                                user: u.id,
                                enabled: !u.enabled,
                              });
                              await refresh();
                            });
                        }}
                      >
                        {u.enabled
                          ? t("Disable account", "Çaktivizo")
                          : t("Enable account", "Aktivizo")}
                      </button>
                    )}
                  </div>
                ))}
            </section>
          ))}
      </>
    );
  if (page === "alerts")
    return (
      <>
        {title(
          <button
            className="outline"
            disabled={!d.alerts.some((a) => !a.seen)}
            onClick={() =>
              run(async () => {
                await api("seen", {});
                await refresh();
              })
            }
          >
            <CheckCheck />
            {t("Mark all read", "Shëno të lexuara")}
          </button>,
        )}
        {d.alerts.slice(offset, offset + 8).map((a) => (
          <a key={a.id} className="item" href={"#case/" + a.cid}>
            <Bell />
            <div>
              <b>
                {code(a.cid)} · {w("did_" + a.action)}
              </b>
              <small>{time(a.stamp)}</small>
            </div>
            {!a.seen && <span className="tag">{t("New", "E re")}</span>}
            <ChevronRight />
          </a>
        ))}
        {pages(d.alerts.length)}
      </>
    );
  const activeCases = d.cases.filter(
    (x) => !["resolved", "archived"].includes(x.state),
  );
  const metrics: [typeof Users, string, number, string][] = [
    [
      FolderOpen,
      t("Active cases", "Raste aktive"),
      activeCases.length,
      "cases",
    ],
    [
      FileCheck2,
      t("Certificates", "Certifikata"),
      certs.length,
      "certificates",
    ],
    [
      GitBranch,
      t("Pending reviews", "Rishqyrtime"),
      d.reviews.filter((r) => !r.outcome).length + issues.length,
      "reviews",
    ],
    [
      ShieldCheck,
      t("Integrity checks", "Verifikime"),
      d.checks.length,
      "insights",
    ],
  ];
  const breakdown = ["open", "disputed", "review", "resolved", "archived"]
    .map((k) => ({ k, n: d.cases.filter((c) => c.state === k).length }))
    .filter((s) => s.n);
  const greeting = citizen
    ? t("My records", "Dokumentet e mia")
    : user.role === "verifier"
      ? t("Verification desk", "Zyra e verifikimit")
      : t("Operations overview", "Përmbledhja e punës");
  return (
    <>
      <div className="pageTitle">
        <div>
          <h1>{greeting}</h1>
          <p>
            {citizen
              ? t(
                  "Open a case to add evidence or appeal a decision.",
                  "Hap rastin për të shtuar dëshmi ose për t’u ankuar.",
                )
              : user.organization + " · " + w(user.role)}
          </p>
        </div>
        {add}
      </div>
      {citizen ? (
        <div className="notice">
          <ShieldCheck />
          {t(
            "Your records are fictional. This portal does not connect to eKosova or change benefits.",
            "Dokumentet janë imagjinare. Portali nuk lidhet me eKosova dhe nuk ndryshon përfitimet.",
          )}
        </div>
      ) : (
        <div className="metrics">
          {metrics.map(([I, label, n, to]) => (
            <a href={"#" + to} key={label}>
              <span>
                <I />
                {label}
              </span>
              <strong>{n}</strong>
              <ArrowUpRight />
            </a>
          ))}
        </div>
      )}
      {citizen ? <ResidentIntro /> : <Overview />}
      {!citizen && breakdown.length > 0 && (
        <div className="breakdown">
          <div className="track" aria-hidden="true">
            {breakdown.map(({ k, n }) => (
              <i key={k} className={k} style={{ flex: n }} />
            ))}
          </div>
          {breakdown.map(({ k, n }) => (
            <a href={"#cases/" + k} key={k}>
              <i className={k} />
              {w(k)} <b>{n}</b>
            </a>
          ))}
        </div>
      )}
      <div className="rowtitle">
        <h2>
          {citizen
            ? t("My cases", "Rastet e mia")
            : t("Recent cases", "Rastet e fundit")}
        </h2>
        <a href="#cases">
          {w("cases")}
          <ArrowRight />
        </a>
      </div>
      <Cases rows={d.cases.slice(0, 5)} />
      <div className="columns">
        <div>
          <div className="rowtitle">
            <h2>
              {citizen
                ? w("certificates")
                : t("Recent records", "Dokumentet e fundit")}
            </h2>
          </div>
          {(citizen ? certs : d.entries.slice(0, 5)).map((e) => (
            <Item key={e.id} e={e} />
          ))}
        </div>
        <div>
          <div className="rowtitle">
            <h2>{t("Recent activity", "Aktiviteti i fundit")}</h2>
          </div>
          {d.activity.slice(0, 5).map((x) => (
            <a key={x.id} className="activity" href={"#case/" + x.cid}>
              <span className="dot" />
              <div>
                <b>
                  {w("did_" + x.action)} · {code(x.cid)}
                </b>
                <small>
                  {x.name} · {time(x.stamp)}
                </small>
              </div>
            </a>
          ))}
          {!d.activity.length && <p>{w("empty")}</p>}
        </div>
      </div>
    </>
  );
}
