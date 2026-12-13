import { canCreate, code } from "../../model";
import { Cases, useDirectory } from "../../Workspace";
export default function CasesPage() {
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
    user,
    add,
    find,
    tools,
    pages,
    title,
  } = useDirectory("cases");
  const ranks = ["urgent", "high", "routine"];
  const rows = d.cases
    .filter(
      (c) =>
        (!view ||
          (view === "active"
            ? !["resolved", "archived"].includes(c.state)
            : view === "mine"
              ? d.owners.some((o) => o.cid === c.id && o.id === user.id)
              : c.state === view)) &&
        (!filter || c.state === filter) &&
        (!secondary || secondary === c.priority) &&
        find(
          c.title,
          c.name,
          c.town,
          c.ref,
          c.organization,
          code(c.id),
          d.owners.find((o) => o.cid === c.id)?.handle,
        ),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "priority"
          ? ranks.indexOf(a.priority) - ranks.indexOf(b.priority)
          : 0,
    );
  return (
    <>
      {title(canCreate(user) && add)}
      {scopes([
        ["", t("All cases", "Të gjitha rastet")],
        ["active", t("Active", "Aktive")],
        ...(canCreate(user)
          ? [["mine", t("Assigned to me", "Caktuar për mua")]]
          : []),
        ["archived", w("archived")],
      ])}
      {tools(["open", "disputed", "review", "resolved", "archived"], true)}
      <Cases rows={rows.slice(offset, offset + 8)} />
      {pages(rows.length)}
    </>
  );
}
