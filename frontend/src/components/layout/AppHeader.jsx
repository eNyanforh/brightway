import { useEffect, useRef, useState } from "react";
import { primaryLinks } from "./primary-links";
import { NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import { searchDirectory } from "../../api/directory-search";
import { searchContent } from "../../api/content-search";
import HeaderProfileMenu from "./HeaderProfileMenu";
import BrightWayLogo from "./BrightWayLogo";
import NavigationIcon from "./NavigationIcon";
import "./app-header.css";

export default function AppHeader({
  actingOrganization,
  workspaceLabel,
  hasWork,
  photoId,
  unsaved,
  profileBusy,
  navigationOpen,
  navigationId,
  onToggleNavigation,
  onNavigate,
  navigationToggleRef,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const personalSearch = !workspaceLabel && !actingOrganization;
  const onSearchPage = location.pathname === "/search";
  const currentQuery = onSearchPage ? new URLSearchParams(location.search).get("q") || "" : "";
  const routeKey = location.pathname + location.search;
  const [searchDraft, setSearchDraft] = useState({ routeKey, value: currentQuery });
  const searchValue = searchDraft.routeKey === routeKey ? searchDraft.value : currentQuery;
  const [compactSearch, setCompactSearch] = useState(() => window.matchMedia?.("(max-width: 754px)").matches);
  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 754px)");
    const resize = () => setCompactSearch(media.matches);
    media?.addEventListener?.("change", resize);
    return () => media?.removeEventListener?.("change", resize);
  }, []);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionPending, setSuggestionPending] = useState(false);
  const [suggestionOpen, setSuggestionOpen] = useState(false);
  const inputRef = useRef(null);
  const searchWrapRef = useRef(null);

  // Input drafts belong to their current route. URL changes (tabs, Back/Forward,
  // live query updates) resolve directly without synchronizing state in an effect.
  useEffect(() => {
    if (!personalSearch || !onSearchPage) return undefined;
    const q = searchValue.normalize("NFC").trim().replace(/\s+/gu, " ");
    if (q === currentQuery || q.length === 1 || q.length > 80) return undefined;
    const wait = setTimeout(() => {
      const previous = new URLSearchParams(location.search);
      if (q.length >= 2) previous.set("q", q);
      else previous.delete("q");
      const qs = previous.toString();
      navigate("/search" + (qs ? "?" + qs : ""), { replace: true });
    }, 350);
    return () => clearTimeout(wait);
  }, [personalSearch, onSearchPage, searchValue, currentQuery, location.search, navigate]);

  // The mobile search icon opens the results route; focus the only input there.
  useEffect(() => {
    if (personalSearch && onSearchPage && window.matchMedia?.("(max-width: 700px)").matches) {
      inputRef.current?.focus();
    }
  }, [personalSearch, onSearchPage]);

  // Lightweight, debounced live previews away from the results page. Reuse
  // public, authenticated search APIs rather than introducing a second index.
  useEffect(() => {
    if (!personalSearch || onSearchPage || !suggestionOpen || searchValue.trim().length < 2 || searchValue.length > 80) {
      return undefined;
    }
    const controller = new AbortController();
    const wait = setTimeout(async () => {
      setSuggestionPending(true);
      try {
        const q = searchValue.trim();
        const results = await Promise.allSettled([
          searchDirectory(q, "all", null, controller.signal),
          searchContent(q, "all", null, controller.signal),
        ]);
        if (controller.signal.aborted) return;
        setPreviewFailed(results.some(result => result.status === "rejected"));
        setSuggestions([
          ...(results[0].status === "fulfilled" ? results[0].value.items.slice(0, 4) : []),
          ...(results[1].status === "fulfilled" ? results[1].value.items.slice(0, 3) : []),
        ]);
      } catch {
        if (!controller.signal.aborted) setPreviewFailed(true);
      } finally {
        if (!controller.signal.aborted) setSuggestionPending(false);
      }
    }, 300);
    return () => { clearTimeout(wait); controller.abort(); };
  }, [personalSearch, onSearchPage, suggestionOpen, searchValue]);

  useEffect(() => {
    if (!suggestionOpen) return undefined;
    function closeOutside(event) {
      if (!searchWrapRef.current?.contains(event.target)) setSuggestionOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [suggestionOpen]);

  function submitSearch(event) {
    event.preventDefault();
    const q = searchValue.normalize("NFC").trim().replace(/\s+/gu, " ");
    if (q.length < 2 || q.length > 80) return;
    setSuggestionOpen(false);
    const params = new URLSearchParams(onSearchPage ? location.search : "");
    params.set("q", q);
    navigate("/search?" + params);
  }
  function suggestionLabel(item) {
    if (item.kind === "people") return "Person";
    if (item.kind === "organizations") return "Organization";
    return item.kind === "questions" ? "Question" : item.kind === "events" ? "Event" : "Achievement";
  }

  return (
    <header className={"bw-design-header" + (personalSearch ? " bw-design-header--personal" : "")}>
      <div className="bw-design-header-inner">
        <Link
          className="bw-design-brand"
          to={workspaceLabel ? "/superadmin" : "/explore"}
          aria-label={workspaceLabel ? "BrightWay, go to Management" : "BrightWay, go to Explore"}
        >
          <BrightWayLogo className="bw-design-brand-logo" width={42} height={42} />
          <span className="bw-design-brand-wordmark">BRIGHTWAY</span>
        </Link>

        {personalSearch && (
          <div ref={searchWrapRef}
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) setSuggestionOpen(false);
            }}
            onKeyDown={event => {
              if (event.key === "Escape") {
                event.preventDefault();
                inputRef.current?.focus();
                setSuggestionOpen(false);
              }
            }} className={"bw-design-search-wrap" + (onSearchPage ? " bw-design-search-wrap--mobile-open" : "")}>
            <form className="bw-design-search" role="search" aria-label="Header search" onSubmit={submitSearch}>
              <NavigationIcon name="search" size={19} />
              <input ref={inputRef} name="q" type="search" autoComplete="off"
                aria-label="Search BrightWay content and people"
                placeholder={compactSearch ? "Search" : "Search BrightWay"}
                enterKeyHint="search"
                value={searchValue} minLength={2} maxLength={80}
                onChange={event => { setSearchDraft({ routeKey, value: event.target.value }); setSuggestions([]);
                  setSuggestionOpen(!onSearchPage);
                  setPreviewFailed(false);
                  setSuggestionPending(event.target.value.trim().length >= 2);
                }}
                onFocus={() => { if (!onSearchPage) setSuggestionOpen(true); }}

              />
              {searchValue && <button className="bw-design-search-clear" type="button"
                aria-label="Clear search" onClick={() => { setSearchDraft({ routeKey, value: "" }); inputRef.current?.focus(); }}>×</button>}
              <button type="submit" disabled={searchValue.trim().length < 2}>Search</button>
            </form>
            {suggestionOpen && !onSearchPage && searchValue.trim().length >= 2 && (
              <section className="bw-header-search-suggestions" aria-label="Search suggestions">
                <Link className="bw-header-search-all"
                  to={"/search?" + new URLSearchParams({ q: searchValue.trim() })}
                  onClick={() => setSuggestionOpen(false)}>
                  <NavigationIcon name="search" size={16} />
                  <span>Search all for <strong>{searchValue.trim()}</strong></span>
                </Link>
                {suggestionPending && <p role="status">Looking for matches…</p>}
                {!suggestionPending && suggestions.map(item => (
                  <Link key={item.href} className="bw-header-search-suggestion" to={item.href}
                    onClick={() => setSuggestionOpen(false)}>
                    <span className="bw-header-search-suggestion-name">{item.name}</span>
                    <span>{suggestionLabel(item)}</span>
                  </Link>
                ))}
                {!suggestionPending && previewFailed && <p role="status">Some suggestions are unavailable. Try the full search.</p>}
                {!suggestionPending && !previewFailed && suggestions.length === 0 &&
                  <p role="status">No suggestions. Press Enter to search across BrightWay.</p>}
              </section>
            )}
          </div>
        )}

        {personalSearch && (
          <nav className="bw-primary" aria-label="Main navigation">
            {primaryLinks.map(item => (
              <NavLink key={item.to} to={item.to} onClick={onNavigate}>
                {({ isActive }) => <>
                  <NavigationIcon name={item.icon} active={isActive} />
                  {item.label}
                </>}
              </NavLink>
            ))}
            {hasWork && <NavLink to="/work" onClick={onNavigate}>
              <NavigationIcon name="work" />My Workspace
            </NavLink>}
          </nav>
        )}

        <div className="bw-design-account">
          {personalSearch && !onSearchPage && (
            <Link className="bw-design-utility bw-design-mobile-action" to="/search" aria-label="Search BrightWay" title="Search BrightWay">
              <NavigationIcon name="search" />
            </Link>
          )}

          <NavLink className="bw-design-utility bw-design-mobile-action bw-design-messages" to={workspaceLabel ? "/superadmin/official-messages" : actingOrganization ? `/organization-workspace/${actingOrganization.id}/messages` : "/messages"} aria-label="Messages" title="Messages">
            <NavigationIcon name="messages" />
          </NavLink>

          {workspaceLabel || actingOrganization ? (
            <button className="bw-design-utility bw-design-mobile-action" type="button" disabled aria-label="Notifications unavailable in this workspace" title="Switch to your personal account to view notifications">
              <NavigationIcon name="notifications" />
            </button>
          ) : (
            <NavLink className="bw-design-utility bw-design-mobile-action bw-bell" to="/notifications" aria-label="Notifications" title="Notifications">
              <NavigationIcon name="notifications" />
            </NavLink>
          )}

          <HeaderProfileMenu
            actingOrganization={actingOrganization}
            hasWork={hasWork}
            photoId={photoId}
            unsaved={unsaved}
            profileBusy={profileBusy}
          />

          <button
            className="bw-design-utility bw-design-navigation-toggle"
            type="button"
            ref={navigationToggleRef}
            aria-label="Toggle navigation"
            aria-expanded={navigationOpen}
            aria-controls={navigationId}
            onClick={onToggleNavigation}
          >
            <NavigationIcon name="menu" />
          </button>
        </div>
      </div>
    </header>
  );
}
