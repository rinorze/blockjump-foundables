import { Article } from "../../Library";
import { useApp } from "../../model";
import { Solutions } from "../../Tour";
export default function SolutionsPage() {
  const { t } = useApp();
  return (
    <Article
      page="solutions"
      notes={[
        t(
          "One file, different responsibilities",
          "Një dosje, përgjegjësi të ndryshme",
        ),
        t(
          "Explore how each office uses evidence. These are fictional roles without a connection to government systems.",
          "Shiko si përdoren dëshmitë në çdo zyrë. Rolet janë imagjinare pa lidhje me sistemet qeveritare.",
        ),
      ]}
    >
      <Solutions />
    </Article>
  );
}
