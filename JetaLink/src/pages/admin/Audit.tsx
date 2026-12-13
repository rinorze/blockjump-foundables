import { ShieldCheck } from "lucide-react";
import { time } from "../../model";
import { useDesk } from "../../Desk";
export default function Audit() {
  const { w, d, start, match, header, query, pager } = useDesk("audit");
  const rows = d.security.filter((x) =>
    match(x.action, d.users.find((u) => u.id === x.actor)?.handle, x.stamp),
  );
  return (
    <>
      {header}
      {query}
      <section className="deskPanel">
        {rows.slice(start, start + 10).map((a, i) => (
          <div className="item" key={i}>
            <ShieldCheck />
            <div>
              <b>{w(a.action === "signin" ? "signinEvent" : a.action)}</b>
              <small>{time(a.stamp)}</small>
            </div>
            {d.users.find((u) => u.id === a.actor)?.handle || "—"}
          </div>
        ))}
        {pager(rows.length)}
      </section>
    </>
  );
}
