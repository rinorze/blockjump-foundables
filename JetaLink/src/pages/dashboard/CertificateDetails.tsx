import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Download,
  FileCheck2,
  GitBranch,
  ShieldCheck,
} from "lucide-react";
import {
  active,
  api,
  code,
  date,
  download,
  permissions,
  staff,
  status,
  time,
  type Entry,
  type Proof,
  types,
  useApp,
} from "../../model";
import { Result } from "../../Public";
import { CompareFile, Tag, Task, VerificationStatus } from "../../Records";
import { ShareReceipt } from "../../Share";
import { pathFor } from "../../navigation";
import { Link, useParams } from "react-router-dom";
export default function CertificateDetails() {
  const id = Number(useParams().id);
  const { data, w } = useApp();
  const record = data.entries.find((x) => x.id === id);
  return record ? <RecordPage e={record} /> : <p>{w("missing")}</p>;
}
function RecordPage({ e }: { e: Entry }) {
  const { data: d, t, w, open, run, busy, refresh, live } = useApp();
  const [value, edit] = useState(JSON.stringify(e.record, null, 2)),
    [proof, show] = useState<Proof>();
  const u = d.user,
    c = d.cases.find((x) => x.id === e.cid)!,
    current = active(e, d.entries),
    valid = status(e, d.entries) === "current";
  const versions = d.entries.filter((x) => x.tar === e.tar);
  useEffect(() => {
    show(undefined);
  }, [versions.length]);
  const own = e.org === u.org && permissions[u.role]?.includes(e.kind),
    closed = ["archived", "resolved"].includes(c.state);
  const decisions = d.entries.filter(
    (x) => x.record.basis === e.id && active(x, d.entries),
  );
  const canDecide =
    !closed &&
    staff.includes(u.role) &&
    valid &&
    types.includes(e.kind) &&
    e.kind !== "notice" &&
    c.state !== "disputed" &&
    !d.reviews.some(
      (x) => x.org === u.org && x.replacement === e.id && !x.outcome,
    ) &&
    !decisions.some((x) => x.org === u.org);
  const checks = d.checks.filter((x) => x.entry === e.id);
  const ok = checks.find((x) => x.actor === u.id)?.ok;
  function update(v: string) {
    edit(v);
    show(undefined);
  }
  return (
    <>
      <Link className="back" to={pathFor("case/" + e.cid)}>
        <ArrowLeft />
        {code(c.id)} / {c.title}
      </Link>
      <div className="pageTitle">
        <div>
          <h1>
            {w(e.kind)} · v{e.version}
          </h1>
          <p>
            {e.issuer} · {c.name} · #{e.id}
          </p>
        </div>
        <div className="actions">
          {versions.length > 1 && (
            <Link to={pathFor("compare/" + e.id)} className="outline">
              {w("compare")}
            </Link>
          )}
          {d.reviews
            .filter((r) => r.replacement === e.id || r.source === e.id)
            .map((r) => r.replacement)
            .filter((x, i, arr) => arr.indexOf(x) === i)
            .map((x) => (
              <Link className="outline" to={pathFor("impact/" + x)} key={x}>
                <GitBranch />
                {w("impact")} v{d.entries.find((v) => v.id === x)?.version}
              </Link>
            ))}
          <Tag
            value={
              d.reviews.some((r) => r.decision === e.id && !r.outcome)
                ? "review"
                : status(e, d.entries)
            }
          />
        </div>
      </div>
      <div className="caseGrid">
        <div>
          <div className="certificate">
            <div className="rowtitle">
              <span className="seal">
                <FileCheck2 />
              </span>
              <strong>{code(e.id, "JL")}</strong>
            </div>
            <h2>{w(e.kind)}</h2>
            <p>{e.record.body}</p>
            {e.record.evidence && (
              <div className="issue">
                <b>
                  {t("Supporting evidence", "Dëshmia mbështetëse")} #
                  {e.record.evidence.id}
                </b>
                <small>{time(e.record.evidence.stamp)}</small>
                <p>{e.record.evidence.body}</p>
                {e.record.evidence.sha256 && (
                  <CompareFile digest={e.record.evidence.sha256} />
                )}
              </div>
            )}
            {e.record.outcome && <b>{w(e.record.outcome)}</b>}
            <dl>
              <dt>{t("Issuer", "Lëshuesi")}</dt>
              <dd>
                {e.issuer} · {w(e.record.role)}
              </dd>
              <dt>{t("Issued", "Lëshuar")}</dt>
              <dd>{time(e.record.time)}</dd>
              {e.record.reference && (
                <>
                  <dt>{t("Reference", "Referenca")}</dt>
                  <dd>
                    {e.record.reference}{" "}
                    {e.record.mismatch && <Tag value="mismatch" />}
                  </dd>
                </>
              )}
              {e.record.expires && (
                <>
                  <dt>{t("Expires", "Skadon")}</dt>
                  <dd>{date(e.record.expires)}</dd>
                </>
              )}
            </dl>
            <small>{live ? "TAR" : "SQLite"}</small>
            <code>{e.tar}</code>
            <small>SHA-256</small>
            <code>{e.checksum}</code>
          </div>
          <div className="actions">
            <button
              id="verify-copy"
              className="primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  show(undefined);
                  let record;
                  try {
                    record = JSON.parse(value);
                  } catch {
                    throw Error("invalid");
                  }
                  show(await api("verify", { entry: e.id, record }));
                  await refresh();
                })
              }
            >
              <ShieldCheck />
              {live
                ? t("Check on chain", "Verifiko në zinxhir")
                : t("Compare locally", "Krahaso lokalisht")}
            </button>
            <button
              className="outline"
              disabled={busy}
              onClick={() =>
                update(
                  JSON.stringify(
                    { ...e.record, body: e.record.body + "!" },
                    null,
                    2,
                  ),
                )
              }
            >
              {t("Alter a copy", "Ndrysho kopjen")}
            </button>
            <button
              className="text"
              disabled={busy}
              onClick={() => update(JSON.stringify(e.record, null, 2))}
            >
              {t("Restore", "Rikthe")}
            </button>
          </div>
          {proof && <Result proof={proof} />}
          {live && <ShareReceipt e={e} />}
          <details>
            <summary>
              {t("Inspect the submitted copy", "Shiko kopjen e dorëzuar")}
            </summary>
            <textarea
              aria-label="JSON"
              rows={10}
              disabled={busy}
              value={value}
              onChange={(x) => update(x.target.value)}
            />
          </details>
          <div className="actions">
            {live && (
              <button
                className="text"
                onClick={() =>
                  download(
                    {
                      tar: e.tar,
                      version: e.version,
                      commitment: e.commitment,
                    },
                    "receipt-" + e.id,
                  )
                }
              >
                <Download />
                {t("Public receipt", "Dëftesa publike")}
              </button>
            )}
            <button
              className="text"
              onClick={() => download(e, "evidence-" + e.id)}
            >
              <Download />
              {t("Private evidence", "Dëshmi private")}
            </button>
          </div>
        </div>
        <aside className="sidepanel">
          <h3>{t("Actions", "Veprimet")}</h3>
          {own &&
            d.reviews.some((x) => x.replacement === e.id && !x.outcome) && (
              <p>
                {t(
                  "Finish the pending office reviews before issuing another version.",
                  "Përfundo shqyrtimet e zyrave para lëshimit të versionit tjetër.",
                )}
              </p>
            )}
          {canDecide && !ok && <p>{w("verifyFirst")}</p>}
          <div className="actions">
            {canDecide && (
              <button
                className="primary"
                disabled={!ok || busy}
                onClick={() => open("decide", c.id, e.id)}
              >
                {w("decide")}
              </button>
            )}
            {current &&
              own &&
              c.state !== "archived" &&
              e.action !== "revoke" &&
              !d.reviews.some((x) => x.replacement === e.id && !x.outcome) &&
              ["correct", "renew", "revoke"].map((a) => (
                <button
                  className="outline"
                  key={a}
                  onClick={() => open(a, c.id, e.id)}
                >
                  {w(a)}
                </button>
              ))}
            {current && (u.role === "citizen" || staff.includes(u.role)) && (
              <button
                className="outline"
                onClick={() => open("request", c.id, e.id)}
              >
                {w("request")}
              </button>
            )}
            <Link className="outline" to={pathFor("case/" + c.id)}>
              {w("details")}
              <ArrowRight />
            </Link>
          </div>
          {d.reviews
            .filter(
              (x) => x.replacement === e.id && x.org === u.org && !x.outcome,
            )
            .map((r) => (
              <Task key={r.id} r={r} />
            ))}
          <hr />
          <h3>{t("Version history", "Historiku i versioneve")}</h3>
          {versions.map((v) => (
            <Link
              className="version"
              key={v.id}
              to={pathFor("entry/" + v.id)}
              aria-current={v.id === e.id ? "page" : undefined}
            >
              v{v.version} · {w("did_" + v.action)}
              <ChevronRight />
            </Link>
          ))}
          {e.record.links.length > 0 && (
            <>
              <hr />
              <h3>{t("Source records", "Burimet")}</h3>
              {e.record.links.map((l) => (
                <Link
                  className="version"
                  key={l.id}
                  to={pathFor("entry/" + l.id)}
                >
                  #{l.id} ·{" "}
                  {w(d.entries.find((x) => x.id === l.id)?.kind || "")} v
                  {l.version}
                  <ChevronRight />
                </Link>
              ))}
            </>
          )}
          {types.includes(e.kind) && (
            <>
              <hr />
              <h3>
                {t("Dependent decisions", "Vendime të varura")} ·{" "}
                {decisions.length}
              </h3>
              {decisions.map((v) => (
                <Link
                  key={v.id}
                  className="version"
                  to={pathFor("entry/" + v.id)}
                >
                  {v.issuer}
                  <ChevronRight />
                </Link>
              ))}
            </>
          )}
          <hr />
          <h3>{t("Verification history", "Historiku i verifikimit")}</h3>
          <VerificationStatus e={e} />
          {checks.slice(0, 6).map((x) => (
            <p key={x.id}>
              {w(x.ok ? "matched" : "failed")}
              <small>
                {x.name} · {time(x.stamp)}
              </small>
            </p>
          ))}
        </aside>
      </div>
    </>
  );
}
