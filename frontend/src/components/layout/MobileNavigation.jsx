import { Link, NavLink } from "react-router-dom";
import NavigationIcon from "./NavigationIcon";
import { primaryLinks } from "./primary-links";
import "./mobile-navigation.css";

const items = [...primaryLinks];
items.splice(2, 0, { label: "Post", to: "/explore?compose=post", icon: "post" });

export default function MobileNavigation({ onNavigate }) {
  return (
    <nav className="bw-mobile-navigation bw-member-tabs" aria-label="Mobile navigation">
      {items.map((item) =>
        item.icon === "post" ? (
          <Link
            key={item.to}
            className="bw-mobile-compose-fab"
            to={item.to}
            onClick={onNavigate}
            aria-label="Create Post"
          >
            <span className="bw-mobile-navigation-icon">
              <NavigationIcon name="plus" />
            </span>
            <span className="bw-mobile-navigation-label">Post</span>
          </Link>
        ) : (
          <NavLink key={item.to} to={item.to} onClick={onNavigate}>
            {({ isActive }) => (
              <>
                <span className="bw-mobile-navigation-icon">
                  <NavigationIcon name={item.icon} active={isActive} />
                </span>
                <span className="bw-mobile-navigation-label">{item.label}</span>
              </>
            )}
          </NavLink>
        ),
      )}
    </nav>
  );
}
