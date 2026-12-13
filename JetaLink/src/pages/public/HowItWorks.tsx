import { Article } from "../../Library";
import { useApp } from "../../model";
import { Sequence } from "../../Tour";
import { Help } from "../../pages/public/Help";
export default function HowItWorks() {
  const { t } = useApp();
  return (
    <Article
      page="how"
      notes={[
        t("From evidence to outcome", "Nga dëshmia te rezultati"),
        t(
          "Try each step. A correction starts a review. Only an authorized person can make the next decision.",
          "Provo çdo hap. Korrigjimi nis shqyrtimin. Vetëm personi i autorizuar mund të marrë vendimin vijues.",
        ),
      ]}
    >
      {" "}
      <>
        <Sequence />
        <Help compact />
      </>
    </Article>
  );
}
