import { useApp } from "../../model";
import { Operations } from "../../Workspace";
export default function Dashboard() {
  const { data, t } = useApp();
  return (
    <Operations
      title={
        data.user.role === "verifier"
          ? t("Verification desk", "Zyra e verifikimit")
          : t("Operations overview", "Përmbledhja e punës")
      }
    />
  );
}
