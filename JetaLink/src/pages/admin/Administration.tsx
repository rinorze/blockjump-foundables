import { ArrowRight } from "lucide-react";
import { useApp } from "../../model";
import { Operations } from "../../Workspace";
import { paths } from "../../navigation";
import { Link } from "react-router-dom";
export default function Administration() {
  const { data: d, t, w } = useApp();
  return (
    <Operations
      title={t("Platform administration", "Administrimi i platformës")}
    >
      {" "}
      <div className="actions">
        <Link className="primary" to={paths.team}>
          {w("team")} · {d.orgs.length}
        </Link>
        <Link className="outline" to={paths.audit}>
          {w("audit")} · {d.users.filter((u) => u.enabled).length}{" "}
          {t("active accounts", "llogari aktive")}
        </Link>
        <Link to={paths.registry}>
          {w("monitor")} <ArrowRight />
        </Link>
      </div>
    </Operations>
  );
}
