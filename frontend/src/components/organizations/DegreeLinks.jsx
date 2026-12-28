import { subscribeFocus } from "../../auth/focus-refresh";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { campusApi } from "../../api/campus";

export default function DegreeLinks() {
  const [links, setLinks] = useState([]);
  useEffect(() => {
    let current;
    async function refresh() {
      current?.abort();
      current = new AbortController();
      const { signal } = current;
      setLinks([]);
      try {
        const rows = await campusApi.degrees(signal);
        if (signal.aborted) return;
        const dashboards = await Promise.allSettled(rows.map(row => campusApi.degree(row.campusId, null, signal)));
        // Suspension between requests can leave a valid staff dashboard.
        if (!signal.aborted) setLinks(dashboards.flatMap((result, index) =>
          result.status === "fulfilled" && result.value.me?.status === "ACTIVE"
            ? [{ id: rows[index].campusId, name: result.value.institution }] : []));
      } catch {
        // Hide previous relationships if the current lookup fails.
      }
    }
    const unsubscribe = subscribeFocus(refresh);
    void refresh();
    return () => { unsubscribe(); current.abort(); };
  }, []);
  return links.length ? <nav aria-label="Degree studies">{links.map(link => <p key={link.id}><Link to={`/campus/${link.id}/degree`}>My studies · {link.name}</Link></p>)}</nav> : null;
}
