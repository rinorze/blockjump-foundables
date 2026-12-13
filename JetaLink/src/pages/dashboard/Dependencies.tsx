import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { code } from "../../model";
import { useDesk } from "../../Desk";
import { CaseGraph } from "../../Records";
import { Trace } from "../../Impact";
import { pathFor } from "../../navigation";
import { Link } from "react-router-dom";
export default function Dependencies() {
  const { t, w, d, header } = useDesk("network");
  const [caseId, choose] = useState(d.reviews[0]?.cid || d.cases[0]?.id);
  const c = d.cases.find((c) => c.id === caseId),
    change = d.reviews.find((r) => r.cid === caseId);
  return (
    <>
      {header}
      <label>
        {w("cases")}
        <select value={caseId} onChange={(e) => choose(+e.target.value)}>
          {d.cases.map((c) => (
            <option key={c.id} value={c.id}>
              {code(c.id)} · {c.title}
            </option>
          ))}
        </select>
      </label>
      {c ? (
        <>
          <div className="rowtitle">
            <Link to={pathFor("case/" + c.id)}>
              {c.name} · {c.title}
              <ArrowRight />
            </Link>
          </div>
          {change && <Trace key={change.replacement} id={change.replacement} />}
          <section className="deskPanel">
            <h2>{t("All record links", "Të gjitha lidhjet")}</h2>
            <CaseGraph key={c.id} c={c} />
          </section>
        </>
      ) : (
        <p>{w("empty")}</p>
      )}
    </>
  );
}
