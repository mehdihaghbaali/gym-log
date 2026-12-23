/* ---------- saving: this phone first ---------- */
const SYNC_MODE = "pwa";
const STORE_KEY = "b2pwa:data"; /* never rename: earlier logs live here */
let syncTimer = null, pTimer = null;
function setSync(kind, msg){
  const el = $("#sync"), eb = $("#errBanner"); clearTimeout(syncTimer);
  el.textContent = kind === "pending" ? " · Saving…" : kind === "saved" ? " · Saved on phone" : "";
  if (kind === "saved") syncTimer = setTimeout(() => { el.textContent = ""; }, 1500);
  if (kind === "error"){ eb.hidden = false; eb.textContent = msg; } else if (kind === "saved") eb.hidden = true;
}
function persist(){
  clearTimeout(pTimer); pTimer = null;
  try { localStorage.setItem(STORE_KEY, JSON.stringify({v:1, sessions:state.sessions, checkins:state.checkins, weights:state.weights, meta:state.meta, carry:state.carry})); setSync("saved"); }
  catch(e){ setSync("error", "Not saved: this phone refused to store the log. Copy a backup from Check-in now."); }
}
function queueSave(path, getBody){
  const d = getBody(); if (d && typeof d === "object") d._ts = Date.now();
  setSync("pending"); clearTimeout(pTimer); pTimer = setTimeout(persist, 200);
}
function loadLocal(){
  try { const d = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); if (d) ["sessions","checkins","weights","meta","carry"].forEach(c => { if (d[c]) Object.assign(state[c], d[c]); }); } catch(e){}
}
addEventListener("pagehide", () => { if (pTimer) persist(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && pTimer) persist(); });
function shareBackup(){
  const name = "gym-log-backup-" + todayISO() + ".json";
  const txt = JSON.stringify(backupObj(), null, 1);
  try {
    const file = new File([txt], name, {type:"application/json"});
    if (navigator.canShare && navigator.canShare({files:[file]})){
      navigator.share({files:[file], title:"Gym log backup"}).then(() => { LS.set("lastBackup", Date.now()); syncNote("Shared. Save it to Files or send it to yourself."); }).catch(() => {});
      return;
    }
  } catch(e){}
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], {type:"application/json"})); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  LS.set("lastBackup", Date.now()); syncNote("Backup file downloaded.");
}
