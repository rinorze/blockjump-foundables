export type Entry = {
  id: number;
  action: string;
  version: number;
  checksum: string;
  tar: string;
  record: {
    role: string;
    time: string;
    until?: string;
    mismatch?: boolean;
    reference?: string;
    channel?: string;
    links: { tar: string; version: number }[];
  };
};
export type State = {
  run: number;
  mode: string;
  events: Entry[];
  todo: string[];
  roles: Record<string, string>;
  life?: Entry;
  decision?: Entry;
  notice?: Entry;
  status: string;
  checks: { event: number; ok: number; checked: string }[];
};
export type Proof = {
  ok: boolean;
  latest: number;
  contract?: string;
  registry: string;
  computed: string;
  receipt?: string;
};
export const words: Record<string, [string, string]> = {
  home: ["Home", "Ballina"],
  overview: ["How it works", "Si funksionon"],
  case: ["Case workspace", "Hapësira e rastit"],
  network: ["Institution network", "Rrjeti institucional"],
  history: ["Evidence history", "Historiku i provave"],
  verify: ["Verify certificate", "Verifiko certifikatën"],
  citizen: ["Citizen portal", "Portali qytetar"],
  settings: ["Settings", "Cilësimet"],
  registry: ["Registry diagnostics", "Diagnostika e regjistrit"],
  health: ["Healthcare", "Shëndetësia"],
  pension: ["Pensions", "Pensionet"],
  social: ["Social services", "Shërbimet sociale"],
  civil: ["Civil registry", "Gjendja civile"],
  consular: ["Consulate", "Konsullata"],
  issue: ["Issue proof of life", "Lësho dëshmi të jetës"],
  renew: ["Renew proof of life", "Përtërij dëshminë"],
  revoke: ["Revoke proof of life", "Revoko dëshminë"],
  notify: ["Submit death notification", "Dërgo njoftimin e vdekjes"],
  correct: ["Correct the record", "Korrigjo regjistrimin"],
  confirm: ["Confirm civil registration", "Konfirmo regjistrimin civil"],
  maintain: ["Maintain pension status", "Ruaj statusin e pensionit"],
  review: ["Refer for eligibility review", "Kërko vlerësim të kritereve"],
  dismiss: ["Close family alert", "Mbyll njoftimin familjar"],
  support: ["Refer family for assessment", "Refero familjen për vlerësim"],
  amend: ["Acknowledge correction", "Prano korrigjimin"],
  accept: ["Acknowledge registration", "Prano regjistrimin"],
  attest: ["Record consular attestation", "Regjistro vërtetimin konsullor"],
  reset: ["Reset scenario", "Rifillo skenarin"],
  valid: ["In date", "Në afat"],
  missing: ["Not issued", "Pa lëshuar"],
  revoked: ["Revoked", "Revokuar"],
  expired: ["Expired", "Skaduar"],
  admin: ["Presenter", "Prezantuesi"],
  issued: ["Proof of life issued", "Dëshmia u lëshua"],
  renewed: ["Proof of life renewed", "Dëshmia u përtëri"],
  revokedEvent: ["Proof of life revoked", "Dëshmia u revokua"],
  notified: ["Medical death notice", "Njoftimi mjekësor i vdekjes"],
  corrected: ["Record corrected", "Regjistrimi u korrigjua"],
  confirmed: ["Death registered", "Vdekja u regjistrua"],
  maintained: ["Pension status maintained", "Statusi i pensionit u ruajt"],
  reviewed: ["Eligibility review requested", "U kërkua vlerësimi"],
  dismissed: ["Family alert closed", "Njoftimi familjar u mbyll"],
  supported: ["Family assessment requested", "U kërkua vlerësim familjar"],
  amended: ["Correction acknowledged", "Korrigjimi u pranua"],
  accepted: ["Registration acknowledged", "Regjistrimi u pranua"],
  attested: ["Swiss evidence attested", "Dëshmia zvicerane u vërtetua"],
};
export const past: Record<string, string> = {
  issue: "issued",
  renew: "renewed",
  revoke: "revokedEvent",
  notify: "notified",
  correct: "corrected",
  confirm: "confirmed",
  maintain: "maintained",
  review: "reviewed",
  dismiss: "dismissed",
  support: "supported",
  amend: "amended",
  accept: "accepted",
  attest: "attested",
};
export async function api(path: string, data?: unknown, ticket = "") {
  const res = await fetch("/api/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      "X-Preview": sessionStorage.code || "",
      Authorization: "Bearer " + ticket,
    },
    body: JSON.stringify(data),
  });
  if (res.status === 401) {
    const c = prompt("Preview access code / Kodi i qasjes");
    if (c) {
      sessionStorage.code = c;
      location.reload();
    }
  }
  const json = await res.json();
  if (!res.ok)
    throw new Error(
      typeof json.detail === "string" ? json.detail : "Invalid request",
    );
  return json;
}
export function download(data: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "JetaLink-" + name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
