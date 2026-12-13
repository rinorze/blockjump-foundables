import { createContext, useContext } from "react";
export type Case = {
  id: number;
  person: number;
  title: string;
  name: string;
  town: string;
  organization: string;
  ref: string;
  priority: string;
  owner: number;
  state: string;
  updated: string;
  revision: number;
};
export type Entry = {
  id: number;
  cid: number;
  org: number;
  issuer: string;
  kind: string;
  action: string;
  tar: string;
  version: number;
  checksum: string;
  commitment: string;
  record: {
    links: Array<{ id: number; version: number }>;
    basis?: number;
    evidence?: { id: number; body: string; stamp: string; sha256?: string };
    time: string;
    expires?: string;
    body: string;
    reference?: string;
    role: string;
    outcome?: string;
    mismatch?: boolean;
  };
};
export type Review = {
  id: number;
  cid: number;
  source: number;
  replacement: number;
  decision: number;
  org: number;
  delivered: number | null;
  acknowledgement?: number;
  outcome?: number;
};
export type Issue = {
  id: number;
  cid: number;
  kind: string;
  target?: number;
  resolved?: number;
  body: string;
  created: string;
};
export type User = {
  id: number;
  handle: string;
  organization: string;
  org: number;
  role: string;
  enabled: number;
  manager: number;
  person?: number;
};
export type Work = {
  user: User;
  orgs: { id: number; name: string; role: string }[];
  people: { id: number; name: string; town: string; ref: string }[];
  assignments: { org: number; cid: number }[];
  users: User[];
  owners: { cid: number; id: number; handle: string; enabled: number }[];
  agents: { id: number; handle: string; org: number }[];
  security: { stamp: string; action: string; actor?: number; body: string }[];
  cases: Case[];
  reviews: Review[];
  issues: Issue[];
  entries: Entry[];
  activity: {
    id: number;
    cid: number;
    name: string;
    sha256?: string;
    action: string;
    stamp: string;
    body: string;
  }[];
  alerts: {
    id: number;
    cid: number;
    action: string;
    stamp: string;
    seen: number;
    review?: number;
  }[];
  checks: {
    id: number;
    entry: number;
    actor: number;
    role: string;
    name: string;
    org: number;
    ok: number;
    stamp: string;
  }[];
};
export type Proof = {
  ok: boolean;
  computed: string;
  checkedAt: string;
  registry: string;
  contract?: string;
  latest: number;
  version: number;
  tar: string;
};
export type Receipt = { tar: string; version: number; commitment: string };
export const staff = ["civil", "pension", "social", "health", "consular"];
export const permissions: Record<string, string[]> = {
  civil: ["residence", "civil"],
  pension: ["life"],
  health: ["notice"],
  consular: ["foreign"],
};
export const types = ["life", "residence", "civil", "foreign", "notice"];
export const canCreate = (u: User) =>
  ["admin", "civil", "pension"].includes(u.role);
export const manager = (u: User, c: Case) =>
  u.role === "admin" || u.org === c.owner;
export const active = (e: Entry, all: Entry[]) =>
  !all.some((a) => a.tar === e.tar && a.version > e.version);
export const status = (e: Entry, all: Entry[]) =>
  !active(e, all)
    ? "historical"
    : e.action === "revoke"
      ? "revoked"
      : e.record.expires &&
          e.record.expires < new Date().toISOString().slice(0, 10)
        ? "expired"
        : e.record.mismatch
          ? "mismatch"
          : "current";

export const code = (id: number, prefix = "JL") =>
  prefix + "-" + String(id).padStart(4, "0");
// Month names are spelled out here because some browsers ship without
// Albanian locale data and would otherwise fall back to US English dates.
const MONTHS: Record<string, string[]> = {
  en: "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "),
  sq: "jan shk mar pri maj qer korr gush sht tet nën dhj".split(" "),
  sr: "jan feb mar apr maj jun jul avg sep okt nov dec".split(" "),
};
export const date = (s: string) => {
  const d = new Date(s),
    lang = document.documentElement.lang.slice(0, 2),
    day = String(d.getUTCDate()).padStart(2, "0"),
    month = (MONTHS[lang] || MONTHS.en)[d.getUTCMonth()],
    year = d.getUTCFullYear();
  return lang === "sr"
    ? `${day}. ${month} ${year}.`
    : `${day} ${month} ${year}`;
};
export const time = (s: string) =>
  date(s) + " · " + new Date(s).toISOString().slice(11, 16) + " UTC";
export function download(data: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
export async function api<T = any>(path: string, data?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch("/api/" + path, {
      method: data ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        "X-JetaLink": "1",
        "Idempotency-Key": crypto.randomUUID(),
      },
      body: JSON.stringify(data),
    });
  } catch {
    throw Error("connection");
  }
  if (!res.ok) {
    let error = await res.json().catch(() => ({}));
    throw Error(typeof error.detail === "string" ? error.detail : "invalid");
  }
  return res.json();
}
export async function fileDigest(file: File) {
  if (file.size > 10 * 1024 * 1024 || !file.size) throw Error("fileSize");
  const buffer = await crypto.subtle.digest(
    "SHA-256",
    await file.arrayBuffer(),
  );
  return Array.from(new Uint8Array(buffer), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export type Open = (action: string, cid?: number, target?: number) => void;
export type Context = {
  error: string;
  data: Work;
  t: (en: string, sq: string) => string;
  w: (key: string) => string;
  lang: string;
  open: Open;
  refresh: () => Promise<void>;
  busy: boolean;
  run: (fn: () => Promise<void>, message?: string) => void;
  live: boolean;
};
export const C = createContext<Context>(null!);
export const useApp = () => useContext(C);
export const words: Record<string, [string, string]> = {
  did_issue: ["Certificate issued", "Certifikata u lëshua"],
  did_renew: ["Certificate renewed", "Certifikata u përtëri"],
  did_revoke: ["Certificate revoked", "Certifikata u revokua"],
  did_correct: ["Correction issued", "U bë korrigjimi"],
  did_decide: ["Decision recorded", "U regjistrua vendimi"],
  did_ack: ["Receipt confirmed", "U konfirmua pranimi"],
  did_reassess: ["Decision reassessed", "Vendimi u rishqyrtua"],
  did_request: ["Correction requested", "U kërkua korrigjim"],
  did_appeal: ["Appeal filed", "U paraqit ankesa"],
  did_evidence: ["Evidence added", "U shtua dëshmia"],
  product: ["Product", "Produkti"],
  solutions: ["Solutions", "Zgjidhjet"],
  developers: ["Developers", "Zhvilluesit"],
  privacy: ["Privacy", "Privatësia"],
  terms: ["Terms", "Kushtet"],
  notfound: ["Page not found", "Faqja nuk u gjet"],
  lookup: ["Verify a credential", "Verifiko një kredencial"],
  credential: ["Credential verification", "Verifikimi i kredencialit"],
  register: ["Institution register", "Regjistri i institucioneve"],
  issuance: ["Credentials", "Kredencialet"],
  issued: ["Credential", "Kredenciali"],
  authority: ["Authority", "Autoriteti"],
  wallet: ["My credentials", "Kredencialet e mia"],
  security: ["Security", "Siguria"],
  about: ["About Foundables", "Rreth Foundables"],
  contact: ["Contact", "Kontakt"],
  settings: ["Account", "Llogaria"],
  audit: ["Access history", "Historiku i qasjes"],
  officer: ["Assign officer", "Cakto zyrtarin"],
  did_officer: ["Officer assigned", "U caktua zyrtari"],
  invite: ["Invite member", "Fto anëtar"],
  accept: ["Join your office", "Bashkohu me zyrën"],
  expiredInvite: [
    "Invitation expired or already used.",
    "Ftesa ka skaduar ose është përdorur.",
  ],
  denied: ["Unsuccessful sign-in", "Hyrje e pasuksesshme"],
  logout: ["Signed out", "Doli nga llogaria"],
  signinEvent: ["Signed in", "Hyri në llogari"],
  directory: ["Resident profile", "Profili i banorit"],
  office: ["Office profile", "Profili i zyrës"],
  network: ["Dependencies", "Varësitë"],
  documents: ["My evidence", "Dëshmitë e mia"],
  monitor: ["System status", "Gjendja e sistemit"],
  member: ["Account created", "Llogaria u krijua"],
  enable: ["Account enabled", "Llogaria u aktivizua"],
  disable: ["Account disabled", "Llogaria u çaktivizua"],
  did_assign: ["Office assigned", "U caktua zyra"],
  did_share: ["Verifier invited", "U ftua verifikuesi"],
  did_priority: ["Priority changed", "Prioriteti ndryshoi"],
  did_resolve: ["Case resolved", "Rasti u zgjidh"],
  did_archive: ["Case archived", "Rasti u arkivua"],
  did_reopen: ["Case reopened", "Rasti u rihap"],
  did_dismiss: ["Finding recorded", "U regjistrua konstatimi"],
  fileSize: [
    "Choose a non-empty file up to 10 MB.",
    "Zgjidh skedar jo të zbrazët deri në 10 MB.",
  ],
  receiptOnly: [
    "Use a public receipt containing only TAR, version and commitment.",
    "Përdor dëftesën publike me TAR, version dhe gjurmë.",
  ],
  how: ["How it works", "Si funksionon"],
  pilot: ["Kosovo pilot", "Piloti në Kosovë"],
  residents: ["For residents", "Për banorët"],
  institutions: ["For institutions", "Për institucionet"],
  trust: ["Trust & privacy", "Besimi dhe privatësia"],
  help: ["Help centre", "Qendra e ndihmës"],
  insights: ["Analytics", "Analiza"],
  case: ["Case", "Rasti"],
  entry: ["Record", "Dokumenti"],
  compare: ["Compare versions", "Krahaso versionet"],
  impact: ["Decision impact", "Ndikimi në vendime"],
  unshare: ["Remove verifier access", "Hiq qasjen e verifikuesit"],
  did_unshare: ["Verifier access removed", "Qasja e verifikuesit u hoq"],
  home: ["Home", "Ballina"],
  dashboard: ["Overview", "Përmbledhje"],
  cases: ["Cases", "Rastet"],
  certificates: ["Certificates", "Certifikatat"],
  reviews: ["Reconciliation", "Pajtimi"],
  people: ["Residents", "Banorët"],
  alerts: ["Inbox", "Njoftime"],
  team: ["Organizations", "Organizatat"],
  sign: ["Sign in", "Hyr"],
  verify: ["Verify a certificate", "Verifiko certifikatën"],
  portal: ["My portal", "Portali im"],
  admin: ["Administrator", "Administrator"],
  civil: ["Civil registry", "Gjendja civile"],
  pension: ["Pensions", "Pensionet"],
  health: ["Healthcare", "Shëndetësia"],
  social: ["Social services", "Shërbimet sociale"],
  consular: ["Consulate", "Konsullata"],
  citizen: ["Resident", "Banor"],
  verifier: ["Independent verifier", "Verifikues i pavarur"],
  life: ["Proof of life", "Dëshmi e jetës"],
  residence: ["Residence certificate", "Dëshmi e vendbanimit"],
  foreign: ["Foreign attestation", "Vërtetim i huaj"],
  notice: ["Medical notice", "Njoftim mjekësor"],
  decision: ["Decision", "Vendim"],
  receipt: ["Receipt", "Konfirmim"],
  finding: ["Civil finding", "Konstatim civil"],
  routine: ["Routine", "Normal"],
  high: ["High", "I lartë"],
  urgent: ["Urgent", "Urgjent"],
  open: ["Open", "Hapur"],
  disputed: ["Disputed", "Kontestuar"],
  review: ["Under review", "Në shqyrtim"],
  resolved: ["Resolved", "Zgjidhur"],
  archived: ["Archived", "Arkivuar"],
  issue: ["Issue certificate", "Lësho certifikatë"],
  renew: ["Renew", "Përtërij"],
  correct: ["Correct", "Korrigjo"],
  revoke: ["Revoke", "Revoko"],
  decide: ["Record decision", "Regjistro vendim"],
  ack: ["Acknowledge", "Konfirmo pranimin"],
  reassess: ["Reassess decision", "Rishqyrto vendimin"],
  retain: ["Accept evidence", "Prano dëshminë"],
  refer: ["Refer for assessment", "Refero për vlerësim"],
  withdraw: ["Withdraw reliance", "Tërhiq përdorimin"],
  amend: ["Revise finding", "Ndrysho konstatimin"],
  defer: ["Defer for review", "Shty për shqyrtim"],
  request: ["Request correction", "Kërko korrigjim"],
  appeal: ["File appeal", "Paraqit ankesë"],
  note: ["Internal note", "Shënim i brendshëm"],
  evidence: ["Add evidence", "Shto dëshmi"],
  created: ["Case opened", "Rasti u hap"],
  create: ["New case", "Rast i ri"],
  person: ["New resident", "Banor i ri"],
  org: ["New organization", "Organizatë e re"],
  user: ["New account", "Llogari e re"],
  assign: ["Assign office", "Cakto zyrë"],
  share: ["Invite verifier", "Fto verifikues"],
  priority: ["Priority", "Prioriteti"],
  resolve: ["Resolve case", "Zgjidh rastin"],
  archive: ["Archive", "Arkivo"],
  reopen: ["Reopen", "Rihap"],
  dismiss: ["Record finding", "Regjistro konstatim"],
  historical: ["Superseded", "Zëvendësuar"],
  revoked: ["Revoked", "Revokuar"],
  expired: ["Expired", "Skaduar"],
  current: ["Current", "Aktual"],
  mismatch: ["Identity mismatch", "Mospërputhje identiteti"],
  affected: ["Decision affected", "Vendim i prekur"],
  matched: ["Integrity matched", "Integriteti u konfirmua"],
  failed: ["Integrity mismatch", "Mospërputhje integriteti"],
  conflict: ["Evidence requires review", "Kërkohet shqyrtim i dëshmive"],
  pending: ["Review still pending", "Shqyrtimi është në pritje"],
  acknowledged: ["Acknowledged", "Pranuar"],
  signin: ["Please sign in again.", "Hyr përsëri."],
  credentials: [
    "Check your username and password.",
    "Kontrollo emrin dhe fjalëkalimin.",
  ],
  stale: [
    "This version cannot be used. Refresh and check its status.",
    "Ky version nuk mund të përdoret. Rifresko dhe kontrollo statusin.",
  ],
  duplicate: [
    "Already recorded or in use.",
    "Tashmë i regjistruar ose në përdorim.",
  ],
  invalid: [
    "Check the values and required fields.",
    "Kontrollo fushat e detyrueshme dhe vlerat.",
  ],
  connection: ["Cannot reach the server.", "Serveri nuk përgjigjet."],
  offline: [
    "Registry unavailable or write unconfirmed. Check the Registry before retrying.",
    "Regjistri nuk përgjigjet ose shkrimi nuk u konfirmua. Kontrollo regjistrin.",
  ],
  missing: ["Record unavailable.", "Dokumenti nuk gjendet."],
  expiry: [
    "Choose a future expiry after the previous term for renewals.",
    "Zgjidh një datë të ardhshme pas afatit të vjetër për përtëritje.",
  ],
  verifyFirst: [
    "Verify this exact version first.",
    "Verifiko fillimisht këtë version.",
  ],
  forbidden: [
    "Your office cannot perform this action.",
    "Zyra jote nuk mund ta kryejë këtë veprim.",
  ],
  slow: [
    "Too many attempts. Wait one minute.",
    "Tepër përpjekje. Prit një minutë.",
  ],
  confirm: [
    "Review the evidence before continuing.",
    "Shqyrto dëshmitë para se të vazhdosh.",
  ],
  institution: [
    "Select an eligible office.",
    "Zgjidh një zyrë të përshtatshme.",
  ],
  simulation: [
    "Public chain checks are disabled in simulation.",
    "Kontrollet publike në zinxhir nuk ofrohen në simulim.",
  ],
  closed: ["Reopen this case first.", "Rihap rastin së pari."],
  save: ["Save", "Ruaj"],
  cancel: ["Cancel", "Anulo"],
  empty: ["No matching records", "Asnjë dokument i përputhshëm"],
  history: ["Timeline", "Historiku"],
  map: ["Dependencies", "Varësitë"],
  details: ["Case details", "Detajet e rastit"],
  registry: ["Registry", "Regjistri"],
};
