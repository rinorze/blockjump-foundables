import { useCallback, useEffect, useRef, useState } from "react";
import {
  CircleCheck,
  CircleX,
  CircleHelp,
  CircleDashed,
  ShieldCheck,
  Fingerprint,
  Landmark,
  CalendarClock,
  Scale,
  KeyRound,
} from "lucide-react";
import { api, date, time, useApp } from "../model";

export type Names = { en: string; sq: string; sr: string };
export type Field = {
  key: string;
  type: "string" | "integer" | "boolean" | "enum" | "date";
  required?: boolean;
  options?: string[];
  min?: number;
  max?: number;
  pattern?: string;
  public?: boolean;
  label: Names;
};
export type CType = {
  code: string;
  version: number;
  names: Names;
  category: string;
  issuer_kinds: string[];
  authority_kinds: string[];
  approval: Record<string, boolean>;
  validity_months: number | null;
  fields: Field[];
  recognition: Names;
  legal_status: string;
  legal_refs: string[];
  profile_tar: string | null;
  digest: string;
};
export type Role = {
  role: string;
  institution: number;
  code: string;
  name: string;
  kind: string;
  status: string;
};

export function useV1<T>(path: string | null) {
  const [data, set] = useState<T>();
  const [error, fail] = useState("");
  const load = useCallback(async () => {
    if (!path) return;
    try {
      fail("");
      set(await api<T>("v1/" + path));
    } catch (e) {
      fail((e as Error).message);
    }
  }, [path]);
  useEffect(() => {
    load();
  }, [load]);
  return { data, error, reload: load };
}

export function useLabel() {
  const { lang } = useApp();
  return (n?: Names) => (n ? n[lang as keyof Names] || n.en : "");
}

// Engine refusals arrive as short English sentences. Translate the known ones.
export function useExplain() {
  const { t } = useApp();
  return (detail: string) => {
    const known: Record<string, string> = {
      forbidden: t(
        "Your account does not have this permission.",
        "Llogaria juaj nuk e ka këtë leje.",
      ),
      signin: t("Please sign in again.", "Ju lutem hyni përsëri."),
      stale: t(
        "Someone changed this record. Reload and try again.",
        "Dikush e ndryshoi këtë dokument. Rifreskoni dhe provoni përsëri.",
      ),
      offline: t(
        "The Registry did not confirm. Nothing was saved.",
        "Regjistri nuk konfirmoi. Asgjë nuk u ruajt.",
      ),
      missing: t("Not found.", "Nuk u gjet."),
      holder: t(
        "No holder has this reference.",
        "Asnjë mbajtës nuk e ka këtë referencë.",
      ),
      duplicate: t("This already exists.", "Kjo ekziston tashmë."),
      invalid: t(
        "Check the form and try again.",
        "Kontrolloni formularin dhe provoni përsëri.",
      ),
      connection: t(
        "No connection to the server.",
        "Nuk ka lidhje me serverin.",
      ),
      slow: t(
        "Too many requests. Wait a minute.",
        "Shumë kërkesa. Prisni një minutë.",
      ),
      "this institution kind cannot issue this type": t(
        "This kind of institution cannot issue this credential type.",
        "Ky lloj institucioni nuk mund ta lëshojë këtë lloj kredenciali.",
      ),
      "no active authorization for this credential type": t(
        "Your institution has no active authorization for this credential type.",
        "Institucioni juaj nuk ka autorizim aktiv për këtë lloj kredenciali.",
      ),
      "only a designated authority can decide this": t(
        "Only a reviewer of the designated authority can decide this.",
        "Vetëm një shqyrtues i autoritetit të caktuar mund ta vendosë këtë.",
      ),
      "no self-authorization": t(
        "An institution cannot authorize itself.",
        "Një institucion nuk mund ta autorizojë veten.",
      ),
      "the drafter cannot approve their own change": t(
        "The person who drafted a change cannot approve it.",
        "Personi që e hartoi ndryshimin nuk mund ta miratojë.",
      ),
      "a reason is required": t(
        "Give a reason of at least eight characters.",
        "Jepni një arsye me të paktën tetë karaktere.",
      ),
      "nothing changed": t("Nothing was changed.", "Asgjë nuk u ndryshua."),
      "share expired or revoked": t(
        "This sharing link has expired or was withdrawn.",
        "Kjo lidhje ndarjeje ka skaduar ose është tërhequr.",
      ),
      "a change is already waiting": t(
        "Another change is already waiting for approval.",
        "Një ndryshim tjetër pret tashmë miratimin.",
      ),
      "acknowledge first": t(
        "Acknowledge the review first.",
        "Fillimisht konfirmoni marrjen e shqyrtimit.",
      ),
      "step up": t(
        "Confirm with your authenticator code to continue.",
        "Konfirmoni me kodin e autentikuesit për të vazhduar.",
      ),
      mfa: t("That code was not accepted.", "Ky kod nuk u pranua."),
      "mfa enrollment required": t(
        "Set up two-factor sign-in in Security first.",
        "Fillimisht vendosni hyrjen me dy faktorë te Siguria.",
      ),
      "sign in as the receiving institution": t(
        "Sign in as the institution this was shared with.",
        "Hyni si institucioni me të cilin u nda.",
      ),
      "this share was issued to another institution": t(
        "This sharing link was issued to a different institution.",
        "Kjo lidhje ndarjeje u lëshua për një institucion tjetër.",
      ),
      "no active institutional signing identity": t(
        "This institution has no active signing identity. An administrator must create one.",
        "Ky institucion nuk ka identitet aktiv nënshkrimi. Administratori duhet ta krijojë.",
      ),
      "a Registry registration is still in progress": t(
        "A Registry registration for this credential is still in progress.",
        "Një regjistrim në Regjistër për këtë kredencial është ende në vazhdim.",
      ),
      "the receiving institution is not active": t(
        "The receiving institution is not active.",
        "Institucioni pranues nuk është aktiv.",
      ),
      evidence: t(
        "Describe the evidence in at least eight characters.",
        "Përshkruani dëshminë me të paktën tetë karaktere.",
      ),
    };
    if (known[detail]) return known[detail];
    const [word, rest] = detail.split(": ");
    const field: Record<string, string> = {
      required: t("Required field", "Fushë e detyrueshme"),
      "unknown field": t("Unknown field", "Fushë e panjohur"),
      option: t("Choose a listed option", "Zgjidhni një opsion të listuar"),
      range: t("Value out of range", "Vlerë jashtë kufijve"),
      format: t("Wrong format", "Format i gabuar"),
      "future date": t(
        "Date cannot be in the future",
        "Data nuk mund të jetë në të ardhmen",
      ),
      length: t("Wrong length", "Gjatësi e gabuar"),
    };
    if (rest && field[word]) return field[word] + ": " + rest;
    if (detail.startsWith("institution "))
      return (
        t("Institution status: ", "Statusi i institucionit: ") +
        state(t, detail.slice(12))
      );
    return detail;
  };
}

export function useAct() {
  const explain = useExplain();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [done, say] = useState("");
  async function act(fn: () => Promise<unknown>, message = "") {
    wait(true);
    fail("");
    say("");
    try {
      await fn();
      say(message);
      return true;
    } catch (e) {
      if ((e as Error).message === "step up")
        window.dispatchEvent(new Event("jl-stepup"));
      fail(explain((e as Error).message));
      return false;
    } finally {
      wait(false);
    }
  }
  return { act, busy, error, done, fail };
}

export function state(t: (en: string, sq: string) => string, s: string) {
  const map: Record<string, [string, string]> = {
    active: ["Active", "Aktiv"],
    draft: ["Draft", "Draft"],
    pending_approval: ["Waiting for approval", "Në pritje të miratimit"],
    suspended: ["Suspended", "Pezulluar"],
    revoked: ["Revoked", "Revokuar"],
    expired: ["Expired", "Skaduar"],
    superseded: ["Superseded", "Zëvendësuar"],
    archived: ["Archived", "Arkivuar"],
    not_yet_effective: ["Not yet effective", "Ende jo efektiv"],
    pending_registration: ["Registration pending", "Regjistrimi në pritje"],
    pending_authorization: ["Authorization pending", "Autorizimi në pritje"],
    pass: ["Confirmed", "Konfirmuar"],
    verified: ["Verified", "Verifikuar"],
    failed: ["Failed", "Dështoi"],
    pending: ["Pending", "Në pritje"],
    ready_for_anchor: ["Queued for the Registry", "Në radhë për Regjistrin"],
    anchoring: ["Registering", "Duke u regjistruar"],
    anchored: ["Registered", "Regjistruar"],
    verification_pending: ["Awaiting confirmation", "Në pritje të konfirmimit"],
    recovery_required: ["Needs recovery", "Kërkon rikuperim"],
    cancelled: ["Cancelled", "Anuluar"],
    missing: ["Missing", "Mungon"],
    fail: ["Failed", "Dështoi"],
    simulated: ["Simulated", "Simuluar"],
    unconfirmed: ["Unconfirmed", "E pakonfirmuar"],
    not_assessed: ["Not assessed", "Pa vlerësuar"],
    awaiting_ack: ["Awaiting acknowledgement", "Në pritje të konfirmimit"],
    reassessment_due: ["Reassessment due", "Pritet rivlerësimi"],
    maintained: ["Decision maintained", "Vendimi u ruajt"],
    changed: ["Decision changed", "Vendimi u ndryshua"],
    withdrawn: ["Decision withdrawn", "Vendimi u tërhoq"],
    issue: ["Issued", "Lëshuar"],
    amend: ["Amended", "Ndryshuar"],
    reinstate: ["Reinstated", "Rikthyer"],
    suspend: ["Suspended", "Pezulluar"],
    revoke: ["Revoked", "Revokuar"],
    grant: ["Granted", "Dhënë"],
    reject: ["Rejected", "Refuzuar"],
    register: ["Registered", "Regjistruar"],
    archive: ["Archived", "Arkivuar"],
  };
  const pair = map[s];
  return pair ? t(pair[0], pair[1]) : s;
}

export function tone(s: string) {
  if (
    [
      "active",
      "pass",
      "verified",
      "anchored",
      "grant",
      "maintained",
      "issue",
      "reinstate",
    ].includes(s)
  )
    return "good";
  if (
    [
      "revoked",
      "fail",
      "failed",
      "recovery_required",
      "reject",
      "revoke",
      "withdrawn",
    ].includes(s)
  )
    return "bad";
  if (
    [
      "suspended",
      "expired",
      "superseded",
      "pending_approval",
      "pending_authorization",
      "unconfirmed",
      "suspend",
      "changed",
      "amend",
      "awaiting_ack",
      "reassessment_due",
      "pending",
      "ready_for_anchor",
      "anchoring",
      "verification_pending",
    ].includes(s)
  )
    return "warn";
  return "neutral";
}

export function Chip({ s }: { s: string }) {
  const { t } = useApp();
  return <span className={"nl-chip " + tone(s)}>{state(t, s)}</span>;
}

export function kind(t: (en: string, sq: string) => string, k: string) {
  const map: Record<string, [string, string]> = {
    education_authority: ["Education authority", "Autoritet arsimor"],
    health_authority: ["Health authority", "Autoritet shëndetësor"],
    civil_registration_authority: [
      "Civil registration authority",
      "Autoritet i gjendjes civile",
    ],
    platform: ["Platform operator", "Operator i platformës"],
    university: ["University", "Universitet"],
    vet_provider: ["Vocational provider", "Ofrues i arsimit profesional"],
    school: ["School", "Shkollë"],
    civil_registry: ["Civil registry office", "Zyrë e gjendjes civile"],
    hospital: ["Healthcare institution", "Institucion shëndetësor"],
    licensing_body: ["Licensing body", "Organ licencues"],
    ministry: ["Ministry", "Ministri"],
    agency: ["Public agency", "Agjenci publike"],
    municipality: ["Municipality", "Komunë"],
    department: ["Organizational unit", "Njësi organizative"],
    employer: ["Employer", "Punëdhënës"],
  };
  const pair = map[k];
  return pair ? t(pair[0], pair[1]) : k;
}

export function roleName(t: (en: string, sq: string) => string, r: string) {
  const map: Record<string, [string, string]> = {
    platform_admin: ["Platform administrator", "Administrator i platformës"],
    platform_auditor: ["Platform auditor", "Auditor i platformës"],
    authorization_reviewer: [
      "Authorization reviewer",
      "Shqyrtues i autorizimeve",
    ],
    inst_admin: ["Institution administrator", "Administrator i institucionit"],
    issuer: ["Issuer", "Lëshues"],
    approver: ["Approver", "Miratues"],
    verifier: ["Verifier", "Verifikues"],
    auditor: ["Auditor", "Auditor"],
  };
  const pair = map[r];
  return pair ? t(pair[0], pair[1]) : r;
}

export function Value({ f, v }: { f?: Field; v: unknown }) {
  const { t } = useApp();
  if (v === undefined || v === null || v === "")
    return <span className="nl-muted">—</span>;
  if (typeof v === "boolean") return <>{v ? t("Yes", "Po") : t("No", "Jo")}</>;
  if (f?.type === "date" && typeof v === "string") return <>{date(v)}</>;
  return <>{String(v)}</>;
}

export type Verification = {
  credential: {
    id: string;
    type: string;
    names: Names;
    version: number;
    latest_version: number;
    issued: string;
    effective: string;
    expires: string | null;
    issuer: {
      name: string;
      code: string;
      kind: string;
      status: string;
      fictional: boolean;
    };
    profile_tar: string | null;
  };
  checks: {
    existence: { state: string };
    seal?: {
      state: string;
      key?: string;
      key_status?: string;
      qualified: boolean;
      provider?: string;
      signed_before_revocation?: boolean;
    };
    integrity: {
      state: string;
      detail?: string;
      registry?: string;
      contract?: string;
      computed?: string;
      tar?: string;
    };
    issuer_authority: {
      state: string;
      at_issuance?: { decision: string; stamp: string; hash: string };
      current_grant?: string;
      issuer_status_now: string;
    };
    validity: { state: string; amended: boolean };
    recognition: { state: string; note: Names };
    authorization: { level: string; disclosed_fields: string[] };
  };
  simulated?: boolean;
  disclosed: Record<string, unknown>;
  history: { version: number; change: string; stamp: string }[];
  legal_status: string;
};

function Icon({ s }: { s: string }) {
  const good = tone(s) === "good";
  const bad = tone(s) === "bad";
  if (good) return <CircleCheck className="nl-ok" />;
  if (bad) return <CircleX className="nl-bad" />;
  if (s === "not_assessed" || s === "simulated" || s === "missing")
    return <CircleDashed className="nl-neutral" />;
  return <CircleHelp className="nl-warn" />;
}

export function Layers({ v, fields }: { v: Verification; fields?: Field[] }) {
  const { t } = useApp();
  const label = useLabel();
  const c = v.checks;
  const level: Record<string, string> = {
    public: t(
      "Public check: no personal data shown",
      "Kontroll publik: nuk shfaqen të dhëna personale",
    ),
    holder_share: t(
      "Shared by the holder: only the fields they chose",
      "Ndarë nga mbajtësi: vetëm fushat që zgjodhi",
    ),
    issuer: t(
      "Issuing institution: full record",
      "Institucioni lëshues: dokumenti i plotë",
    ),
  };
  const rows: [typeof ShieldCheck, string, string, string][] = [
    [
      Fingerprint,
      t("Integrity", "Integriteti"),
      c.integrity.state,
      c.integrity.state === "verified"
        ? t(
            "The registered fingerprint, the Registry and the smart contract agree.",
            "Gjurma e regjistruar, Regjistri dhe kontrata inteligjente përputhen.",
          )
        : c.integrity.state === "simulated"
          ? t(
              "Simulation: the record matches its fingerprint, but no Registry or chain was consulted. This is not a proof.",
              "Simulim: dokumenti përputhet me gjurmën, por nuk u konsultua Regjistri apo zinxhiri. Kjo nuk është provë.",
            )
          : c.integrity.state === "pending"
            ? t(
                "Not yet confirmed by the Registry.",
                "Ende e pakonfirmuar nga Regjistri.",
              )
            : c.integrity.state === "unconfirmed"
              ? t(
                  "The Registry or chain could not be reached. Try again later.",
                  "Regjistri ose zinxhiri nuk u arrit. Provoni më vonë.",
                )
              : t(
                  "The record does not match its registered fingerprint. Do not rely on it.",
                  "Dokumenti nuk përputhet me gjurmën e regjistruar. Mos u mbështetni në të.",
                ),
    ],
    ...(c.seal
      ? ([
          [
            KeyRound,
            t("Institution seal", "Vula e institucionit"),
            c.seal.state,
            c.seal.state === "verified"
              ? t(
                  "Sealed with the institution's own key.",
                  "Vulosur me çelësin e vetë institucionit.",
                ) +
                (c.seal.signed_before_revocation
                  ? " " +
                    t(
                      "The key was revoked later, after this signature.",
                      "Çelësi u revokua më vonë, pas këtij nënshkrimi.",
                    )
                  : "") +
                " " +
                t(
                  "This is not a qualified electronic signature.",
                  "Ky nuk është nënshkrim elektronik i kualifikuar.",
                )
              : c.seal.state === "missing"
                ? t(
                    "No seal is recorded for this version.",
                    "Për këtë version nuk ka vulë të regjistruar.",
                  )
                : t(
                    "The seal does not check out, or the key was compromised before signing. Do not rely on it.",
                    "Vula nuk kalon kontrollin, ose çelësi ishte i kompromentuar para nënshkrimit. Mos u mbështetni.",
                  ),
          ],
        ] as [typeof ShieldCheck, string, string, string][])
      : []),
    [
      Landmark,
      t("Issuer authority", "Autoriteti i lëshuesit"),
      c.issuer_authority.state,
      (c.issuer_authority.state === "pass"
        ? t(
            "The issuer held an active authorization for this type when this version was registered.",
            "Lëshuesi kishte autorizim aktiv për këtë lloj kur u regjistrua ky version.",
          )
        : t(
            "No valid authorization was found for this version.",
            "Nuk u gjet autorizim i vlefshëm për këtë version.",
          )) +
        (c.issuer_authority.issuer_status_now !== "active"
          ? " " +
            t(
              "The issuer's current status is: ",
              "Statusi aktual i lëshuesit është: ",
            ) +
            state(t, c.issuer_authority.issuer_status_now) +
            "."
          : ""),
    ],
    [
      CalendarClock,
      t("Validity", "Vlefshmëria"),
      c.validity.state,
      c.validity.state === "superseded"
        ? t(
            "A newer version exists. Ask the holder for the current one.",
            "Ekziston një version më i ri. Kërkojini mbajtësit versionin aktual.",
          )
        : c.validity.state === "active"
          ? c.validity.amended
            ? t(
                "Currently valid. It has been amended; the history is below.",
                "Aktualisht i vlefshëm. Është ndryshuar; historiku është më poshtë.",
              )
            : t("Currently valid.", "Aktualisht i vlefshëm.")
          : t("Not currently valid.", "Aktualisht jo i vlefshëm."),
    ],
    [
      Scale,
      t("Recognition", "Njohja"),
      c.recognition.state,
      label(c.recognition.note),
    ],
    [
      KeyRound,
      t("Your access", "Qasja juaj"),
      "neutral",
      level[c.authorization.level] || c.authorization.level,
    ],
  ];
  return (
    <div className="nl-layers">
      {v.simulated && (
        <div className="nl-banner warn" role="status">
          {t(
            "SIMULATION: this record was never written to the Registry or a blockchain. It is a test record, not a proof.",
            "SIMULIM: ky dokument nuk është shkruar kurrë në Regjistër ose blockchain. Është dokument prove, jo provë.",
          )}
        </div>
      )}
      {rows.map(([I, name, s, text]) => (
        <div className="nl-layer" key={name}>
          <I className="nl-layericon" />
          <div>
            <b>{name}</b>
            <p>{text}</p>
          </div>
          {s !== "neutral" && (
            <span className="nl-layerstate">
              <Icon s={s} />
              {state(t, s)}
            </span>
          )}
        </div>
      ))}
      {!!Object.keys(v.disclosed).length && (
        <dl className="nl-fields">
          {Object.entries(v.disclosed).map(([k, val]) => {
            const f = fields?.find((x) => x.key === k);
            return (
              <div key={k}>
                <dt>
                  {k === "holder_name"
                    ? t("Holder", "Mbajtësi")
                    : f
                      ? label(f.label)
                      : k}
                </dt>
                <dd>
                  <Value f={f} v={val} />
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      <p className="nl-footnote">
        {t(
          "Each line is a separate question. A confirmed fingerprint does not prove that the facts are true, and a valid credential does not oblige anyone to accept it.",
          "Çdo rresht është pyetje më vete. Gjurma e konfirmuar nuk provon se faktet janë të vërteta, dhe një kredencial i vlefshëm nuk e detyron askënd ta pranojë.",
        )}
      </p>
    </div>
  );
}

export function eventName(t: (en: string, sq: string) => string, k: string) {
  const map: Record<string, [string, string]> = {
    drafted: ["Change drafted", "Ndryshimi u hartua"],
    registered: ["Registered on the Registry", "U regjistrua në Regjistër"],
    rejected: ["Change rejected", "Ndryshimi u refuzua"],
    shared: ["Shared by the holder", "U nda nga mbajtësi"],
    share_revoked: ["Sharing withdrawn", "Ndarja u tërhoq"],
    relied: ["Reliance recorded", "U regjistrua mbështetja"],
    review_opened: ["Review opened", "U hap shqyrtimi"],
    review_acknowledged: ["Review acknowledged", "Shqyrtimi u konfirmua"],
    review_resolved: ["Review resolved", "Shqyrtimi u zgjidh"],
    correction_requested: ["Correction requested", "U kërkua korrigjim"],
    suspicious_requested: [
      "Suspicious use reported",
      "U raportua përdorim i dyshimtë",
    ],
  };
  const pair = map[k];
  return pair ? t(pair[0], pair[1]) : k.replaceAll("_", " ");
}

export function notificationLabel(
  t: (en: string, sq: string) => string,
  k: string,
) {
  const map: Record<string, [string, string]> = {
    credential_issue: [
      "A credential was issued to you",
      "Ju është lëshuar një kredencial",
    ],
    credential_amend: [
      "A credential of yours was amended",
      "Një kredencial i juaji u ndryshua",
    ],
    credential_suspend: [
      "A credential of yours was suspended",
      "Një kredencial i juaji u pezullua",
    ],
    credential_revoke: [
      "A credential of yours was revoked",
      "Një kredencial i juaji u revokua",
    ],
    credential_reinstate: [
      "A credential of yours was reinstated",
      "Një kredencial i juaji u rikthye",
    ],
    credential_shared: [
      "A credential was shared with your institution",
      "Një kredencial u nda me institucionin tuaj",
    ],
    reconciliation_review: [
      "A credential you relied on changed: review needed",
      "Një kredencial në të cilin u mbështetët ndryshoi: nevojitet shqyrtim",
    ],
    verification_failed: [
      "A verification of your credential failed",
      "Një verifikim i kredencialit tuaj dështoi",
    ],
    security_signing_key_revoked: [
      "A signing key was revoked",
      "U revokua një çelës nënshkrimi",
    ],
    security_anchor_recovery: [
      "A Registry registration needs recovery",
      "Një regjistrim në Regjistër kërkon rikuperim",
    ],
    data_request: [
      "A data request needs a decision",
      "Një kërkesë për të dhëna pret vendim",
    ],
    data_request_fulfilled: [
      "Your data request was fulfilled",
      "Kërkesa juaj për të dhëna u përmbush",
    ],
    data_request_refused: [
      "Your data request was refused",
      "Kërkesa juaj për të dhëna u refuzua",
    ],
    data_request_in_review: [
      "Your data request is being reviewed",
      "Kërkesa juaj për të dhëna po shqyrtohet",
    ],
  };
  const pair = map[k];
  return pair ? t(pair[0], pair[1]) : k.replaceAll("_", " ");
}

export function Notifications() {
  const { t } = useApp();
  const list =
    useV1<{ id: number; kind: string; state: string; created: string }[]>(
      "notifications",
    );
  if (!list.data) return null;
  if (!list.data.length)
    return (
      <p className="empty">{t("No notifications.", "Nuk ka njoftime.")}</p>
    );
  return (
    <ul className="nl-plain nl-notes">
      {list.data.map((n) => (
        <li key={n.id} className={n.state === "read" ? "read" : ""}>
          <span>
            <b>{notificationLabel(t, n.kind)}</b>
            <small>{time(n.created)}</small>
          </span>
          {n.state !== "read" && (
            <button
              className="outline"
              onClick={() =>
                api("v1/notifications/" + n.id + "/read", {}).then(list.reload)
              }
            >
              {t("Mark read", "Shëno si të lexuar")}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Global dialog: any sensitive action that needs a fresh second factor opens it. */
export function StepUpDialog() {
  const { t } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const open = () => {
      setCode("");
      setError("");
      setOk(false);
      ref.current?.showModal();
    };
    window.addEventListener("jl-stepup", open);
    return () => window.removeEventListener("jl-stepup", open);
  }, []);
  return (
    <dialog ref={ref} className="nl-dialog" aria-labelledby="stepup-title">
      <form
        method="dialog"
        className="nl-form"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api("v1/account/mfa/step-up", { code: code.trim() });
            setOk(true);
            setError("");
          } catch (x) {
            setError(
              (x as Error).message === "mfa enrollment required"
                ? t(
                    "Set up two-factor sign-in in Security first.",
                    "Fillimisht vendosni hyrjen me dy faktorë te Siguria.",
                  )
                : t("That code was not accepted.", "Ky kod nuk u pranua."),
            );
          }
        }}
      >
        <h2 id="stepup-title">
          {t("Confirm it is you", "Konfirmoni se jeni ju")}
        </h2>
        <p className="nl-hint">
          {t(
            "Enter the 6-digit code from your authenticator app, or a recovery code.",
            "Shkruani kodin 6-shifror nga aplikacioni i autentikimit, ose një kod rikuperimi.",
          )}
        </p>
        {ok ? (
          <p className="nl-donetext" role="status">
            {t(
              "Confirmed. Repeat your action now.",
              "U konfirmua. Përsëritni veprimin tani.",
            )}
          </p>
        ) : (
          <label>
            {t("Code", "Kodi")}
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              required
              minLength={6}
              maxLength={20}
            />
          </label>
        )}
        {error && (
          <p className="nl-errortext" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          {!ok && (
            <button className="primary">{t("Confirm", "Konfirmo")}</button>
          )}
          <button
            type="button"
            className="outline"
            onClick={() => ref.current?.close()}
          >
            {ok ? t("Close", "Mbyll") : t("Cancel", "Anulo")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
