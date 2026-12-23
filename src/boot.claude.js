/* ---------- data connection ---------- */
function subscribe(col, target){
  db.collection(col).onSnapshot(snap => {
    let changed = false;
    snap.docs.forEach(doc => {
      if (dirty.has(col + "/" + doc.id)) return;
      const data = doc.data(); if (!data) return;
      const next = JSON.stringify(data);
      if (JSON.stringify(target[doc.id]) !== next){ target[doc.id] = JSON.parse(next); changed = true; }
    });
    if (col === "sessions" && !autoPicked){ autoPick(); changed = true; }
    if (changed) scheduleRender();
  }, err => {
    if (err && err.code === "revoked"){ status = "off"; renderAll(); }
    else setSync("error", "Live sync paused. Reload the page to reconnect.");
  });
}
async function connect(){
  let d = null;
  try { d = (window.claude && typeof window.claude.use === "function") ? await window.claude.use("db") : null; } catch(e){ d = null; }
  if (!d){ status = "off"; scheduleRender(); return; }
  db = d;
  try { const u = await window.claude.use("user"); if (u){ const c = await u.can("data.write"); if (c === false) status = "readonly"; } } catch(e){}
  if (status !== "readonly") status = "ready";
  COLS.forEach(c => subscribe(c, state[c]));
  scheduleRender();
}
renderAll();
connect();
