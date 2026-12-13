import { Article } from "../../Library";
import { useApp } from "../../model";
export default function NotFound() {
  const { t } = useApp();
  return (
    <Article
      page="notfound"
      notes={[
        t("Page not found", "Faqja nuk u gjet"),
        t(
          "This address does not match a JetaLink page. Check the link, or continue from one of the pages below.",
          "Kjo adresë nuk përputhet me asnjë faqe të JetaLink. Kontrollo lidhjen ose vazhdo nga një prej faqeve më poshtë.",
        ),
      ]}
    ></Article>
  );
}
