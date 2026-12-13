import { ArrowRight } from "lucide-react";
import { code, time } from "../../model";
import { useDesk } from "../../Desk";
import { pathFor, paths } from "../../navigation";
import { Link } from "react-router-dom";
export default function Documents() {
  const { t, w, d, header } = useDesk("documents");
  const rows = d.activity.filter((a) => a.action === "evidence");
  return (
    <>
      {header}
      <section className="deskPanel">
        {rows.map((a) => (
          <Link
            className="item regLine"
            to={pathFor("case/" + a.cid)}
            key={a.id}
          >
            <div>
              {code(a.cid)} · {a.body}
              <small>{time(a.stamp)}</small>
              <code>{a.sha256}</code>
            </div>
          </Link>
        ))}
        {!rows.length && <p>{w("empty")}</p>}
      </section>
      <Link to={paths.cases}>
        {t(
          "Choose a case to add evidence",
          "Zgjidh një rast për të shtuar dëshmi",
        )}
        <ArrowRight />
      </Link>
    </>
  );
}
