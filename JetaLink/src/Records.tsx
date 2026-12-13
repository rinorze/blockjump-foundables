import { useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronRight,
  FileCheck2,
  GitBranch,
  ShieldCheck,
} from "lucide-react";
import {
  code,
  date,
  fileDigest,
  status,
  time,
  type Case,
  type Entry,
  type Review,
  types,
  useApp,
} from "./model";
import { pathFor } from "./navigation";
import { Link, useLocation } from "react-router-dom";
export function Tag({ value }: { value: string }) {
  const { w } = useApp();
  return (
    <span
      className={
        "tag " +
        (["urgent", "disputed", "revoked", "expired", "mismatch"].includes(
          value,
        )
          ? "rose"
          : ["review", "high", "pending", "acknowledged"].includes(value)
            ? "amber"
            : ["resolved", "current", "matched"].includes(value)
              ? "green"
              : "")
      }
    >
      {w(value)}
    </span>
  );
}
export function Item({ e }: { e: Entry }) {
  const { w, data: d } = useApp();
  return (
    <Link className="item" to={pathFor("entry/" + e.id)}>
      <FileCheck2 />
      <div>
        <b>
          {w(e.kind)} · v{e.version}
        </b>
        <small>
          #{e.id} · {e.issuer} · {date(e.record.time)}
        </small>
      </div>
      <Tag
        value={
          d.reviews.some((r) => r.decision === e.id && !r.outcome)
            ? "review"
            : status(e, d.entries)
        }
      />
      <ChevronRight />
    </Link>
  );
}
export function CompareFile({ digest }: { digest: string }) {
  const { w, t } = useApp();
  const [result, set] = useState("");
  const [pending, wait] = useState(false);
  return (
    <details>
      <summary>{t("Compare a file", "Krahaso një skedar")}</summary>
      <small>SHA-256</small>
      <code>{digest}</code>
      <label>
        {t(
          "Check locally · up to 10 MB",
          "Verifiko në pajisje · deri në 10 MB",
        )}
        <input
          type="file"
          disabled={pending}
          onChange={async (event) => {
            set("");
            const file = event.target.files?.[0];
            if (!file) return;
            wait(true);
            try {
              set((await fileDigest(file)) === digest ? "matched" : "failed");
            } catch {
              set("fileSize");
            } finally {
              wait(false);
            }
          }}
        />
      </label>
      <strong role="status">
        {pending ? t("Checking…", "Duke verifikuar…") : w(result)}
      </strong>
    </details>
  );
}
export function Timeline({ cid }: { cid: number }) {
  const { data: d, w } = useApp();
  return (
    <div className="timeline">
      {d.activity
        .filter((x) => x.cid === cid)
        .map((x) => (
          <article key={x.id}>
            <small>{time(x.stamp)}</small>
            <b>
              {w("did_" + x.action)} · {x.name}
            </b>
            <p>{x.body}</p>
            {x.sha256 && <CompareFile digest={x.sha256} />}
          </article>
        ))}
    </div>
  );
}
export function CaseGraph({ c }: { c: Case }) {
  const { data: d, w, t } = useApp(),
    rows = d.entries.filter((e) => e.cid === c.id);
  const [focus, choose] = useState(0);
  const node =
    rows.find((e) => e.id === focus) ||
    rows.find((e) => d.reviews.some((r) => r.source === e.id)) ||
    rows.find((e) => rows.some((x) => x.record.basis === e.id)) ||
    rows.find((e) => types.includes(e.kind)) ||
    rows[0];
  if (!node) return <p>{w("empty")}</p>;
  const parents = rows.filter((e) =>
    node.record.links.some((l) => l.id === e.id),
  );
  const children = rows.filter((e) =>
    e.record.links.some((l) => l.id === node.id),
  );
  function render(e: Entry) {
    return (
      <button
        key={e.id}
        className={"node " + (e === node ? "chosen" : "")}
        onClick={() => choose(e.id)}
      >
        <span>
          <b>
            {w(e.kind)} · v{e.version}
          </b>
          <small>
            #{e.id} · {e.issuer}
          </small>
        </span>
        <Tag
          value={
            d.reviews.some((r) => r.decision === e.id && !r.outcome)
              ? "review"
              : status(e, rows)
          }
        />
      </button>
    );
  }
  return (
    <>
      <div className="rowtitle">
        <h2>
          <GitBranch />
          {w("map")}
        </h2>
        <select
          aria-label={w("certificates")}
          value={node.id}
          onChange={(e) => choose(+e.target.value)}
        >
          {rows.map((e) => (
            <option value={e.id} key={e.id}>
              #{e.id} · {w(e.kind)} v{e.version}
            </option>
          ))}
        </select>
      </div>
      <div className="actions graphTools">
        {rows
          .filter((e) => d.reviews.some((r) => r.replacement === e.id))
          .map((e) => (
            <Link className="outline" to={pathFor("impact/" + e.id)} key={e.id}>
              {w("impact")} · #{e.id} v{e.version}
              <ArrowRight />
            </Link>
          ))}
        {rows.some((e) => e.tar === node.tar && e.id !== node.id) && (
          <Link to={pathFor("compare/" + node.id)}>{w("compare")}</Link>
        )}
      </div>
      <div className="graph">
        <div>
          <b>{t("Based on", "Mbështetet në")}</b>
          {parents.map(render)}
          {!parents.length && (
            <small>{t("Original source", "Burim origjinal")}</small>
          )}
        </div>
        <ArrowRight />
        <div>
          <b>{t("Selected version", "Versioni i zgjedhur")}</b>
          {render(node)}
          <Link to={pathFor("entry/" + node.id)}>
            {w("verify")}
            <ChevronRight />
          </Link>
        </div>
        <ArrowRight />
        <div>
          <b>{t("Used by", "Përdoret nga")}</b>
          {children.map(render)}
          {!children.length && <small>{t("No dependants", "Pa varësi")}</small>}
        </div>
      </div>
      <p className="sub">
        {t(
          "Select a connected record to follow its evidence. Only direct, version-specific links appear.",
          "Zgjidh një dokument të lidhur për të ndjekur dëshmitë. Shihen vetëm lidhjet direkte të versionit.",
        )}
      </p>
    </>
  );
}

export function VerificationStatus({ e }: { e: Entry }) {
  const { data: d, t, w } = useApp();
  const result = d.checks.find(
    (v) => v.entry === e.id && v.role === "verifier" && v.org !== e.org,
  );
  return (
    <div className="checkline">
      <ShieldCheck />
      <span>
        {t("Independent check", "Verifikimi i pavarur")} ·{" "}
        {result
          ? w(result.ok ? "matched" : "failed")
          : t("Not checked", "Pa verifikuar")}
        {result && (
          <small>
            {result.name} · {time(result.stamp)}
          </small>
        )}
      </span>
    </div>
  );
}
export function Task({ r }: { r: Review }) {
  const { pathname } = useLocation();
  const { data: d, t, w, open } = useApp();
  const replacement = d.entries.find((x) => x.id === r.replacement)!;
  const own = r.org === d.user.org,
    confirmed = d.checks.find(
      (x) => x.actor === d.user.id && x.entry === r.replacement,
    )?.ok;
  const decision = d.entries.find((x) => x.id === r.decision)!;
  const key = r.outcome
    ? "resolved"
    : r.acknowledgement
      ? "acknowledged"
      : "pending";
  return (
    <article className="task">
      <div className="rowtitle">
        <h3>
          <Building2 />
          {decision.issuer}
        </h3>
        <Tag value={key} />
      </div>
      <div className="chain">
        <Link to={pathFor("case/" + r.cid)}>{code(r.cid)}</Link>
        <Link to={pathFor("entry/" + r.decision)}>
          {w("decision")} #{r.decision}
        </Link>
        <Link to={pathFor("entry/" + r.source)}>
          {w(replacement.kind)} v{replacement.version - 1}
        </Link>
        <ArrowRight />
        <Link to={pathFor("entry/" + r.replacement)}>
          v{replacement.version} · {w("did_" + replacement.action)}
        </Link>
      </div>
      <p>{decision.record.body}</p>
      <div className="checkline">
        <Building2 />
        <span>
          {r.delivered === null
            ? t("Review assigned", "Shqyrtimi u caktua")
            : r.delivered
              ? t(
                  "Office marked notice as read",
                  "Zyra shënoi njoftimin si të lexuar",
                )
              : t("Sent to office inbox", "Dërguar në kutinë e zyrës")}
        </span>
      </div>
      <VerificationStatus e={replacement} />
      <div className="actions">
        {r.acknowledgement && (
          <Link to={pathFor("entry/" + r.acknowledgement)}>
            <CheckCircle2 />
            {w("receipt")} #{r.acknowledgement}
          </Link>
        )}
        {r.outcome ? (
          <Link to={pathFor("entry/" + r.outcome)}>
            {w(
              d.entries.find((x) => x.id === r.outcome)?.record.outcome ||
                "decision",
            )}{" "}
            #{r.outcome}
            <ChevronRight />
          </Link>
        ) : own && confirmed ? (
          <button
            className="primary"
            onClick={() =>
              open(r.acknowledgement ? "reassess" : "ack", r.cid, r.id)
            }
          >
            {w(r.acknowledgement ? "reassess" : "ack")}
          </button>
        ) : pathname === pathFor("entry/" + r.replacement) ? (
          <button
            className="outline"
            onClick={() => document.getElementById("verify-copy")?.focus()}
          >
            <ShieldCheck />
            {w("verifyFirst")}
          </button>
        ) : (
          <Link className="outline" to={pathFor("entry/" + r.replacement)}>
            <ShieldCheck />
            {t("Verify replacement", "Verifiko versionin e ri")}
          </Link>
        )}
      </div>
    </article>
  );
}
