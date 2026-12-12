import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Globe,
  Languages,
  Landmark,
  HeartPulse,
  UsersRound,
  Network,
  ShieldCheck,
  History,
  Settings,
  Activity,
  FolderOpen,
  FileCheck2,
  UserRound,
  Menu,
  X,
  RefreshCcw,
  LockKeyhole,
  TriangleAlert,
  Download,
  ScanLine,
  BookOpen,
  Building2,
  ClipboardCheck,
  CheckCircle2,
  Clock3,
} from "lucide-react";
import { City } from "./City";
import {
  api,
  download,
  words,
  past,
  type State,
  type Proof,
  type Entry,
} from "./model";
import "@fontsource-variable/manrope";
import "./style.css";

const icons: Record<string, typeof Globe> = {
  case: FolderOpen,
  network: Network,
  history: History,
  verify: ScanLine,
  registry: Activity,
  settings: Settings,
  health: HeartPulse,
  pension: Landmark,
  social: UsersRound,
  civil: Building2,
  consular: Globe,
  citizen: UserRound,
  overview: BookOpen,
};
const offices = ["pension", "health", "civil", "social", "consular"];
const route = () => location.hash.slice(1) || "home";
function Logo() {
  return (
    <a className="logo" href="#home">
      <svg
        width="40"
        height="40"
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
      >
        <g transform="rotate(40 20 20)" strokeWidth="5.7">
          <rect x="12" y="3" width="16" height="22" rx="8" stroke="#118774" />
          <rect x="12" y="15" width="16" height="22" rx="8" stroke="#0d4344" />
          <path d="M12 15v2q0 7 7 8" stroke="#118774" />
        </g>
      </svg>
      JetaLink
    </a>
  );
}
function App() {
  const [sq, lang] = useState(localStorage.lang === "sq"),
    t = (en: string, al: string) => (sq ? al : en),
    w = (key: string) => words[key]?.[+sq] || key;
  const [page, setPage] = useState(route),
    [s, update] = useState<State>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [menu, toggle] = useState(false);
  const [chosen, pick] = useState(0),
    [json, edit] = useState(""),
    [proof, show] = useState<Proof & { checkedId: number; copy: string }>(),
    [ref, setRef] = useState("KS-014"),
    [channel, setChannel] = useState("mobile"),
    [reviewed, review] = useState(false),
    [translated, translate] = useState(false),
    [diag, probe] = useState<{ chain?: number; block?: number }>(),
    [large, enlarge] = useState(localStorage.large === "true");
  const go = (p: string) => {
    location.hash = p;
    toggle(false);
  };
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function refresh() {
    update(await api("state"));
  }
  useEffect(() => {
    run(refresh);
    const nav = () => {
      setPage(route());
      toggle(false);
      review(false);
      translate(false);
      fail("");
      window.scrollTo(0, 0);
      document.querySelector("main")?.focus();
    };
    addEventListener("hashchange", nav);
    return () => removeEventListener("hashchange", nav);
  }, []);
  useEffect(() => {
    document.documentElement.lang = sq ? "sq" : "en";
    localStorage.lang = sq ? "sq" : "en";
    document.title = w(page) + " · JetaLink";
    document.documentElement.style.fontSize = large ? "118%" : "100%";
    localStorage.large = String(large);
  }, [sq, large, page]);
  const selected = s?.events.find((e) => e.id === chosen) || s?.events.at(-1);
  useEffect(() => {
    edit(JSON.stringify(selected?.record, null, 2) || "");
    show(undefined);
  }, [selected?.id, page]);
  const live = s?.mode === "live",
    publicPage = page === "home" || page === "overview";
  const badge = (
    <span className={"badge " + (live ? "" : "demo")}>
      <i />
      {live
        ? t("Compellio · local chain", "Compellio · zinxhir lokal")
        : t("Demo · no blockchain", "Demo · pa zinxhir")}
    </span>
  );
  function link(p: string, arrow = false) {
    const Icon = icons[p];
    return (
      <a
        key={p}
        href={"#" + p}
        aria-current={page === p ? "page" : undefined}
        onClick={() => toggle(false)}
      >
        {Icon && <Icon />}
        {w(p)}
        {arrow && <ChevronRight />}
      </a>
    );
  }
  const langBtn = (
    <button
      className="quiet"
      onClick={() => lang(!sq)}
      aria-label={t("Switch to Albanian", "Kalo në anglisht")}
    >
      <Languages />
      {sq ? "EN" : "SQ"}
    </button>
  );
  const warning = error && (
    <div className="notice warn" role="alert">
      {error}{" "}
      <button className="quiet" onClick={() => run(refresh)}>
        <RefreshCcw />
        {t("Refresh", "Rifresko")}
      </button>
    </div>
  );
  if (!s) return <main>{warning || "JetaLink …"}</main>;
  const state = s;
  const { events, life, decision, notice, todo, status, roles } = s,
    next = todo[0],
    done = !next,
    conflict = notice && !decision,
    corrected = decision?.action === "correct",
    mismatch = notice?.record.mismatch;
  const phase = done
    ? t("Case reconciled", "Rasti u mbyll")
    : conflict
      ? t("Civil review required", "Kërkohet shqyrtim civil")
      : decision
        ? w(past[decision.action])
        : life
          ? w(status)
          : t("Ready to issue", "Gati për lëshim");
  const statusClass =
    conflict || status === "expired" || status === "revoked" ? "warn" : "";
  const demoLabel = t(
    "Fictional case · Simulated institutions",
    "Rast imagjinar · Institucione të simuluara",
  );
  const date = (x: string) =>
    new Date(x).toLocaleDateString(sq ? "sq-AL" : "en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const time = (x: string) => new Date(x).toLocaleTimeString("en-GB");
  function action(a: string) {
    run(async () => {
      if (["reset", "revoke", "confirm"].includes(a) && !confirm(w(a) + "?"))
        return;
      const { ticket } = await api("rehearsal", { role: roles[a] });
      const updated = await api(
        "action",
        {
          action: a,
          run: state.run,
          revision: events.length,
          reference: ref,
          channel,
          reviewed,
          translation: translated,
        },
        ticket,
      );
      update(updated);
      pick(0);
      review(false);
      translate(false);
      setRef("KS-014");
      go("case");
    });
  }
  const steps = [
    t("Proof of life", "Dëshmia e jetës"),
    t("Notification", "Njoftimi"),
    t("Civil decision", "Vendimi civil"),
    t("Acknowledgements", "Konfirmimet"),
  ];
  const progress = done ? 4 : decision ? 3 : notice ? 2 : life ? 1 : 0;
  const strip = (
    <ol className="steps">
      {steps.map((x, i) => (
        <li
          key={x}
          className={
            i < progress ? "complete" : i === progress ? "current" : ""
          }
        >
          <b>{i < progress ? <Check /> : i + 1}</b>
          {x}
        </li>
      ))}
    </ol>
  );
  const alert = (
    <div className={"notice " + statusClass}>
      {conflict ? <TriangleAlert /> : <LockKeyhole />}
      <div>
        <strong>
          {conflict
            ? t("Automatic action blocked", "Veprimi automatik u bllokua")
            : t("No payment changes", "Pa ndryshime në pagesa")}
        </strong>
        <div>
          {conflict
            ? mismatch
              ? t(
                  "Identity mismatch. A medical notice cannot establish a civil death.",
                  "Identiteti nuk përputhet. Njoftimi mjekësor nuk vërteton vdekjen civile.",
                )
              : t(
                  "The same reference appears on both records. A registrar must check the event and its timing.",
                  "Referenca është e njëjtë. Zyrtari duhet të shqyrtojë ngjarjen dhe kohën.",
                )
            : t(
                "Only an authorised officer can decide eligibility. This rehearsal never moves funds.",
                "Vetëm zyrtari i autorizuar vendos për kriteret. Kjo provë nuk lëviz para.",
              )}
        </div>
      </div>
    </div>
  );
  const identity = (
    <div className="identity">
      <span className="avatar">LH</span>
      <div>
        <strong>Lule Hoxha</strong>
        <small>
          KS-041 · Prizren ·{" "}
          {t("Basic old-age pension", "Pensioni bazik i moshës")}
        </small>
      </div>
      <span className={"badge " + statusClass}>{phase}</span>
    </div>
  );
  function evidence(e: Entry) {
    return (
      <button
        className="row"
        key={e.id}
        onClick={() => {
          pick(e.id);
          go("verify");
        }}
      >
        <span className="tile">
          <FileCheck2 />
        </span>
        <span>
          <strong>{w(past[e.action])}</strong>
          <small>
            {w(e.record.role)} · {time(e.record.time)} · v{e.version}
          </small>
        </span>
        <ChevronRight />
      </button>
    );
  }
  const sources = (
    <div className="sources">
      <div>
        <small>{steps[0]}</small>
        <b>KS-041 · {w(status)}</b>
        {life?.record.until && (
          <small>
            {t("Due", "Afati")} {date(life.record.until)} ·{" "}
            {life.record.channel === "mobile"
              ? t("Home visit", "Vizitë në shtëpi")
              : t("Office", "Zyrë")}
          </small>
        )}
      </div>
      {notice && (
        <div className={mismatch ? "warn" : ""}>
          <small>{w("notified")}</small>
          <b>{notice.record.reference}</b>
          <small>
            {mismatch
              ? t("Different reference", "Referencë tjetër")
              : t("Same reference", "E njëjta referencë")}
          </small>
        </div>
      )}
    </div>
  );
  const nextBtn = next ? (
    <button className="primary" onClick={() => go(roles[next])}>
      {w(next)}
      <ArrowRight />
    </button>
  ) : (
    <button className="primary" onClick={() => go("verify")}>
      {w("verify")}
      <ScanLine />
    </button>
  );
  function officeStatus(role: string) {
    const finished = events.find(
      (e) => e.record.role === role && decision && e.id > decision.id,
    );
    if (finished) return w(past[finished.action]);
    if (role === "civil" && decision) return w(past[decision.action]);
    if (decision && ["social", "health", "pension"].includes(role))
      return t("Delivered · pending", "Dërguar · në pritje");
    if (conflict && role === "civil")
      return t("Review required", "Për shqyrtim");
    const e = events.filter((e) => e.record.role === role).at(-1);
    return e ? w(past[e.action]) : t("Waiting", "Në pritje");
  }
  const graph = (
    <div className="graph">
      <svg viewBox="0 0 600 310" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M100 60H300V250M500 60H300M100 250H500"
          fill="none"
          stroke="#75aea6"
          strokeWidth="2"
          strokeDasharray="5 4"
        />
      </svg>
      {["health", "civil", "pension", "consular", "citizen", "social"].map(
        (o) => {
          const I = icons[o];
          return (
            <a
              key={o}
              href={"#" + o}
              className={roles[next] === o ? "active" : ""}
            >
              <I />
              <strong>{w(o)}</strong>
              <small>
                {o === "citizen"
                  ? "eKosova · " + t("simulated", "simulim")
                  : officeStatus(o)}
              </small>
            </a>
          );
        },
      )}
    </div>
  );
  const workspace = (
    <>
      {identity}
      {strip}
      <div className="columns">
        <section className="panel">
          <h2>
            {conflict
              ? t("Reconcile evidence", "Pajto provat")
              : done
                ? t("All responses received", "Të gjitha përgjigjet u morën")
                : t("Next decision", "Vendimi i radhës")}
          </h2>
          {life && sources}
          {alert}
          {decision && (
            <p>
              {t("Acknowledgements", "Konfirmimet")} · {3 - todo.length}/3
            </p>
          )}
          {!done && <small>{w(roles[next])}</small>}
          {nextBtn}
        </section>
        <section className="panel">
          <h2>{w("history")}</h2>
          {!events.length && (
            <p>
              {t(
                "Issue the first certificate to start the timeline.",
                "Lësho certifikatën e parë për të nisur historikun.",
              )}
            </p>
          )}
          {events.slice(-3).reverse().map(evidence)}
          {link("history", true)}
          {link("network", true)}
        </section>
      </div>
    </>
  );
  function desk() {
    const options = todo.filter((a) => roles[a] === page);
    return (
      <>
        {identity}
        <section className="panel">
          <h2>
            {w(page)} · {t("Officer simulation", "Simulim i zyrtarit")}
          </h2>
          {!options.length ? (
            <>
              <p>{officeStatus(page)}</p>
              {link("case", true)}
            </>
          ) : (
            <>
              {page === "pension" && !notice && (
                <label>
                  {t("Identity checked by", "Identiteti u kontrollua nga")}
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                  >
                    <option value="mobile">
                      {t(
                        "Mobile team · home visit",
                        "Ekipi mobil · vizitë në shtëpi",
                      )}
                    </option>
                    <option value="office">
                      {t(
                        "Pension officer · in person",
                        "Zyrtari i pensionit · në zyrë",
                      )}
                    </option>
                  </select>
                  <small>
                    {t(
                      "Six-month reporting window for this example.",
                      "Afat gjashtëmujor për këtë shembull.",
                    )}
                  </small>
                </label>
              )}
              {page === "health" && !notice && (
                <label>
                  {t("Hospital record reference", "Referenca e spitalit")}
                  <select value={ref} onChange={(e) => setRef(e.target.value)}>
                    <option>KS-014</option>
                    <option>KS-041</option>
                  </select>
                  <small>
                    {t(
                      "A medical report opens a review. Only the civil registry can confirm the event.",
                      "Raporti mjekësor hap një shqyrtim. Vetëm gjendja civile mund të konfirmojë ngjarjen.",
                    )}
                  </small>
                </label>
              )}
              {page === "civil" && (
                <>
                  {sources}
                  {alert}
                  <label className="tick">
                    <input
                      type="checkbox"
                      checked={reviewed}
                      onChange={(e) => review(e.target.checked)}
                    />
                    {mismatch
                      ? t(
                          "I checked both sources. The hospital linked the wrong file.",
                          "Kontrollova të dy burimet. Spitali lidhi dosjen e gabuar.",
                        )
                      : t(
                          "I checked the register extract and the original hospital notice.",
                          "Kontrollova ekstraktin e regjistrit dhe njoftimin origjinal.",
                        )}
                  </label>
                </>
              )}
              {page === "consular" && (
                <>
                  <p>
                    {t(
                      "Swiss proof of life · Alpine Desk (fictional). Recognition remains pending local review.",
                      "Dëshmi zvicerane e jetës · Alpine Desk (imagjinare). Njohja kërkon shqyrtim vendor.",
                    )}
                  </p>
                  <label className="tick">
                    <input
                      type="checkbox"
                      checked={translated}
                      onChange={(e) => translate(e.target.checked)}
                    />
                    {t(
                      "Translation and issuer evidence reviewed",
                      "Përkthimi dhe lëshuesi u kontrolluan",
                    )}
                  </label>
                </>
              )}
              {decision && (
                <div className="notice">
                  <ClipboardCheck />
                  {w(past[decision.action])} · v{decision.version} ·{" "}
                  {t("Simulated delivery", "Dërgim i simuluar")}
                </div>
              )}
              <div className="actions">
                {options.map((a) => (
                  <button
                    key={a}
                    className={
                      a === "revoke" || a === "confirm"
                        ? "secondary"
                        : "primary"
                    }
                    disabled={
                      busy ||
                      (page === "civil" && !reviewed) ||
                      (page === "consular" && !translated)
                    }
                    onClick={() => action(a)}
                  >
                    {w(a)}
                    <ArrowRight />
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      </>
    );
  }
  function verifier() {
    if (!selected)
      return (
        <section className="panel">
          <p>{t("No certificates yet.", "Ende pa certifikata.")}</p>
          {nextBtn}
        </section>
      );
    const e = selected;
    return (
      <section className="panel verify">
        <label>
          {t(
            "Select a record or historical version",
            "Zgjidh dokumentin ose versionin",
          )}
          <select
            disabled={busy}
            value={e.id}
            onChange={(x) => pick(Number(x.target.value))}
          >
            {events.map((a) => (
              <option value={a.id} key={a.id}>
                {w(past[a.action])} · v{a.version} · #{a.id}
              </option>
            ))}
          </select>
        </label>
        <code>{e.tar}</code>
        <small>
          {date(e.record.time)} · {w(e.record.role)} · {w(past[e.action])}
        </small>
        {e.record.links.length > 0 && (
          <div className="links">
            {t("Based on", "Bazuar në")}{" "}
            {e.record.links.map((l) => {
              const target = events.find(
                (item) => item.tar === l.tar && item.version === l.version,
              );
              return (
                target && (
                  <button
                    key={target.id}
                    disabled={busy}
                    onClick={() => pick(target.id)}
                  >
                    {w(past[target.action])} · v{target.version}
                  </button>
                )
              );
            })}
          </div>
        )}
        <div className="actions">
          <button
            className="primary"
            onClick={() =>
              run(async () => {
                show(undefined);
                let record;
                try {
                  const input = JSON.parse(json);
                  record = input.record ?? input;
                } catch {
                  throw Error(
                    t(
                      "Paste valid JSON evidence or restore the original.",
                      "Ngjit JSON të vlefshëm ose rikthe origjinalin.",
                    ),
                  );
                }
                show({
                  ...(await api("verify", { event: e.id, record })),
                  checkedId: e.id,
                  copy: json,
                });
                await refresh();
              })
            }
            disabled={busy}
          >
            <ShieldCheck />
            {live
              ? t("Check on chain", "Kontrollo në zinxhir")
              : t("Compare locally", "Krahaso lokalisht")}
          </button>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              edit(JSON.stringify({ ...e.record, subject: "KS-014" }, null, 2));
              show(undefined);
            }}
          >
            {t("Alter a copy", "Ndrysho kopjen")}
          </button>
          <button
            className="quiet"
            disabled={busy}
            onClick={() => {
              edit(JSON.stringify(e.record, null, 2));
              show(undefined);
            }}
          >
            <RefreshCcw />
            {t("Restore", "Rikthe")}
          </button>
        </div>
        {proof && proof.checkedId === e.id && proof.copy === json && (
          <div role="status" className={"result " + (proof.ok ? "" : "warn")}>
            <h2>
              {proof.ok ? <CheckCircle2 /> : <TriangleAlert />}
              {proof.ok
                ? t("Integrity matches", "Integriteti përputhet")
                : t("Integrity mismatch", "Integriteti nuk përputhet")}{" "}
              ·{" "}
              {proof.latest > e.version
                ? t("Historical", "Historik")
                : t("Latest", "Më i fundit")}{" "}
              v{e.version}/{proof.latest}
            </h2>
            {[
              [t("Calculated", "Llogaritur"), proof.computed],
              [live ? "Compellio" : "SQLite", proof.registry],
              ["getChecksum(" + (e.version - 1) + ")", proof.contract],
            ].map(
              ([k, v]) =>
                v && (
                  <div key={k}>
                    <b>{k}</b>
                    <code>{v}</code>
                  </div>
                ),
            )}
          </div>
        )}
        <p>
          {t(
            "Integrity checks the submitted copy. It does not establish issuer authority, validity or the truth of an event.",
            "Integriteti kontrollon kopjen e dorëzuar. Ai nuk provon autoritetin, vlefshmërinë ose vërtetësinë e ngjarjes.",
          )}
        </p>
        <details>
          <summary>
            {t("Inspect or paste evidence", "Shiko ose ngjit provat")} · JSON
          </summary>
          <textarea
            disabled={busy}
            aria-label="JSON"
            value={json}
            onChange={(x) => {
              edit(x.target.value);
              show(undefined);
            }}
          />
          <button
            className="quiet"
            onClick={() => download(e, "record-" + e.id)}
          >
            <Download />
            JSON
          </button>
        </details>
      </section>
    );
  }
  const pages: Record<string, () => React.ReactNode> = {
    case: () => workspace,
    network: () => (
      <>
        {identity}
        {graph}
        <p>
          {t(
            "Select an institution to inspect its decision. All delivery is simulated.",
            "Zgjidh institucionin për të parë vendimin. Dërgimi simulohet.",
          )}
        </p>
      </>
    ),
    history: () => (
      <section className="panel">
        {events.length ? (
          <>
            <button
              className="secondary"
              onClick={() => download(s, "case-" + state.run)}
            >
              <Download />
              {t("Export evidence", "Eksporto provat")}
            </button>
            {events.slice().reverse().map(evidence)}
            <h2>{t("Recent integrity checks", "Kontrollet e fundit")}</h2>
            {s?.checks.map((c, i) => (
              <p key={i}>
                #{c.event} · {time(c.checked)} ·{" "}
                {c.ok ? t("Match", "Përputhje") : t("Mismatch", "Mospërputhje")}
              </p>
            ))}
          </>
        ) : (
          nextBtn
        )}
      </section>
    ),
    verify: verifier,
    citizen: () => (
      <>
        {identity}
        <section className="panel">
          <h2>eKosova · {t("Simulation only", "Vetëm simulim")}</h2>
          {alert}
          {life?.record.until && (
            <p>
              {t("Next reporting date", "Data e raportimit")} ·{" "}
              {date(life.record.until)} · {w(status)}
            </p>
          )}
          <p>
            {decision && !corrected
              ? t(
                  "Ask social services about a survivor assessment. Bring identification and relationship evidence. The office decides eligibility.",
                  "Kërko vlerësim familjar te shërbimet sociale. Merr dokumentin e identitetit dhe dëshminë e lidhjes familjare. Zyra vendos për të drejtën.",
                )
              : conflict
                ? t(
                    "The registry is checking the notice. Contact your municipal desk for assistance.",
                    "Gjendja civile po kontrollon njoftimin. Kontakto komunën për ndihmë.",
                  )
                : t(
                    "For help reporting in person, ask the pension office about a home visit.",
                    "Për ndihmë me raportimin, pyet zyrën e pensioneve për vizitë në shtëpi.",
                  )}
          </p>
          {["pension", "civil", "social"].map((o) => (
            <div key={o} className="row">
              <b>{w(o)}</b>
              {officeStatus(o)}
            </div>
          ))}
        </section>
      </>
    ),
    registry: () => (
      <section className="panel">
        {badge}
        <p>
          {t(
            "Only a salted commitment and format label leave the case store.",
            "Vetëm gjurma me kripë të rastësishme dhe formati dalin nga ruajtja vendore.",
          )}
        </p>
        <button
          className="primary"
          onClick={() =>
            run(async () => {
              probe(undefined);
              probe(await api("diagnostics"));
            })
          }
        >
          <Activity />
          {t("Run diagnostics", "Kontrollo lidhjen")}
        </button>
        {diag && (
          <p role="status">
            {live
              ? "Anvil · " + diag.chain + " · Block " + diag.block
              : "SQLite · " + t("simulation only", "vetëm simulim")}
          </p>
        )}
        {link("verify", true)}
      </section>
    ),
    settings: () => (
      <section className="panel">
        <label className="tick">
          <input
            type="checkbox"
            checked={large}
            onChange={(e) => enlarge(e.target.checked)}
          />
          {t("Larger text", "Tekst më i madh")}
        </label>
        <h2>{t("Simulated organisations", "Organizatat e simuluara")}</h2>
        {offices.map((o) => link(o, true))}
        <p>
          {t(
            "Start a new run. Previous evidence stays in storage.",
            "Fillo përsëri. Provat e mëparshme ruhen.",
          )}
        </p>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => action("reset")}
        >
          <RefreshCcw />
          {w("reset")}
        </button>
      </section>
    ),
  };
  const nav = (
    <>
      {["case", "network", "history", "verify", "citizen"].map((x) => link(x))}
      <hr />
      {offices.map((x) => link(x))}
      <hr />
      {link("registry")}
      {link("settings")}
    </>
  );
  const menuBtn = (
    <button
      className="mobile quiet"
      aria-label={t("Menu", "Menyja")}
      aria-expanded={menu}
      onClick={() => toggle(!menu)}
    >
      {menu ? <X /> : <Menu />}
    </button>
  );
  return (
    <>
      <header>
        <div className="shell">
          <Logo />
          <nav>
            {publicPage ? (
              <>
                {link("overview")}
                {link("citizen")}
                {link("verify")}
              </>
            ) : (
              badge
            )}
          </nav>
          {langBtn}
          {publicPage && (
            <a className="primary enter" href="#case">
              {t("Open workspace", "Hap hapësirën")}
              <ArrowUpRight />
            </a>
          )}
          {menuBtn}
        </div>
      </header>
      {menu && (
        <nav className="drawer">
          {link("overview")}
          {nav}
        </nav>
      )}
      {publicPage ? (
        <main tabIndex={-1} className="shell landing">
          {page === "home" ? (
            <>
              <div className="hero">
                <div className="intro">
                  <div className="eyeline">
                    <span className="flag">✦</span>{" "}
                    {t(
                      "Public services in Kosovo",
                      "Shërbimet publike në Kosovë",
                    )}
                  </div>
                  <h1>
                    {t("One life event.", "Një ngjarje.")}
                    <br />
                    {t(
                      "Every institution connected.",
                      "Çdo institucion i lidhur.",
                    )}
                  </h1>
                  <p>
                    {t(
                      "Verify certificates, resolve conflicting records and follow decisions across public services in one place.",
                      "Verifiko certifikatat, zgjidh mospërputhjet dhe ndiq vendimet e institucioneve në një vend.",
                    )}
                  </p>
                  <div className="actions">
                    <a className="primary" href="#case">
                      {t("Explore the case", "Shqyrto rastin")}
                      <ArrowRight />
                    </a>
                    <a className="secondary" href="#verify">
                      <ScanLine />
                      {w("verify")}
                    </a>
                  </div>
                </div>
                <City />
              </div>
              <div className="portals">
                {["case", "citizen", "network"].map((x, i) => {
                  const I = icons[x];
                  return (
                    <a key={x} href={"#" + x}>
                      <span className="tile">
                        <I />
                      </span>
                      <div>
                        <strong>{w(x)}</strong>
                        <small>
                          {
                            [
                              t(
                                "Review conflicting evidence",
                                "Shqyrto mospërputhjet",
                              ),
                              t("Track a decision", "Ndiq vendimin"),
                              t("See who has responded", "Shiko përgjigjet"),
                            ][i]
                          }
                        </small>
                      </div>
                      <ArrowUpRight />
                    </a>
                  );
                })}
              </div>
            </>
          ) : (
            <section className="overview">
              <h1>{w("overview")}</h1>
              <p>
                {t(
                  "A proof of life is a snapshot. A later medical notice may be genuine or attached to the wrong person. JetaLink preserves both and routes the decision to the civil registry.",
                  "Dëshmia e jetës vlen për një moment. Një njoftim i mëvonshëm mund të lidhet me personin e gabuar. JetaLink ruan të dyja dhe dërgon rastin për shqyrtim civil.",
                )}
              </p>
              {graph}
              {nextBtn}
            </section>
          )}
          <footer>
            {badge}
            <span>{demoLabel}</span>
            <b>Foundables</b>
          </footer>
        </main>
      ) : (
        <div className="shell app">
          <aside>{nav}</aside>
          <main tabIndex={-1}>
            <div className="mobileMode">{badge}</div>
            <div className="top">
              <small>
                JL-{String(s.run).padStart(4, "0")} · {demoLabel}
              </small>
              <button
                className="quiet"
                aria-label={t("Refresh", "Rifresko")}
                onClick={() => run(refresh)}
              >
                <RefreshCcw />
              </button>
            </div>
            <h1>{w(page)}</h1>
            {warning}
            {busy && (
              <div className="working" role="status">
                <Clock3 />
                {t("Processing evidence…", "Duke përpunuar provat…")}
              </div>
            )}
            {offices.includes(page) ? desk() : (pages[page] || pages.case)()}
          </main>
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
