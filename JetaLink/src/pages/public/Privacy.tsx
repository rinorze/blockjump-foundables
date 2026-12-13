import { Article } from "../../Library";
import { useApp } from "../../model";
export default function Privacy() {
  const { t, w } = useApp();
  return (
    <Article
      page="privacy"
      notes={[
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
      ]}
    ></Article>
  );
}
