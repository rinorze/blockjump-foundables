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
import { api, C, words, canCreate, type Work } from "./model";
import { sr } from "./serbian";
import { Logo } from "./Public";
import { Forms, type Modal } from "./Forms";
import { Header, Footer } from "./Landing";
import {
  paths,
  pathFor,
  useGo,
  workspaceFor,
  upgradeBookmark,
} from "./navigation";
import {
  createBrowserRouter,
  RouterProvider,
  Outlet,
  useLocation,
  useMatches,
  Link,
  Navigate,
} from "react-router-dom";
import { StepUpDialog } from "./national/kit";
import { pages } from "./pages";
import SignIn from "./pages/auth/SignIn";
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
import {
  ChevronDown,
  Globe2,
  ChartNoAxesCombined,
  BadgeCheck,
  Landmark,
  WalletCards,
  KeyRound,
} from "lucide-react";

function App() {
  type Lang = "en" | "sq" | "sr";
  const saved = localStorage.lang;
  const [lang, setLang] = useState<Lang>(
      saved === "en" || saved === "sr" ? saved : "sq",
    ),
    [compact, fold] = useState(localStorage.rail === "small");
  const t = (en: string, al: string) =>
      lang === "sq" ? al : lang === "sr" ? (sr[en] ?? en) : en,
    w = (key: string) => {
      const pair = words[key] || words[key.replace(/^did_/, "")];
      if (!pair) return key;
      return lang === "sq"
        ? pair[1]
        : lang === "sr"
          ? (sr[pair[0]] ?? pair[0])
          : pair[0];
    };
  const { pathname, search } = useLocation();
  const route = pathname + search;
  const go = useGo();
  const { page, pub } = useMatches().at(-1)!.handle as {
    page: string;
    pub: boolean;
  };
  const [d, set] = useState<Work>(),
    [mode, modeSet] = useState(""),
    [registry, status] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [msg, say] = useState(""),
    [drawer, toggle] = useState(false),
    [modal, display] = useState<Modal>();
  const live = mode === "live";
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
    Promise.all([api("health"), api("work").catch(() => undefined)])
      .then(([h, data]) => {
        modeSet(h.mode);
        set(data);
      })
      .catch(() => fail(w("connection")));
    return () => {
      window.removeEventListener("resize", resize);
    };
  }, []);
  useEffect(() => {
    toggle(false);
    display(undefined);
    fail("");
    window.scrollTo(0, 0);
  }, [route]);
  useEffect(() => {
    if (d && !pub && !registry) diagnostics();
  }, [d?.user.id, pub]);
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
  }, [d?.user.id, modal, busy, pub, lang]);
  useEffect(() => {
    document.documentElement.lang = lang === "sr" ? "sr-Latn" : lang;
    document.title =
      page === "home" ? "JetaLink · Foundables" : w(page) + " · JetaLink";
    localStorage.lang = lang;
    localStorage.rail = compact ? "small" : "wide";
  }, [route, lang, compact]);
  useEffect(() => {
    if (drawer)
      document.querySelector<HTMLButtonElement>(".brandrow button")?.focus();
  }, [drawer]);
  const language = (
    <details
      className="languages"
      key={route + "-" + lang}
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
          const selected = choices.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          const step = e.key === "ArrowDown" ? 1 : -1;
          const index =
            selected < 0
              ? step > 0
                ? 0
                : choices.length - 1
              : (selected + step + choices.length) % choices.length;
          choices[index].focus();
        }
      }}
    >
      <summary aria-label={t("Language", "Gjuha")}>
        <Globe2 />
        {lang.toUpperCase()}
        <ChevronDown />
      </summary>
      <div>
        {(
          [
            ["English", "en"],
            ["Shqip", "sq"],
            ["Srpski", "sr"],
          ] as const
        ).map(([s, code]) => (
          <button
            key={code}
            lang={code === "sr" ? "sr-Latn" : code}
            aria-pressed={code === lang}
            onClick={(e) => {
              setLang(code);
              e.currentTarget.closest("details")!.open = false;
            }}
          >
            {s}
            {code === lang && <Check />}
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
  const enter = workspaceFor(d?.user.role);
  if (d && page === "dashboard" && enter !== "dashboard")
    return <Navigate replace to={pathFor(enter)} />;
  const denied =
    d &&
    ((["admin", "audit"].includes(page) && d.user.role !== "admin") ||
      (["office", "team"].includes(page) &&
        d.user.role !== "admin" &&
        !d.user.manager) ||
      (["directory", "people"].includes(page) && !canCreate(d.user)) ||
      (["network", "registry", "insights"].includes(page) &&
        d.user.role === "citizen") ||
      (["issuance", "issued", "authority"].includes(page) &&
        d.user.role === "citizen") ||
      (["portal", "documents", "wallet"].includes(page) &&
        d.user.role !== "citizen"));
  // Staff of institutions in the national register work only in the credential engine.
  const links: Record<string, typeof Bell> =
    d?.user.role === "institution"
      ? { issuance: BadgeCheck, authority: Landmark, security: KeyRound }
      : {
          dashboard: LayoutDashboard,
          cases: FolderOpen,
          certificates: FileCheck2,
          reviews: GitBranch,
          ...(d?.user.role !== "citizen"
            ? {
                issuance: BadgeCheck,
                authority: Landmark,
                network: Network,
                insights: ChartNoAxesCombined,
                registry: Database,
              }
            : { wallet: WalletCards, documents: FileText }),
          alerts: Bell,
          security: KeyRound,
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
            : page === "issued"
              ? "issuance"
              : ["entry", "compare"].includes(page)
                ? "certificates"
                : ["admin", "portal"].includes(page)
                  ? "dashboard"
                  : page;
  return (
    <C.Provider
      value={{
        data: d!,
        error,
        t,
        w,
        lang,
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
        <div className="public">
          <Header
            page={pub ? page : "sign"}
            enter={enter}
            language={language}
          />
          <main className="wrap">
            {pub ? <Outlet key={route} /> : <SignIn />}
          </main>
          <Footer />
        </div>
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
            <Link
              to={paths.settings}
              title={d.user.organization}
              className="account"
            >
              <span className="avatar">{d.user.handle[0].toUpperCase()}</span>
              <div>
                <b>{d.user.organization}</b>
                <small>
                  {d.user.handle} ·{" "}
                  {d.user.role === "institution"
                    ? t("Institution staff", "Stafi i institucionit")
                    : w(d.user.role)}
                </small>
              </div>
            </Link>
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
                  <Link
                    key={k}
                    title={w(k)}
                    aria-label={w(k)}
                    to={pathFor(k === "dashboard" ? enter : k)}
                    onClick={() => toggle(false)}
                    aria-current={k === selected ? "page" : undefined}
                  >
                    <I />
                    <span>{w(k)}</span>
                    {!!n && <b>{n}</b>}
                  </Link>
                );
              })}
            </nav>
            <div className="railbottom">
              <Link
                to={paths.verify}
                title={w("verify")}
                aria-label={w("verify")}
              >
                <ShieldCheck />
                <span>{w("verify")}</span>
              </Link>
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
                <Link to={pathFor(enter)}>
                  {d.user.role === "citizen"
                    ? t("My portal", "Portali im")
                    : d.user.role === "admin"
                      ? t("Administration", "Administrimi")
                      : d.user.organization}
                </Link>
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

              <Link
                className="icon bell"
                to={paths.alerts}
                aria-label={w("alerts")}
              >
                <Bell />
                {!!d.alerts.find((a) => !a.seen) && <i />}
              </Link>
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
                  <Link to={paths.settings}>
                    {d.user.handle} · {w("settings")}
                  </Link>
                  <Link to={paths.sign}>
                    {t("Switch account", "Ndërro llogarinë")}
                  </Link>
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
              {denied ? (
                <p className="notice" role="alert">
                  {w("forbidden")}
                </p>
              ) : (
                <Outlet key={route + "-" + d.user.id} />
              )}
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
      <StepUpDialog />
    </C.Provider>
  );
}

// Shown only if a page throws. It avoids the app context, which may be the cause.
function Crash() {
  const lang =
    localStorage.lang === "en" || localStorage.lang === "sr"
      ? localStorage.lang
      : "sq";
  const [title, body, home] = {
    en: [
      "Something went wrong",
      "This page could not be displayed. Your data has not changed.",
      "Back to the start page",
    ],
    sq: [
      "Diçka shkoi keq",
      "Kjo faqe nuk mund të shfaqej. Të dhënat tuaja nuk ndryshuan.",
      "Kthehu në faqen kryesore",
    ],
    sr: [
      "Nešto nije u redu",
      "Ova stranica nije mogla da se prikaže. Vaši podaci nisu promenjeni.",
      "Nazad na početnu stranicu",
    ],
  }[lang as "en" | "sq" | "sr"];
  return (
    <main className="library" role="alert" style={{ padding: "48px 24px" }}>
      <div className="eyebrow">JetaLink</div>
      <h1>{title}</h1>
      <p>{body}</p>
      <p>
        <a href="/">{home}</a>
      </p>
    </main>
  );
}

upgradeBookmark();
const router = createBrowserRouter([
  { Component: App, children: pages, ErrorBoundary: Crash },
]);
createRoot(document.getElementById("root")!).render(
  <RouterProvider router={router} />,
);
