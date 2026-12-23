/* ---------- start ---------- */
/* one untouched copy of the log as it was before the GVT program */
try { const old = localStorage.getItem(STORE_KEY); if (old && !localStorage.getItem("b2pwa:before-gvt")) localStorage.setItem("b2pwa:before-gvt", old); } catch(e){}
loadLocal();
status = "ready";
autoPick();
renderAll();
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch(e){}
if ("serviceWorker" in navigator) addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
