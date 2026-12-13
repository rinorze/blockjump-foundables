import { paths } from "../navigation";
import type { RouteObject } from "react-router-dom";
import Home from "./public/Home";
import Product from "./public/Product";
import HowItWorks from "./public/HowItWorks";
import SolutionsPage from "./public/SolutionsPage";
import ForResidents from "./public/ForResidents";
import ForInstitutions from "./public/ForInstitutions";
import Help from "./public/Help";
import Trust from "./public/Trust";
import Pilot from "./public/Pilot";
import Developers from "./public/Developers";
import About from "./public/About";
import Contact from "./public/Contact";
import Privacy from "./public/Privacy";
import Terms from "./public/Terms";
import Status from "./public/Status";
import Verify from "./public/Verify";
import SignIn from "./auth/SignIn";
import AcceptInvitation from "./auth/AcceptInvitation";
import Dashboard from "./dashboard/Dashboard";
import CasesPage from "./dashboard/CasesPage";
import CaseDetails from "./dashboard/CaseDetails";
import Certificates from "./dashboard/Certificates";
import CertificateDetails from "./dashboard/CertificateDetails";
import CompareVersions from "./dashboard/CompareVersions";
import Reconciliation from "./dashboard/Reconciliation";
import DecisionImpact from "./dashboard/DecisionImpact";
import Dependencies from "./dashboard/Dependencies";
import Reports from "./dashboard/Reports";
import Inbox from "./dashboard/Inbox";
import Residents from "./dashboard/Residents";
import ResidentProfile from "./dashboard/ResidentProfile";
import Registry from "./dashboard/Registry";
import Settings from "./dashboard/Settings";
import Organizations from "./admin/Organizations";
import OrganizationProfile from "./admin/OrganizationProfile";
import Audit from "./admin/Audit";
import Administration from "./admin/Administration";
import Documents from "./portal/Documents";
import Portal from "./portal/Portal";
import NotFound from "./public/NotFound";
import PublicCredential, {
  CredentialLookup,
} from "../national/PublicCredential";
import PublicInstitutions from "../national/PublicInstitutions";
import Issuance from "../national/Issuance";
import CredentialDetail from "../national/CredentialDetail";
import Authority from "../national/Authority";
import Wallet from "../national/Wallet";
import Security from "../national/Security";

export const pages: RouteObject[] = [
  { path: paths.home, Component: Home, handle: { page: "home", pub: true } },
  {
    path: paths.product,
    Component: Product,
    handle: { page: "product", pub: true },
  },
  {
    path: paths.how,
    Component: HowItWorks,
    handle: { page: "how", pub: true },
  },
  {
    path: paths.solutions,
    Component: SolutionsPage,
    handle: { page: "solutions", pub: true },
  },
  {
    path: paths.residents,
    Component: ForResidents,
    handle: { page: "residents", pub: true },
  },
  {
    path: paths.institutions,
    Component: ForInstitutions,
    handle: { page: "institutions", pub: true },
  },
  { path: paths.help, Component: Help, handle: { page: "help", pub: true } },
  { path: paths.trust, Component: Trust, handle: { page: "trust", pub: true } },
  { path: paths.pilot, Component: Pilot, handle: { page: "pilot", pub: true } },
  {
    path: paths.developers,
    Component: Developers,
    handle: { page: "developers", pub: true },
  },
  { path: paths.about, Component: About, handle: { page: "about", pub: true } },
  {
    path: paths.contact,
    Component: Contact,
    handle: { page: "contact", pub: true },
  },
  {
    path: paths.privacy,
    Component: Privacy,
    handle: { page: "privacy", pub: true },
  },
  { path: paths.terms, Component: Terms, handle: { page: "terms", pub: true } },
  {
    path: paths.monitor,
    Component: Status,
    handle: { page: "monitor", pub: true },
  },
  {
    path: paths.verify,
    Component: Verify,
    handle: { page: "verify", pub: true },
  },
  {
    path: paths.receipt,
    Component: Verify,
    handle: { page: "verify", pub: true },
  },
  { path: paths.sign, Component: SignIn, handle: { page: "sign", pub: true } },
  {
    path: paths.accept,
    Component: AcceptInvitation,
    handle: { page: "accept", pub: true },
  },
  {
    path: paths.dashboard,
    Component: Dashboard,
    handle: { page: "dashboard", pub: false },
  },
  {
    path: paths.cases,
    Component: CasesPage,
    handle: { page: "cases", pub: false },
  },
  {
    path: paths.case,
    Component: CaseDetails,
    handle: { page: "case", pub: false },
  },
  {
    path: paths.certificates,
    Component: Certificates,
    handle: { page: "certificates", pub: false },
  },
  {
    path: paths.entry,
    Component: CertificateDetails,
    handle: { page: "entry", pub: false },
  },
  {
    path: paths.compare,
    Component: CompareVersions,
    handle: { page: "compare", pub: false },
  },
  {
    path: paths.reviews,
    Component: Reconciliation,
    handle: { page: "reviews", pub: false },
  },
  {
    path: paths.impact,
    Component: DecisionImpact,
    handle: { page: "impact", pub: false },
  },
  {
    path: paths.network,
    Component: Dependencies,
    handle: { page: "network", pub: false },
  },
  {
    path: paths.insights,
    Component: Reports,
    handle: { page: "insights", pub: false },
  },
  {
    path: paths.alerts,
    Component: Inbox,
    handle: { page: "alerts", pub: false },
  },
  {
    path: paths.people,
    Component: Residents,
    handle: { page: "people", pub: false },
  },
  {
    path: paths.directory,
    Component: ResidentProfile,
    handle: { page: "directory", pub: false },
  },
  {
    path: paths.registry,
    Component: Registry,
    handle: { page: "registry", pub: false },
  },
  {
    path: paths.settings,
    Component: Settings,
    handle: { page: "settings", pub: false },
  },
  {
    path: paths.team,
    Component: Organizations,
    handle: { page: "team", pub: false },
  },
  {
    path: paths.office,
    Component: OrganizationProfile,
    handle: { page: "office", pub: false },
  },
  {
    path: paths.audit,
    Component: Audit,
    handle: { page: "audit", pub: false },
  },
  {
    path: paths.admin,
    Component: Administration,
    handle: { page: "admin", pub: false },
  },
  {
    path: paths.documents,
    Component: Documents,
    handle: { page: "documents", pub: false },
  },
  {
    path: paths.portal,
    Component: Portal,
    handle: { page: "portal", pub: false },
  },
  {
    path: paths.lookup,
    Component: CredentialLookup,
    handle: { page: "lookup", pub: true },
  },
  {
    path: paths.credential,
    Component: PublicCredential,
    handle: { page: "credential", pub: true },
  },
  {
    path: paths.register,
    Component: PublicInstitutions,
    handle: { page: "register", pub: true },
  },
  {
    path: paths.issuance,
    Component: Issuance,
    handle: { page: "issuance", pub: false },
  },
  {
    path: paths.issued,
    Component: CredentialDetail,
    handle: { page: "issued", pub: false },
  },
  {
    path: paths.authority,
    Component: Authority,
    handle: { page: "authority", pub: false },
  },
  {
    path: paths.wallet,
    Component: Wallet,
    handle: { page: "wallet", pub: false },
  },
  {
    path: paths.security,
    Component: Security,
    handle: { page: "security", pub: false },
  },
  // Any other address shows a translated page instead of the router's developer screen.
  { path: "*", Component: NotFound, handle: { page: "notfound", pub: true } },
];
