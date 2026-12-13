import { permissions } from "../../model";
import { Health, useDesk } from "../../Desk";
import { paths } from "../../navigation";
import { Link } from "react-router-dom";
export default function Settings() {
  const { t, w, user, header } = useDesk("settings");
  return (
    <>
      {header}
      <section className="directory">
        <h1>{user.handle}</h1>
        <p>
          {user.organization} · {w(user.role)}
        </p>
      </section>
      <div className="deskPanel">
        <h2>{t("Your access", "Qasja jote")}</h2>
        <p>
          {user.role === "citizen"
            ? t(
                "You can view your cases, add evidence and challenge a decision.",
                "Mund të shohësh rastet e tua, të shtosh dëshmi dhe të kundërshtosh një vendim.",
              )
            : user.role === "admin"
              ? w("team")
              : t("Assigned cases only", "Vetëm rastet e caktuara")}
        </p>
        <p>{permissions[user.role]?.map(w).join(" · ")}</p>
        <Link to={paths.sign}>
          {t("Sign in with another account", "Hyr me një llogari tjetër")}
        </Link>{" "}
        · <Link to={paths.help}>{w("help")}</Link>
      </div>
      <Health />
    </>
  );
}
