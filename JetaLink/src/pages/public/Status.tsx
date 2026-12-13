import { Article } from "../../Library";

import { useApp } from "../../model";
import { Health } from "../../Desk";
export default function Status() {
  const { t, w } = useApp();
  return (
    <Article
      page="monitor"
      notes={[
        w("monitor"),
        t(
          "This checks the Registry service and the current local block. Check individual receipts separately.",
          "Këtu verifikohet shërbimi i regjistrit dhe blloku lokal. Dëftesat verifikohen veçmas.",
        ),
      ]}
    >
      <Health />
    </Article>
  );
}
