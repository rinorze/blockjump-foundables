import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CircleHelp,
  Menu,
  ScanLine,
  X,
} from "lucide-react";
import { useApp } from "./model";
import { Logo } from "./Public";

import { pathFor, paths } from "./navigation";
import { Link } from "react-router-dom";

export function Stamp({ wide = false }: { wide?: boolean }) {
  return (
    <svg
      className={wide ? "engraving" : "stamp"}
      viewBox="-150 -150 300 300"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      {Array.from({ length: 44 }, (_, i) => (
        <ellipse
          key={i}
          cx="0"
          cy="0"
          rx={132 - i * 0.64}
          ry={62 + i * 0.72}
          transform={"rotate(" + i * 8.18 + ")"}
          strokeWidth=".55"
        />
      ))}
      {[47, 51, 55, 142].map((r) => (
        <circle
          key={r}
          r={r}
          strokeWidth=".8"
          strokeDasharray={r === 51 ? "1 3" : undefined}
        />
      ))}
      <path
        d="M-25 -9 0 -24 25 -9 0 6Z M-25 3 0 18 25 3 M-25 15 0 30 25 15"
        strokeWidth="4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Header({
  language,
  enter,
  page,
}: {
  language: React.ReactNode;
  enter: string;
  page: string;
}) {
  const { w, t } = useApp();
  const [show, set] = useState(false);
  const links = ["product", "solutions", "how", "verify", "pilot"];
  return (
    <header
      onKeyDown={(e) => {
        if (e.key === "Escape") set(false);
      }}
    >
      <div className="wrap publicnav">
        <Logo />
        <nav
          className={show ? "visibleNav" : ""}
          aria-label={t("Main navigation", "Menyja kryesore")}
        >
          {links.map((k) => (
            <Link
              aria-current={page === k ? "page" : undefined}
              key={k}
              to={pathFor(k)}
              onClick={() => set(false)}
            >
              {k === "verify" ? t("Verify", "Verifiko") : w(k)}
            </Link>
          ))}
        </nav>
        {language}
        {page !== "sign" && (
          <Link className="dark" to={pathFor(enter)}>
            {w(enter)}
            <ArrowUpRight />
          </Link>
        )}
        <button
          type="button"
          className="navToggle icon"
          aria-label={t("Menu", "Menyja")}
          aria-expanded={show}
          onClick={() => set(!show)}
        >
          {show ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}

export function Footer() {
  const { t, w, live } = useApp();
  const columns = [
    [
      t("Platform", "Platforma"),
      "product",
      "how",
      "verify",
      "lookup",
      "register",
      "developers",
    ],
    [
      t("For people & offices", "Për banorë dhe zyra"),
      "institutions",
      "residents",
      "solutions",
      "pilot",
    ],
    [t("Resources", "Burime"), "trust", "monitor", "help", "contact"],
    ["Foundables", "about", "privacy", "terms", "sign"],
  ];
  return (
    <footer className="siteEnd">
      <div className="wrap">
        <div className="endNav">
          <div>
            <Logo />
            <p>
              {t(
                "Trace a certificate from its first issue to the last decision that used it.",
                "Ndiq certifikatën nga lëshimi deri te vendimi i fundit që e përdori.",
              )}
            </p>
            <Link className="endProof" to={paths.verify}>
              <ScanLine />
              {w("verify")}
              <ArrowUpRight />
            </Link>
          </div>
          {columns.map(([name, ...keys]) => (
            <div key={name}>
              <h3>{name}</h3>
              {keys.map((k) => (
                <Link to={pathFor(k)} key={k}>
                  {w(k)}
                </Link>
              ))}
            </div>
          ))}
        </div>
        <div className="endLine">
          <span>
            © 2026 Foundables · {t("Built in Kosovo", "Krijuar në Kosovë")}
          </span>
          <span>
            {t(
              "Fictional records · Independent prototype",
              "Të dhëna imagjinare · Prototip i pavarur",
            )}{" "}
            · {live ? "Compellio / Anvil" : t("Simulation", "Simulim")}
          </span>
          <button
            onClick={() => {
              window.scrollTo(0, 0);
              document.querySelector<HTMLElement>("header .brand")?.focus();
            }}
          >
            {t("Back to top", "Kthehu lart")} ↑
          </button>
        </div>
      </div>
    </footer>
  );
}

export function Guide({
  items,
  page,
  compact = false,
}: {
  items: string[][];
  page: string;
  compact?: boolean;
}) {
  const { w, t, data } = useApp();
  return (
    <section className={compact ? "questions" : "guide"}>
      <div>
        <div className="eyebrow">
          <CircleHelp />
          JetaLink / {w(page)}
        </div>
        {compact ? (
          <h2>{t("Common questions", "Pyetje të shpeshta")}</h2>
        ) : (
          <h1>{w(page)}</h1>
        )}
        <Link
          to={
            compact
              ? paths.help
              : page === "trust"
                ? paths.verify
                : data
                  ? paths.dashboard
                  : paths.sign
          }
        >
          {compact
            ? t("Help centre", "Qendra e ndihmës")
            : page === "trust"
              ? w("verify")
              : data
                ? w("dashboard")
                : w("sign")}
          <ArrowRight />
        </Link>
      </div>
      <div>
        {items.map(([q, a], i) =>
          page === "help" ? (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ) : (
            <article key={q}>
              <small>0{i + 1}</small>
              <h2>{q}</h2>
              <p>{a}</p>
            </article>
          ),
        )}
      </div>
    </section>
  );
}
