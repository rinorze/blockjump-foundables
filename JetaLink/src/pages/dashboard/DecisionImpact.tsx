import { useApp } from "../../model";
import { Trace } from "../../Impact";
import { paths } from "../../navigation";
import { Link, useParams } from "react-router-dom";
export default function DecisionImpact() {
  const id = Number(useParams().id);
  const { w } = useApp();
  return (
    <>
      <Link to={paths.reviews} className="back">
        {w("reviews")} / {w("impact")}
      </Link>
      <h1>{w("reviews")}</h1>
      <Trace id={id} />
    </>
  );
}
