import { Article } from "../../Library";
import { useApp } from "../../model";
export default function About() {
  const { t, w } = useApp();
  return (
    <Article
      page="about"
      notes={[
        w("about"),
        t(
          "Foundables built JetaLink Reconcile for BlockJump Kosovo’s Certifications challenge. We focus on the decisions that must be revisited after evidence changes.",
          "Foundables zhvilloi JetaLink Reconcile për sfidën e certifikimeve të BlockJump Kosovo. Fokusi ynë është te vendimet që duhen rishikuar pas ndryshimit të dëshmive.",
        ),
        t(
          "Civil and pension systems already exchange information in various settings. JetaLink explores a complementary review trail. It does not replace eKosova or claim official integration.",
          "Sistemet civile dhe pensionale shkëmbejnë të dhëna në kontekste të ndryshme. JetaLink propozon gjurmimin e shqyrtimeve pa zëvendësuar eKosova dhe pa integrim zyrtar.",
        ),
      ]}
    ></Article>
  );
}
