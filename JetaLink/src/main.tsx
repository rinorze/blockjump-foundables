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
import { ChevronDown, Globe2, ChartNoAxesCombined } from "lucide-react";

const getRoute = () => location.hash.slice(1) || "home";
function App() {
  const [sq, lang] = useState(localStorage.lang === "sq"),
    [large, size] = useState(localStorage.large === "true");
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
    return () => removeEventListener("hashchange", onNav);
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
    localStorage.large = String(large);
    document.documentElement.classList.toggle("large", large);
  }, [route, sq, large]);
  useEffect(() => {
    const timer = setTimeout(() => say(""), 3500);
    return () => clearTimeout(timer);
  }, [msg]);
  const language = (
    <div className="locale">
      <Globe2 />
      <span aria-hidden="true">{sq ? "SQ" : "EN"}</span>
      <ChevronDown />
      <select
        value={sq ? "sq" : "en"}
        aria-label={t("Language", "Gjuha")}
        onChange={(e) => lang(e.target.value === "sq")}
      >
        <option value="en">English</option>
        <option value="sq">Shqip</option>
      </select>
    </div>
  );
  const zoom = (
    <button
      aria-pressed={large}
      aria-label={t("Larger text", "Tekst më i madh")}
      className="icon"
      onClick={() => size(!large)}
    >
      Aa
    </button>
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
    ...(d?.user.role !== "citizen" ? { insights: ChartNoAxesCombined } : {}),
    alerts: Bell,
    ...(d && canCreate(d.user) ? { people: Users } : {}),
    ...(d?.user.role === "admin" ? { team: Building2 } : {}),
  };
  const selected =
    page === "case"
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
          language={
            <>
              {zoom}
              {language}
            </>
          }
          logged={!!d}
          page={pub ? page : "sign"}
        />
      ) : (
        <div className={"layout " + (drawer ? "expanded" : "")}>
          {drawer && (
            <button
              className="veil"
              aria-label={w("cancel")}
              onClick={() => toggle(false)}
            />
          )}
          <aside className="rail">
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
            <div className="account">
              <span className="avatar">{d.user.handle[0].toUpperCase()}</span>
              <div>
                <b>{d.user.organization}</b>
                <small>
                  {d.user.handle} · {w(d.user.role)}
                </small>
              </div>
            </div>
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
                    href={"#" + k}
                    onClick={() => toggle(false)}
                    aria-current={k === selected ? "page" : undefined}
                  >
                    <I />
                    {w(k)}
                    {!!n && <b>{n}</b>}
                  </a>
                );
              })}
            </nav>
            <div className="railbottom">
              <a href="#verify">
                <ShieldCheck />
                {w("verify")}
              </a>
              <button
                onClick={() =>
                  run(async () => {
                    await api("logout", {});
                    set(undefined);
                    go("sign");
                  })
                }
              >
                <LogOut />
                {t("Sign out", "Dil")}
              </button>
              <button className="diagnostic" onClick={diagnostics}>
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
          <div className="surface">
            <div className="bar">
              <button
                className="mobile icon"
                aria-label={t("Menu", "Menyja")}
                onClick={() => toggle(true)}
              >
                <Menu />
              </button>
              <span className="crumb">
                Foundables
                <ChevronRight />
                {w(selected)}
              </span>
              <QuickFind key={route} />
              <span className="tag">
                {live
                  ? t("Local chain", "Zinxhir lokal")
                  : t("Simulation", "Simulim")}{" "}
                · {t("Fictional", "Imagjinar")}
              </span>
              {zoom}
              {language}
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
