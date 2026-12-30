# Signed-in navigation

The personal shell uses AppLayout and the existing route guards. Primary links come from primary-links.js. AppHeader adds My Workspace only after the existing work access check. Organization tools remain owned by OrganizationNavigation. Never derive permissions from the URL or the avatar list. The management layout stays separate.

Above 700 CSS pixels the header carries primary navigation. At 980 and below account choices stay in the menu to protect search width. At 700 and below use the five mobile destinations, the account drawer and the existing compose URL. The compose class is also the return-focus target for editors. Keep the drawer portal outside the sticky layer. Use NavigationIcon, ProfilePicture, and existing account choices. A membership directory refresh on menu open is intentional.

Use member-shell.css variables on the app shell for brand, hover, selected, ink, muted, line, focus, 12px corners, 4px spacing, 44px minimum controls, 68px desktop and 60px phone header heights and the Inter font stack. Use 22px navigation icons and 12px semibold desktop labels. Reuse the existing sticky header at layer 100, mobile navigation at 90 and popovers at 110. Reserve shadows for overlays and respect reduced motion.

Keep app-sidebar.css layout tracks intact. Use the existing personal shortcuts and flexible main track, with an optional third track controlled by module-rail-visibility.js. Pages with internal rails own those columns. The layout stacks at 700px. Preserve the bottom inset for form actions. Use full-width workspace content within its authorized wrapper.

The shared session has no authoritative cross-page unread totals or manual identity approval. Keep message counts, notification read states and identity badges on surfaces with authorized data. Do not convert stream invalidations into unread totals, infer verification from email or start another poller.

Run member-shell.spec.mjs alongside account, Explore, search, workspace and inbox journeys. Check the header near breakpoint edges with a filled search field and an organization membership. Reflow at 320 CSS pixels represents a 1280px viewport at 400% zoom.
