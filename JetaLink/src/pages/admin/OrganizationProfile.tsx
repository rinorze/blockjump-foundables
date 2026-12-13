import { Directory } from "../../Desk";
import { useParams } from "react-router-dom";
export default function OrganizationProfile() {
  const id = Number(useParams().id);
  return <Directory id={id} office={true} />;
}
