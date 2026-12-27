import { Navigate, Outlet, useLocation } from "react-router-dom";

import { authDestination } from "./auth-destination";
import { useAuth } from "./useAuth";

export default function AuthGate({ guest = false }) {
  const { status, error, refresh } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return (
      <main style={{ padding: 32 }} role="status">
        Checking your session…
      </main>
    );
  }

  if (status === "error") {
    return (
      <main style={{ padding: 32 }}>
        <p role="alert">{error}</p>

        <button
          type="button"
          onClick={() => {
            void refresh();
          }}
        >
          Try again
        </button>
      </main>
    );
  }

  if (guest) {
    const requested = location.state?.from?.pathname;

    const destination = authDestination(requested, location.state?.from?.search);

    return status === "authenticated" ? (
      <Navigate to={destination} replace />
    ) : (
      <Outlet />
    );
  }

  return status === "authenticated" ? (
    <Outlet />
  ) : (
    <Navigate to={location.pathname === "/superadmin" || location.pathname.startsWith("/superadmin/") ? "/superadmin/login" : "/login"} state={{ from: location }} replace />
  );
}