import { useEffect, useState } from "react";
import { QuickFind } from "./QuickFind";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  FolderOpen,
  GitBranch,
  Users,
  Building2,
  FileCheck2,
  Bell,
  LogOut,
  RefreshCw,
  Menu,
  X,
  ShieldCheck,
  Check,
  ChevronRight,
  LoaderCircle,
} from "lucide-react";
import { api, C, words, go, canCreate, type Work } from "./model";
import { Logo, Public } from "./Public";
import { Forms, type Modal } from "./Forms";
import { Workspace } from "./Workspace";
import "@fontsource-variable/manrope";
import "@fontsource-variable/source-serif-4/wght-italic.css";
import "./style.css";
import "./experience.css";
import "./blue.css";
import {
  PanelLeft,
  Network,
  Database,
  Shield,
  UserRound,
  FileText,
} from "lucide-react";
import { ChevronDown, Globe2, ChartNoAxesCombined } from "lucide-react";

const getRoute = () => {
  const path = location.hash.slice(1);
  if (path === "portal") return "dashboard";
  if (path === "admin") return "team";
  if (path === "status") return "monitor";
  return path || "home";
};
function App() {
  const [sq, lang] = useState(localStorage.lang === "sq"),
    [compact, fold] = useState(localStorage.rail === "small");
  const t = (en: string, al: string) => (sq ? al : en),
    w = (key: string) =>
      (words[key] || words[key.replace(/^did_/, "")])?.[+sq] || key;
  const [route, navigate] = useState(getRoute),
    [page, num] = route.split("/");
  const [d, set] = useState<Work>(),
    [mode, modeSet] = useState(""),
    [registry, status] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [msg, say] = useState(""),
    [drawer, toggle] = useState(false),
    [modal, display] = useState<Modal>();
  const live = mode === "live",
    pub = [
      "home",
      "how",
      "verify",
      "pilot",
      "sign",
      "residents",
      "institutions",
      "help",
      "trust",
      "product",
      "solutions",
      "developers",
      "about",
      "contact",
      "privacy",
      "terms",
      "monitor",
      "accept",
    ].includes(page);
  async function refresh() {
    set(await api("work"));
  }
  async function diagnostics() {
    try {
      const info = await api("registry");
      status(
        info.chain ? "Anvil · " + info.chain + " · #" + info.block : "SQLite",
      );
    } catch {
      status("offline");
    }
  }
  async function run(fn: () => Promise<void>, message = "") {
    wait(true);
    fail("");
    say("");
    try {
      await fn();
      display(undefined);
      say(message);
    } catch (e) {
      const key = (e as Error).message;
      if (key === "signin") {
        display(undefined);
        set(undefined);
        go("sign");
      }
      fail(w(key));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    const resize = () => {
      if (window.innerWidth > 960) toggle(false);
    };
    window.addEventListener("resize", resize);
    const onNav = () => {
      navigate(getRoute());
      toggle(false);
      display(undefined);
      fail("");
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", onNav);
    Promise.all([api("health"), api("work").catch(() => undefined)])
      .then(([h, data]) => {
        modeSet(h.mode);
        set(data);
        diagnostics();
      })
      .catch(() => fail(w("connection")));
    return () => {
      removeEventListener("hashchange", onNav);
      window.removeEventListener("resize", resize);
    };
  }, []);
  // Refresh between offices without replacing an open form or its revision.
  useEffect(() => {
    if (!d || modal || busy || pub) return;
    let active = true;
    async function sync() {
      if (document.hidden) return;
      try {
        const next = await api<Work>("work");
        if (!active) return;
        if (next.user.id !== d?.user.id) {
          location.reload();
          return;
        }
        set(next);
      } catch (err) {
        if (!active) return;
        if ((err as Error).message === "signin") {
          set(undefined);
          go("sign");
        } else fail(w("connection"));
      }
    }
    const timer = setInterval(sync, 30000);
    window.addEventListener("focus", sync);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", sync);
    };
  }, [d?.user.id, modal, busy, pub, sq]);
  useEffect(() => {
    document.documentElement.lang = sq ? "sq" : "en";
    document.title =
      page === "home" ? "JetaLink · Foundables" : w(page) + " · JetaLink";
    localStorage.lang = sq ? "sq" : "en";
    localStorage.rail = compact ? "small" : "wide";
  }, [route, sq, compact]);
  useEffect(() => {
    if (drawer)
      document.querySelector<HTMLButtonElement>(".brandrow button")?.focus();
  }, [drawer]);
  const language = (
    <details
      className="languages"
      key={route + "-" + sq}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget))
          e.currentTarget.open = false;
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.currentTarget.open = false;
          e.currentTarget.querySelector("summary")?.focus();
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          e.currentTarget.open = true;
          const choices = Array.from(
            e.currentTarget.querySelectorAll("button"),
          );
          choices[
            (choices.indexOf(document.activeElement as HTMLButtonElement) + 1) %
              2
          ].focus();
        }
      }}
    >
      <summary aria-label={t("Language", "Gjuha")}>
        <Globe2 />
        {sq ? "SQ" : "EN"}
        <ChevronDown />
      </summary>
      <div>
        {["English", "Shqip"].map((s, i) => (
          <button
            key={s}
            lang={i ? "sq" : "en"}
            aria-pressed={!!i === sq}
            onClick={(e) => {
              lang(!!i);
              e.currentTarget.closest("details")!.open = false;
            }}
          >
            {s}
            {!!i === sq && <Check />}
          </button>
        ))}
      </div>
    </details>
  );
  if (!mode)
    return (
      <main className="narrow">
        <Logo />
        <p>{error || t("Opening workspace…", "Po hapet…")}</p>
        {error && (
          <button onClick={() => location.reload()}>
            {t("Retry", "Provo përsëri")}
          </button>
        )}
      </main>
    );
  const links: Record<string, typeof Bell> = {
    dashboard: LayoutDashboard,
    cases: FolderOpen,
    certificates: FileCheck2,
    reviews: GitBranch,
    ...(d?.user.role !== "citizen"
      ? { network: Network, insights: ChartNoAxesCombined, registry: Database }
      : { documents: FileText }),
    alerts: Bell,
    ...(d && canCreate(d.user) ? { people: Users } : {}),
    ...(d?.user.role === "admin"
      ? { team: Building2, audit: Shield }
      : d?.user.manager
        ? { team: Building2 }
        : {}),
  };
  const selected =
    page === "office"
      ? "team"
      : page === "directory"
        ? "people"
        : page === "case"
          ? "cases"
          : page === "impact"
            ? "reviews"
            : ["entry", "compare"].includes(page)
              ? "certificates"
              : page;
  return (
    <C.Provider
      value={{
        data: d!,
        error,
        t,
        w,
        open: (a, cid, id) => {
          fail("");
          display({ a, cid, id });
        },
        refresh,
        busy,
        run,
        live,
      }}
    >
      {pub || !d ? (
        <Public
          language={<>{language}</>}
          logged={!!d}
          page={pub ? page : "sign"}
        />
      ) : (
        <div
          className={
            "layout " +
            (compact ? "fold " : "") +
            (d.user.role === "citizen" ? "personal " : "") +
            (drawer ? "expanded" : "")
          }
        >
          {drawer && (
            <button
              className="veil"
              aria-label={w("cancel")}
              onClick={() => toggle(false)}
            />
          )}
          <aside
            className="rail"
            aria-label={t("Workspace", "Hapësira")}
            onKeyDown={(e) => {
              if (e.key === "Escape") toggle(false);
            }}
          >
            <div className="brandrow">
              <Logo />
              <button
                className="mobile icon"
                aria-label={w("cancel")}
                onClick={() => toggle(false)}
              >
                <X />
              </button>
            </div>
            <a href="#settings" title={d.user.organization} className="account">
              <span className="avatar">{d.user.handle[0].toUpperCase()}</span>
              <div>
                <b>{d.user.organization}</b>
                <small>
                  {d.user.handle} · {w(d.user.role)}
                </small>
              </div>
            </a>
            <nav>
              {Object.entries(links).map(([k, I]) => {
                const n =
                  k === "alerts"
                    ? d.alerts.filter((x) => !x.seen).length
                    : k === "reviews"
                      ? d.reviews.filter((x) => !x.outcome).length +
                        d.issues.filter((x) => !x.resolved).length
                      : 0;
                return (
                  <a
                    key={k}
                    title={w(k)}
                    aria-label={w(k)}
                    href={"#" + k}
                    onClick={() => toggle(false)}
                    aria-current={k === selected ? "page" : undefined}
                  >
                    <I />
                    <span>{w(k)}</span>
                    {!!n && <b>{n}</b>}
                  </a>
                );
              })}
            </nav>
            <div className="railbottom">
              <a href="#verify" title={w("verify")} aria-label={w("verify")}>
                <ShieldCheck />
                <span>{w("verify")}</span>
              </a>
              <button
                aria-label={t("Sign out", "Dil")}
                title={t("Sign out", "Dil")}
                onClick={() =>
                  run(async () => {
                    await api("logout", {});
                    set(undefined);
                    go("sign");
                  })
                }
              >
                <LogOut />
                <span>{t("Sign out", "Dil")}</span>
              </button>
              <button
                aria-label={w("monitor") + " " + registry}
                title={w("monitor") + " " + registry}
                className="diagnostic"
                onClick={diagnostics}
              >
                <i
                  className={!registry || registry === "offline" ? "red" : ""}
                />
                <span>
                  {live ? "Compellio" : t("Simulation", "Simulim")}
                  <small>
                    {registry === "offline"
                      ? t("Unavailable", "Pa lidhje")
                      : registry || t("Checking…", "Duke verifikuar…")}
                  </small>
                </span>
                <RefreshCw />
              </button>
            </div>
          </aside>
          <div className="surface" inert={drawer || undefined}>
            <div className="bar">
              <button
                className="icon toggleRail"
                aria-label={t("Toggle sidebar", "Ndrysho menynë anësore")}
                aria-expanded={!compact}
                onClick={() => fold(!compact)}
              >
                <PanelLeft />
              </button>
              <button
                className="mobile icon"
                aria-label={t("Menu", "Menyja")}
                onClick={() => toggle(true)}
              >
                <Menu />
              </button>
              <span className="crumb">
                <a href="#dashboard">
                  {d.user.role === "citizen"
                    ? t("My portal", "Portali im")
                    : d.user.role === "admin"
                      ? t("Administration", "Administrimi")
                      : d.user.organization}
                </a>
                <ChevronRight />
                {w(selected)}
              </span>
              <QuickFind key={"search-" + route} />
              <span className="tag">
                {live
                  ? t("Local chain", "Zinxhir lokal")
                  : t("Simulation", "Simulim")}{" "}
                · {t("Fictional", "Imagjinar")}
              </span>

              <a className="icon bell" href="#alerts" aria-label={w("alerts")}>
                <Bell />
                {!!d.alerts.find((a) => !a.seen) && <i />}
              </a>
              {language}
              <details
                className="languages"
                key={"profile-" + route}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.currentTarget.open = false;
                    e.currentTarget.querySelector("summary")?.focus();
                  }
                }}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget))
                    e.currentTarget.open = false;
                }}
              >
                <summary aria-label={w("settings")}>
                  <UserRound />
                </summary>
                <div>
                  <a href="#settings">
                    {d.user.handle} · {w("settings")}
                  </a>
                  <a href="#sign">{t("Switch account", "Ndërro llogarinë")}</a>
                  <button
                    onClick={() =>
                      run(async () => {
                        await api("logout", {});
                        set(undefined);
                        go("sign");
                      })
                    }
                  >
                    {w("logout")}
                  </button>
                </div>
              </details>
              <button
                aria-label={t("Refresh", "Rifresko")}
                className="icon"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await refresh();
                    await diagnostics();
                  })
                }
              >
                <RefreshCw />
              </button>
            </div>
            <main className="work">
              <Workspace
                key={route + "-" + d.user.id}
                page={page}
                id={Number(num)}
              />
            </main>
          </div>
        </div>
      )}
      {modal && d && (
        <Forms
          modal={modal}
          close={() => {
            display(undefined);
            fail("");
          }}
        />
      )}
      {!modal &&
        ((page !== "sign" && d) || !error || (pub && page !== "sign")) &&
        (error || msg || busy) && (
          <div
            className={"toast " + (error ? "error" : "")}
            role={error ? "alert" : "status"}
          >
            {busy ? <LoaderCircle className="spin" /> : !error && <Check />}
            {error || msg || t("Working…", "Duke punuar…")}
            {error && (
              <button aria-label={w("cancel")} onClick={() => fail("")}>
                <X />
              </button>
            )}
          </div>
        )}
    </C.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
