import { Article } from "../../Library";
import { useApp } from "../../model";
export default function Terms() {
  const { t, w } = useApp();
  return (
    <Article
      page="terms"
      notes={[
        w("terms"),
        t(
          "Use only the fictional account assigned to you. Do not enter real personal data, upload confidential records or share private evidence packages. Access is limited to evaluation and can be withdrawn.",
          "Përdor vetëm llogarinë imagjinare të caktuar. Mos vendos të dhëna reale, dokumente konfidenciale apo shpërnda paketa private. Qasja mund të tërhiqet.",
        ),
        t(
          "This prototype has no official effect on benefits or legal status. Registry matches confirm integrity only. Test services and links may become unavailable.",
          "Prototipi nuk ndikon në përfitime ose status ligjor. Verifikimi konfirmon vetëm integritetin. Shërbimet dhe lidhjet e provës mund të ndalen.",
        ),
      ]}
    ></Article>
  );
}
