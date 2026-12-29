import { useEffect, useId, useRef } from "react";
import "./auth.css";

const stages = ["Email", "Verification", "Personal details", "Country", "Password", "Profile photo"];
const labels = { login: "Welcome back", mfa: "Security check", recovery: "Account recovery" };

export default function AuthForm({
  title,
  description,
  onSubmit,
  busy,
  error,
  children,
  footer,
  variant = "login",
  registrationStep = 0,
}) {
  const headingId = useId();
  const heading = useRef(null);
  const signup = variant === "register" || variant === "verify";
  useEffect(() => {
    if (!signup && variant !== "recovery") return;
    heading.current?.focus({ preventScroll: true });
    document.scrollingElement?.scrollTo?.(0, 0);
  }, [title, signup, registrationStep, variant]);

  return (
    <div className="bw-access">
      <div className="access-photo" aria-hidden="true">
        <div>
          Learn.
          <br />
          Network.
          <br />
          <span>Earn.</span>
        </div>
      </div>
      <section className="auth-card" aria-labelledby={headingId}>
        {signup ? (
          <div className="access-progress">
            <p>
              Step {registrationStep + 1} of {stages.length} <span>{stages[registrationStep]}</span>
            </p>
            <div aria-hidden="true">
              {stages.map((stage, index) => (
                <i className={index <= registrationStep ? "filled" : ""} key={stage} />
              ))}
            </div>
          </div>
        ) : (
          <p className="access-kicker">{labels[variant]}</p>
        )}
        <h1 id={headingId} ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {description && <p className="auth-description">{description}</p>}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <form onSubmit={onSubmit} aria-busy={busy}>
          <fieldset disabled={busy}>{children}</fieldset>
        </form>
        {footer && <p className="auth-footer">{footer}</p>}
      </section>
    </div>
  );
}
