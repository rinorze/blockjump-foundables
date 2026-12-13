import { pathFor } from "./navigation";
import { useGo } from "./navigation";
import { Link } from "react-router-dom";
import { useLayoutEffect, useRef, useState } from "react";
import {
  Building2,
  FileCheck2,
  Maximize2,
  Plus,
  Minus,
  ArrowUpRight,
  CircleCheck,
  Clock3,
  GitBranch,
} from "lucide-react";
import { useApp, code, status, type Entry, type Review } from "./model";
import "./dependency.css";

export function Dependency({
  next,
  rows,
  select,
  focus,
  outside,
}: {
  next: Entry;
  rows: Review[];
  select: (id: number) => void;
  focus: Review;
  outside: Entry[];
}) {
  const go = useGo();
  const { t, w, data: d } = useApp();
  const box = useRef<HTMLDivElement>(null),
    drag = useRef<number[]>([]);
  const [camera, move] = useState({ x: 0, y: 0, z: 1 }),
    [filter, set] = useState("all"),
    [expanded, expand] = useState(true),
    [chosen, pick] = useState(0);
  const byId = new Map(d.entries.map((e) => [e.id, e]));
  const get = (id: number) => byId.get(id)!;
  const old = get(rows[0].source);
  const shown = rows.filter(
    (r) =>
      filter === "all" ||
      filter === "linked" ||
      (filter === "open" && !r.outcome),
  );
  const others = filter === "all" ? outside : [];
  const n = shown.length,
    height = Math.max(284, n * 122) + others.length * 116 + 56,
    width = expanded ? 960 : 634;
  const mid = (height - others.length * 116) / 2;
  function fit() {
    if (!box.current) return;
    const { clientWidth: x, clientHeight: y } = box.current,
      z = Math.min((x - 12) / width, (y - 8) / height, 1.22);
    move({ x: (x - width * z) / 2, y: (y - height * z) / 2, z });
  }
  useLayoutEffect(() => {
    const obs = new ResizeObserver(fit);
    obs.observe(box.current!);
    fit();
    return () => obs.disconnect();
  }, [width, height]);
  function zoom(mult: number) {
    const x = box.current!.clientWidth / 2,
      y = box.current!.clientHeight / 2;
    move((c) => {
      const z = Math.max(0.24, Math.min(2, c.z * mult));
      return { x: x + ((c.x - x) * z) / c.z, y: y + ((c.y - y) * z) / c.z, z };
    });
  }
  const line = (x: number, y: number, x2: number, y2: number, tone: string) => (
    <path
      d={
        "M" +
        x +
        " " +
        y +
        " C" +
        (x + 42) +
        " " +
        y +
        " " +
        (x2 - 42) +
        " " +
        y2 +
        " " +
        x2 +
        " " +
        y2
      }
      className={tone}
    />
  );
  const current = (chosen && get(chosen)) || get(focus.decision);
  const item = (
    e: Entry,
    x: number,
    y: number,
    label: string,
    desc: string,
    tone: string,
    r?: Review,
    action = false,
  ) => {
    const Icon = action
      ? r?.outcome
        ? CircleCheck
        : Clock3
      : e.kind === "decision"
        ? Building2
        : FileCheck2;
    return (
      <button
        key={x + "-" + y}
        style={{ left: x, top: y - 45 }}
        className={"piece " + tone}
        aria-pressed={current.id === e.id && (!action || !!r?.acknowledgement)}
        onClick={() => {
          pick(e.id);
          if (r) select(r.id);
        }}
        onFocus={(ev) => {
          if (!ev.currentTarget.matches(":focus-visible")) return;
          const b = box.current!;
          move((c) => ({
            ...c,
            x: b.clientWidth / 2 - (x + 125) * c.z,
            y: b.clientHeight / 2 - y * c.z,
          }));
        }}
      >
        <Icon />
        <span>
          <small>{label}</small>
          <b>{action ? desc : e.kind === "decision" ? e.issuer : w(e.kind)}</b>
          <small>{action ? e.issuer : desc}</small>
        </span>
      </button>
    );
  };
  return (
    <div className="atlas">
      <div className="atlasHead">
        <select
          aria-label={t("Certificate change", "Ndryshimi i certifikatës")}
          value={next.id}
          onChange={(e) => go("impact/" + e.target.value)}
        >
          {d.entries
            .filter((e) => d.reviews.some((r) => r.replacement === e.id))
            .map((e) => (
              <option key={e.id} value={e.id}>
                {code(e.cid)} · {w(e.kind)} v{e.version - 1} → v{e.version}
              </option>
            ))}
        </select>
        <select
          aria-label={t("Branches", "Degët")}
          value={filter}
          onChange={(e) => {
            set(e.target.value);
            pick(0);
            if (e.target.value === "open")
              select(rows.find((r) => !r.outcome)?.id || 0);
          }}
        >
          <option value="all">
            {t("All decisions", "Të gjitha vendimet")}
          </option>
          <option value="linked">
            {t("Affected only", "Vetëm të prekura")}
          </option>
          <option value="open">{t("Pending only", "Vetëm në pritje")}</option>
        </select>
        <button aria-pressed={expanded} onClick={() => expand(!expanded)}>
          <GitBranch />
          {t("Responses", "Përgjigjet")}
        </button>
      </div>
      <div className="smallPaths">
        <button onClick={() => pick(next.id)}>
          <FileCheck2 />
          {w(next.kind)} · v{old.version} → v{next.version}
        </button>
        {shown.map((r) => (
          <button
            key={r.id}
            aria-pressed={current.id === r.decision}
            onClick={() => {
              pick(r.decision);
              select(r.id);
            }}
          >
            <Building2 />
            <span>
              {get(r.decision).issuer}
              <small>
                #{r.decision} ·{" "}
                {r.outcome
                  ? w("resolved")
                  : r.acknowledgement
                    ? w("acknowledged")
                    : w("pending")}
              </small>
            </span>
          </button>
        ))}
        {others.map((e) => (
          <button
            key={"o" + e.id}
            aria-pressed={current.id === e.id}
            onClick={() => pick(e.id)}
          >
            <GitBranch />
            <span>
              {e.issuer}
              <small>
                #{e.id} · {t("Different source", "Burim tjetër")}
              </small>
            </span>
          </button>
        ))}
      </div>
      <div
        className="viewbox"
        ref={box}
        role="region"
        aria-label={w("network")}
        tabIndex={0}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = [e.clientX - camera.x, e.clientY - camera.y];
        }}
        onPointerMove={(e) => {
          if (
            e.currentTarget.hasPointerCapture(e.pointerId) &&
            drag.current.length
          )
            move({
              ...camera,
              x: e.clientX - drag.current[0],
              y: e.clientY - drag.current[1],
            });
        }}
        onLostPointerCapture={() => (drag.current = [])}
        onKeyDown={(e) => {
          if (e.key.startsWith("Arrow")) {
            e.preventDefault();
            move((c) => ({
              ...c,
              x:
                c.x +
                (e.key === "ArrowRight" ? -40 : e.key === "ArrowLeft" ? 40 : 0),
              y:
                c.y +
                (e.key === "ArrowUp" ? 40 : e.key === "ArrowDown" ? -40 : 0),
            }));
          }
        }}
      >
        <div
          className="plot"
          style={{
            width,
            height,
            transform:
              "translate(" +
              camera.x +
              "px," +
              camera.y +
              "px) scale(" +
              camera.z +
              ")",
          }}
        >
          <svg
            className="wires"
            width={width}
            height={height}
            aria-hidden="true"
          >
            <path d={"M155 " + (mid - 19) + "v38"} className="live" />
            {shown.map((r, i) => {
              const y = mid + 122 * (i - (n - 1) / 2);
              return (
                <g key={r.id}>
                  {line(280, mid - 64, 352, y, "live")}
                  {expanded &&
                    line(
                      602,
                      y,
                      680,
                      y,
                      r.outcome
                        ? "finished"
                        : r.acknowledgement
                          ? "live"
                          : "due",
                    )}
                </g>
              );
            })}
            {others.map((e, i) => {
              const y = mid * 2 + 36 + i * 116;
              return <g key={e.id}>{line(280, y, 352, y, "other")}</g>;
            })}
          </svg>
          {item(
            old,
            30,
            mid - 64,
            "v" + old.version + " · " + w("historical"),
            old.issuer,
            "prior",
          )}
          {item(
            next,
            30,
            mid + 64,
            "v" + next.version + " · " + w(status(next, d.entries)),
            w("did_" + next.action),
            next.action === "revoke" || next.record.mismatch ? "due" : "live",
          )}
          <div className="destinations">
            {shown.map((r, i) =>
              item(
                get(r.decision),
                352,
                mid + 122 * (i - (n - 1) / 2),
                w("decision") +
                  " #" +
                  r.decision +
                  " · v" +
                  get(r.decision).version,
                t("Used", "Përdori") + " #" + old.id + " · v" + old.version,
                r.outcome ? "finished" : "due",
                r,
              ),
            )}
          </div>
          {expanded &&
            shown.map((r, i) =>
              item(
                get(r.outcome || r.acknowledgement || r.decision),
                680,
                mid + 122 * (i - (n - 1) / 2),
                r.outcome
                  ? w("resolved")
                  : r.acknowledgement
                    ? w("acknowledged")
                    : t("Awaiting receipt", "Në pritje të pranimit"),
                r.outcome
                  ? w(get(r.outcome).record.outcome!)
                  : r.acknowledgement
                    ? w("reassess")
                    : w("ack"),
                r.outcome ? "finished" : r.acknowledgement ? "live" : "due",
                r,
                true,
              ),
            )}
          {others.map((e, i) => {
            const s = get(e.record.basis!),
              y = mid * 2 + 36 + i * 116;
            return (
              <div key={e.id}>
                {item(
                  s,
                  30,
                  y,
                  "#" + s.id + " · v" + s.version,
                  s.issuer,
                  "other",
                )}
                {item(
                  e,
                  352,
                  y,
                  w("decision") + " #" + e.id,
                  t("Outside this review", "Jashtë këtij shqyrtimi"),
                  "other",
                )}
              </div>
            );
          })}
        </div>
        {!n && (
          <span className="noBranches">
            {t("No open reviews", "Asnjë shqyrtim i hapur")}
          </span>
        )}
        <div className="lens">
          <button
            aria-label={t("Zoom out", "Zvogëlo")}
            onClick={() => zoom(0.8)}
          >
            <Minus />
          </button>
          {Math.round(camera.z * 100)}%
          <button
            aria-label={t("Zoom in", "Zmadho")}
            onClick={() => zoom(1.25)}
          >
            <Plus />
          </button>
          <button
            aria-label={t("Fit graph", "Përshtat grafikun")}
            onClick={fit}
          >
            <Maximize2 />
          </button>
        </div>
      </div>
      <div className="readout" aria-live="polite">
        <div>
          <small>
            {current.issuer} · {w(current.kind)} #{current.id} · v
            {current.version}
          </small>
          <p>{current.record.body}</p>
        </div>
        <Link className="outline" to={pathFor("entry/" + current.id)}>
          {t("Evidence & checks", "Provat dhe verifikimi")}
          <ArrowUpRight />
        </Link>
      </div>
      <p className="keyNote">
        {t(
          "Solid lines follow the exact version cited. Dashed grey branches used other evidence. Only a recorded reassessment closes an office review.",
          "Vijat e plota ndjekin versionin e cituar. Degët gri përdorën dëshmi të tjera. Vetëm rivlerësimi i regjistruar mbyll shqyrtimin.",
        )}
      </p>
    </div>
  );
}
