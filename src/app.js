(function(){
"use strict";
/*@PROGRAM*/

/* ---------- helpers ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = v => { if (v == null || v === "") return null; const n = parseFloat(String(v).replace(",", ".").replace("−", "-")); return isFinite(n) ? n : null; };
const f1 = x => (Math.round(x * 100) / 100).toFixed(2).replace(/\.?0+$/, "");
const d1 = x => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "");
const mmss = s => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const isoOf = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const dateOf = iso => { const p = iso.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); };
const todayISO = () => isoOf(new Date());
const isoAdd = (iso, n) => { const d = dateOf(iso); d.setDate(d.getDate() + n); return isoOf(d); };
const daysBetween = (a, b) => Math.round((dateOf(b) - dateOf(a)) / 86400000);
const isISO = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const fmtDate = iso => isISO(iso) ? dateOf(iso).toLocaleDateString("en-GB", {day:"numeric", month:"short"}) : "";
const fmtDay = iso => isISO(iso) ? dateOf(iso).toLocaleDateString("en-GB", {weekday:"short", day:"numeric", month:"short"}) : "";
const LS = {
  get(k, d){ try { const v = localStorage.getItem("b2:" + k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem("b2:" + k, JSON.stringify(v)); } catch(e){} }
};
const plateVar = p => "--pc:var(--p-" + p + ")";

const ui = {tab: LS.get("tab", "train"), block: 1, sel: 1, ck: LS.get("ck", 0), open: new Set(LS.get("open", [])), manual: false, wdate: null, edit: null};
if (!["train","checkin","guide"].includes(ui.tab)) ui.tab = "train";
if (!(ui.ck >= 0 && ui.ck <= 6)) ui.ck = 0;
const state = {sessions:{}, checkins:{}, weights:{}, meta:{}, carry:{}};
let db = null, status = "connecting", pendingRender = false, autoPicked = false;
const view = $("#view");
const disabledAttr = () => (status === "ready" ? "" : " disabled");

/* ---------- sessions: g1..g54 (s1..s14 are the previous block and stay read-only) ---------- */
const blockOf = n => Math.ceil(n / 9);
const roundOf = n => Math.floor(((n - 1) % 9) / 3) + 1;
const dayOf = n => DAYS[(n - 1) % 3];
const sid = n => "g" + n;
const sess = n => state.sessions[sid(n)] || null;
const exList = n => RX[dayOf(n)][blockOf(n) - 1].concat(NECK);
const isLeg = n => dayOf(n) === "L";
const carry = () => state.carry.block1 || null;
const valid = x => !!x && num(x.reps) > 0;
const logOf = (n, id) => { const s = sess(n); return (s && s.ex && s.ex[id]) || []; };
function ensureSess(n){
  const id = sid(n), s = state.sessions[id] || (state.sessions[id] = {n:n, p:"gvt", type:dayOf(n), done:false, date:null, note:"", ex:{}, load:{}, rules:{}});
  ["ex","load","rules"].forEach(k => { if (!s[k]) s[k] = {}; });
  return s;
}
const saveSess = n => queueSave("sessions/" + sid(n), () => state.sessions[sid(n)]);
const planned = n => exList(n).reduce((a, e) => a + e.sets, 0);
const logged = n => exList(n).reduce((a, e) => a + logOf(n, e.id).slice(0, e.sets).filter(valid).length, 0);
function completion(ex, n){
  const L = logOf(n, ex.id); if (!L.some(valid)) return null;
  let r = 0; for (let i = 0; i < ex.sets; i++) r += Math.min(ex.hi, (L[i] && num(L[i].reps)) || 0);
  return r / (ex.sets * ex.hi);
}
function nextSession(){ for (let n = 1; n <= TOTAL; n++){ const s = sess(n); if (!s || !s.done) return n; } return null; }
const doneCount = () => { let c = 0; for (let n = 1; n <= TOTAL; n++){ const s = sess(n); if (s && s.done) c++; } return c; };
function startISO(){
  const st = state.meta.gvt && state.meta.gvt.start; if (isISO(st)) return st;
  for (let n = 1; n <= TOTAL; n++){ const s = sess(n); if (s && isISO(s.date)) return s.date; }
  return null;
}
/* Rolling dates: each session is planned from the last one actually done, so a missed day moves the plan instead of breaking it. */
function planDates(){
  const out = [null], t = todayISO(); let prev = null, gap = 0, live = false;
  for (let n = 1; n <= TOTAL; n++){
    const s = sess(n); let d;
    if (s && s.done && isISO(s.date)) d = s.date;
    else {
      d = prev ? isoAdd(prev, gap) : (startISO() || t);
      if (!live){ if (d < t) d = t; live = true; }
    }
    out.push(d); prev = d; gap = DAY[dayOf(n)].gap;
  }
  return out;
}
function mins(n){
  let s = 0;
  exList(n).forEach(e => { s += e.sets * (setSecs(e) + e.rest); });
  return Math.round((s / 60 + (isLeg(n) ? 8 : 4)) / 5) * 5;
}
const digits = t => String(t || "").split("").map(c => c === "X" ? 1 : +c);
const repSecs = ex => digits(ex.tempo).reduce((a, b) => a + b, 0);
const setSecs = ex => ex.hold ? ex.hi : ex.hi * repSecs(ex) * (ex.side ? 2 : 1);

/* ---------- loads ---------- */
const pctAt = r => PCT[Math.max(1, Math.min(PCT.length - 1, Math.round(r)))];
const maxFrom = (kg, reps) => { kg = num(kg); reps = num(reps); return kg > 0 && reps >= 1 ? kg / pctAt(reps) : null; };
const slotPct = (ex, n) => ex.main ? BLOCKS[blockOf(n) - 1].pct : ex.hi >= 10 ? 0.62 : 0.72;
const roundTo = (x, st) => Math.floor(x / st + 0.25) * st;
const best = (L, extra) => { let b = null; (L || []).forEach(x => { if (!valid(x)) return; const v = maxFrom(x.kg, num(x.reps) + (extra || 0)); if (v && (!b || v > b)) b = v; }); return b; };
/* Estimated 1-rep max for an exercise from this program's logs, else from the older log. */
function estMax(id, before){
  const leg = RX.L.some(d => d.some(e => e.id === id));
  for (let m = before - 1; m >= 1; m--){
    const ex = exList(m).find(e => e.id === id); if (!ex) continue;
    const L = logOf(m, id).filter(valid); if (!L.length) continue;
    if (leg){ const v = best(L, 2); if (v) return {v:v, src:"session " + m}; continue; }
    const kg = Math.min.apply(null, L.map(x => num(x.kg)).filter(k => k > 0));
    if (isFinite(kg)) return {v:kg / slotPct(ex, m), src:"session " + m};
  }
  for (let m = 14; m >= 1; m--){ const s = state.sessions["s" + m]; const v = s && s.ex && best(s.ex[id]); if (v) return {v:v, src:"your Block 2 log"}; }
  const c = carry(); if (c){ const v = (c.ex && best(c.ex[id])) || null, e = c.e1 && num(c.e1[id]); if (v || e) return {v:Math.max(v || 0, e || 0), src:"your Block 1 log"}; }
  return null;
}
function estFor(ex, n){
  if (ex.signed || ex.hold) return null;
  const tries = [[ex.id, 1]].concat(ex.ref || []);
  for (const t of tries){ const r = estMax(t[0], n); if (r) return {v:r.v * t[1], src:r.src, direct:t[0] === ex.id}; }
  return null;
}
function prevIn(ex, n){ for (let m = n - 3; m > (blockOf(n) - 1) * 9; m -= 3) if (logOf(m, ex.id).some(valid)) return m; return null; }
function anyNeckPrev(ex, n){
  for (let m = n - 1; m >= 1; m--) if (logOf(m, ex.id).some(valid)) return {L:logOf(m, ex.id).filter(valid), label:"#" + m};
  for (let m = 14; m >= 1; m--){ const s = state.sessions["s" + m], L = s && s.ex && s.ex[ex.id]; if (L && L.some(valid)) return {L:L.filter(valid), label:"Block 2, #" + m}; }
  return null;
}
/* What to load today. Returns {kg, cls, html}. */
function suggest(ex, n){
  if (ex.neck){
    const p = anyNeckPrev(ex, n); if (!p) return {kg:null, cls:"", html:"Learn the position before adding load."};
    const kg = num(p.L[0].kg), full = p.L.every(x => num(x.reps) >= ex.hi);
    return full ? {kg:(kg || 0) + 1.25, cls:"up", html:"<b>Add 1.25 kg.</b> Every set reached the top last time."} : {kg:kg, cls:"", html:"<b>Same level.</b> Build toward " + ex.hi + (ex.hold ? " s" : " reps") + "."};
  }
  const m = prevIn(ex, n);
  if (m){
    const raw = logOf(m, ex.id).slice(0, ex.sets), L = raw.filter(valid), kgs = L.map(x => num(x.kg)).filter(k => k != null);
    const kg = kgs.length ? (ex.main ? Math.min.apply(null, kgs) : kgs[kgs.length - 1]) : null;
    const mixed = new Set(kgs).size > 1, all = L.length >= ex.sets && raw.every(x => valid(x) && num(x.reps) >= ex.hi);
    const from = (sess(m) || {}).date, to = (sess(n) || {}).date || todayISO();
    if (all && isISO(from) && daysBetween(from, to) > 10) return {kg:kg, cls:"hold", html:"<b>Repeat last load.</b> " + daysBetween(from, to) + " days since you did this, so earn it again before going up."};
    if (all && !(ex.main && mixed)){
      const up = kg == null || (ex.signed && kg <= 0) ? (kg || 0) + 2.5 : Math.max(kg + 0.5, Math.round(kg * 1.05 * 2) / 2);
      return {kg:up, cls:"up", html:"<b>Go up" + (kg > 0 ? " 2.5–5%" : "") + ".</b> Every set was complete. Use the nearest load you have" + (kg > 0 && 2.5 / kg > 0.06 && !ex.ph ? "; if your smallest plates jump past 5%, repeat " + f1(kg) + " kg instead" : "") + "."};
    }
    if (ex.main){
      if (L.length < ex.sets) return {kg:kg, cls:"hold", html:"<b>Same load.</b> Only " + L.length + " of " + ex.sets + " sets were logged last time. Finish them all before going up."};
      const miss = raw.findIndex(x => !valid(x) || num(x.reps) < ex.lo);
      if (miss >= 0 && miss < ex.sets / 2 && kg > 0) return {kg:roundTo(kg * 0.93, ex.ph ? 0.5 : 2.5), cls:"hold", html:"<b>Drop 5–10%.</b> Reps fell short as early as set " + (miss + 1) + ", so the load was too heavy for " + ex.sets + " sets."};
      return {kg:kg, cls:"hold", html:mixed ? "<b>One load for every set.</b> Last time it changed mid-way; hold " + f1(kg) + " kg throughout." : "<b>Same load.</b> Go up only when all " + ex.sets + " sets reach " + ex.hi + " reps."};
    }
    return {kg:kg, cls:"hold", html:"<b>Same load, chase reps.</b> Go up when every set reaches " + ex.hi + "."};
  }
  const e = estFor(ex, n);
  if (e){
    const p = isLeg(n) ? pctAt(ex.hi + 3) : slotPct(ex, n);
    const kg = Math.max(ex.ph ? 1 : 2.5, roundTo(e.v * p, ex.step));
    return {kg:kg, cls:"", html:"<b>Starting load</b>, " + Math.round(p * 100) + "% of an estimated " + d1(e.v) + " kg max, from " + esc(e.src) + (e.direct ? "" : " (a related lift, so adjust after set 1)") + "."};
  }
  if (ex.signed) return {kg:null, cls:"", html:ex.id === "dips" ? "<b>Blank is bodyweight.</b> Machine assistance goes in as a minus number." : "<b>Start with bodyweight.</b> Leave the load blank."};
  return {kg:null, cls:"", html:ex.hi >= 10 ? "<b>No history yet.</b> Pick a load you could lift about " + (ex.main ? 20 : 15) + " times, or use the load finder." : "<b>No history yet.</b> Pick a load you could lift about " + (ex.main ? 12 : 10) + " times, or use the load finder."};
}
const loadOf = (ex, n) => { const s = sess(n); if (s && s.load && ex.id in s.load) return {kg:s.load[ex.id], sug:false}; const g = suggest(ex, n); return {kg:g.kg, sug:g.kg != null}; };

/* ---------- the book's rules, scored per session ---------- */
function restStats(n){
  const T = [];
  RX[dayOf(n)][blockOf(n) - 1].forEach(ex => logOf(n, ex.id).slice(0, ex.sets).forEach(x => { if (valid(x) && x.t) T.push({t:x.t, ex:ex}); }));
  T.sort((a, b) => a.t - b.t);
  const over = [];
  for (let i = 1; i < T.length; i++){
    const a = T[i - 1], b = T[i]; if (a.ex.tag[0] !== b.ex.tag[0]) continue;
    over.push((b.t - a.t) / 1000 - a.ex.rest - setSecs(b.ex));
  }
  if (over.length < 5) return null;
  const s = over.slice().sort((a, b) => a - b), med = s[Math.floor(s.length / 2)];
  return {med:Math.round(med), hit:over.filter(o => o >= -25 && o <= 30).length / over.length, n:over.length};
}
function score(n){
  const s = sess(n) || {}, R = s.rules || {}, D = RX[dayOf(n)][blockOf(n) - 1], out = [];
  const mains = D.filter(e => e.main), started = D.some(e => logOf(n, e.id).some(valid));
  const add = (id, auto, ok, label, detail) => out.push({id:id, auto:auto, ok:ok, label:label, detail:detail});
  if (!isLeg(n)){
    const used = mains.filter(e => logOf(n, e.id).filter(valid).length > 1);
    const bad = used.filter(e => new Set(logOf(n, e.id).slice(0, e.sets).filter(valid).map(x => num(x.kg))).size > 1);
    add("load", true, used.length ? !bad.length : null, "Same weight on every set", bad.length ? "Changed on: " + bad.map(e => e.name).join(", ") : "Checked from your log, main lifts.");
  }
  const watch = isLeg(n) ? D : mains;
  const full = watch.every(e => logOf(n, e.id).filter(valid).length >= e.sets);
  let got = 0, want = 0; watch.forEach(e => { want += e.sets * e.hi; got += (completion(e, n) || 0) * e.sets * e.hi; });
  const need = watch.every(e => logOf(n, e.id).slice(0, e.sets).every(x => valid(x) && num(x.reps) >= e.lo));
  add("reps", true, started ? (full ? need : (s.done ? false : null)) : null, isLeg(n) ? "Every set inside its rep range" : "Every set and rep completed", started ? Math.round(got) + " of " + want + " target reps." : "Checked from your log.");
  const rs = restStats(n);
  add("rest", true, rs ? rs.hit >= 0.7 : null, "Rest kept constant", rs ? (Math.abs(rs.med) <= 5 ? "Typical rest on target." : "Typical rest about " + Math.abs(rs.med) + " s " + (rs.med > 0 ? "longer" : "shorter") + " than prescribed.") + " Estimated from your set taps and the tempo." : "Tap each set as you finish it and the app works this out.");
  let gap = null; for (let m = n - 3; m >= 1 && gap == null; m -= 3){ const p = sess(m); if (p && p.done && isISO(p.date)) gap = daysBetween(p.date, isISO(s.date) ? s.date : todayISO()); }
  add("gap", true, gap == null ? null : gap >= 4, "Four to five days since this body part", gap == null ? "Starts counting from round 2." : gap + " day" + (gap === 1 ? "" : "s") + " since the last " + DAY[dayOf(n)].tab.toLowerCase() + " day.");
  const tap = (id, label, detail) => add(id, false, R[id] == null ? null : !!R[id], label, detail);
  tap("tempo", "Tempo followed", isLeg(n) ? "Slow lowering on every rep." : "4 s down on the main lifts. Tap a card's tempo button for a pacer.");
  tap("strict", "Counted only strict reps", "No bounce, swing or half reps in the log.");
  tap("clean", "No forced reps, negatives or drop sets", "The volume does the work.");
  if (!isLeg(n)) tap("effort", "Only the last sets were hard", "Early sets easy, last three tough, only the final one near your limit.");
  else tap("effort", "Stopped with reps in reserve", "3 left in round 1, 2 in round 2, 1–2 in round 3.");
  return out;
}
const scoreSum = n => { const r = score(n).filter(x => x.ok != null); return {y:r.filter(x => x.ok).length, n:r.length}; };

/* ---------- train ---------- */
function setStatusLine(){
  const nx = nextSession(); let t;
  if (nx == null) t = "All 54 sessions done";
  else { const P = planDates(); t = "Session " + nx + " of 54 · finish about " + fmtDate(P[TOTAL]); }
  $("#calLine").textContent = t; $("#blk").textContent = nx == null ? "Done" : "Phase " + BLOCKS[blockOf(nx) - 1].phase;
  const b = $("#banner");
  if (status === "off"){ b.hidden = false; b.textContent = "Logging is off here. Open this page in Claude while signed in to save sets and check-ins; the plan itself works anywhere."; }
  else if (status === "readonly"){ b.hidden = false; b.textContent = "You can view this log but not change it."; }
  else b.hidden = true;
}
function renderAll(){
  pendingRender = false;
  document.querySelectorAll(".tabs button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === ui.tab)));
  setStatusLine();
  view.innerHTML = ui.tab === "train" ? renderTrain() : ui.tab === "checkin" ? renderCheckin() : renderGuide();
  view.querySelectorAll("details[data-key]").forEach(d => { if (ui.open.has(d.dataset.key)) d.open = true; });
}
function isEditing(){ const a = document.activeElement; return !!(a && view.contains(a) && (a.tagName === "INPUT" || a.tagName === "TEXTAREA")); }
function scheduleRender(){ if (isEditing()){ pendingRender = true; return; } renderAll(); }

function gate(){
  const rows = []; [16, 18].forEach(n => RX[dayOf(n)][1].forEach(e => { const c = completion(e, n); if (c != null) rows.push({e:e, c:c}); }));
  if (!rows.length) return "";
  const weak = rows.filter(r => r.c < 0.9);
  return '<div class="verdict" style="--tone:var(--' + (weak.length ? "warn" : "good") + ')"><span class="dot"></span><span>' + (weak.length
    ? "<b>Go into ten sets carefully.</b> In your last Phase I round these stayed under 90% of target reps: " + weak.map(r => esc(r.e.name) + " (" + Math.round(r.c * 100) + "%)").join(", ") + ". Start round 1 about 10% lighter than suggested."
    : "<b>Ready for ten sets.</b> You finished Phase I with at least 90% of target reps on every lift logged in the last round.") + '</span></div>';
}
function renderNext(P){
  const nx = nextSession();
  let h = '<section class="next" aria-label="Up next">';
  if (nx == null) return h + '<div class="next-main"><div class="eyebrow">German Volume Training</div><b class="next-title">All 54 sessions done</b><span class="help">Log the last check-in. The book is clear that GVT is not a year-round plan, so ask for a different block next.</span></div></section>';
  const D = DAY[dayOf(nx)], d = P[nx], t = todayISO();
  h += '<div class="next-main"><div class="eyebrow">' + (d === t ? "Today" : "Up next") + '</div><b class="next-title">#' + nx + ' · ' + esc(D.title) + '</b><span class="help">' + (d === t ? "Ready when you are" : "Planned " + esc(fmtDay(d))) + ' · about ' + mins(nx) + ' min</span></div>';
  if (ui.sel !== nx) h += '<div class="next-side"><button type="button" class="btn" data-goto="' + nx + '">Open #' + nx + '</button></div>';
  h += '</section>';
  if (d > t && nx > 1) h += '<div class="verdict" style="--tone:var(--accent)"><span class="dot"></span><span><b>Rest day.</b> Muscle from this program is built between sessions. Easy walking is fine; skip extra cardio.</span></div>';
  const c0 = state.checkins.g0;
  if (status === "ready" && nx <= 3 && (!c0 || num(c0.waist) == null || num(c0.chest) == null)) h += '<button type="button" class="nudge" data-gotab="checkin"><b>Before session 1:</b> log your start measurements in Check-in. Without them nothing can show what twelve weeks of this did. Open Check-in →</button>';
  return h;
}
function renderTrain(){
  const P = planDates(), B = BLOCKS[ui.block - 1], nx = nextSession();
  let h = renderNext(P) + '<div class="plates" role="group" aria-label="Block">';
  [0,2,4,1,3,5].forEach(i => { const x = BLOCKS[i];
    let done = 0; for (let n = x.b * 9 - 8; n <= x.b * 9; n++){ const s = sess(n); if (s && s.done) done++; }
    h += '<button type="button" class="plate-btn" data-block="' + x.b + '" aria-pressed="' + (x.b === ui.block) + '" style="' + plateVar(x.plate) + '"><span class="disc' + (x.plate === "yellow" ? " y" : "") + '">' + x.phase + '</span><span class="plate-txt"><b>' + x.kind + '</b><span class="num">' + esc(x.dose) + '</span><span class="num">' + done + '/9</span></span></button>';
  });
  h += '</div><div class="brief" style="' + plateVar(B.plate) + '"><span class="eff">' + esc(B.dose) + '</span><p><strong>Phase ' + B.phase + ', ' + B.kind.toLowerCase() + ' block.</strong> ' + esc(B.brief) + '</p></div>';
  if (B.b === 3) h += gate();
  h += '<div class="grid9" role="group" aria-label="Session">';
  for (let r = 1; r <= 3; r++){
    h += '<span class="rl">Round ' + r + '</span>';
    for (let d = 0; d < 3; d++){
      const n = (B.b - 1) * 9 + (r - 1) * 3 + d + 1, s = sess(n);
      h += '<button type="button" class="day-btn' + (n === nx ? ' is-next' : '') + '" data-sel="' + n + '" aria-pressed="' + (ui.sel === n) + '"><b>' + DAY[DAYS[d]].tab + (s && s.done ? ' <span class="tick" aria-label="done">✓</span>' : '') + '</b><span>' + esc(fmtDate(P[n])) + '</span></button>';
    }
  }
  return h + '</div>' + renderSession(ui.sel, P);
}
function renderSession(n, P){
  const D = DAY[dayOf(n)], s = sess(n), B = BLOCKS[blockOf(n) - 1], list = RX[dayOf(n)][blockOf(n) - 1], r = roundOf(n);
  let h = '<section class="sess-head"><div><div class="eyebrow">Session ' + n + ' of 54 · Phase ' + B.phase + ' ' + B.kind.toLowerCase() + ' · round ' + r + ' of 3 · ' + (s && s.done ? 'Done ' + esc(fmtDay(s.date)) : esc(fmtDay(P[n]))) + '</div><h2>' + esc(D.title) + '</h2><p class="focus">' + esc(D.focus) + '</p></div><div class="sess-actions"><span class="prog" id="prog">' + logged(n) + '/' + planned(n) + ' sets</span></div></section>';
  h += '<details class="warm" data-key="warm"><summary>Warm-up</summary><ol>' + (isLeg(n)
    ? '<li>5 min easy bike or rower.</li><li>10 bodyweight squats, 10 leg swings each way, 10 hip hinges.</li><li>Ramp the first lift: empty bar × 10, half the load × 5, about 75% × 3.</li>'
    : '<li>Up to 5 min of easy cardio to get warm, no more. Your working loads are light enough to warm you up.</li><li>15 band pull-aparts, 10 arm circles each way.</li><li>One light set of 8 on each of the first two lifts.</li>') + '</ol></details>';
  const letters = [...new Set(list.map(e => e.tag[0]))];
  letters.forEach(l => {
    const g = list.filter(e => e.tag[0] === l);
    if (g.length > 1) h += '<div class="ss"><div class="ss-label"><b>Pair ' + l + '</b> · one set of ' + g[0].tag + ', rest ' + mmss(g[0].rest) + ', one set of ' + g[1].tag + ', rest ' + mmss(g[1].rest) + ', repeat.</div>' + g.map(e => exCard(e, n)).join("") + '</div>';
    else h += exCard(g[0], n);
  });
  h += '<div class="ss neck"><div class="ss-label"><b>Neck & posture</b> · at the end, where the book puts corrective work. N1, N2, N3 back to back, rest 30 s, repeat.</div>' + NECK.map(e => exCard(e, n)).join("") + '</div>';
  h += rulesPanel(n);
  h += '<div class="notes"><label class="eyebrow" for="sess-note">Session notes · energy, pain, swaps used</label><textarea id="sess-note" data-note placeholder="e.g. No thick bar, used fat grips. Left elbow fine."' + disabledAttr() + '>' + esc(s && s.note) + '</textarea></div>';
  return h + '<button type="button" class="btn finish' + (s && s.done ? ' on' : '') + '" data-done' + disabledAttr() + '>' + (s && s.done ? 'Done ✓ (tap to reopen)' : 'Finish session') + '</button>';
}
function rulesPanel(n){
  const q = scoreSum(n);
  return '<div class="panel" id="rules"><h2>' + (isLeg(n) ? 'Session rules' : 'The book\'s rules') + (q.n ? ' · ' + q.y + '/' + q.n : '') + '</h2><p class="help">Squares with a dark edge are yours to tap. The others are read from your log.</p><ul class="rules">' + score(n).map(r => {
    const c = r.ok == null ? "" : r.ok ? " y" : " n", m = r.ok == null ? "" : r.ok ? "✓" : "✕";
    return '<li>' + (r.auto ? '<span class="mk' + c + '" role="img" aria-label="' + (r.ok == null ? "not known yet" : r.ok ? "kept" : "missed") + '">' + m + '</span>' : '<button type="button" class="mk' + c + '" data-rule="' + r.id + '" aria-label="' + esc(r.label) + ': ' + (r.ok == null ? "not answered" : r.ok ? "kept" : "missed") + '"' + disabledAttr() + '>' + m + '</button>') + '<span class="t">' + esc(r.label) + '<small>' + esc(r.detail) + '</small></span></li>';
  }).join("") + '</ul></div>';
}
function fmtLog(L, ex){
  const kgs = [...new Set(L.map(x => num(x.kg)))], reps = L.map(x => num(x.reps)).join(" ");
  const k = v => v == null || v === 0 ? "BW" : f1(v) + " kg";
  return kgs.length === 1 ? k(kgs[0]) + " × " + reps + (ex.hold ? " s" : "") : L.map(x => k(num(x.kg)) + "×" + num(x.reps)).join(" · ");
}
function lastLine(ex, n){
  const m = prevIn(ex, n); if (m) return "Round " + roundOf(m) + ": " + fmtLog(logOf(m, ex.id).filter(valid), ex);
  if (ex.neck){ const p = anyNeckPrev(ex, n); return p ? p.label + ": " + fmtLog(p.L, ex) : ""; }
  for (let q = n - 1; q >= 1; q--) if (logOf(q, ex.id).some(valid)) return "#" + q + ": " + fmtLog(logOf(q, ex.id).filter(valid), ex);
  for (let q = 14; q >= 1; q--){ const s = state.sessions["s" + q], L = s && s.ex && s.ex[ex.id]; if (L && L.some(valid)) return "Block 2, #" + q + ": " + fmtLog(L.filter(valid), ex); }
  const c = carry(), L = c && c.ex && c.ex[ex.id]; return L && L.some(valid) ? "Block 1: " + fmtLog(L.filter(valid), ex) : "";
}
function exCard(ex, n){
  const L = logOf(n, ex.id), sg = suggest(ex, n), ld = loadOf(ex, n), unit = ex.hold ? " s" : "", leg = isLeg(n) && !ex.neck;
  const nm = ex.pd ? ex.name + ", on the pulldown" : ex.name, base = "in-" + n + "-" + ex.id;
  let h = '<article class="ex" data-exid="' + ex.id + '"><div class="ex-head"><span class="tag">' + ex.tag + '</span><h3>' + esc(nm) + '</h3>' + (ex.main ? '<span class="badge">' + ex.sets + ' sets</span>' : '') + '</div>';
  h += '<div class="rx"><span class="rx-main">' + ex.sets + ' × ' + (ex.lo === ex.hi ? ex.hi : ex.lo + '–' + ex.hi) + unit + (ex.side ? ' / side' : '') + '</span>' +
    (leg ? '<span class="chip">' + ["3 in reserve","2 in reserve","1–2 in reserve"][roundOf(n) - 1] + '</span>' : '') +
    (ex.tempo ? '<button type="button" class="tempo" data-pace="' + ex.id + '" aria-label="Start tempo pacer ' + ex.tempo + '">Tempo ' + ex.tempo + ' ▸</button>' : '') +
    '<button type="button" class="rest" data-rest="' + ex.rest + '">Rest ' + mmss(ex.rest) + '</button></div><p class="cue">' + esc(ex.cue) + '</p>';
  const last = lastLine(ex, n); if (last) h += '<div class="ref"><span class="last">' + esc(last) + '</span></div>';
  h += '<div class="loadrow"><label class="lbl" for="' + base + '">' + (ex.ph ? 'Per hand' : 'Load') + '</label><span class="fld"><input id="' + base + '" class="' + (ld.sug ? 'sug' : '') + '" data-load="' + ex.id + '" inputmode="' + (ex.signed ? 'text' : 'decimal') + '" autocomplete="off" placeholder="' + (ex.signed ? 'BW' : '0') + '" value="' + esc(ld.kg == null ? "" : f1(ld.kg)) + '"' + disabledAttr() + '><span class="u">kg</span></span><span class="why ' + sg.cls + '">' + sg.html + '</span></div>';
  h += '<div class="chips" role="group" aria-label="' + esc(ex.name) + ' sets">';
  for (let i = 0; i < ex.sets; i++){
    const x = L[i], ok = valid(x), miss = ok && num(x.reps) < ex.lo, sel = ui.edit && ui.edit.n === n && ui.edit.id === ex.id && ui.edit.i === i;
    h += '<button type="button" class="sb' + (ok ? miss ? ' miss' : ' ok' : '') + (sel ? ' sel' : '') + '" data-tap="' + ex.id + '" data-i="' + i + '" aria-label="' + esc(ex.name) + ' set ' + (i + 1) + (ok ? ', ' + num(x.reps) + (ex.hold ? ' seconds' : ' reps') + ', edit' : ', log ' + ex.hi) + '"' + disabledAttr() + '><b>' + (ok ? num(x.reps) : ex.hi) + '</b><span>Set ' + (i + 1) + '</span></button>';
  }
  h += '</div>';
  if (ui.edit && ui.edit.n === n && ui.edit.id === ex.id && valid(L[ui.edit.i])){
    const x = L[ui.edit.i];
    h += '<div class="edit"><span>Set ' + (ui.edit.i + 1) + '</span><button type="button" class="step" data-step="-1" aria-label="One less">−</button><span class="val">' + num(x.reps) + unit + '</span><button type="button" class="step" data-step="1" aria-label="One more">+</button><span class="fld"><input id="' + base + '-setkg" data-setkg inputmode="' + (ex.signed ? 'text' : 'decimal') + '" autocomplete="off" aria-label="Load for this set" value="' + esc(x.kg == null ? "" : f1(num(x.kg))) + '"><span class="u">kg</span></span><button type="button" class="lnk" data-clear>Clear set</button></div>';
  }
  if (!ex.neck && !ex.signed) h += '<details class="swap" data-key="find-' + ex.id + '"><summary>Load finder</summary><p class="help">Enter a recent hard set of this lift. The book\'s table turns it into a max and then into today\'s load.</p><div class="loadrow"><span class="fld"><input id="' + base + '-fk" data-find="kg" inputmode="decimal" autocomplete="off" aria-label="Weight of a recent hard set"><span class="u">kg</span></span><span class="fld"><input id="' + base + '-fr" data-find="reps" inputmode="numeric" autocomplete="off" aria-label="Reps of a recent hard set"><span class="u">reps</span></span><button type="button" class="btn" data-usefind="' + ex.id + '" disabled>Use –</button></div></details>';
  h += '<details class="swap" data-key="swap-' + ex.id + '"><summary>Swap options</summary><p>' + esc(ex.swap) + '</p></details>';
  return h + '</article>';
}

/* ---------- check-in ---------- */
const CI = [
  {f:"waist", label:"Waist at navel", unit:"cm", tr:1}, {f:"chest", label:"Chest", unit:"cm", tr:1}, {f:"arm", label:"Upper arm, flexed", unit:"cm", tr:1},
  {f:"shoulder", label:"Around shoulders", unit:"cm", tr:1}, {f:"thigh", label:"Mid-thigh", unit:"cm", tr:1}, {f:"headgap", label:"Head-to-wall gap", unit:"cm", tr:1},
  {f:"protein", label:"Days protein hit, last 7", unit:"/7"}, {f:"cardio", label:"Cardio sessions, last 7 days", unit:""}, {f:"sleep", label:"Average sleep", unit:"h"}
];
function avgRange(a, b){
  let sum = 0, c = 0;
  Object.keys(state.weights).forEach(d => { if (d >= a && d <= b){ const v = num(state.weights[d] && state.weights[d].kg); if (v != null){ sum += v; c++; } } });
  return c ? {avg:sum / c, n:c} : {avg:null, n:0};
}
const ckLabel = k => k === 0 ? "Start" : "Block " + k;
function ckEnd(k, P){ return k === 0 ? (startISO() || P[1]) : P[k * 9]; }
function ckAvg(k, P){ const e = ckEnd(k, P); return avgRange(isoAdd(e, -6), e); }
function verdicts(P){
  const out = [], b = ckAvg(0, P).avg, c0 = state.checkins.g0 || {}; let k = 0;
  for (let i = 6; i >= 1; i--) if (ckEnd(i, P) <= todayISO() && ckAvg(i, P).avg != null){ k = i; break; }
  if (b == null) out.push({tone:"var(--muted)", text:"Weigh in on a few mornings before you start. That average is the baseline for the whole program."});
  else if (!k) out.push({tone:"var(--muted)", text:"Baseline " + d1(b) + " kg. The first read comes at the end of block 1."});
  else {
    const wk = Math.max(1, daysBetween(ckEnd(0, P), ckEnd(k, P)) / 7), rate = (ckAvg(k, P).avg - b) / wk, ck = state.checkins["g" + k] || {};
    const dw = num(ck.waist) != null && num(c0.waist) != null ? num(ck.waist) - num(c0.waist) : null, w = (rate >= 0 ? "+" : "") + f1(rate) + " kg a week" + (dw == null ? "" : ", waist " + (dw > 0 ? "+" : "") + d1(dw) + " cm");
    if (dw != null && dw >= 2) out.push({tone:"var(--bad)", text:w + ". The waist is growing too fast: take off about 150 kcal a day."});
    else if (rate > 0.4) out.push({tone:"var(--warn)", text:w + ". Faster than muscle can be built; some of it is fat. Take off about 150 kcal a day."});
    else if (rate >= 0) out.push({tone:"var(--good)", text:w + ". Right where a muscle-building block should be."});
    else out.push({tone:"var(--warn)", text:w + ". You are losing weight, and this much volume needs food. Add about 200 kcal a day."});
  }
  const agg = ruleStats(), worst = agg.filter(r => r.n >= 2).sort((a, b) => a.y / a.n - b.y / b.n)[0];
  if (worst && worst.y / worst.n < 0.8) out.push({tone:"var(--warn)", text:"Weakest rule so far: " + worst.label.toLowerCase() + ", kept in " + worst.y + " of " + worst.n + " sessions."});
  const c = [6,5,4,3,2,1,0].map(i => state.checkins["g" + i]).find(x => x && num(x.cardio) != null);
  if (c && num(c.cardio) > 1) out.push({tone:"var(--warn)", text:num(c.cardio) + " cardio sessions in a week. The book wants cardio at a minimum during GVT; keep it to one easy swim."});
  return out;
}
const RULE_LABELS = {load:"Same weight on every set", reps:"Every set and rep completed", rest:"Rest kept constant", gap:"Four to five days per body part", tempo:"Tempo followed", strict:"Strict reps only", clean:"No forced reps, negatives, drop sets", effort:"Effort saved for the last sets"};
function ruleStats(){
  const T = {}; Object.keys(RULE_LABELS).forEach(k => T[k] = {id:k, label:RULE_LABELS[k], y:0, n:0});
  for (let n = 1; n <= TOTAL; n++){ const s = sess(n); if (s && s.done) score(n).forEach(r => { if (r.ok != null){ T[r.id].n++; if (r.ok) T[r.id].y++; } }); }
  return Object.values(T);
}
function sparkline(){
  const end = todayISO(), lim = isoAdd(end, -97);
  const pts = Object.keys(state.weights).filter(d => d >= lim && d <= end && num(state.weights[d] && state.weights[d].kg) != null).sort();
  if (pts.length < 2) return '<p class="help">A trend line appears after two weigh-ins.</p>';
  const span = Math.max(7, daysBetween(pts[0], end)), start = isoAdd(end, -span), W = 320, H = 100, pl = 34, pr = 10, pt = 10, pb = 20;
  const vals = pts.map(d => num(state.weights[d].kg)); let lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  if (hi - lo < 1){ const m = (hi + lo) / 2; lo = m - 0.5; hi = m + 0.5; }
  const lab = [hi, lo], pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
  const xs = d => pl + (daysBetween(start, d) / span) * (W - pl - pr), ys = v => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  let svg = '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Morning weight with 7-day average">';
  lab.forEach(v => { const y = ys(v).toFixed(1); svg += '<line class="grid" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '"/><text x="' + (pl - 4) + '" y="' + (+y + 3) + '" text-anchor="end">' + d1(v) + '</text>'; });
  svg += '<path class="avg" d="M' + pts.map(d => xs(d).toFixed(1) + ' ' + ys(avgRange(isoAdd(d, -6), d).avg).toFixed(1)).join(' L') + '"/>';
  pts.forEach(d => { svg += '<circle class="wdot" r="3.5" cx="' + xs(d).toFixed(1) + '" cy="' + ys(num(state.weights[d].kg)).toFixed(1) + '"><title>' + esc(fmtDay(d)) + ' · ' + d1(num(state.weights[d].kg)) + ' kg</title></circle>'; });
  return svg + '<text x="' + pl + '" y="' + (H - 4) + '">' + esc(fmtDate(start)) + '</text><text x="' + (W - pr) + '" y="' + (H - 4) + '" text-anchor="end">Today</text></svg><p class="help">Dots are single mornings; the line is the 7-day average. Read the line.</p>';
}
function liftTable(){
  const b = ui.block, B = BLOCKS[b - 1]; let h = "";
  DAYS.forEach((d, di) => {
    h += '<tr class="grp"><td colspan="4">' + esc(DAY[d].title) + '</td></tr>';
    RX[d][b - 1].filter(e => d === "L" ? e.sets >= 3 && e.grp !== "Calves" : e.main).forEach(e => {
      h += '<tr><td>' + esc(e.name) + '</td>' + [0,1,2].map(r => {
        const n = (b - 1) * 9 + r * 3 + di + 1, L = logOf(n, e.id).slice(0, e.sets).filter(valid); if (!L.length) return '<td class="n">–</td>';
        const k = L.map(x => num(x.kg)).filter(x => x != null);
        return '<td class="n">' + (k.length ? f1(Math.max.apply(null, k)) + ' kg' : 'BW') + '<br><span class="small">' + Math.round(completion(e, n) * 100) + '%</span></td>';
      }).join("") + '</tr>';
    });
  });
  return '<div class="panel"><h2>Loads and completion</h2><div class="row" role="group" aria-label="Block">' + BLOCKS.map(x => '<button type="button" class="ciw" data-lb="' + x.b + '" aria-pressed="' + (x.b === b) + '">' + x.phase + ' ' + x.kind + '</button>').join("") + '</div><p class="help">Top load, and the share of target reps you completed, for ' + esc(B.dose) + '. 100% on every set earns the next increase.</p><div class="tbl"><table class="swaps"><thead><tr><th>Lift</th><th class="n">Round 1</th><th class="n">Round 2</th><th class="n">Round 3</th></tr></thead><tbody>' + h + '</tbody></table></div></div>';
}
function oldLog(){
  let h = "", c = 0;
  for (let m = 14; m >= 1; m--){
    const s = state.sessions["s" + m]; if (!s || !s.ex || !Object.keys(s.ex).some(k => (s.ex[k] || []).some(valid))) continue; c++;
    h += '<details class="warm old" data-key="old' + m + '"><summary>#' + m + ' · ' + esc(OLD_TYPES[s.type] || "Session") + ' · ' + esc(fmtDate(s.date)) + '</summary>' + Object.keys(s.ex).filter(k => (s.ex[k] || []).some(valid)).map(k => '<p>' + esc(OLD_NAMES[k] || (E[k] && E[k].name) || k) + '<br><span class="mono small">' + esc(fmtLog(s.ex[k].filter(valid), {hold:k === "neckhold"})) + '</span></p>').join("") + (s.note ? '<p>' + esc(s.note) + '</p>' : '') + '</details>';
  }
  const cy = carry();
  if (cy && cy.e1) h += '<p class="help">Block 1 best estimated maxes: back squat ' + esc(cy.e1.squat) + ' kg, trap-bar deadlift ' + esc(cy.e1.tbdl) + ' kg, overhead press ' + esc(cy.e1.ohp) + ' kg.</p>';
  return h ? '<div class="panel"><h2>Previous log</h2><p class="help">' + c + ' sessions from Block 2, kept as they were. They also set your starting loads here.</p>' + h + '</div>' : "";
}
function renderCheckin(){
  const P = planDates(), st = (state.meta.gvt && state.meta.gvt.start) || "", t = todayISO();
  let h = '<div class="panel"><h2>Program start</h2><div class="row"><input type="date" id="startDate" class="date-in" data-start value="' + esc(st) + '"' + disabledAttr() + ' aria-label="Program start date"></div><p class="help">The day of session 1. Leave it empty and it is set by your first logged set. After that every date is planned from the last session you finished, so a missed day just moves the plan. Finish date now: ' + esc(fmtDay(P[TOTAL])) + '.</p></div>';
  const wd = ui.wdate || t, wc = state.weights[wd], a7 = avgRange(isoAdd(t, -6), t), p7 = avgRange(isoAdd(t, -13), isoAdd(t, -7)), ch = a7.avg != null && p7.avg != null ? a7.avg - p7.avg : null;
  h += '<div class="panel"><h2>Morning weight</h2><div class="form"><label for="wdate">Date<input type="date" id="wdate" class="date-in" data-wdate value="' + esc(wd) + '"' + disabledAttr() + '></label><label for="wkg">Weight<span class="fld"><input id="wkg" data-wt inputmode="decimal" autocomplete="off" placeholder="0.0" value="' + esc(wc && wc.kg != null ? wc.kg : "") + '"' + disabledAttr() + '><span class="u">kg</span></span></label></div><div class="stats"><div class="stat"><b>' + (a7.avg != null ? d1(a7.avg) : "–") + '</b><span>7-day average</span></div><div class="stat"><b>' + (p7.avg != null ? d1(p7.avg) : "–") + '</b><span>Week before</span></div><div class="stat"><b>' + (ch == null ? "–" : (ch > 0 ? "+" : "") + d1(ch)) + '</b><span>Change, kg</span></div></div>' + sparkline() + '</div>';
  const k = ui.ck, c = state.checkins["g" + k] || {}, wa = ckAvg(k, P);
  h += '<div class="panel"><h2>Body check-in</h2><div class="row" role="group" aria-label="Check-in">';
  for (let i = 0; i <= 6; i++) h += '<button type="button" class="ciw" data-ck="' + i + '" aria-pressed="' + (i === k) + '">' + ckLabel(i) + '</button>';
  h += '</div><p class="help">' + (k ? "At the end of block " + k + ", about " : "Before session 1, about ") + esc(fmtDay(ckEnd(k, P))) + '. Same time of day, relaxed, tape snug but not tight. Side and front photo at Start and after blocks 2, 4 and 6.</p><div class="form"><label>Average weight<span class="ro">' + (wa.avg != null ? d1(wa.avg) + ' kg' : '–') + '</span></label>' + CI.map(F => '<label for="ci-' + k + '-' + F.f + '">' + esc(F.label) + '<span class="fld"><input id="ci-' + k + '-' + F.f + '" data-ci="' + F.f + '" inputmode="decimal" autocomplete="off" value="' + esc(c[F.f] == null ? "" : c[F.f]) + '"' + disabledAttr() + '><span class="u">' + F.unit + '</span></span></label>').join("") + '</div>';
  verdicts(P).forEach(v => { h += '<div class="verdict" style="--tone:' + v.tone + '"><span class="dot"></span><span>' + esc(v.text) + '</span></div>'; });
  h += '</div><div class="panel"><h2>Body trend</h2><div class="tbl"><table><thead><tr><th>Measure</th>' + [0,1,2,3,4,5,6].map(i => '<th class="n">' + ckLabel(i) + '</th>').join("") + '<th class="n">Change</th></tr></thead><tbody>';
  const tr = (label, vals) => { const v = vals.filter(x => x != null), d = v.length > 1 ? v[v.length - 1] - v[0] : null; return '<tr><td>' + esc(label) + '</td>' + vals.map(x => '<td class="n">' + (x == null ? "–" : d1(x)) + '</td>').join("") + '<td class="n">' + (d == null ? "–" : (d > 0 ? "+" : "") + d1(d)) + '</td></tr>'; };
  const ks = [0,1,2,3,4,5,6];
  h += tr("Weight, kg", ks.map(i => i && ckEnd(i, P) > t ? null : ckAvg(i, P).avg)) + CI.filter(F => F.tr).map(F => tr(F.label + ", cm", ks.map(i => num((state.checkins["g" + i] || {})[F.f])))).join("") + '</tbody></table></div></div>';
  h += liftTable();
  const rs = ruleStats();
  h += '<div class="panel"><h2>Rules kept</h2>' + (rs.some(r => r.n) ? '<div class="tbl"><table><thead><tr><th>Rule</th><th class="n">Kept</th><th class="n">Rate</th></tr></thead><tbody>' + rs.map(r => '<tr><td>' + esc(r.label) + '</td><td class="n">' + r.y + '/' + r.n + '</td><td class="n">' + (r.n ? Math.round(r.y / r.n * 100) + '%' : '–') + '</td></tr>').join("") + '</tbody></table></div>' : '<p class="help">Fills in once you finish a session.</p>') + '</div>';
  return h + oldLog() + renderSync();
}

/* ---------- guide ---------- */
function volumeTable(){
  let h = '<div class="tbl"><table><thead><tr><th>Sets per round</th>' + BLOCKS.map(x => '<th class="n"><span class="pdot" style="' + plateVar(x.plate) + '"></span>' + x.phase + ' ' + x.kind.slice(0, 3) + '</th>').join("") + '</tr></thead><tbody>';
  GROUP_ORDER.forEach(g => { h += '<tr><td>' + esc(g) + '</td>' + BLOCKS.map(x => { let c = 0; DAYS.forEach(d => RX[d][x.b - 1].concat(NECK).forEach(e => { if (e.grp === g) c += e.sets; })); return '<td class="n">' + c + '</td>'; }).join("") + '</tr>'; });
  return h + '</tbody></table></div>';
}
function renderGuide(){
  const T = (heads, rows, cls) => '<div class="tbl"><table class="' + (cls || "prose") + '"><thead><tr>' + heads.map(x => '<th>' + x + '</th>').join("") + '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join("") + '</tr>').join("") + '</tbody></table></div>';
  const legs = BLOCKS.map(x => ["Phase " + x.phase + " " + x.kind.toLowerCase(), RX.L[x.b - 1].map(e => esc(e.name) + " " + e.sets + "×" + e.lo + "–" + e.hi).join(" · ")]);
  return '<div class="guide">' +
  '<section><h2>How the program runs</h2><div class="rot"><span>Arms & chest</span><i>→</i><span>Legs</span><i>→</i><span>Rest</span><i>→</i><span>Torso</span><i>→</i><span>Rest</span><i>→ repeat</i></div>' +
  '<p>Five days make a round and three rounds make a block. Six blocks alternate volume (more reps) and strength (heavier loads), and the exercises change every block. That is 54 sessions in 90 days.</p>' +
  T(["Block","Main lifts","Paired?"], BLOCKS.map(x => ['<span class="pdot" style="' + plateVar(x.plate) + '"></span>Phase ' + x.phase + ' ' + x.kind.toLowerCase(), x.dose, x.b < 5 ? "Yes, alternate two lifts" : "No, finish one lift first"])) + '</section>' +
  '<section><h2>The rules and how they are tracked</h2>' + T(["Rule","Tracked by"], [
    ["Start with a load you could lift 20 times, about 60% of your max.","Each card suggests it from your log, or use the load finder."],
    ["Keep the same weight for every set.","Checked from your log."],
    ["Add 2.5–5% only after every set and rep is complete.","The next session's load suggestion waits for it."],
    ["Keep rest constant: 60 s straight sets, 90–120 s when paired.","The timer starts when you tap a set. The gaps are checked afterwards."],
    ["Follow the tempo. 4010 is 4 s down, no pause, 1 s up, no pause.","Tempo button plays a paced count. You confirm at the end."],
    ["Count only strict reps, and keep a detailed journal.","You confirm; the log is the journal."],
    ["No forced reps, negatives or drop sets.","You confirm."],
    ["Only the last three sets should be hard, and only the final one maximal.","You confirm."],
    ["One big exercise per body part; small work is 3 sets.","Built into the plan."],
    ["Train each body part every four to five days.","Dates are planned that way, and the gap is checked."],
    ["Change exercises about every two weeks.","New exercises every 15-day block."],
    ["Build up with Phase I before doing ten sets.","A readiness check opens Phase II."],
    ["Corrective work goes at the end.","The neck circuit is always last."],
    ["Keep cardio to a minimum.","Logged at each check-in, flagged above one session a week."],
    ["Eat enough, mostly protein and vegetables. Don't cut calories hard.","Protein days at check-in; the weight trend tells you to eat more or less."],
    ["Don't run GVT all year.","The plan ends after session 54."]
  ]) + '</section>' +
  '<section><h2>Leg day, our own design</h2><p>The book gives legs only squats and leg curls. This day covers every job the legs have: squat, hinge, one leg at a time, leg curl, inner or outer hip, and calves. That is 20 to 22 sets once per round, and none of them are ten-set marathons, because the presses and pulls already take that much recovery.</p>' + T(["Block","Exercises"], legs) +
  '<p>Loads go up when every set reaches the top of its range. Leave 3 reps in reserve in round 1, 2 in round 2, and 1 or 2 in round 3.</p></section>' +
  '<section><h2>Where this differs from the book</h2><ul><li><strong>Legs:</strong> replaced, as above.</li><li><strong>Chin-ups:</strong> set up on the pulldown. The book allows it, and ten sets of ten real chin-ups with no help is out of reach for almost everyone. Use real chin-ups when you can finish every set.</li><li><strong>Behind-the-neck press, Phase II:</strong> moved to the front. The original pushes the head forward, which works against the neck training.</li><li><strong>Neck circuit:</strong> added at the end, about 6 minutes.</li><li><strong>Loads for the six-rep blocks:</strong> the book only gives a figure for sets of ten. I use about 70% of max, the same margin applied to its table.</li></ul></section>' +
  '<section><h2>Where the book contradicts itself</h2>' + T(["In the book","What I used"], [
    ["Increase by 4–5% in one chapter, 2.5–5% in another.","2.5–5%, since small jumps suit light loads."],
    ["Phase II is said to have shorter rest than Phase I, but the tables match.","The tables."],
    ["Called a 12-week program; three rounds of five days per block adds up to 90 days.","90 days."],
    ["No outside help on reps, yet a spotter may assist chin-ups.","No help. Lighter load on the pulldown."],
    ["One row in Phase II has no set count.","3 sets, like the lift it is paired with."]
  ]) + '</section>' +
  '<section><h2>Is ten sets really better?</h2><p>Probably not by itself. Two small controlled trials (<a href="https://doi.org/10.1519/JSC.0000000000001747">2017</a>, <a href="https://doi.org/10.3390/sports6010007">2018</a>, found through PubMed) compared ten sets with five and found no advantage for ten. The book disputes the first because the workout was changed. The practical reading: Phase I already does most of the job, so if recovery slips in Phase II or III, cutting to five or six sets costs you little.</p></section>' +
  '<section><h2>Where your sets go</h2>' + volumeTable() + '<p class="small">Pressing overhead also works the triceps, and pulling works the biceps, so arms get more than their own rows show.</p></section>' +
  '<section><h2>Food</h2><p>Eat at maintenance or up to about 200 kcal above it. Aim for 0 to 0.3 kg a week, about 2 g of protein per kg of body weight, and 7 or more hours of sleep. This is a muscle block, not a fat-loss block: run the deficit after it, with more muscle to keep.</p></section>' +
  '<section><h2>When things go sideways</h2><ul><li><strong>Sharp or joint pain:</strong> stop the exercise and use the swap. Muscle soreness is expected, especially in week 1.</li><li><strong>Run-down or under 6 hours of sleep:</strong> keep the load, cut the main lifts to five or six sets.</li><li><strong>Missed a day:</strong> do the next session in the list. Never double up.</li><li><strong>More than ten days off:</strong> repeat the last load rather than going up.</li><li><strong>Numb or tingling arms, dizziness or lasting neck pain:</strong> stop the neck work and see a physiotherapist.</li></ul></section></div>';
}

/*@STORE*/

/* ---------- events ---------- */
function pick(n){ ui.manual = true; ui.block = blockOf(n); ui.sel = n; ui.edit = null; }
document.querySelector(".tabs").addEventListener("click", e => {
  const b = e.target.closest("[data-tab]"); if (!b) return;
  ui.tab = b.dataset.tab; LS.set("tab", ui.tab); renderAll(); window.scrollTo(0, 0);
});
view.addEventListener("toggle", e => {
  const d = e.target; if (!d.dataset || !d.dataset.key) return;
  if (d.open) ui.open.add(d.dataset.key); else ui.open.delete(d.dataset.key);
  LS.set("open", [...ui.open]);
}, true);
const exOf = (n, id) => exList(n).find(e => e.id === id);
function setLoad(n, id, kg){
  const s = ensureSess(n); s.load[id] = kg;
  (s.ex[id] || []).forEach(x => { if (valid(x) && x.kg == null) x.kg = kg; });
  saveSess(n);
}
function nextLabel(n, ex){
  const g = exList(n).filter(e => e.tag[0] === ex.tag[0]), max = Math.max.apply(null, g.map(e => e.sets));
  for (let i = 0; i < max; i++) for (const e of g) if (i < e.sets && !valid(logOf(n, e.id)[i])) return e.tag + " · set " + (i + 1);
  return "Next exercise";
}
function tapSet(n, ex, i){
  const cur = logOf(n, ex.id)[i];
  if (valid(cur)){ ui.edit = ui.edit && ui.edit.id === ex.id && ui.edit.i === i && ui.edit.n === n ? null : {n:n, id:ex.id, i:i}; renderAll(); return; }
  const ld = loadOf(ex, n).kg, s = ensureSess(n), arr = s.ex[ex.id] || (s.ex[ex.id] = []);
  while (arr.length <= i) arr.push({kg:null, reps:null});
  arr[i] = {kg:ld == null ? null : ld, reps:ex.hi, t:Date.now()};
  if (ld != null) s.load[ex.id] = ld;
  if (!s.date) s.date = todayISO();
  ui.edit = {n:n, id:ex.id, i:i}; saveSess(n); renderAll(); startTimer(ex.rest, nextLabel(n, ex));
}
view.addEventListener("click", e => {
  const t = e.target.closest("button"); if (!t) return;
  const D = t.dataset, n = ui.sel;
  if (D.block){ const b = +D.block; let p = (b - 1) * 9 + 1; for (let m = p; m < p + 9; m++){ const s = sess(m); if (!s || !s.done){ p = m; break; } } pick(p); renderAll(); return; }
  if (D.sel){ pick(+D.sel); renderAll(); return; }
  if (D.goto){ pick(+D.goto); renderAll(); return; }
  if (D.gotab){ ui.tab = D.gotab; LS.set("tab", ui.tab); renderAll(); window.scrollTo(0, 0); return; }
  if (D.lb){ ui.block = +D.lb; ui.sel = (ui.block - 1) * 9 + 1; ui.edit = null; ui.manual = true; renderAll(); return; }
  if (D.ck != null){ ui.ck = +D.ck; LS.set("ck", ui.ck); renderAll(); return; }
  if (D.rest){ startTimer(+D.rest, "Next set"); return; }
  if (D.pace){ startPacer(exOf(n, D.pace)); return; }
  if (D.tap){ tapSet(n, exOf(n, D.tap), +D.i); return; }
  if (D.usefind){ setLoad(n, D.usefind, num(D.kg)); ui.open.delete("find-" + D.usefind); renderAll(); return; }
  if (D.step && ui.edit){
    const ex = exOf(n, ui.edit.id), x = logOf(n, ex.id)[ui.edit.i], by = ex.hold ? 5 : 1;
    x.reps = Math.max(1, num(x.reps) + by * +D.step); saveSess(n); renderAll(); return;
  }
  if (t.hasAttribute("data-clear") && ui.edit){ logOf(n, ui.edit.id)[ui.edit.i] = {kg:null, reps:null}; ui.edit = null; saveSess(n); renderAll(); return; }
  if (D.rule){ const s = ensureSess(n), v = s.rules[D.rule]; s.rules[D.rule] = v == null ? true : v ? false : null; saveSess(n); renderAll(); return; }
  if (t.hasAttribute("data-done")){ const s = ensureSess(n); s.done = !s.done; if (s.done && !s.date) s.date = todayISO(); ui.edit = null; saveSess(n); renderAll(); return; }
});
view.addEventListener("input", e => {
  const t = e.target, n = ui.sel, v = t.value.trim();
  if (t.dataset.load){ const s = ensureSess(n); s.load[t.dataset.load] = num(v); t.classList.remove("sug"); saveSess(n); return; }
  if (t.hasAttribute("data-setkg") && ui.edit){ logOf(n, ui.edit.id)[ui.edit.i].kg = num(v); saveSess(n); return; }
  if (t.dataset.find){
    const box = t.closest("details"), b = box.querySelector("[data-usefind]"), ex = exOf(n, b.dataset.usefind);
    const m = maxFrom(box.querySelector('[data-find="kg"]').value, num(box.querySelector('[data-find="reps"]').value));
    const kg = m ? roundTo(m * (isLeg(n) ? pctAt(ex.hi + 3) : slotPct(ex, n)), ex.step) : null;
    b.disabled = !(kg > 0) || status !== "ready"; b.textContent = kg > 0 ? "Use " + f1(kg) + " kg" : "Use –"; b.dataset.kg = kg > 0 ? kg : ""; return;
  }
  if (t.hasAttribute("data-note")){ ensureSess(n).note = t.value; saveSess(n); return; }
  if (t.dataset.ci){ const k = "g" + ui.ck, c = state.checkins[k] || (state.checkins[k] = {}); c[t.dataset.ci] = v === "" ? null : num(v); c.date = todayISO(); queueSave("checkins/" + k, () => state.checkins[k]); return; }
  if (t.hasAttribute("data-wt")){ const d = ui.wdate || todayISO(); state.weights[d] = {date:d, kg:v === "" ? null : num(v)}; queueSave("weights/" + d, () => state.weights[d]); return; }
  if (t.hasAttribute("data-start")){ state.meta.gvt = {start:t.value || null}; queueSave("meta/gvt", () => state.meta.gvt); setStatusLine(); }
});
view.addEventListener("change", e => {
  const t = e.target; if (!t.dataset) return;
  if (t.dataset.load){ setLoad(ui.sel, t.dataset.load, num(t.value)); pendingRender = true; return; }
  if (t.hasAttribute("data-setkg")){ pendingRender = true; return; }
  if (t.hasAttribute("data-wdate")){ ui.wdate = t.value || todayISO(); renderAll(); return; }
  /* render after focus has settled: a redraw here would remove the field being tapped next */
  if (t.dataset.ci != null || t.hasAttribute("data-wt") || t.hasAttribute("data-start")) pendingRender = true;
});
/* wait out the tap that moved focus, so its button still exists when the click lands */
document.addEventListener("focusout", () => setTimeout(() => { if (pendingRender && !isEditing()) renderAll(); }, 350));

/* ---------- rest timer and tempo pacer ---------- */
const timerEl = $("#timer"), tTime = $("#tTime"), tLabel = $("#tLabel"), tPlus = $("#tPlus");
let tEnd = 0, tInt = null, wake = null, ac = null, beeped = false, tNext = "Next set", pace = null;
function tone(freq, at, len, vol){ try { if (!ac) return; const g = ac.createGain(), o = ac.createOscillator(), t0 = ac.currentTime + at; o.frequency.value = freq; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len); o.start(t0); o.stop(t0 + len + 0.02); } catch(e){} }
const beep = () => [0, 0.25, 0.5].forEach(o => tone(880, o, 0.18, 0.4));
function openBar(){
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.resume) ac.resume(); } catch(e){}
  timerEl.hidden = false; timerEl.classList.remove("go");
  try { if (navigator.wakeLock && !wake) navigator.wakeLock.request("screen").then(l => { wake = l; l.addEventListener("release", () => { wake = null; }); }).catch(() => {}); } catch(e){}
}
function startTimer(sec, label){
  pace = null; timerEl.classList.remove("pace"); tPlus.hidden = false; tNext = label || "Next set"; beeped = false; openBar();
  tEnd = Date.now() + sec * 1000; tick(); clearInterval(tInt); tInt = setInterval(tick, 250);
}
function tick(){
  if (pace) return paceTick();
  const left = Math.max(0, Math.ceil((tEnd - Date.now()) / 1000));
  tTime.textContent = mmss(left); timerEl.classList.toggle("go", left === 0);
  if (left === 0 && !beeped && !timerEl.hidden){ beeped = true; beep(); }
  tLabel.textContent = left === 0 ? "Go: " + tNext : "Rest, then " + tNext;
}
function startPacer(ex){
  const d = digits(ex.tempo), names = ["Lower","Pause","Lift","Hold"], order = ex.up ? [2,3,0,1] : [0,1,2,3], beats = [];
  order.forEach(i => { for (let k = 0; k < d[i]; k++) beats.push({t:names[i], c:k + 1, first:k === 0}); });
  openBar(); tPlus.hidden = true; timerEl.classList.add("pace");
  pace = {beats:beats, reps:ex.hi, t0:Date.now() + 3000, last:null, tempo:ex.tempo}; paceTick(); clearInterval(tInt); tInt = setInterval(tick, 80);
}
function paceTick(){
  const s = Math.floor((Date.now() - pace.t0) / 1000); if (s === pace.last) return; pace.last = s;
  if (s < 0){ tLabel.textContent = "Get set"; tTime.textContent = String(-s); tone(440, 0, 0.08, 0.2); return; }
  const n = pace.beats.length, rep = Math.floor(s / n);
  if (rep >= pace.reps){ clearInterval(tInt); beep(); tLabel.textContent = pace.reps + " reps done"; tTime.textContent = "Tap your set"; return; }
  const b = pace.beats[s % n]; tLabel.textContent = "Rep " + (rep + 1) + "/" + pace.reps; tTime.textContent = b.t + " " + b.c;
  tone(b.first ? (b.t === "Lift" ? 990 : 660) : 440, 0, b.first ? 0.14 : 0.06, b.first ? 0.35 : 0.15);
}
tPlus.addEventListener("click", () => { tEnd = Math.max(tEnd, Date.now()) + 15000; beeped = false; tick(); });
$("#tStop").addEventListener("click", () => { clearInterval(tInt); pace = null; timerEl.hidden = true; timerEl.classList.remove("pace"); try { if (wake) wake.release(); } catch(e){} });

function autoPick(){
  if (autoPicked || ui.manual) return;
  autoPicked = true; const nx = nextSession() || TOTAL; ui.block = blockOf(nx); ui.sel = nx;
}
/*@SYNC*/
/*@BOOT*/
})();
