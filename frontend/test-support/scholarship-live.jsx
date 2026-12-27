import OpportunityBrowser from "../src/components/opportunities/OpportunityBrowser";
import OpportunitiesPage from "../src/pages/OpportunitiesPage";
import OrganizationOpportunities from "../src/components/opportunities/OrganizationOpportunities";
import { ThemeProvider } from "styled-components";
import { theme } from "../src/styles/theme";
import { GlobalStyles } from "../src/styles/GlobalStyles";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Navigate, Route, Routes } from "react-router-dom";
import AuthProvider from "../src/auth/AuthProvider";
import NotificationsPage from "../src/pages/NotificationsPage";
import LoginPage from "../src/pages/LoginPage";
import { AuthContext } from "../src/auth/auth-context";
import OrganizationApplications from "../src/components/opportunities/OrganizationApplications";
import OpportunityDetailPage from "../src/pages/OpportunityDetailPage";
import "../src/components/opportunities/opportunities.css";

const { account, org, role, application } = window.fixture;
createRoot(document.getElementById("root")).render(window.fixture.signIn ? (
  <ThemeProvider theme={theme}><GlobalStyles /><MemoryRouter initialEntries={["/login"]}>
    <AuthProvider><Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/explore" element={!role ? <Navigate to={"/applications/" + application} replace /> : role === "PUBLISH" ? <OrganizationOpportunities organization={org} /> : <OrganizationApplications organization={org} role={role} />} />
      <Route path="/applications/:id" element={<OpportunityDetailPage application />} />
    </Routes></AuthProvider>
  </MemoryRouter></ThemeProvider>
) :
  <ThemeProvider theme={theme}><GlobalStyles /><AuthContext.Provider value={{ account }}>
    <MemoryRouter initialEntries={[window.fixture.destination || "/" + application]}><Routes>
      <Route path="/applications/:id" element={<OpportunityDetailPage application />} />
      <Route path="/organization-workspace/:id/applications" element={<OrganizationApplications organization={org} role={role} />} />
      <Route path="/:id" element={role === "COMPACT" ? <OpportunityBrowser compact/> : role === "INBOX" ? <NotificationsPage /> : role === "JOB_DETAIL" ? <OpportunityDetailPage /> : role === "DISCOVER" ? <OpportunitiesPage /> : role === "PUBLISH" ? <OrganizationOpportunities organization={org} /> : role ? <OrganizationApplications organization={org} role={role} /> : <OpportunityDetailPage application />} />
    </Routes></MemoryRouter>
  </AuthContext.Provider></ThemeProvider>
);
