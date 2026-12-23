/* ---------- saving: this artifact's database ---------- */
const SYNC_MODE = "claude";
const dirty = new Set(), savers = {};
let syncTimer = null;
function setSync(kind, msg){
  const el = $("#sync"), eb = $("#errBanner"); clearTimeout(syncTimer);
  el.textContent = kind === "pending" ? " · Saving…" : kind === "saved" ? " · Saved" : "";
  if (kind === "saved") syncTimer = setTimeout(() => { el.textContent = ""; }, 2000);
  if (kind === "error"){ eb.hidden = false; eb.textContent = msg; } else if (kind === "saved") eb.hidden = true;
}
function queueSave(path, getBody){
  if (!db || status !== "ready") return;
  dirty.add(path);
  { const b0 = getBody(); if (b0 && typeof b0 === "object") b0._ts = Date.now(); }
  const s = savers[path] || (savers[path] = {t:null, busy:false, again:false, get:getBody});
  s.get = getBody; clearTimeout(s.t); setSync("pending");
  s.t = setTimeout(() => { s.t = null; flush(path); }, 600);
}
async function flush(path){
  const s = savers[path];
  if (s.busy){ s.again = true; return; }
  s.busy = true;
  try { await db.doc(path).set(JSON.parse(JSON.stringify(s.get()))); setSync("saved"); }
  catch(e){ await onWriteError(e, path); }
  s.busy = false;
  if (s.again){ s.again = false; return flush(path); }
  if (!s.t) dirty.delete(path);
}
async function onWriteError(e, path){
  const code = e && e.code;
  if (code === "unavailable"){
    await sleep(700 + Math.random() * 900);
    try { await db.doc(path).set(JSON.parse(JSON.stringify(savers[path].get()))); setSync("saved"); return; } catch(e2){}
    setSync("error", "Not saved: connection dropped. Your entries are still on screen; edit any field to retry.");
    return;
  }
  if (code === "invalid_argument" || code === "not_granted" || code === "revoked"){
    status = "readonly"; setSync("error", "Not saved: this copy is read-only for you."); renderAll(); return;
  }
  if (code === "quota_exceeded"){ setSync("error", "Not saved: this page's storage is full."); return; }
  setSync("error", "Not saved. Edit any field to retry.");
}
/* a new version reloads the page at once: don't lose the last 600 ms */
addEventListener("pagehide", () => { Object.keys(savers).forEach(p => { const s = savers[p]; if (s.t){ clearTimeout(s.t); s.t = null; flush(p); } }); });
