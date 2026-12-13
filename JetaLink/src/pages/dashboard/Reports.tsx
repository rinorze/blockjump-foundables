import { useState } from "react";
import { Building2, ChevronRight, ShieldCheck } from "lucide-react";
import { code, date, time, useApp } from "../../model";
import { Tag } from "../../Records";
import { pathFor } from "../../navigation";
import { Link } from "react-router-dom";
export default function Reports() {
  const { data: d, t, w } = useApp();
  const [scope, set] = useState(0);
  const rows = d.reviews.filter((r) => !scope || r.org === scope);
  const offices = d.orgs.filter((o) => d.reviews.some((r) => r.org === o.id));
  const stamps = rows.flatMap((r) =>
    r.outcome
      ? [
          (Date.parse(d.entries.find((x) => x.id === r.outcome)!.record.time) -
            Date.parse(
              d.entries.find((x) => x.id === r.replacement)!.record.time,
            )) /
            60000,
        ]
      : [],
  );
  const [days, range] = useState(7);
  const dates = Array.from({ length: days }, (_, i) =>
    new Date(Date.now() - (days - 1 - i) * 86400000).toISOString().slice(0, 10),
  );
  const [day, pick] = useState(dates.at(-1)!);
  const values = dates.map((key) =>
    d.checks.filter((x) => x.stamp.slice(0, 10) === key),
  );
  const max = Math.max(1, ...values.map((v) => v.length));
  const flat = values.flat();
  return (
    <>
      <div className="pageTitle">
        <div>
          <h1>{w("insights")}</h1>
          <p>
            {t(
              "Based on cases you can access. All times are UTC.",
              "Bazuar në rastet ku ke qasje. Orari është UTC.",
            )}
          </p>
        </div>
      </div>
      <section className="analysisBlock">
        <div className="rowtitle">
          <h2>{t("Office responses", "Përgjigjet e zyrave")}</h2>
          <select
            value={scope}
            aria-label={t("Office", "Zyra")}
            onChange={(e) => set(+e.target.value)}
          >
            <option value={0}>{t("All offices", "Të gjitha zyrat")}</option>
            {offices.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </div>
        <div className="numbers">
          {[
            [t("Affected decisions", "Vendime të prekura"), rows.length],
            [
              t("Receipts", "Konfirmime"),
              rows.filter((r) => r.acknowledgement).length,
            ],
            [t("Reassessed", "Rishqyrtuar"), stamps.length],
            [
              t("Mean time to decision", "Koha mesatare deri në vendim"),
              stamps.length
                ? (stamps.reduce((a, b) => a + b, 0) / stamps.length).toFixed(
                    1,
                  ) + " min"
                : "—",
            ],
          ].map(([label, n]) => (
            <div key={label}>
              <small>{label}</small>
              <strong>{n}</strong>
            </div>
          ))}
        </div>
        {rows.map((r) => (
          <Link
            to={pathFor("impact/" + r.replacement)}
            className="item"
            key={r.id}
          >
            <Building2 />
            <div>
              {d.entries.find((e) => e.id === r.decision)?.issuer}
              <small>
                {code(r.cid)} · {w("decision")} #{r.decision}
              </small>
            </div>
            <Tag
              value={
                r.outcome
                  ? "resolved"
                  : r.acknowledgement
                    ? "acknowledged"
                    : "pending"
              }
            />
            <ChevronRight />
          </Link>
        ))}
        {!rows.length && <p>{w("empty")}</p>}
      </section>
      <section className="analysisBlock">
        <div className="rowtitle">
          <h2>{t("Verification activity", "Aktiviteti i verifikimit")}</h2>
          <select
            value={days}
            aria-label={t("Period", "Periudha")}
            onChange={(e) => {
              range(+e.target.value);
              pick(dates.at(-1)!);
            }}
          >
            {[7, 14, 30].map((n) => (
              <option key={n} value={n}>
                {n} {t("days", "ditë")}
              </option>
            ))}
          </select>
        </div>
        <p>
          {flat.filter((v) => v.ok).length} {t("matches", "përputhje")} ·{" "}
          {flat.filter((v) => !v.ok).length} {t("mismatches", "mospërputhje")}
        </p>
        <div className="bars">
          {dates.map((key, i) => (
            <button
              key={key}
              aria-pressed={key === day}
              onClick={() => pick(key)}
              aria-label={date(key) + " · " + values[i].length}
            >
              <i style={{ height: (100 * values[i].length) / max + "%" }} />
              <small>{days < 15 ? +key.slice(-2) : ""}</small>
            </button>
          ))}
        </div>
        <b>
          {date(day)} · {values[dates.indexOf(day)]?.length || 0}
        </b>
        {(values[dates.indexOf(day)] || []).map((v) => (
          <Link className="item" key={v.id} to={pathFor("entry/" + v.entry)}>
            <ShieldCheck />
            <div>
              #{v.entry} · {v.name}
              <small>{time(v.stamp)}</small>
            </div>
            <Tag value={v.ok ? "matched" : "failed"} />
          </Link>
        ))}
      </section>
    </>
  );
}
