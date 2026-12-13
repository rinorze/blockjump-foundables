import { ArrowUpRight, Landmark } from "lucide-react";
import { api, permissions } from "../../model";
import { useDirectory } from "../../Workspace";
import { pathFor } from "../../navigation";
import { Link } from "react-router-dom";
export default function Organizations() {
  const {
    d,
    t,
    w,
    run,
    refresh,
    filter,
    user,
    admin,

    action,
    find,
    tools,
    title,
  } = useDirectory("team");
  return (
    <>
      {title(
        admin && (
          <>
            {action("org")}
            {action("user")}
          </>
        ),
      )}
      {tools(admin ? [...new Set(d.orgs.map((o) => o.role))] : [])}
      {d.orgs
        .filter(
          (o) =>
            (admin || o.id === user.org) &&
            (!filter || filter === o.role) &&
            find(
              o.name,
              w(o.role),
              ...d.users.filter((u) => u.org === o.id).map((u) => u.handle),
            ),
        )
        .map((o) => (
          <section className="office" key={o.id}>
            <h3>
              <Landmark />
              <Link to={pathFor("office/" + o.id)}>
                {o.name} · {w(o.role)} <ArrowUpRight />
              </Link>
            </h3>
            <div className="officeInfo">
              <span>
                {t("Enabled members", "Anëtarë aktivë")} ·{" "}
                {d.users.filter((u) => u.org === o.id && u.enabled).length}
              </span>
              <span>
                {w("cases")} ·{" "}
                {d.assignments.filter((a) => a.org === o.id).length}
              </span>
              <span>
                {t("Pending reviews", "Në pritje")} ·{" "}
                {d.reviews.filter((r) => r.org === o.id && !r.outcome).length}
              </span>
            </div>
            <p className="abilities">
              {permissions[o.role]?.length
                ? t("Can issue", "Mund të lëshojë") +
                  " · " +
                  permissions[o.role].map(w).join(", ")
                : o.role === "admin"
                  ? t(
                      "Accounts, organizations and case assignments",
                      "Llogaritë, organizatat dhe caktimet",
                    )
                  : o.role === "verifier"
                    ? t(
                        "Read and verify assigned cases",
                        "Lexon dhe verifikon rastet e caktuara",
                      )
                    : o.role === "citizen"
                      ? t(
                          "Personal records, evidence and appeals",
                          "Dokumentet personale, dëshmitë dhe ankesat",
                        )
                      : t(
                          "Decisions and reviews for assigned cases",
                          "Vendime dhe shqyrtime të rasteve të caktuara",
                        )}
            </p>
            {d.users
              .filter((u) => u.org === o.id)
              .map((u) => (
                <div key={u.id} className="item">
                  <span className="avatar">
                    {u.handle.charAt(0).toUpperCase()}
                  </span>
                  <b>
                    {u.handle} {u.manager ? t("· Manager", "· Menaxher") : ""}
                  </b>
                  <span className={u.enabled ? "tag green" : "tag rose"}>
                    {u.enabled
                      ? t("Enabled", "Aktive")
                      : t("Disabled", "Joaktive")}
                  </span>
                  {u.id !== user.id && (admin || !u.manager) && (
                    <button
                      className="outline"
                      onClick={() => {
                        if (
                          confirm(
                            t(
                              "Change access and end active sessions?",
                              "Ndrysho qasjen dhe mbyll seancat?",
                            ),
                          )
                        )
                          run(async () => {
                            await api("access", {
                              user: u.id,
                              enabled: !u.enabled,
                            });
                            await refresh();
                          });
                      }}
                    >
                      {u.enabled
                        ? t("Disable account", "Çaktivizo")
                        : t("Enable account", "Aktivizo")}
                    </button>
                  )}
                </div>
              ))}
          </section>
        ))}
    </>
  );
}
