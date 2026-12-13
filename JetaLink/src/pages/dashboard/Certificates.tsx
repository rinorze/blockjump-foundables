import { ChevronRight } from "lucide-react";
import { active, code, date, status, type Entry, types } from "../../model";
import { Tag } from "../../Records";
import { useDirectory } from "../../Workspace";
import { pathFor } from "../../navigation";
import { Link } from "react-router-dom";
export default function Certificates() {
  const {
    d,
    t,
    w,
    filter,
    secondary,
    sort,
    offset,
    view,
    scopes,

    residentName,
    eligible,
    action,
    find,
    tools,
    pages,
    title,
  } = useDirectory("certificates");
  const phase = (e: Entry) =>
    d.reviews.some((r) => r.decision === e.id && !r.outcome)
      ? "review"
      : status(e, d.entries);
  const rows = d.entries
    .filter(
      (e) =>
        (!view ||
          (view === "latest"
            ? types.includes(e.kind) && active(e, d.entries)
            : e.kind === view)) &&
        (!filter || e.kind === filter) &&
        (!secondary || phase(e) === secondary) &&
        find(
          e.issuer,
          e.tar,
          e.checksum,
          code(e.cid),
          e.kind,
          w(e.kind),
          residentName(e),
          e.record.body,
          "#" + e.id,
          "v" + e.version,
        ),
    )
    .sort((a, b) =>
      sort === "name"
        ? residentName(a).localeCompare(residentName(b))
        : sort === "issuer"
          ? a.issuer.localeCompare(b.issuer)
          : sort === "expiry"
            ? (a.record.expires || "9999").localeCompare(
                b.record.expires || "9999",
              )
            : sort === "old"
              ? a.id - b.id
              : b.id - a.id,
    );
  return (
    <>
      {title(eligible && action("issue"))}
      {scopes([
        ["", t("All versions", "Të gjitha versionet")],
        ["latest", t("Latest certificates", "Certifikatat e fundit")],
        ["decision", t("Decisions", "Vendimet")],
        ["receipt", t("Receipts", "Konfirmimet")],
      ])}
      {tools([...types, "decision", "receipt", "finding"], true)}
      <div className="table ledger">
        <div className="tr head">
          <span>{t("Document / issuer", "Dokumenti / lëshuesi")}</span>
          <span>{w("citizen")}</span>
          <span>{t("Status", "Gjendja")}</span>
          <span>{t("Expires", "Skadon")}</span>
        </div>
        {rows.slice(offset, offset + 8).map((e) => (
          <Link key={e.id} className="tr" to={pathFor("entry/" + e.id)}>
            <div>
              <b>
                {w(e.kind)} · v{e.version}
              </b>
              <small>
                #{e.id} · {e.issuer} · {date(e.record.time)}
              </small>
            </div>
            <div className="holder">
              {residentName(e)}
              <small>{code(e.cid)}</small>
            </div>
            <Tag value={phase(e)} />
            <small>{e.record.expires ? date(e.record.expires) : "—"}</small>
            <ChevronRight />
          </Link>
        ))}
      </div>
      {!rows.length && <p className="empty">{w("empty")}</p>}
      {pages(rows.length)}
    </>
  );
}
