import { Article } from "../../Library";
import { ArrowRight } from "lucide-react";
import { useApp } from "../../model";
import { paths, useGo } from "../../navigation";
import { Link } from "react-router-dom";
export default function Developers() {
  const { t, w } = useApp();
  const go = useGo();
  return (
    <Article
      page="developers"
      notes={[
        t(
          "Verify a receipt independently",
          "Verifiko një dëftesë në mënyrë të pavarur",
        ),
        t(
          "A public receipt has three fields. Use the version as printed, including for historical checks.",
          "Dëftesa publike ka tri fusha. Përdor versionin siç është shtypur edhe për verifikim historik.",
        ),
      ]}
    >
      {" "}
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
          <Link to={paths.monitor}>
            {w("monitor")}
            <ArrowRight />
          </Link>
        </div>
      </div>
    </Article>
  );
}
