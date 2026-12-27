import { useEffect, useRef, useState } from "react";

// Only fixed metric labels and numeric aggregates may enter a download.
export default function AggregateExport({ filename, disabled, read }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  async function download() {
    if (request.current || disabled) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError("");
    try {
      const metrics = await read(controller.signal);
      if (controller.signal.aborted) return;
      if (!metrics) throw Error("This report is no longer available. Refresh your workspace.");
      const csv = Object.entries(metrics).map(([label, value]) => {
        if (!/^(?:—|-?\d+(?:\.\d+)?%?)$/.test(String(value)) || /^[\s=+@-]/.test(label))
          throw Error("Unexpected report value. Refresh your workspace.");
        return '"' + label.replaceAll('"', '""') + '",' + value;
      }).join("\r\n");
      const link = document.createElement("a");
      link.download = filename;
      link.href = "data:text/csv;charset=utf-8," + encodeURIComponent(csv);
      link.click();
    } catch (e) {
      if (!controller.signal.aborted) setError(e.message);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }
  return <>
    <button type="button" className="bw-op-secondary" disabled={disabled || pending} onClick={download}>
      {pending ? "Checking report…" : "Export aggregate CSV"}
    </button>
    {error && <p role="alert">{error}</p>}
  </>;
}
