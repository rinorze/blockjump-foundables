import { useState } from "react";
import { Landmark, Search, ScrollText } from "lucide-react";
import { date, useApp } from "../model";
import { Chip, CType, kind, state, useLabel, useV1 } from "./kit";
import "./national.css";

type Inst = {
  id: number;
  code: string;
  name: string;
  kind: string;
  municipality: string;
  parent: number | null;
  status: string;
  fictional: number;
  grants: {
    credential_type: string;
    status: string;
    valid_until: string | null;
  }[];
};
type Detail = Inst & {
  decisions: {
    id: number;
    credential_type: string | null;
    decision: string;
    reason: string;
    evidence: string;
    stamp: string;
    hash: string;
    reviewer_institution: string | null;
  }[];
};

export default function PublicInstitutions() {
  const { t } = useApp();
  const label = useLabel();
  const list = useV1<Inst[]>("institutions");
  const catalog = useV1<CType[]>("catalog");
  const [query, search] = useState("");
  const [open, choose] = useState<number>();
  const detail = useV1<Detail>(open ? "institutions/" + open : null);
  const typeName = (code: string) =>
    label(catalog.data?.find((c) => c.code === code)?.names) || code;
  const rows = (list.data || []).filter((i) =>
    [i.name, i.code, i.municipality, kind(t, i.kind)]
      .join(" ")
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <div className="nl-public">
      <div className="nl-hero">
        <div className="eyebrow">
          <Landmark /> {t("Institution register", "Regjistri i institucioneve")}
        </div>
        <h1>{t("Who may issue what", "Kush mund të lëshojë çfarë")}</h1>
        <p>
          {t(
            "Each institution keeps its own authority. Registration on JetaLink gives no power to issue: a designated authority must grant each credential type, with evidence. All names in this pilot are fictional.",
            "Çdo institucion e ruan autoritetin e vet. Regjistrimi në JetaLink nuk jep të drejtë lëshimi: një autoritet i caktuar duhet ta japë çdo lloj kredenciali, me dëshmi. Të gjithë emrat në këtë pilot janë fiktivë.",
          )}
        </p>
      </div>
      <label className="search nl-search">
        <Search />
        <input
          type="search"
          aria-label={t("Search institutions", "Kërko institucione")}
          placeholder={t(
            "Name, code, municipality or kind…",
            "Emri, kodi, komuna ose lloji…",
          )}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="nl-instlist">
        {rows.map((i) => (
          <article
            key={i.id}
            className={"nl-card nl-inst" + (open === i.id ? " open" : "")}
          >
            <button
              className="nl-insthead"
              aria-expanded={open === i.id}
              onClick={() => choose(open === i.id ? undefined : i.id)}
            >
              <div>
                <small>{i.code}</small>
                <b>{i.name}</b>
                <span className="nl-muted">
                  {kind(t, i.kind)} · {i.municipality}
                </span>
              </div>
              <Chip s={i.status} />
            </button>
            {!!i.grants.length && (
              <ul className="nl-grants">
                {i.grants.map((g) => (
                  <li key={g.credential_type}>
                    <Chip s={g.status} /> {typeName(g.credential_type)}
                    {g.valid_until && (
                      <small>
                        {" "}
                        · {t("until", "deri më")} {date(g.valid_until)}
                      </small>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {open === i.id && detail.data && (
              <div className="nl-decisions">
                <h3>
                  <ScrollText />{" "}
                  {t("Authorization history", "Historiku i autorizimeve")}
                </h3>
                <ol>
                  {detail.data.decisions.map((d) => (
                    <li key={d.id}>
                      <div>
                        <b>{state(t, d.decision)}</b>
                        {d.credential_type && (
                          <> · {typeName(d.credential_type)}</>
                        )}
                        <small> · {date(d.stamp)}</small>
                      </div>
                      <p>
                        {d.reason}. {t("Evidence:", "Dëshmia:")} {d.evidence}
                        {d.reviewer_institution && (
                          <>
                            {" "}
                            · {t("Decided by", "Vendosi")}{" "}
                            {d.reviewer_institution}
                          </>
                        )}
                      </p>
                      <code
                        title={t(
                          "Tamper-evident chain hash",
                          "Hash i zinxhirit që zbulon ndërhyrjet",
                        )}
                      >
                        {d.hash.slice(0, 16)}…
                      </code>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </article>
        ))}
        {list.data && !rows.length && (
          <p className="empty">
            {t("No institution matches.", "Asnjë institucion nuk përputhet.")}
          </p>
        )}
      </div>
    </div>
  );
}
