import MessagingRealtime from "../components/layout/MessagingRealtime";
import { subscribeFocus } from "../auth/focus-refresh";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

import AppHeader from "../components/layout/AppHeader";
import OrganizationNavigation from "../components/layout/OrganizationNavigation";
import ManagementNavigation from "../components/layout/ManagementNavigation";
import AppSidebar from "../components/layout/AppSidebar";
import ModuleRightRail from "../components/layout/ModuleRightRail";
import { shouldShowModuleRightRail } from "./module-rail-visibility";
import MobileNavigation from "../components/layout/MobileNavigation";

import { organizationsApi } from "../api/organizations";
import { profileApi } from "../api/profile";
import {
  createProfileDraft,
  formFromProfile,
} from "../pages/profile-form";

import "./app-shell.css";
import "../pages/superadmin.css";
import "./member-shell.css";

export default function AppLayout() {
  const { account } = useAuth();
  return <AccountLayout key={account?.id || "anonymous"} />;
}
function AccountLayout() {
  const { pathname } = useLocation(), { account } = useAuth();
  const [workAccess, setWorkAccess] = useState(null);
  const workGeneration = useRef(0);
  const hasWork = workAccess?.accountId === account?.id && workAccess.hasWork;
  const onOrganizationSubmitted = useCallback(() => { workGeneration.current++; setWorkAccess({ accountId: account?.id, hasWork: true }); }, [account?.id]);
  useEffect(() => {
    let controller, pending = false;
    const load = () => {
      if (pending) return;
      pending = true;
      controller?.abort(); controller = new AbortController(); const signal = controller.signal, generation = workGeneration.current;
      if (!account?.id) return;
      organizationsApi.workAccess(signal).then(result => { if (!signal.aborted && generation === workGeneration.current) setWorkAccess({ accountId: account.id, hasWork: result.hasWork === true }); }).catch(error => { if (!signal.aborted && [401, 403].includes(error.status)) setWorkAccess(null); }).finally(() => { pending = false; });
    };
    load(); const unsubscribeFocus = subscribeFocus(load);
    return () => { controller?.abort(); unsubscribeFocus(); };
  }, [account?.id]);
  const [actingOrganization, setActingOrganization] = useState(null);
  const [managementWorkspace, setManagementWorkspace] = useState(null);
  const managementMode = pathname === "/superadmin" || pathname.startsWith("/superadmin/");
  const management = managementMode && managementWorkspace?.accountId === account?.id ? managementWorkspace : null;
  const organizationMode = /^\/organization-workspace\/[^/]+(?:\/|$)/.test(pathname);
  const organizationBase = `/organization-workspace/${actingOrganization?.organization.id}`;
  const activeOrganization = actingOrganization?.accountId === account?.id && (pathname === organizationBase || pathname.startsWith(organizationBase + "/")) ? actingOrganization : null;
  const acting = activeOrganization?.organization;
  const showRightRail = shouldShowModuleRightRail(pathname);
  const [profileDraft, setProfileDraft] = useState(null);
  const [profileError, setProfileError] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [navigationOpen, setNavigationOpen] = useState(false);

  const navigationId = useId();
  const contentId = useId();
  const shell = useRef(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const editing = document.activeElement?.matches("input,textarea,[contenteditable=true]");
      shell.current?.toggleAttribute("data-keyboard", editing && viewport.scale === 1 && innerHeight - viewport.height > 120);
    };
    viewport.addEventListener("resize", update);
    document.addEventListener("focusin", update);
    return () => {
      viewport.removeEventListener("resize", update);
      document.removeEventListener("focusin", update);
    };
  }, []);
  const navigationToggleRef = useRef(null);

  useEffect(() => {
    if (!navigationOpen) return;

    const close = (event) => {
      if (event.key === "Escape") {
        setNavigationOpen(false);
        navigationToggleRef.current?.focus();
      }
    };

    document.addEventListener("keydown", close);

    return () => {
      document.removeEventListener("keydown", close);
    };
  }, [navigationOpen]);

  useEffect(() => {
    const controller = new AbortController();

    Promise.resolve()
      .then(() =>
        controller.signal.aborted
          ? undefined
          : profileApi.read(controller.signal),
      )
      .then((profile) => {
        if (!controller.signal.aborted) {
          setProfileDraft(createProfileDraft(profile));
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setProfileError(error);
        }
      });

    return () => controller.abort();
  }, []);

  const reloadProfile = useCallback(async () => {
    setProfileLoading(true);
    setProfileError(null);

    try {
      const profile = await profileApi.read();
      setProfileDraft(createProfileDraft(profile));
    } catch (error) {
      setProfileError(error);
      throw error;
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const dirty =
    profileDraft &&
    JSON.stringify(profileDraft.form) !==
      JSON.stringify(formFromProfile(profileDraft.profile));

  useEffect(() => {
    if (!dirty && !profileDraft?.busy) return;

    const guard = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", guard);

    return () => {
      window.removeEventListener("beforeunload", guard);
    };
  }, [dirty, profileDraft?.busy]);

  return (
    <div ref={shell} className={`bw-app-shell${organizationMode ? " bw-org-shell" : managementMode ? " bw-management-shell" : " bw-member-shell"}`}>
      <a className="bw-skip" href={`#${contentId}`}>Skip to content</a>
      <MessagingRealtime />
      <AppHeader
        hasWork={hasWork}
        onNavigate={() => setNavigationOpen(false)}
        actingOrganization={acting}
        workspaceLabel={managementMode ? "BrightWay Management" : undefined}
        photoId={profileDraft?.profile.photo?.id}
        unsaved={dirty}
        profileBusy={profileDraft?.busy}
        navigationOpen={navigationOpen}
        navigationId={navigationId}
        navigationToggleRef={navigationToggleRef}
        onToggleNavigation={() =>
          setNavigationOpen((value) => !value)
        }
      />

      <div className={`bw-design-layout${showRightRail ? " bw-design-layout--three" : ""}`}>
        {managementMode ? <ManagementNavigation management={management} id={navigationId} open={navigationOpen} onNavigate={() => setNavigationOpen(false)} /> : organizationMode ? <OrganizationNavigation acting={activeOrganization} id={navigationId} open={navigationOpen} onNavigate={() => setNavigationOpen(false)} /> : <AppSidebar
          hasWork={hasWork}
          id={navigationId}
          open={navigationOpen}
          onNavigate={() => setNavigationOpen(false)}
        />}

        <main id={contentId} tabIndex={-1} className="bw-app-content">
          <Outlet
            context={{
              onOrganizationSubmitted,
              setActingOrganization,
              setManagementWorkspace,
              profileDraft,
              setProfileDraft,
              profileError,
              profileLoading,
              reloadProfile,
            }}
          />
        </main>
        {showRightRail && <ModuleRightRail />}
      </div>

      {managementMode ? <ManagementNavigation management={management} mobile onNavigate={() => setNavigationOpen(false)} /> : organizationMode ? <OrganizationNavigation acting={activeOrganization} mobile onNavigate={() => setNavigationOpen(false)} /> : <MobileNavigation
        onNavigate={() => setNavigationOpen(false)}
      />}
    </div>
  );
}
