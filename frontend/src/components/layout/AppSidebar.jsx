import { NavLink } from "react-router-dom";
import NavigationIcon from "./NavigationIcon";
import "./app-sidebar.css";

const shortcuts = [
  ["Profile", "/profile", "profile"],
  ["My posts", "/posts", "file-text"],
  ["Account security", "/security", "security"],
  ["Help & support", "/help", "question"],
];

export default function AppSidebar({ id, open, onNavigate, hasWork = false }) {
  return (
    <aside
      id={id}
      className={`bw-design-sidebar bw-shortcuts${open ? " bw-design-sidebar-open" : ""}`}
      aria-label="Navigation and organization"
    >
      <nav className="bw-design-sidebar-nav" aria-label="Personal shortcuts">
        <strong>Personal</strong>
        {shortcuts.map(([name, to, icon]) => (
          <NavLink key={to} to={to} onClick={onNavigate}>
            <NavigationIcon name={icon} />
            {name}
          </NavLink>
        ))}
      </nav>
      {!hasWork && (
        <section className="bw-design-sidebar-organization">
          <h3>Grow together</h3>
          <p>Bring your school, company, or community to BrightWay.</p>
          <NavLink className="bw-design-create-org" onClick={onNavigate} to="/organizations/new">
            <NavigationIcon name="plus" size={18} />
            Create an organization
          </NavLink>
        </section>
      )}
    </aside>
  );
}
