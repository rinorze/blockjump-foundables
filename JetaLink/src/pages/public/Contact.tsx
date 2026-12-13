import { Article } from "../../Library";
import { useApp } from "../../model";
export default function Contact() {
  const { t } = useApp();
  return (
    <Article
      page="contact"
      notes={[
        t("Get help with the pilot", "Kërko ndihmë për pilotin"),
        t(
          "For account access or a lost invitation, contact the coordinator who gave you the review link. For a certificate error, open your case and choose Request correction on the certificate. This sends a tracked request to the assigned offices.",
          "Për qasje ose ftesë të humbur, kontakto koordinatorin që dha lidhjen. Për gabim në certifikatë, hap rastin dhe kërko korrigjim në certifikatë. Kërkesa u dërgohet zyrave të caktuara.",
        ),
      ]}
    ></Article>
  );
}
