import { pathFor } from "./navigation";
import { useGo } from "./navigation";
import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { Search, X, ChevronRight } from "lucide-react";
import { useApp, code } from "./model";

export function QuickFind() {
  const go = useGo();
  const { data: d, t, w } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  const [q, set] = useState("");
  function launch() {
    set("");
    ref.current?.showModal();
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        launch();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const hits = [
    ...d.cases.map((c) => ({
      to: "case/" + c.id,
      title: c.title,
      subtitle: [code(c.id), c.name, c.ref, c.town].join(" · "),
      extra: c.organization,
    })),
    ...d.entries.map((e) => ({
      to: "entry/" + e.id,
      title: w(e.kind) + " · v" + e.version + " #" + e.id,
      subtitle: code(e.cid) + " · " + e.issuer,
      extra:
        e.tar +
        " " +
        e.checksum +
        " " +
        e.record.body +
        " " +
        d.cases.find((c) => c.id === e.cid)?.name,
    })),
    ...["reviews", "certificates", "cases", "alerts", "dashboard"].map((k) => ({
      to: k,
      title: w(k),
      subtitle: t("Navigation", "Menyja"),
      extra: "",
    })),
  ].filter((x) =>
    q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((word) =>
        (x.title + " " + x.subtitle + " " + x.extra)
          .toLowerCase()
          .includes(word),
      ),
  );
  return (
    <>
      <button
        className="quick"
        onClick={launch}
        aria-label={t("Search workspace", "Kërko në hapësirë")}
      >
        <Search />
        <span>{t("Search workspace", "Kërko në hapësirë")}</span>
        <kbd>Ctrl K</kbd>
      </button>
      <dialog
        className="finder"
        ref={ref}
        aria-label={t("Search workspace", "Kërko në hapësirë")}
      >
        <div className="dialogTop">
          <Search />
          <input
            autoFocus
            aria-label={t("Search", "Kërko")}
            placeholder={t(
              "Case, name, TAR or checksum…",
              "Rast, emër, TAR ose gjurmë…",
            )}
            type="search"
            value={q}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                ref.current?.close();
                return;
              }
              if (e.key === "Enter" && hits.length) {
                ref.current?.close();
                go(hits[0].to);
              }
            }}
          />
          <button
            className="icon"
            aria-label={w("cancel")}
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
        </div>
        <div className="results">
          {hits.slice(0, 20).map((x) => (
            <Link
              key={x.to}
              to={pathFor(x.to)}
              className="item"
              onClick={() => ref.current?.close()}
            >
              <div>
                {x.title}
                <small>{x.subtitle}</small>
              </div>
              <ChevronRight />
            </Link>
          ))}
          {!hits.length && <p>{w("empty")}</p>}
        </div>
      </dialog>
    </>
  );
}
