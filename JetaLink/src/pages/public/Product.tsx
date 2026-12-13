import { Article } from "../../Library";
import { useApp } from "../../model";
import { Showcase } from "../../Tour";

export default function Product() {
  const { t } = useApp();
  return (
    <Article
      page="product"
      notes={[
        t("A record of who relied on what", "Kush u mbështet në cilën dëshmi"),
        t(
          "A newer certificate can change the basis of a decision. Trace the exact version used, check the replacement and record each office’s response.",
          "Një certifikatë e re mund të ndryshojë bazën e vendimit. Gjurmo versionin, verifiko zëvendësimin dhe regjistro çdo përgjigje.",
        ),
      ]}
    >
      <Showcase />
    </Article>
  );
}
