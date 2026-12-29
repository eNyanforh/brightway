import { useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import IndividualHome from "./IndividualHome";
import OrganizationLanding from "./OrganizationLanding";

export default function HomePage() {
  const [params] = useSearchParams();
  const { account } = useAuth();
  return params.get("audience") === "schools" ? (
    <OrganizationLanding school />
  ) : (
    <IndividualHome account={account} />
  );
}
