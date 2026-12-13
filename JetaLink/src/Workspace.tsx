import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  FolderOpen,
  GitBranch,
  Plus,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  active,
  canCreate,
  code,
  date,
  permissions,
  time,
  type Case,
  type Entry,
  types,
  useApp,
} from "./model";
import { Item, Tag } from "./Records";
import { Overview } from "./Impact";
import { pathFor, paths } from "./navigation";
import { Link, useSearchParams } from "react-router-dom";
export function Cases({ rows }: { rows: Case[] }) {
  const { t, w, data: d } = useApp();
  return (
    <div className="table">
      <div className="tr head">
        <span>{t("Case / resident", "Rasti / banori")}</span>
        <span>{w("priority")}</span>
        <span>{t("Status", "Gjendja")}</span>
        <span>{t("Updated", "Përditësuar")}</span>
      </div>
      {rows.map((c) => (
        <Link className="tr" to={pathFor("case/" + c.id)} key={c.id}>
          <div>
            <b>{c.title}</b>
            <small>
              {code(c.id)} · {c.name}{" "}
              {d.owners.some((o) => o.cid === c.id) &&
                " · @" + d.owners.find((o) => o.cid === c.id)?.handle}
            </small>
          </div>
          <Tag value={c.priority} />
          <Tag value={c.state} />
          <small>{date(c.updated)}</small>
          <ChevronRight />
        </Link>
      ))}
      {!rows.length && <p className="empty">{w("empty")}</p>}
    </div>
  );
}

export function useDirectory(page: string) {
  const [params] = useSearchParams();
  const { data: d, t, w, open, run, refresh } = useApp();
  const [query, search] = useState(""),
    [filter, select] = useState(params.get("status") || ""),
    [secondary, narrow] = useState(""),
    [sort, order] = useState("updated"),
    [offset, step] = useState(0);
  const [view, switchView] = useState(params.get("view") || "");
  const scopes = (choices: string[][]) => (
    <div className="scopes">
      {choices.map(([k, label]) => (
        <button
          key={k}
          aria-pressed={view === k}
          onClick={() => {
            switchView(k);
            step(0);
            select("");
            narrow("");
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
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
              if (e.target.value) switchView("");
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
  return {
    d,
    t,
    w,
    open,
    run,
    refresh,
    filter,
    secondary,
    sort,
    offset,
    view,
    scopes,
    user,
    admin,
    citizen,
    issues,
    certs,
    residentName,
    eligible,
    action,
    add,
    find,
    tools,
    pages,
    title,
  };
}
export function Activity() {
  const { citizen, w, t, certs, d } = useDirectory("dashboard");
  return (
    <>
      <div className="rowtitle">
        <h2>
          {citizen
            ? t("My cases", "Rastet e mia")
            : t("Recent cases", "Rastet e fundit")}
        </h2>
        <Link to={paths.cases}>
          {w("cases")}
          <ArrowRight />
        </Link>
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
            <Link key={x.id} className="activity" to={pathFor("case/" + x.cid)}>
              <span className="dot" />
              <div>
                <b>
                  {w("did_" + x.action)} · {code(x.cid)}
                </b>
                <small>
                  {x.name} · {time(x.stamp)}
                </small>
              </div>
            </Link>
          ))}
          {!d.activity.length && <p>{w("empty")}</p>}
        </div>
      </div>
    </>
  );
}

export function Operations({
  children,
  title,
}: {
  children?: React.ReactNode;
  title: string;
}) {
  const { d, t, w, certs, issues, add, user } = useDirectory("dashboard");
  const activeCases = d.cases.filter(
    (x) => !["resolved", "archived"].includes(x.state),
  );
  const metrics: [typeof Users, string, number, string][] = [
    [
      FolderOpen,
      t("Active cases", "Raste aktive"),
      activeCases.length,
      "cases/active",
    ],
    [
      FileCheck2,
      t("Certificates", "Certifikata"),
      certs.length,
      "certificates/latest",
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
  return (
    <>
      <div className="pageTitle">
        <div>
          <h1>{title}</h1>
          <p>{user.organization + " · " + w(user.role)} </p>
        </div>
        {add}
      </div>
      <div className="metrics">
        {metrics.map(([I, label, n, to]) => (
          <Link to={pathFor(to)} key={label}>
            <span>
              <I />
              {label}
            </span>
            <strong>{n}</strong>
            <ArrowUpRight />
          </Link>
        ))}
      </div>
      {children}
      <Overview />
      {breakdown.length > 0 && (
        <div className="breakdown">
          <div className="track" aria-hidden="true">
            {breakdown.map(({ k, n }) => (
              <i key={k} className={k} style={{ flex: n }} />
            ))}
          </div>
          {breakdown.map(({ k, n }) => (
            <Link to={pathFor("cases/" + k)} key={k}>
              <i className={k} />
              {w(k)} <b>{n}</b>
            </Link>
          ))}
        </div>
      )}
      <Activity />
    </>
  );
}
