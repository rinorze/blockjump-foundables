import { ShieldCheck } from "lucide-react";
import { useApp } from "./model";
import { paths } from "./navigation";
import { Link } from "react-router-dom";
export function Article({
  page,
  notes,
  children,
}: {
  page: string;
  notes: string[];
  children?: React.ReactNode;
}) {
  const { w } = useApp();
  const [title, lead, ...rest] = notes;
  return (
    <>
      <section className="library">
        <div className="eyebrow">JetaLink / {w(page)}</div>
        <h1>{title}</h1>
        <p>{lead}</p>
        {rest.map((x) => (
          <p key={x}>{x}</p>
        ))}
      </section>
      {children}
      <div className="libraryLinks">
        <ShieldCheck />
        <Link to={paths.sign}>{w("sign")}</Link>
        <Link to={paths.verify}>{w("verify")}</Link>
        <Link to={paths.help}>{w("help")}</Link>
        <Link to={paths.trust}>{w("trust")}</Link>
      </div>
    </>
  );
}
