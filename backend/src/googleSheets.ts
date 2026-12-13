import "dotenv/config";

type SheetEvent = { action: "upsert" | "delete"; sheet: string; key: string; values: Record<string, string | number | boolean | null>; spreadsheetId?: string };

/** Sends a change to the Google Apps Script web-app endpoint. Database writes remain successful
 * even when Google is temporarily unavailable; the API reports the sync failure in its response. */
export async function syncToGoogleSheets(event: SheetEvent) {
  const url = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
  const secret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET;
  if (!url || !secret) return { configured: false, synced: false, message: "Google Sheets sync is not configured" };
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...event, secret }),
      signal: AbortSignal.timeout(12000)
    });
    const payload = await response.json().catch(() => ({})) as { ok?: boolean; error?: string };
    if (!response.ok || payload.ok !== true) throw new Error(payload.error || `Google Sheets returned HTTP ${response.status}`);
    return { configured: true, synced: true, message: "Google Sheet updated" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown sync error";
    console.error("Google Sheets sync failed:", message);
    return { configured: true, synced: false, message };
  }
}
