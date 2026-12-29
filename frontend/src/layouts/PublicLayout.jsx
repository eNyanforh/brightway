import { useEffect } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import PublicHeader from "../components/layout/PublicHeader";
import BrightWayLogo from "../components/layout/BrightWayLogo";
import "./public-layout.css";

export default function PublicLayout() {
  const { pathname, search, hash } = useLocation();
  const { account } = useAuth();
  const access = ["/login", "/register", "/forgot-password"].includes(pathname);
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: "start" });
    else document.scrollingElement?.scrollTo?.(0, 0);
  }, [pathname, search, hash]);
  return (
    <div className="bw-public-shell">
      <a className="bw-public-skip" href="#public-content">
        Skip to content
      </a>
      {access ? (
        <header className="access-header">
          <Link to="/" aria-label="BrightWay home">
            <BrightWayLogo width={36} height={36} />
            BRIGHTWAY
          </Link>
          <Link to="/">Back to home</Link>
        </header>
      ) : (
        <PublicHeader />
      )}
      <main
        id="public-content"
        className={`bw-public-main ${access ? "access-main" : pathname === "/" || pathname === "/partners" ? "bw-public-home" : "bw-public-account"}`}
        tabIndex={-1}
      >
        <Outlet />
      </main>
      <footer className="bw-public-footer">
        <div className="bw-footer-inner">
          <div className="bw-footer-brand">
            <Link to="/" aria-label="BrightWay home">
              <BrightWayLogo className="bw-footer-brand-logo" width={37} height={37} />
              <span className="bw-footer-brand-wordmark">
                BRIGHTWAY<span>.</span>
              </span>
            </Link>
            <p>
              Not just social.
              <br />
              Purposeful.
            </p>
          </div>
          <nav aria-label="Footer navigation">
            <div>
              <strong>BrightWay</strong>
              <Link to="/">For individuals</Link>
              <Link to="/?audience=schools">For schools</Link>
              <Link to="/partners">Companies and partners</Link>
            </div>
            <div>
              <strong>Opportunities</strong>
              <Link to="/opportunities?type=SCHOLARSHIP">Scholarships</Link>
              <Link to="/opportunities?type=JOB">Jobs and internships</Link>
              <Link to="/opportunities?type=CHALLENGE">Challenges</Link>
            </div>
            <div>
              <strong>Account and support</strong>
              {account ? (
                <>
                  <Link to="/explore">Open BrightWay</Link>
                  <Link to="/work">My Workspace</Link>
                </>
              ) : (
                <>
                  <Link to="/login">Log in</Link>
                  <Link to="/register">Create an account</Link>
                </>
              )}
              <Link to="/forgot-password">Reset password</Link>
              <Link to="/#how-it-works">How it works</Link>
            </div>
          </nav>
        </div>
        <div className="bw-footer-bottom">
          © {new Date().getFullYear()} BRIGHTWAY. <span>Empower. Learn. Network. Earn.</span>
        </div>
      </footer>
    </div>
  );
}
