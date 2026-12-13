import { useState } from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { code, status, time, type Entry, useApp } from "../../model";
import { pathFor } from "../../navigation";
import { Link, useParams } from "react-router-dom";
export default function CompareVersions() {
  const id = Number(useParams().id);
  const { data: d, t, w } = useApp();
  const start = d.entries.find((x) => x.id === id);
  const versions = d.entries.filter((x) => x.tar === start?.tar);
  const [left, L] = useState(
    start?.version === 1
      ? start.id
      : versions.find((x) => x.version === (start?.version || 0) - 1)?.id,
  );
  const [right, R] = useState(start?.version === 1 ? versions[0]?.id : id);
  const before = d.entries.find((x) => x.id === left);
  const after = d.entries.find((x) => x.id === right);
  const [changed, toggle] = useState(false);
  if (!start || versions.length < 2 || !after || !before)
    return <p>{w("missing")}</p>;
  const pair = [before, after];
  const rows: [string, (e: Entry) => string][] = [
    [t("Statement", "Deklarata"), (e) => e.record.body],
    [t("Action", "Veprimi"), (e) => w("did_" + e.action)],
    [t("Lifecycle", "Gjendja"), (e) => w(status(e, d.entries))],
    [t("Issued", "Lëshuar"), (e) => time(e.record.time)],
    [t("Expiry date", "Data e skadimit"), (e) => e.record.expires || "—"],
    [t("Issuer", "Lëshuesi"), (e) => e.issuer],
    [t("Reference", "Referenca"), (e) => e.record.reference || "—"],
    [
      t("Outcome", "Rezultati"),
      (e) => (e.record.outcome ? w(e.record.outcome) : "—"),
    ],
    [
      t("Cited evidence", "Dëshmitë e cituara"),
      (e) =>
        e.record.evidence
          ? "#" + e.record.evidence.id + " · " + e.record.evidence.body
          : "—",
    ],
    [
      t("Document digest", "Gjurma e dokumentit"),
      (e) => e.record.evidence?.sha256 || "—",
    ],
    [
      t("Source records", "Burimet"),
      (e) =>
        e.record.links.map((l) => "#" + l.id + " v" + l.version).join(", ") ||
        "—",
    ],
    [
      t("Decisions citing this version", "Vendimet që citojnë këtë version"),
      (e) =>
        d.entries
          .filter((x) => x.record.basis === e.id)
          .map((x) => x.issuer + " #" + x.id)
          .join(", ") || "—",
    ],
    ["SHA-256", (e) => e.checksum],
  ];
  const diff = rows.filter(([, fn]) => fn(before) !== fn(after));
  return (
    <>
      <Link className="back" to={pathFor("entry/" + id)}>
        <ArrowLeft />
        {w(start.kind)} · {code(start.cid)}
      </Link>
      <div className="pageTitle">
        <div>
          <h1>{w("compare")}</h1>
          <p>
            {start.issuer} · {diff.length}{" "}
            {t("fields differ", "fusha ndryshojnë")}
          </p>
        </div>
        <button
          className="outline"
          aria-pressed={changed}
          onClick={() => toggle(!changed)}
        >
          {changed
            ? t("All fields", "Të gjitha fushat")
            : t("Changes only", "Vetëm ndryshimet")}
        </button>
      </div>
      <code className="tarLine">{start.tar}</code>
      <div className="comparison">
        <div className="compareHead">
          {pair.map((e, i) => (
            <div key={i}>
              <select
                aria-label={
                  i
                    ? t("Right version", "Versioni djathtas")
                    : t("Left version", "Versioni majtas")
                }
                value={e.id}
                onChange={(ev) => (i ? R : L)(+ev.target.value)}
              >
                {versions.map((v) => (
                  <option
                    disabled={v.id === pair[1 - i].id}
                    value={v.id}
                    key={v.id}
                  >
                    v{v.version} · {w("did_" + v.action)}
                  </option>
                ))}
              </select>
              <Link to={pathFor("entry/" + e.id)}>
                {t("Open", "Hap")} v{e.version}
                <ArrowUpRight />
              </Link>
            </div>
          ))}
        </div>
        {(changed ? diff : rows).map(([field, fn]) => (
          <div
            key={field}
            className={
              "fieldCompare " + (fn(before) !== fn(after) ? "delta" : "")
            }
          >
            <b>
              {field}
              {fn(before) !== fn(after) && (
                <span>{t("Changed", "Ndryshuar")}</span>
              )}
            </b>
            {pair.map((e) => (
              <div key={e.id}>
                <small>v{e.version}</small>
                {fn(e)}
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
