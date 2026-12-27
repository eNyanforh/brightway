import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { campusApi } from "../../api/campus";

export default function DegreeLinks() {
  const [links, setLinks] = useState([]);
  useEffect(() => {
    const c = new AbortController();
    campusApi.degrees(c.signal).then(async rows => {
      const result = await Promise.allSettled(rows.map(row => campusApi.degree(row.campusId, null, c.signal)));
      if (!c.signal.aborted) setLinks(result.flatMap((r, i) => r.status === "fulfilled" ? [{ id: rows[i].campusId, name: r.value.institution }] : []));
    }).catch(() => {});
    return () => c.abort();
  }, []);
  return links.length ? <nav aria-label="Degree studies">{links.map(link => <p key={link.id}><Link to={`/campus/${link.id}/degree`}>My studies · {link.name}</Link></p>)}</nav> : null;
}
