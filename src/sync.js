/* ---------- backup & sync (shared by the iPhone app and the Claude page) ---------- */
const COLS = ["sessions","checkins","weights","meta","carry"];
const BK_APP = "lower-shoulders-b2";
function backupObj(){ const d = {}; COLS.forEach(c => d[c] = JSON.parse(JSON.stringify(state[c] || {}))); return {app:BK_APP, v:1, exportedAt:new Date().toISOString(), from:SYNC_MODE, data:d}; }
function parseBackup(txt){
  let o; try { o = JSON.parse(String(txt || "").trim()); } catch(e){ throw new Error("That isn't a backup: the text didn't read as JSON."); }
  if (!o || o.app !== BK_APP || !o.data) throw new Error("That isn't a backup from this tracker.");
  return o;
}
const tsOf = d => (d && num(d._ts)) || 0;
function mergeBackup(o){
  const taken = [];
  COLS.forEach(c => {
    const inc = o.data[c] || {}, loc = state[c] || (state[c] = {});
    Object.keys(inc).forEach(id => {
      const a = inc[id]; if (!a || typeof a !== "object") return;
      const b = loc[id];
      if (!b || tsOf(a) > tsOf(b)){ if (JSON.stringify(a) !== JSON.stringify(b)){ loc[id] = JSON.parse(JSON.stringify(a)); taken.push(c + "/" + id); } }
    });
  });
  return taken;
}
function lastBackupTxt(){
  const t = LS.get("lastBackup", null); if (!t) return "No backup shared yet.";
  const d = Math.floor((Date.now() - t) / 86400000);
  return "Last backup " + (d <= 0 ? "today" : d === 1 ? "yesterday" : d + " days ago") + ".";
}
let syncMsg = "";
function renderSync(){
  const phone = SYNC_MODE === "pwa";
  let h = '<div class="panel" id="syncPanel"><h2>' + (phone ? 'Backup &amp; sync with Claude' : 'Sync with the iPhone app') + '</h2>';
  h += '<p class="help">' + (phone
    ? 'Everything you log is saved on this phone first, so it works with no signal. After a session, tap <b>Copy for Claude</b> and paste it into the Claude tracker (Check-in → Sync) or into a chat with Claude. To bring Claude\'s data here, copy it there and paste it below. Newer entries win; nothing is deleted.'
    : 'Tap <b>Copy for iPhone</b>, open the Gym Log app on your phone, go to Check-in and paste. To bring the phone\'s sessions back here, copy them in the app and paste below. Newer entries win; nothing is deleted.') + '</p>';
  h += '<div class="row"><button type="button" class="btn" data-sync="copy">' + (phone ? 'Copy for Claude' : 'Copy for iPhone') + '</button>' +
    (phone ? '<button type="button" class="btn" data-sync="share">Share file</button><label class="btn" for="bkFile">Open file<input type="file" id="bkFile" accept=".json,application/json,text/plain" hidden data-bkfile></label>' : '') + '</div>';
  h += '<label class="eyebrow" for="bkPaste">' + (phone ? 'Paste from Claude' : 'Paste from iPhone') + '</label><textarea id="bkPaste" data-bkpaste placeholder="Paste the copied backup here"></textarea>';
  h += '<div class="row"><button type="button" class="btn" data-sync="merge"' + disabledAttr() + '>Merge into this log</button><span class="help" id="syncMsg" aria-live="polite">' + esc(syncMsg || (phone ? lastBackupTxt() : "")) + '</span></div></div>';
  return h;
}
function syncNote(t){ syncMsg = t; const el = document.getElementById("syncMsg"); if (el) el.textContent = t; }
async function copyText(t){
  try { await navigator.clipboard.writeText(t); return true; } catch(e){}
  const ta = document.getElementById("bkPaste");
  if (ta){ ta.value = t; ta.focus(); ta.select(); }
  return false;
}
function doMerge(txt){
  let o; try { o = parseBackup(txt); } catch(e){ syncNote(e.message); return; }
  const taken = mergeBackup(o);
  taken.forEach(p => { const [c, id] = p.split("/"); queueSave(p, () => state[c][id]); });
  autoPicked = false; ui.manual = false; autoPick();
  syncMsg = taken.length ? "Merged " + taken.length + " item" + (taken.length > 1 ? "s" : "") + " (" + [...new Set(taken.map(p => p.split("/")[0]))].join(", ") + ")." : "Nothing new: this log already has everything in that backup.";
  renderAll();
}
view.addEventListener("click", async e => {
  const t = e.target.closest("[data-sync]"); if (!t) return;
  const k = t.dataset.sync;
  if (k === "copy"){
    const ok = await copyText(JSON.stringify(backupObj()));
    if (SYNC_MODE === "pwa" && ok) LS.set("lastBackup", Date.now());
    syncNote(ok ? "Copied. Now paste it on the other side." : "Couldn't reach the clipboard; the backup is selected in the box below, copy it from there.");
  }
  if (k === "share" && typeof shareBackup === "function") shareBackup();
  if (k === "merge"){ const ta = document.getElementById("bkPaste"); doMerge(ta && ta.value); }
});
view.addEventListener("change", e => {
  const f = e.target; if (!f.hasAttribute || !f.hasAttribute("data-bkfile") || !f.files || !f.files[0]) return;
  const r = new FileReader(); r.onload = () => doMerge(r.result); r.readAsText(f.files[0]); f.value = "";
});
