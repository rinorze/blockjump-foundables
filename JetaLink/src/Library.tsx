import { useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { api, useApp, go } from "./model";
import { Sequence, Showcase, Solutions } from "./Tour";
import { Health } from "./Desk";
import { Guide } from "./Landing";

export function Library({ page }: { page: string }) {
  const { t, w, run, busy } = useApp();
  const [done, set] = useState(false);
  const notes: Record<string, string[]> = {
    product: [
      t("A record of who relied on what", "Kush u mbështet në cilën dëshmi"),
      t(
        "A newer certificate can change the basis of a decision. Trace the exact version used, check the replacement and record each office’s response.",
        "Një certifikatë e re mund të ndryshojë bazën e vendimit. Gjurmo versionin, verifiko zëvendësimin dhe regjistro çdo përgjigje.",
      ),
    ],
    how: [
      t("From evidence to outcome", "Nga dëshmia te rezultati"),
      t(
        "Try each step. A correction starts a review. Only an authorized person can make the next decision.",
        "Provo çdo hap. Korrigjimi nis shqyrtimin. Vetëm personi i autorizuar mund të marrë vendimin vijues.",
      ),
    ],
    solutions: [
      t(
        "One file, different responsibilities",
        "Një dosje, përgjegjësi të ndryshme",
      ),
      t(
        "Explore how each office uses evidence. These are fictional roles without a connection to government systems.",
        "Shiko si përdoren dëshmitë në çdo zyrë. Rolet janë imagjinare pa lidhje me sistemet qeveritare.",
      ),
    ],
    pilot: [
      t(
        "Test a correction across three offices",
        "Provo një korrigjim në tri zyra",
      ),
      t(
        "A proposed exercise for a municipality, pension administrators and social services in Kosovo. No partnership has been agreed.",
        "Propozim për një komunë, administratën e pensioneve dhe shërbimet sociale në Kosovë. Nuk ka partneritete të konfirmuara.",
      ),
    ],
    developers: [
      t(
        "Verify a receipt independently",
        "Verifiko një dëftesë në mënyrë të pavarur",
      ),
      t(
        "A public receipt has three fields. Use the version as printed, including for historical checks.",
        "Dëftesa publike ka tri fusha. Përdor versionin siç është shtypur edhe për verifikim historik.",
      ),
    ],
    privacy: [
      w("privacy"),
      t(
        "Use fictional information only. Names, statements, document fingerprints and office activity are stored in the review database. Assigned offices, administrators and the linked resident can access the case. Internal notes stay with the author’s office.",
        "Përdor vetëm të dhëna imagjinare. Emrat, deklaratat, gjurmët dhe aktiviteti ruhen në bazën e provës. Zyrat e caktuara, administratori dhe banori i lidhur shohin rastin. Shënimet e brendshme i sheh vetëm zyra e autorit.",
      ),
      t(
        "The browser hashes evidence files locally. The Registry receives a salted commitment. A public receipt can reveal that two checks concern the same version. Treat private exports as confidential.",
        "Shfletuesi llogarit gjurmën lokalisht. Regjistri merr gjurmën e mbrojtur. Dëftesa publike mund të lidhë dy verifikime të një versioni. Ruaj eksportet private me kujdes.",
      ),
      t(
        "Language and navigation preferences stay in your browser. The session cookie lasts up to eight hours. Review data persists until the operator retires the dataset. A temporary preview may route HTTPS traffic via Cloudflare.",
        "Gjuha dhe preferencat ruhen në shfletues. Seanca zgjat deri në tetë orë. Të dhënat ruhen deri në mbylljen e provës nga operatori. Trafiku HTTPS mund të kalojë përmes Cloudflare.",
      ),
    ],
    terms: [
      w("terms"),
      t(
        "Use only the fictional account assigned to you. Do not enter real personal data, upload confidential records or share private evidence packages. Access is limited to evaluation and can be withdrawn.",
        "Përdor vetëm llogarinë imagjinare të caktuar. Mos vendos të dhëna reale, dokumente konfidenciale apo shpërnda paketa private. Qasja mund të tërhiqet.",
      ),
      t(
        "This prototype has no official effect on benefits or legal status. Registry matches confirm integrity only. Test services and links may become unavailable.",
        "Prototipi nuk ndikon në përfitime ose status ligjor. Verifikimi konfirmon vetëm integritetin. Shërbimet dhe lidhjet e provës mund të ndalen.",
      ),
    ],
    about: [
      w("about"),
      t(
        "Foundables built JetaLink Reconcile for BlockJump Kosovo’s Certifications challenge. We focus on the decisions that must be revisited after evidence changes.",
        "Foundables zhvilloi JetaLink Reconcile për sfidën e certifikimeve të BlockJump Kosovo. Fokusi ynë është te vendimet që duhen rishikuar pas ndryshimit të dëshmive.",
      ),
      t(
        "Civil and pension systems already exchange information in various settings. JetaLink explores a complementary review trail. It does not replace eKosova or claim official integration.",
        "Sistemet civile dhe pensionale shkëmbejnë të dhëna në kontekste të ndryshme. JetaLink propozon gjurmimin e shqyrtimeve pa zëvendësuar eKosova dhe pa integrim zyrtar.",
      ),
    ],
    contact: [
      t("Get help with the pilot", "Kërko ndihmë për pilotin"),
      t(
        "For account access or a lost invitation, contact the coordinator who gave you the review link. For a certificate error, open your case and choose Request correction on the certificate. This sends a tracked request to the assigned offices.",
        "Për qasje ose ftesë të humbur, kontakto koordinatorin që dha lidhjen. Për gabim në certifikatë, hap rastin dhe kërko korrigjim në certifikatë. Kërkesa u dërgohet zyrave të caktuara.",
      ),
    ],
    accept: [
      w("accept"),
      t(
        "Set your username and a password of at least 12 characters. Your invitation determines your office and permissions.",
        "Zgjidh emrin dhe fjalëkalimin me të paktën 12 karaktere. Ftesa përcakton zyrën dhe lejet.",
      ),
    ],
    monitor: [
      w("monitor"),
      t(
        "This checks the Registry service and the current local block. Check individual receipts separately.",
        "Këtu verifikohet shërbimi i regjistrit dhe blloku lokal. Dëftesat verifikohen veçmas.",
      ),
    ],
  };
  const [title, lead, ...rest] = notes[page];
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
      {page === "accept" && (
        <form
          className="join"
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              await api("accept", data);
              set(true);
              history.replaceState(null, "", "#accept");
            });
          }}
        >
          {done ? (
            <p role="status">
              {t(
                "Account created. Sign in to continue.",
                "Llogaria u krijua. Hyr për të vazhduar.",
              )}
            </p>
          ) : (
            <>
              <label>
                {t("Invitation code", "Kodi i ftesës")}
                <input
                  name="token"
                  autoComplete="off"
                  type="password"
                  defaultValue={location.hash.split("/")[1]}
                  required
                />
              </label>
              <label>
                {t("Username", "Përdoruesi")}
                <input
                  name="handle"
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={40}
                />
              </label>
              <label>
                {t("New password", "Fjalëkalimi i ri")}
                <input
                  type="password"
                  autoComplete="new-password"
                  name="password"
                  required
                  minLength={12}
                  maxLength={128}
                />
              </label>
              <button className="primary" disabled={busy}>
                {w("accept")}
              </button>
            </>
          )}
        </form>
      )}
      {page === "monitor" && <Health />}
      {page === "solutions" && <Solutions />}
      {page === "product" && <Showcase />}
      {page === "how" && (
        <>
          <Sequence />
          <Guide page="help" compact />
        </>
      )}
      {page === "developers" && (
        <div className="devPanel">
          <div>
            <h2>POST /api/public</h2>
            <p>
              {t(
                "Use JSON and send the X-JetaLink header. A mismatch returns ok=false. Invalid input returns 422 and unavailable verification returns 503.",
                "Përdor JSON dhe kokën X-JetaLink. Mospërputhja kthen ok=false. Të dhënat e pavlefshme kthejnë 422 dhe ndërprerja 503.",
              )}
            </p>
            <pre>
              {"Content-Type: application/json\nX-JetaLink: 1\n\n" +
                JSON.stringify(
                  {
                    tar: "urn:tar:eip155.31337:0x…",
                    version: 1,
                    commitment: "0x…",
                  },
                  null,
                  2,
                )}
            </pre>
            <button className="primary" onClick={() => go("verify")}>
              {w("verify")}
            </button>
          </div>
          <div>
            <h2>DCAP.Web · Anvil 31337</h2>
            <p>
              {t(
                "For a private export, run python verify.py with the package path on an authorized workstation. It canonicalizes the record with RFC 8785 and checks the SHA-256 digest of the blinded payload against the TAR version and the contract.",
                "Për eksport privat përdor python verify.py me skedarin në pajisje të autorizuar. Kontrollohet SHA-256 pas normalizimit RFC 8785 me versionin TAR dhe kontratën.",
              )}
            </p>
            <pre>
              {
                "GET /api/v1/TAR/version/{tar}:{v}\ngetChecksum(v − 1)\ntotalVersions() = latest.version"
              }
            </pre>
            <p>
              {t(
                "Version 1 uses index 0. A matching old version may be superseded. A shared test signer cannot establish institutional authority.",
                "Versioni 1 përdor indeksin 0. Versioni i vjetër mund të jetë zëvendësuar. Nënshkruesi i përbashkët nuk dëshmon autoritet institucional.",
              )}
            </p>
            <a href="#monitor">
              {w("monitor")}
              <ArrowRight />
            </a>
          </div>
        </div>
      )}
      {page === "pilot" && (
        <>
          <div className="steps">
            {[
              [
                t("Prepare", "Përgatit"),
                t(
                  "A municipal service director or pension programme owner could sponsor a small exercise. Agree who can issue, contest and review each record. Use fictional files only.",
                  "Drejtoria komunale ose drejtuesi i pensioneve mund të mbështesë provën. Përcakto të drejtat për lëshim, kundërshtim e shqyrtim. Përdor vetëm dosje imagjinare.",
                ),
              ],
              [
                t("Run in parallel", "Provo paralelisht"),
                t(
                  "Replay the same cases with the current process and JetaLink. Include a wrong reference, a valid correction and an unrelated decision. Ask an independent reviewer to verify both versions.",
                  "Provo rastet me procesin aktual dhe JetaLink. Përfshi referencën e gabuar, korrigjimin dhe një vendim të palidhur. Kërko verifikim të pavarur të dy versioneve.",
                ),
              ],
              [
                t("Decide together", "Vendosni së bashku"),
                t(
                  "Compare missed receipts, repeated evidence requests, time to reassessment and wrongly flagged decisions. Any real rollout requires security, legal and privacy review plus institutional agreements.",
                  "Krahaso konfirmimet e humbura, kërkesat e përsëritura, kohën deri te vendimi dhe sinjalizimet e gabuara. Zbatimi kërkon shqyrtim ligjor, privatësie e sigurie dhe marrëveshje.",
                ),
              ],
            ].map(([k, v], i) => (
              <article key={k}>
                <span>0{i + 1}</span>
                <h3>{k}</h3>
                <p>{v}</p>
              </article>
            ))}
          </div>
          <Sequence />
        </>
      )}
      <div className="libraryLinks">
        <ShieldCheck />
        <a href="#sign">{w("sign")}</a>
        <a href="#verify">{w("verify")}</a>
        <a href="#help">{w("help")}</a>
        <a href="#trust">{w("trust")}</a>
      </div>
    </>
  );
}
