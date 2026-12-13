import { code } from "../../model";
import { Tag } from "../../Records";
import { useDirectory } from "../../Workspace";
import { pathFor } from "../../navigation";
import { Link } from "react-router-dom";
export default function Residents() {
  const {
    d,
    t,
    w,
    open,
    filter,
    offset,

    action,
    find,
    tools,
    pages,
    title,
  } = useDirectory("people");
  const rows = d.people.filter(
    (x) =>
      find(x.name, x.ref, x.town) &&
      (!filter || d.cases.some((c) => c.person === x.id && c.state === filter)),
  );
  return (
    <>
      {title(action("person"))}
      {tools(["open", "disputed", "review", "resolved", "archived"])}
      <section className="roster">
        <div className="rosterHead">
          <span>{w("citizen")}</span>
          <span>{t("Municipality", "Komuna")}</span>
          <span>{w("cases")}</span>
          <span>{t("Latest case", "Rasti i fundit")}</span>
        </div>
        {rows.slice(offset, offset + 8).map((p) => {
          const list = d.cases.filter((c) => c.person === p.id);
          return (
            <div className="item" key={p.id}>
              <Link to={pathFor("directory/" + p.id)}>
                <span className="avatar">
                  {p.name
                    .split(" ")
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((s) => s[0])
                    .join("")}
                </span>
                <div>
                  {p.name}
                  <small>{p.ref}</small>
                </div>
              </Link>
              <span>{p.town}</span>
              <span className="numFiles">{list.length}</span>
              <div>
                {list[0] ? (
                  <Link to={pathFor("case/" + list[0].id)}>
                    {code(list[0].id)} <Tag value={list[0].state} />
                  </Link>
                ) : (
                  "—"
                )}
              </div>
              <button
                className="outline"
                onClick={() => open("create", undefined, p.id)}
              >
                {w("create")}
              </button>
            </div>
          );
        })}
        {!rows.length && <p className="empty">{w("empty")}</p>}
      </section>
      {pages(rows.length)}
    </>
  );
}
