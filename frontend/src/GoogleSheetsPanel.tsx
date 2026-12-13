import { useEffect, useState, type FormEvent } from "react";
import { ExternalLink, FileSpreadsheet, Layers, Link, Plus, Tag, Trash2 } from "lucide-react";
import { useDeleteConfirmation } from "./DeleteConfirmation";

type GoogleSheet = {
  id: string;
  name: string;
  spreadsheetId: string;
  createdAt: string;
};

type SyncStatus = {
  configured: boolean;
};

export default function GoogleSheetsPanel({ api, examName }: { api: string; examName: string }) {
  const confirmDelete = useDeleteConfirmation();
  const [sheets, setSheets] = useState<GoogleSheet[]>([]);
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadSheets() {
    const [sheetsResponse, statusResponse] = await Promise.all([
      fetch(`${api}/sheets`, { credentials: "include" }),
      fetch(`${api}/sync/status`, { credentials: "include" }),
    ]);
    if (!sheetsResponse.ok || !statusResponse.ok) {
      throw new Error("Could not load Google Sheets settings.");
    }
    setSheets(await sheetsResponse.json());
    setStatus(await statusResponse.json());
  }

  useEffect(() => {
    loadSheets().catch((loadError: unknown) => {
      setError(loadError instanceof Error ? loadError.message : "Could not load Google Sheets settings.");
    }).finally(() => setLoading(false));
  }, [api]);

  async function addSheet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${api}/sheets`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, name }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not add this spreadsheet.");
      setUrl("");
      setName("");
      setNotice(`Added "${result.name}".`);
      await loadSheets();
    } catch (addError) {
      setError(addError instanceof Error ? addError.message : "Could not add this spreadsheet.");
    } finally {
      setBusy(false);
    }
  }

  async function removeSheet(sheet: GoogleSheet) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${api}/sheets/${sheet.id}`, { method: "DELETE", credentials: "include" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not remove this spreadsheet.");
      setSheets((current) => current.filter((entry) => entry.id !== sheet.id));
      setNotice(`Removed "${sheet.name}" from future syncs.`);
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Could not remove this spreadsheet.");
    } finally {
      setBusy(false);
    }
  }

  const connected = Boolean(status?.configured && sheets.length);
  const connectionLabel = loading ? "Checking connection" : !status ? "Status unavailable" : connected ? "Connected" : "Not connected";

  return (
    <section className="panel sheets-panel" aria-labelledby="sheets-integration-title">
      <div className="sheets-panel-header">
        <div className="sheets-panel-title">
          <span className="sheets-heading-icon"><Link size={21} aria-hidden="true" /></span>
          <div><h2 id="sheets-integration-title">Google Sheets Integration</h2><p>Keep your {examName} revision data in sync with Google Sheets.</p></div>
        </div>
        <span className={`sheets-status${connected ? " connected" : ""}`} role="status">{connectionLabel}</span>
      </div>

      {status && !status.configured && (
        <div className="sheets-callout">
          <span className="sheets-callout-icon"><FileSpreadsheet size={25} aria-hidden="true" /></span>
          <div>
            <strong>One-time setup required</strong>
            <p>Configure the Google Apps Script Web App in the backend, then add a spreadsheet below.</p>
            <details>
              <summary>Setup details</summary>
              <p>Set <code>GOOGLE_SHEETS_WEBHOOK_URL</code> and <code>GOOGLE_SHEETS_WEBHOOK_SECRET</code> in <code>backend/.env</code>, then restart the API. See the README for deployment steps.</p>
            </details>
          </div>
        </div>
      )}

      {error && <div className="sheets-message error-message" role="alert">{error}</div>}
      {notice && <div className="sheets-message success-message" role="status">{notice}</div>}

      <form className="sheet-form" onSubmit={addSheet}>
        <label>
          <span className="sheets-field-label"><Link size={14} aria-hidden="true" /> Spreadsheet URL</span>
          <input
            type="url"
            required
            maxLength={2048}
            placeholder="https://docs.google.com/spreadsheets/d/..."
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
        </label>
        <label>
          <span className="sheets-field-label"><Tag size={14} aria-hidden="true" /> Display name <small>(optional)</small></span>
          <input
            type="text"
            maxLength={100}
            placeholder={`e.g. ${examName} revision tracker`}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <button className="sheet-add-button" type="submit" disabled={busy}>
          <Plus size={16} /> {busy ? "Working..." : "Add spreadsheet"}
        </button>
      </form>

      <div className="sheets-list-heading">
        <h3><span className="sheets-list-icon"><Layers size={16} aria-hidden="true" /></span> Connected spreadsheets</h3>
        <span>{!loading && status ? `${sheets.length} ${sheets.length === 1 ? "sheet" : "sheets"}` : ""}</span>
      </div>
      {loading ? <p className="sheets-empty-message" role="status">Loading spreadsheets...</p> : sheets.length ? (
        <div className="sheets-list">
          {sheets.map((sheet) => (
            <div className="sheet-card" key={sheet.id}>
              <div className="sheet-card-icon"><FileSpreadsheet size={18} /></div>
              <div className="sheet-card-info">
                <b>{sheet.name}</b>
                <small>ID: {sheet.spreadsheetId}</small>
              </div>
              <a
                className="sheet-open"
                href={`https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheet.spreadsheetId)}/edit`}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${sheet.name} in Google Sheets`}
                title="Open spreadsheet"
              >
                <ExternalLink size={16} />
              </a>
              <button
                className="sheet-remove"
                type="button"
                onClick={() => confirmDelete({
                  title: "Disconnect spreadsheet?",
                  description: `Syncing to "${sheet.name}" will stop. You can reconnect it later.`,
                  confirmLabel: "Disconnect",
                  onConfirm: () => void removeSheet(sheet),
                })}
                disabled={busy}
                aria-label={`Remove ${sheet.name} from sync`}
                title="Remove from sync"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      ) : status && (
        <div className="sheets-empty-state">
          <span className="sheets-empty-art" aria-hidden="true"><FileSpreadsheet /></span>
          <h3>No spreadsheets connected yet</h3>
          <p>Add a Google Sheet above to start syncing your revision data.</p>
        </div>
      )}
      {sheets.length > 0 && <p className="sheets-footnote">
        Once sync is configured, app changes are written to all connected spreadsheets. Share each destination with the
        Google account that owns the Apps Script deployment. Removing a connection only stops future updates.
      </p>}
    </section>
  );
}
