/** UPSC Command -> Google Sheets sync endpoint. Deploy as a Web App. */
const SECRET = 'REPLACE_WITH_THE_SAME_LONG_RANDOM_SECRET_AS_API_ENV';
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    if (!SECRET || SECRET.startsWith('REPLACE_') || body.secret !== SECRET) return json({ ok:false, error:'Unauthorized' });
    const sheetName = String(body.sheet || '');
    const key = String(body.key || '');
    const action = String(body.action || 'upsert');
    if (!sheetName || !key || (action !== 'upsert' && action !== 'delete')) return json({ ok:false, error:'Missing sheet or key, or invalid action' });
    const ss = body.spreadsheetId
      ? SpreadsheetApp.openById(String(body.spreadsheetId))
      : SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(sheetName);
    if (action === 'delete') {
      if (!sheet || sheet.getLastRow() < 2) return json({ ok:true, sheet:sheetName, key:key, deleted:false });
      const existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
      const keyCol = existingHeaders.indexOf('Key') + 1;
      if (keyCol < 1) throw new Error('Key column missing');
      const found = sheet.getRange(2, keyCol, sheet.getLastRow()-1, 1).createTextFinder(key).matchEntireCell(true).findNext();
      if (found) sheet.deleteRow(found.getRow());
      return json({ ok:true, sheet:sheetName, key:key, deleted:Boolean(found) });
    }
    if (!body.values || typeof body.values !== 'object') return json({ ok:false, error:'Missing values' });
    if (!sheet) sheet = ss.insertSheet(sheetName);
    const values = body.values;
    const headers = Object.keys(values);
    if (sheet.getLastRow() === 0) sheet.appendRow(headers);
    let existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
    headers.forEach(h => { if (existingHeaders.indexOf(h) === -1) { sheet.getRange(1, sheet.getLastColumn()+1).setValue(h); existingHeaders.push(h); } });
    const keyCol = existingHeaders.indexOf('Key') + 1;
    if (keyCol < 1) throw new Error('Key column missing');
    let row = 0;
    if (sheet.getLastRow() > 1) {
      const found = sheet.getRange(2, keyCol, sheet.getLastRow()-1, 1).createTextFinder(key).matchEntireCell(true).findNext();
      if (found) row = found.getRow();
    }
    if (!row) row = sheet.getLastRow() + 1;
    const output = existingHeaders.map(h => values[h] === undefined ? '' : values[h]);
    sheet.getRange(row, 1, 1, output.length).setValues([output]);
    return json({ ok:true, sheet:sheetName, row:row, key:key });
  } catch (err) { return json({ ok:false, error:String(err) }); }
}
function json(value) { return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON); }
