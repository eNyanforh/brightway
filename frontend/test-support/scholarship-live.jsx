import OpportunitiesPage from "../src/pages/OpportunitiesPage";
import OrganizationOpportunities from "../src/components/opportunities/OrganizationOpportunities";
import { ThemeProvider } from "styled-components";
import { theme } from "../src/styles/theme";
import { GlobalStyles } from "../src/styles/GlobalStyles";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../src/auth/auth-context";
import OrganizationApplications from "../src/components/opportunities/OrganizationApplications";
import OpportunityDetailPage from "../src/pages/OpportunityDetailPage";
import "../src/components/opportunities/opportunities.css";

const { account, org, role, application } = window.fixture;
createRoot(document.getElementById("root")).render(
  <ThemeProvider theme={theme}><GlobalStyles /><AuthContext.Provider value={{ account }}>
    <MemoryRouter initialEntries={["/" + application]}><Routes>
      <Route path="/:id" element={role === "JOB_DETAIL" ? <OpportunityDetailPage /> : role === "DISCOVER" ? <OpportunitiesPage /> : role === "PUBLISH" ? <OrganizationOpportunities organization={org} /> : role ? <OrganizationApplications organization={org} role={role} /> : <OpportunityDetailPage application />} />
    </Routes></MemoryRouter>
  </AuthContext.Provider></ThemeProvider>
);
