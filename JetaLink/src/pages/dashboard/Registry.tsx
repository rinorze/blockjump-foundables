import { ArrowRight } from "lucide-react";
import { code, time } from "../../model";
import { Health, useDesk } from "../../Desk";
import { Tag } from "../../Records";
import { pathFor } from "../../navigation";
import { Link } from "react-router-dom";
export default function Registry() {
  const { t, w, d, start, match, header, query, pager } = useDesk("registry");
  const rows = d.entries.filter((e) =>
    match(e.tar, e.checksum, e.issuer, w(e.kind), code(e.cid), "v" + e.version),
  );
  return (
    <>
      {header}
      <Health />
      {query}
      <div className="deskPanel">
        {rows.slice(start, start + 10).map((e) => {
          const checks = d.checks.filter((v) => v.entry === e.id);
          return (
            <Link
              className="item regLine"
              to={pathFor("entry/" + e.id)}
              key={e.id}
            >
              <div>
                <b>
                  {code(e.cid)} · {w(e.kind)} · v{e.version}
                </b>
                <code>{e.tar}</code>
                <small>
                  {e.issuer} · {time(e.record.time)}
                </small>
              </div>
              {checks.length ? (
                <Tag value={checks[0].ok ? "matched" : "failed"} />
              ) : (
                t("No checks", "Pa verifikim")
              )}
              <ArrowRight />
            </Link>
          );
        })}
        {pager(rows.length)}
      </div>
    </>
  );
}
