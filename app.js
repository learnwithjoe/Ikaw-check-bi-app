/* CNHS Research Repository — app logic
   Works with Supabase (accounts, database, PDF storage). With no Supabase
   settings in js/config.js it runs in demo mode with sample studies. */
(function () {
"use strict";
const CFG = window.CNHS_CONFIG || {};
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SEAL = "assets/seal.webp";
/* Strands and programs. Codes are stored in the database; names show in the submission form. */
const STRANDS = [
 ["STEM", "Science, Technology, Engineering and Mathematics"],
 ["ABM", "Accountancy, Business and Management"],
 ["HUMSS", "Humanities and Social Sciences"],
 ["GAS", "General Academic Strand"],
 ["TVL", "Technical-Vocational-Livelihood"],
 ["ASSH", "Arts, Social Sciences and Humanities"],
 ["BE", "Business and Entrepreneurship"],
 ["TECH-PRO", "Technical-Professional"],
 ["STE", "Science, Technology and Engineering (Junior High)"],
 ["Teachers' Research", "Research by CNHS teachers and staff"]
];
const STRAND_ORDER = STRANDS.map(x => x[0]);
const GRADES = ["Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12", "Faculty"];
const gradeKey = g => parseInt(String(g).replace(/\D/g, "")) || 99;
const ROLE_NAME = { student: "Student researcher", adviser: "Research adviser", admin: "Administrator" };
function curSY() { const n = new Date(), y = n.getFullYear(); return n.getMonth() >= 5 ? y : y - 1; }
const SYS = Array.from({ length: 8 }, (_, i) => { const s = curSY() - i; return s + "–" + (s + 1); });

/* Sample studies shown in demo mode only (the live site loads its own from Supabase) */
const SAMPLE = [
 ["d1", "Effect of Moringa Leaf Extract on Tomato Seedling Growth", "Sample Author A; Sample Author B", "2023–2024", "Grade 10", "STE", "moringa, plants, organic", "This sample study tests whether moringa leaf extract improves early growth of tomato seedlings compared with a control group."],
 ["d2", "Social Media Use and Study Habits of Grade 10 Learners", "Sample Author C; Sample Author D", "2023–2024", "Grade 12", "HUMSS", "social media, study habits, survey", "A sample survey-based study on how daily social media time relates to homework completion among Grade 10 students."],
 ["d3", "Banana Peel as a Natural Fertilizer", "Sample Author E", "2022–2023", "Grade 12", "STEM", "banana, fertilizer, waste", "This sample experiment explores the use of dried banana peel powder as a low-cost fertilizer for leafy vegetables."],
 ["d4", "Pricing Strategies of Sari-Sari Stores in Cogon", "Sample Author F; Sample Author G", "2022–2023", "Grade 12", "ABM", "sari-sari store, pricing, small business", "A sample descriptive study on how small neighborhood stores set prices and manage credit for regular customers."],
 ["d5", "Mobile App Design for School Canteen Ordering", "Sample Author H; Sample Author I", "2021–2022", "Grade 12", "TVL", "app, canteen, design", "A sample design-and-develop study that prototypes a simple ordering app to shorten canteen queues."],
 ["d6", "Differentiated Instruction and Learner Engagement in Mathematics", "Sample Teacher J", "2021–2022", "Faculty", "Teachers' Research", "action research, differentiated instruction, engagement", "A sample action research on how tiered activities affect participation and quiz scores in a Grade 8 mathematics class."]
].map(([id, t, a, y, g, s, k, ab], i) => ({ id, t, a, y, g, s, k, ab, adv: "Sample Adviser", sample: true, status: "approved", pub: new Date(Date.now() - (i + 1) * 864e5).toISOString() }));

const live = !!(CFG.SUPABASE_URL && CFG.SUPABASE_KEY && window.supabase);
const sb = live ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY) : null;

let PAPERS = null, USER = null, PROFILE = null, MINE = [], QUEUE = [], NAMES = {}, SAVED = [], USERS = [], LOG = [];
let rtab = "pending", editing = null, cur = null, ufilter = "";

const fromRow = r => ({ id: r.id, t: r.title, a: r.authors, y: r.school_year, g: r.grade, st: r.section, s: r.strand, adv: r.adviser_name, ab: r.abstract, k: r.keywords, pdf: r.pdf_path, link: r.link, status: r.status, note: r.review_note, sample: r.is_sample, by: r.submitted_by, at: r.created_at, pub: r.published_at });
const signed = () => !!(USER && PROFILE);
const staff = () => signed() && PROFILE.active && (PROFILE.role === "adviser" || PROFILE.role === "admin");
const isAdmin = () => signed() && PROFILE.active && PROFILE.role === "admin";

/* ---------- small helpers ---------- */
const toast = m => { const t = $("toast"); t.textContent = m; t.classList.remove("hide"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add("hide"), 4000); };
const authorsOf = a => String(a || "").split(/;|\n/).map(s => s.trim()).filter(Boolean);
const yr = y => String(y || "").split(/[–-]/).pop().trim() || "n.d.";
const fmtDate = t => t ? new Date(t).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" }) : "";
function ago(t) {
 if (!t) return "Never";
 const s = (Date.now() - new Date(t)) / 1000;
 if (s < 60) return "Just now"; if (s < 3600) return Math.floor(s / 60) + " min ago";
 if (s < 86400) return Math.floor(s / 3600) + " h ago"; if (s < 604800) return Math.floor(s / 86400) + " d ago";
 return fmtDate(t);
}
const initials = n => (String(n || "?").trim().split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join("") || "?").toUpperCase();
const pl = (k, w) => k + " " + w + (k === 1 ? "" : "s");
const words = s => (String(s).trim().match(/\S+/g) || []).length;
const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
function genPw() { const c = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"; const a = new Uint32Array(10); crypto.getRandomValues(a); return Array.from(a, x => c[x % c.length]).join(""); }
function note(msg) { $("note").textContent = msg; $("note").classList.toggle("hide", !msg); }

/* ---------- citations ---------- */
const PART = ["de", "dela", "del", "delos", "san", "sta", "sta.", "santa", "van", "von", "la", "las", "los", "di", "da", "dos"];
function nameParts(n) {
 if (n.includes(",")) { const p = n.split(","); return { l: p[0].trim(), f: p.slice(1).join(" ").trim(), x: "" }; }
 const w = n.split(/\s+/); let x = "";
 if (w.length > 2 && /^(jr\.?|sr\.?|ii|iii|iv)$/i.test(w[w.length - 1])) x = w.pop();
 if (w.length < 2) return { l: n, f: "", x };
 let i = w.length - 1; while (i > 1 && PART.includes(w[i - 1].toLowerCase())) i--;
 return { l: w.slice(i).join(" "), f: w.slice(0, i).join(" "), x };
}
const ini = f => f.split(/[\s-]+/).filter(Boolean).map(s => s[0].toUpperCase() + ".").join(" ");
function apa(d) {
 const A = authorsOf(d.a).map(nameParts).map(p => p.l + (p.f ? ", " + ini(p.f) : "") + (p.x ? ", " + p.x : ""));
 const s = A.length < 2 ? A.join("") : A.length === 2 ? A[0] + ", & " + A[1] : A.slice(0, -1).join(", ") + ", & " + A[A.length - 1];
 return { pre: s + " (" + yr(d.y) + "). ", it: d.t, post: " [Unpublished research paper]. Cogon National High School." };
}
function mla(d) {
 const A = authorsOf(d.a); const p = A.length ? nameParts(A[0]) : { l: "", f: "" }; const first = p.l + (p.f ? ", " + p.f : "");
 const s = A.length === 1 ? first : A.length === 2 ? first + ", and " + A[1] : first + ", et al";
 return { pre: s + (s.endsWith(".") ? " " : ". "), it: d.t, post: ". Cogon National High School, " + yr(d.y) + "." };
}

/* ---------- repository ---------- */
const data = () => PAPERS || [];
const uniq = f => [...new Set(data().map(d => d[f]).filter(Boolean))];
const checked = () => [...document.querySelectorAll("#subs input:checked")].map(c => c.value);
function buildFilters() {
 const fy = $("fy").value, fg = $("fg").value, chk = checked();
 const years = uniq("y").sort().reverse(), grades = uniq("g").sort((a, b) => gradeKey(a) - gradeKey(b));
 $("fy").innerHTML = '<option value="">All years</option>' + years.map(v => '<option' + (v === fy ? " selected" : "") + '>' + esc(v) + '</option>').join("");
 $("fg").innerHTML = '<option value="">All grade levels</option>' + grades.map(v => '<option' + (v === fg ? " selected" : "") + '>' + esc(v) + '</option>').join("");
 const used = uniq("s"), subs = STRAND_ORDER.concat(used.filter(x => !STRAND_ORDER.includes(x)).sort());
 $("subs").innerHTML = subs.map(v => { const n = data().filter(d => d.s === v).length; return '<label' + (n ? '' : ' class="none"') + '><input type="checkbox" value="' + esc(v) + '"' + (chk.includes(v) ? " checked" : "") + '> ' + esc(v) + '<small>' + n + '</small></label>'; }).join("");
 $("s1").textContent = data().length; $("s2").textContent = used.length; $("s3").textContent = years.length;
 $("s4").textContent = new Set(data().flatMap(d => authorsOf(d.a).map(x => x.toLowerCase()))).size;
}
const bmIcon = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>';
function card(d) {
 const kw = String(d.k || "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 5), ab = String(d.ab || "");
 return '<article class="item" data-id="' + esc(d.id) + '"><div class="chips"><span class="chip s">' + esc(d.s) + '</span><span class="chip">SY ' + esc(d.y) + '</span>' + (d.g ? '<span class="chip">' + esc(d.g) + '</span>' : '') + (d.pdf || d.link ? '<span class="chip">Full paper</span>' : '') + '</div>' +
  '<h3><button class="open">' + esc(d.t) + '</button></h3><div class="au">' + esc(authorsOf(d.a).join(", ")) + '</div><p>' + esc(ab.length > 170 ? ab.slice(0, 170).replace(/\s+\S*$/, "") + "…" : ab) + '</p>' +
  '<div class="kw">' + kw.map(k => '<button type="button" data-kw="' + esc(k) + '">' + esc(k) + '</button>').join("") + (d.sample ? '<span class="muted" style="align-self:center">Sample entry</span>' : '') + '</div>' +
  (signed() ? '<button class="bm' + (SAVED.includes(d.id) ? " on" : "") + '" data-bm="' + esc(d.id) + '" aria-label="' + (SAVED.includes(d.id) ? "Remove from saved" : "Save study") + '">' + bmIcon + '</button>' : '') + '</article>';
}
function render() {
 if (!PAPERS) return;
 const q = $("q").value.trim().toLowerCase(), y = $("fy").value, g = $("fg").value, chk = checked(), sv = signed() && $("fsaved").checked;
 const ws = q.split(/\s+/).filter(Boolean);
 const list = data().filter(d => (!y || d.y === y) && (!g || d.g === g) && (!chk.length || chk.includes(d.s)) && (!sv || SAVED.includes(d.id)) &&
  ws.every(w => [d.t, d.a, d.k, d.ab, d.adv, d.s].join(" ").toLowerCase().includes(w)));
 const so = $("sort").value, P = d => d.pub || "";
 list.sort((a, b) => so === "t" ? a.t.localeCompare(b.t) : so === "o" ? (a.y.localeCompare(b.y) || P(a).localeCompare(P(b))) : (b.y.localeCompare(a.y) || P(b).localeCompare(P(a))));
 $("count").textContent = list.length + (list.length === 1 ? " result" : " results") + (data().length !== list.length ? " of " + data().length : "");
 $("list").innerHTML = list.map(card).join("") || (data().length ? '<div class="box empty">No research found. Try different keywords or <button class="btn g sm" data-clear>clear the filters</button></div>' : '<div class="box empty"><b>No studies have been published yet.</b><br>' + (staff() ? "Approve a submission in the Review queue to add the first one." : "Check back soon.") + '</div>');
}
async function loadPapers() {
 if (!live) { PAPERS = SAMPLE; buildFilters(); render(); return; }
 const { data: rows, error } = await sb.from("papers").select("*").eq("status", "approved").order("published_at", { ascending: false }).limit(2000);
 if (error) { PAPERS = []; note("The repository couldn't be loaded: " + error.message); } else { PAPERS = rows.map(fromRow); note(""); }
 buildFilters(); render();
}
const byId = id => data().find(d => d.id === id);

async function openPaper(d) {
 if (!d.pdf) { if (/^https:\/\//i.test(d.link || "")) window.open(d.link, "_blank", "noopener"); return; }
 if (!live) return;
 const w = window.open("", "_blank");
 const { data: s, error } = await sb.storage.from("papers").createSignedUrl(d.pdf, 3600);
 if (error) { if (w) w.close(); toast("The PDF couldn't be opened: " + error.message); return; }
 if (w) w.location.href = s.signedUrl; else location.href = s.signedUrl;
}

/* ---------- study dialog ---------- */
function openStudy(d) {
 if (!d) return; cur = d;
 $("dbody").innerHTML = '<div class="chips"><span class="chip s">' + esc(d.s) + '</span><span class="chip">SY ' + esc(d.y) + '</span>' + (d.sample ? '<span class="chip">Sample entry</span>' : '') + '</div><h2>' + esc(d.t) + '</h2>' +
  '<dl class="meta2"><dt>Authors</dt><dd>' + esc(authorsOf(d.a).join(", ")) + '</dd>' + (d.g ? '<dt>Grade level</dt><dd>' + esc(d.g) + (d.st ? " · Section " + esc(d.st) : "") + '</dd>' : '') + (d.adv ? '<dt>Research adviser</dt><dd>' + esc(d.adv) + '</dd>' : '') + (d.pub ? '<dt>Published</dt><dd>' + fmtDate(d.pub) + '</dd>' : '') + '</dl>' +
  '<p><b>Abstract.</b> ' + esc(d.ab) + '</p><p><b>Keywords:</b> ' + esc(d.k) + '</p>' +
  '<div class="row">' + (d.pdf || d.link ? '<button class="btn" id="dpaper">Read full paper</button>' : '<span class="muted">Full paper not attached</span>') +
  (signed() ? '<button class="btn g" id="dsave">' + (SAVED.includes(d.id) ? "Saved ✓" : "Save study") + '</button>' : '') + ("speechSynthesis" in window ? '<button class="btn g" id="dlisten">Listen</button>' : '') + '</div>' +
  '<div class="cite"><div class="tabs" id="ctabs"><button class="on" data-c="apa">APA 7</button><button data-c="mla">MLA 9</button></div><p id="ctext"></p><button class="btn sm" id="cp">Copy citation</button></div>' +
  (staff() && live ? '<div class="row" style="margin-top:16px;border-top:1px solid var(--border);padding-top:14px"><span class="muted">Adviser tools</span><button class="btn danger sm" id="unpub">' + (d.sample ? "Delete sample entry" : "Unpublish") + '</button></div>' : '');
 setCite("apa"); $("dlg").showModal();
}
function setCite(k) {
 const c = (k === "mla" ? mla : apa)(cur);
 $("ctext").innerHTML = esc(c.pre) + "<i>" + esc(c.it) + "</i>" + esc(c.post); $("ctext").dataset.plain = c.pre + c.it + c.post;
 document.querySelectorAll("#ctabs button").forEach(b => b.classList.toggle("on", b.dataset.c === k));
}
$("dbody").addEventListener("click", async e => {
 const t = e.target.closest("button"); if (!t) return; const d = cur;
 if (t.dataset.c) setCite(t.dataset.c);
 else if (t.id === "dpaper") openPaper(d);
 else if (t.id === "cp") { try { await navigator.clipboard.writeText($("ctext").dataset.plain); t.textContent = "Copied ✓"; } catch (x) { t.textContent = "Select the text to copy"; } }
 else if (t.id === "dsave") { toggleSave(d.id); t.textContent = SAVED.includes(d.id) ? "Saved ✓" : "Save study"; }
 else if (t.id === "dlisten") {
  if (speechSynthesis.speaking) { speechSynthesis.cancel(); t.textContent = "Listen"; return; }
  const u = new SpeechSynthesisUtterance(d.t + ". Abstract. " + d.ab); u.lang = "en-PH"; u.onend = () => { t.textContent = "Listen"; };
  speechSynthesis.speak(u); t.textContent = "Stop";
 }
 else if (t.id === "unpub") {
  if (!t.dataset.sure) { t.dataset.sure = "1"; t.textContent = "Click again to confirm"; return; }
  const r = d.sample ? await sb.from("papers").delete().eq("id", d.id) : await sb.from("papers").update({ status: "returned", review_note: "Unpublished by an adviser." }).eq("id", d.id);
  if (r.error) return toast("Couldn't unpublish: " + r.error.message);
  $("dlg").close(); toast(d.sample ? "Sample entry deleted" : "Study unpublished and returned to the student"); loadPapers(); loadQueue();
 }
});

/* ---------- saved studies (kept in this browser, per account) ---------- */
const savedKey = () => "cnhs-saved-" + (USER ? USER.id : "");
function loadSaved() { try { return JSON.parse(LS.get(savedKey()) || "[]"); } catch (e) { return []; } }
function toggleSave(id) {
 SAVED = SAVED.includes(id) ? SAVED.filter(x => x !== id) : SAVED.concat(id);
 LS.set(savedKey(), JSON.stringify(SAVED)); updateCounts(); render();
}

/* ---------- sign in / sign up / password reset ---------- */
function authForm(mode) {
 const head = '<div class="authhead"><img src="' + SEAL + '" alt=""><h2>' + ({ in: "Sign in", up: "Create an account", reset: "Reset your password", recover: "Set a new password" }[mode]) + '</h2></div>';
 if (!live) return head + '<p class="muted" style="text-align:center">Accounts are turned off in demo mode. Add your Supabase details to <code>js/config.js</code> (see README.md) to turn on sign-in.</p><button class="btn full" data-close style="width:100%">OK</button>';
 const tabs = (mode === "in" || mode === "up") && CFG.ALLOW_SIGNUP ? '<div class="authtabs"><button data-mode="in" class="' + (mode === "in" ? "on" : "") + '">Sign in</button><button data-mode="up" class="' + (mode === "up" ? "on" : "") + '">Create account</button></div>' : '';
 const f = {
  in: '<label for="au-e">Email address</label><input id="au-e" type="email" autocomplete="email"><label for="au-p">Password</label><input id="au-p" type="password" autocomplete="current-password"><button class="btn full">Sign in</button><p style="text-align:center;margin:8px 0 0"><button type="button" class="linkbtn" data-mode="reset">Forgot your password?</button></p>' + (CFG.ALLOW_SIGNUP ? '' : '<p class="muted" style="text-align:center">Need an account? Ask the research coordinator or school administrator.</p>'),
  up: '<label for="au-n">Full name</label><input id="au-n" autocomplete="name"><label for="au-e">Email address</label><input id="au-e" type="email" autocomplete="email"><label for="au-p">Password <small>at least 8 characters</small></label><input id="au-p" type="password" autocomplete="new-password"><button class="btn full">Create account</button><p class="muted">New accounts start as Student researcher. Advisers are set up by the administrator.</p>',
  reset: '<p class="muted">Enter your email and we will send you a link to set a new password.</p><label for="au-e">Email address</label><input id="au-e" type="email" autocomplete="email"><button class="btn full">Send reset link</button><p style="text-align:center;margin:8px 0 0"><button type="button" class="linkbtn" data-mode="in">Back to sign in</button></p>',
  recover: '<label for="au-p">New password <small>at least 8 characters</small></label><input id="au-p" type="password" autocomplete="new-password"><button class="btn full">Save new password</button>'
 }[mode];
 return head + tabs + '<form class="form" id="authf" data-mode="' + mode + '" novalidate>' + f + '<div class="err" id="aerr" role="alert"></div><div class="ok" id="aok" role="status"></div></form>';
}
function openAuth(mode) { $("authbody").innerHTML = authForm(mode || "in"); if (!$("auth").open) $("auth").showModal(); const i = $("authbody").querySelector("input"); if (i) i.focus(); }
$("authbody").addEventListener("click", e => { const b = e.target.closest("button[data-mode]"); if (b) { e.preventDefault(); openAuth(b.dataset.mode); } });
$("authbody").addEventListener("submit", async e => {
 e.preventDefault();
 const f = e.target, mode = f.dataset.mode, err = $("aerr"), ok = $("aok"), btn = f.querySelector(".btn");
 const v = id => ($(id) ? $(id).value.trim() : ""), pw = $("au-p") ? $("au-p").value : "";
 err.textContent = ""; ok.textContent = "";
 if (mode !== "recover" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("au-e"))) { err.textContent = "Enter a valid email address."; return; }
 if ((mode === "up" || mode === "recover") && pw.length < 8) { err.textContent = "The password must have at least 8 characters."; return; }
 if (mode === "up" && !v("au-n")) { err.textContent = "Enter your full name."; return; }
 btn.disabled = true;
 try {
  const here = location.origin + location.pathname;
  if (mode === "in") {
   const { error } = await sb.auth.signInWithPassword({ email: v("au-e"), password: pw });
   if (error) throw new Error(/invalid/i.test(error.message) ? "Wrong email or password." : error.message);
   $("auth").close(); justSignedIn = true;
  } else if (mode === "up") {
   const { data: r, error } = await sb.auth.signUp({ email: v("au-e"), password: pw, options: { data: { full_name: v("au-n") }, emailRedirectTo: here } });
   if (error) throw error;
   if (r.session) { $("auth").close(); justSignedIn = true; } else ok.textContent = "Almost done! Check your email and click the confirmation link, then sign in.";
  } else if (mode === "reset") {
   const { error } = await sb.auth.resetPasswordForEmail(v("au-e"), { redirectTo: here });
   if (error) throw error; ok.textContent = "If that email has an account, a reset link is on its way.";
  } else {
   const { error } = await sb.auth.updateUser({ password: pw });
   if (error) throw error; $("auth").close(); toast("Your password has been changed.");
  }
 } catch (x) { err.textContent = x.message || String(x); }
 btn.disabled = false;
});
let justSignedIn = false;
async function applySession(session) {
 const u = session ? session.user : null;
 if (u && USER && u.id === USER.id && PROFILE) return;
 USER = u; PROFILE = null; MINE = []; QUEUE = []; USERS = []; LOG = []; SAVED = [];
 if (USER) {
  const { data: p } = await sb.from("profiles").select("*").eq("id", USER.id).maybeSingle();
  PROFILE = p || { id: USER.id, email: USER.email, full_name: (USER.user_metadata || {}).full_name || "", role: "student", active: true };
  if (PROFILE.active === false) { toast("This account has been deactivated. Please contact the administrator."); await sb.auth.signOut(); return; }
  SAVED = loadSaved();
  if (justSignedIn) { justSignedIn = false; sb.from("activity_log").insert({ user_id: USER.id, action: "signed_in" }).then(() => { }); toast("Welcome, " + ((PROFILE.full_name || "").split(" ")[0] || "researcher") + "!"); }
  loadMine(); if (staff()) loadQueue();
 }
 authUI(); render(); route();
}
function authUI() {
 const on = signed();
 $("signin").classList.toggle("hide", on); $("me").classList.toggle("hide", !on);
 $("savedwrap").classList.toggle("hide", !on); $("m-review").classList.toggle("hide", !staff()); $("m-admin").classList.toggle("hide", !isAdmin());
 if (on) { const n = PROFILE.full_name || USER.email; $("meav").textContent = initials(n); $("mename").textContent = n.split(/[\s@]/)[0]; $("mfull").textContent = n; $("mrole").textContent = ROLE_NAME[PROFILE.role] + " · " + USER.email; }
 updateCounts();
}
function updateCounts() {
 const p = QUEUE.filter(x => x.status === "pending").length, r = MINE.filter(x => x.status === "returned").length;
 $("qn").textContent = p; $("qn").classList.toggle("hide", !p); $("myn").textContent = r; $("myn").classList.toggle("hide", !r);
 $("savedn").textContent = SAVED.length ? SAVED.length + " saved" : "";
}
$("signin").onclick = () => openAuth("in");
$("signout").onclick = async () => {
 closeMenu();
 if (USER) await sb.from("activity_log").insert({ user_id: USER.id, action: "signed_out" });
 await sb.auth.signOut(); $("fsaved").checked = false; toast("You are signed out.");
 if (["mine", "review", "admin", "account"].includes(view())) location.hash = "#repository";
};
const closeMenu = () => { $("menu").classList.add("hide"); $("mebtn").setAttribute("aria-expanded", "false"); };
$("mebtn").onclick = e => { e.stopPropagation(); const h = $("menu").classList.toggle("hide"); $("mebtn").setAttribute("aria-expanded", String(!h)); };
document.addEventListener("click", e => { if (!e.target.closest(".acct")) closeMenu(); });
$("menu").addEventListener("click", e => { if (e.target.closest("a")) closeMenu(); });
$("m-saved").onclick = () => { closeMenu(); $("fsaved").checked = true; location.hash = "#repository"; render(); $("list").scrollIntoView({ behavior: "smooth" }); };
const gate = (title, text) => '<div class="box gate"><img src="' + SEAL + '" alt=""><h2>' + title + '</h2><p>' + text + '</p>' + (signed() ? '' : '<button class="btn" data-signin>Sign in</button>') + '</div>';
document.addEventListener("click", e => { if (e.target.closest("[data-signin]")) openAuth("in"); });

/* ---------- submit ---------- */
const sel = (el, opts, ph) => { $(el).innerHTML = (ph ? '<option value="">' + ph + '</option>' : '') + opts.map(o => '<option>' + esc(o) + '</option>').join(""); };
sel("f-g", GRADES, "Select grade level"); sel("f-y", SYS); $("f-s").innerHTML = '<option value="">Select strand or program</option>' + STRANDS.map(([c, n]) => '<option value="' + esc(c) + '">' + esc(c === n ? c : c + " – " + n) + '</option>').join("");
$("f-ab").addEventListener("input", () => { $("wc").textContent = words($("f-ab").value) + " words · aim for 150–300"; });
function renderSubmit() {
 if (signed()) { $("subgate").innerHTML = ""; $("sf").classList.remove("hide"); return; }
 $("sf").classList.add("hide");
 $("subgate").innerHTML = gate("Sign in to submit your research", live ? "Student researchers sign in to submit papers for adviser review and to track their status." : "Submissions are turned off in demo mode.");
}
function fillForm(it) {
 editing = it ? it.id : null; $("sfh").textContent = it ? "Revise and resubmit" : "Submit your research"; $("fcancel").classList.toggle("hide", !it);
 $("f-t").value = it ? it.t : ""; $("f-a").value = it ? authorsOf(it.a).join("\n") : ""; $("f-g").value = it ? it.g : ""; $("f-st").value = it && it.st || "";
 $("f-y").value = it ? it.y : SYS[0]; $("f-s").value = it ? it.s : ""; $("f-adv").value = it ? it.adv : ""; $("f-ab").value = it ? it.ab : ""; $("f-k").value = it ? it.k : "";
 $("f-link").value = it && it.link || ""; $("f-pdf").value = ""; $("f-ok").checked = false; $("ferr").textContent = "";
 $("pdfnow").textContent = it && it.pdf ? "A PDF is already attached. Choose a new file only to replace it." : "";
 $("f-ab").dispatchEvent(new Event("input"));
}
$("fcancel").onclick = () => { fillForm(null); location.hash = "#mine"; };
$("sf").addEventListener("submit", async e => {
 e.preventDefault(); const err = $("ferr"); err.textContent = "";
 const v = id => $(id).value.trim(), old = editing ? MINE.find(x => x.id === editing) : null, file = $("f-pdf").files[0], link = v("f-link");
 const miss = [["f-t", "research title"], ["f-a", "authors"], ["f-g", "grade level"], ["f-s", "strand or program"], ["f-adv", "research adviser"], ["f-ab", "abstract"], ["f-k", "keywords"]].filter(([id]) => !v(id)).map(x => x[1]);
 if (miss.length) { err.textContent = "Please fill in: " + miss.join(", ") + "."; return; }
 if (link && !/^https:\/\//i.test(link)) { err.textContent = "The paper link must start with https://"; return; }
 if (!file && !link && !(old && old.pdf)) { err.textContent = "Attach your paper as a PDF or give a link to it."; return; }
 if (file && (file.type !== "application/pdf" || file.size > 20 * 1024 * 1024)) { err.textContent = "The file must be a PDF of 20 MB or less."; return; }
 if (!$("f-ok").checked) { err.textContent = "Please confirm consent and adviser approval."; return; }
 const b = $("fsub"); b.disabled = true; b.textContent = file ? "Uploading PDF…" : "Submitting…";
 try {
  let pdf = old ? old.pdf : null;
  if (file) {
   const path = USER.id + "/" + Date.now() + "-" + (file.name.replace(/\.pdf$/i, "").replace(/[^a-z0-9]+/gi, "-").slice(0, 60) || "paper") + ".pdf";
   const up = await sb.storage.from("papers").upload(path, file, { contentType: "application/pdf", upsert: false });
   if (up.error) throw up.error;
   if (old && old.pdf) sb.storage.from("papers").remove([old.pdf]).then(() => { });
   pdf = path;
  }
  const row = { title: v("f-t"), authors: authorsOf(v("f-a")).join("; "), grade: v("f-g"), section: v("f-st"), school_year: v("f-y"), strand: v("f-s"), adviser_name: v("f-adv"), abstract: v("f-ab"), keywords: v("f-k"), pdf_path: pdf, link: link || null };
  const r = editing ? await sb.from("papers").update(row).eq("id", editing) : await sb.from("papers").insert(Object.assign(row, { submitted_by: USER.id }));
  if (r.error) throw r.error;
  fillForm(null); toast("Submitted! Your adviser will review it."); await loadMine(); location.hash = "#mine";
 } catch (x) { err.textContent = "Submission failed: " + (x.message || x) + (/row-level security/i.test(x.message || "") ? " (Your account may be deactivated.)" : ""); }
 b.disabled = false; b.textContent = "Submit for adviser review";
});

/* ---------- my submissions ---------- */
const stLabel = { pending: "Pending review", approved: "Published", returned: "Needs revision" };
function subCard(it, extra) {
 return '<div class="sub"><span class="st ' + esc(it.status) + '">' + esc(stLabel[it.status] || it.status) + '</span><h3>' + esc(it.t) + '</h3><div class="meta">' + esc(authorsOf(it.a).join(", ")) + ' · ' + esc(it.g) + ' · SY ' + esc(it.y) + ' · ' + esc(it.s) + '<br>Sent ' + fmtDate(it.at) +
  (it.pdf || it.link ? ' · <button class="linkbtn" data-paper="' + esc(it.id) + '">Open paper</button>' : '') + '</div>' + (it.note ? '<div class="adnote"><b>Adviser’s note:</b> ' + esc(it.note) + '</div>' : '') + extra + '</div>';
}
async function loadMine() {
 if (!signed()) return;
 const { data: rows } = await sb.from("papers").select("*").eq("submitted_by", USER.id).order("created_at", { ascending: false });
 MINE = (rows || []).map(fromRow); updateCounts(); if (view() === "mine") renderMine();
}
function renderMine() {
 const b = $("minebody");
 if (!signed()) { b.innerHTML = gate("Sign in to see your submissions", "Track the review status of research you have submitted."); return; }
 b.innerHTML = MINE.map(it => subCard(it, it.status === "pending" ? '<div class="row"><button class="btn g sm" data-wd="' + esc(it.id) + '">Withdraw</button></div>' : it.status === "returned" ? '<div class="row"><button class="btn sm" data-ed="' + esc(it.id) + '">Revise and resubmit</button></div>' : '<div class="row"><button class="btn g sm" data-view="' + esc(it.id) + '">View in repository</button></div>')).join("") ||
  '<div class="box empty">You haven’t submitted any research yet.<br><br><a class="btn" href="#submit">Submit your first paper</a></div>';
}
$("minebody").addEventListener("click", async e => {
 const t = e.target.closest("button"); if (!t) return;
 if (t.dataset.paper) openPaper(MINE.find(x => x.id === t.dataset.paper));
 else if (t.dataset.ed) { fillForm(MINE.find(x => x.id === t.dataset.ed)); location.hash = "#submit"; }
 else if (t.dataset.view) { location.hash = "#repository"; openStudy(byId(t.dataset.view) || MINE.find(x => x.id === t.dataset.view)); }
 else if (t.dataset.wd) {
  if (!t.dataset.sure) { t.dataset.sure = "1"; t.textContent = "Click again to withdraw"; return; }
  const it = MINE.find(x => x.id === t.dataset.wd);
  const { error } = await sb.from("papers").delete().eq("id", it.id);
  if (error) return toast("Couldn't withdraw: " + error.message);
  if (it.pdf) sb.storage.from("papers").remove([it.pdf]).then(() => { });
  toast("Submission withdrawn"); loadMine();
 }
});

/* ---------- review queue (advisers and administrators) ---------- */
async function loadQueue() {
 if (!staff()) return;
 const { data: rows } = await sb.from("papers").select("*").eq("is_sample", false).order("created_at", { ascending: false }).limit(1000);
 QUEUE = (rows || []).map(fromRow);
 const ids = [...new Set(QUEUE.map(x => x.by).filter(Boolean))];
 if (ids.length) { const { data: ps } = await sb.from("profiles").select("id, full_name, email").in("id", ids); (ps || []).forEach(p => { NAMES[p.id] = p.full_name || p.email; }); }
 updateCounts(); if (view() === "review") renderReview();
}
function renderReview() {
 const b = $("revbody");
 document.querySelectorAll("#rtabs button").forEach(x => { x.classList.toggle("on", x.dataset.r === rtab); x.textContent = { pending: "Pending", returned: "Returned", approved: "Published" }[x.dataset.r] + " (" + QUEUE.filter(q => q.status === x.dataset.r).length + ")"; });
 if (!staff()) { b.innerHTML = gate("Advisers only", "Only research advisers and administrators can open the review queue."); return; }
 const l = QUEUE.filter(x => x.status === rtab).sort((a, c) => rtab === "pending" ? a.at.localeCompare(c.at) : c.at.localeCompare(a.at));
 b.innerHTML = l.map(it => subCard(it, '<p class="meta" style="margin:8px 0 0">Adviser named: ' + esc(it.adv) + ' · Submitted by ' + esc(NAMES[it.by] || "a student") + '</p><details style="margin-top:8px"><summary>Abstract and keywords</summary><p>' + esc(it.ab) + '</p><p class="meta">Keywords: ' + esc(it.k) + '</p></details>' +
  (it.status === "pending" ? '<textarea rows="2" placeholder="Note to the student (needed when returning)" data-nt="' + esc(it.id) + '"></textarea><div class="row"><button class="btn sm" data-ap="' + esc(it.id) + '">Approve and publish</button><button class="btn g sm" data-rt="' + esc(it.id) + '">Return for revision</button></div>' : ''))).join("") || '<div class="box empty">Nothing here right now.</div>';
}
$("rtabs").addEventListener("click", e => { const t = e.target.closest("button"); if (t) { rtab = t.dataset.r; renderReview(); } });
$("revbody").addEventListener("click", async e => {
 const t = e.target.closest("button"); if (!t) return;
 if (t.dataset.paper) return openPaper(QUEUE.find(x => x.id === t.dataset.paper));
 const id = t.dataset.ap || t.dataset.rt; if (!id) return;
 const nt = ($("revbody").querySelector('[data-nt="' + CSS.escape(id) + '"]') || {}).value || "";
 if (t.dataset.rt && !nt.trim()) return toast("Write a note so the student knows what to revise.");
 t.disabled = true;
 const { error } = await sb.from("papers").update({ status: t.dataset.ap ? "approved" : "returned", review_note: nt.trim() }).eq("id", id);
 if (error) { t.disabled = false; return toast("Couldn't update: " + error.message); }
 toast(t.dataset.ap ? "Published to the repository" : "Returned to the student"); loadQueue(); loadPapers();
});

/* ---------- administrator ---------- */
const ACT = { signed_in: "signed in", signed_out: "signed out", submitted: "submitted", resubmitted: "resubmitted", edited: "edited a submission:", published: "published", returned: "returned for revision:", unpublished: "unpublished", deleted: "deleted", created_account: "created an account for", reset_password: "set a new password for", deleted_account: "deleted the account of" };
async function loadAdmin() {
 if (!isAdmin()) return;
 const [u, l, p] = await Promise.all([
  sb.rpc("admin_list_users"),
  sb.from("activity_log").select("*").order("created_at", { ascending: false }).limit(100),
  sb.from("papers").select("status, created_at, is_sample")
 ]);
 if (u.error) toast("Accounts couldn't be loaded: " + u.error.message);
 USERS = u.data || []; LOG = l.data || []; USERS.forEach(x => { NAMES[x.id] = x.full_name || x.email; });
 const P = (p.data || []).filter(x => !x.is_sample), monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
 const week = Date.now() - 7 * 864e5, n = r => USERS.filter(x => x.role === r).length;
 $("kpis").innerHTML = [
  ["", USERS.length, "Accounts · " + pl(n("student"), "student") + ", " + pl(n("adviser"), "adviser") + ", " + pl(n("admin"), "admin")],
  ["", USERS.filter(x => x.last_sign_in_at && new Date(x.last_sign_in_at) > week).length, "Signed in during the last 7 days"],
  ["", P.filter(x => x.status === "approved").length, "Published studies"],
  ["warn", P.filter(x => x.status === "pending").length, "Waiting for review"],
  ["red", P.filter(x => new Date(x.created_at) >= monthStart).length, "Submissions this month"]
 ].map(([c, v, l]) => '<div class="kpi ' + c + '"><b>' + v + '</b><span>' + esc(l) + '</span></div>').join("");
 renderUsers(); renderLog(); renderNewsAdmin();
}
function renderUsers() {
 const q = $("usearch").value.trim().toLowerCase();
 const l = USERS.filter(x => (!q || (x.full_name + " " + x.email).toLowerCase().includes(q)) && (ufilter === "inactive" ? !x.active : !ufilter || x.role === ufilter));
 $("utable").innerHTML = l.map(x => {
  const me = USER && x.id === USER.id;
  return '<tr class="' + (x.active ? "" : "off") + '"><td data-l="Person" class="who"><div><b>' + esc(x.full_name || "(no name)") + (me ? ' <span class="muted">(you)</span>' : '') + '</b><small>' + esc(x.email) + '</small></div></td>' +
   '<td data-l="Role"><select data-role="' + esc(x.id) + '"' + (me ? " disabled" : "") + ' aria-label="Role">' + Object.keys(ROLE_NAME).map(r => '<option value="' + r + '"' + (r === x.role ? " selected" : "") + '>' + ROLE_NAME[r] + '</option>').join("") + '</select></td>' +
   '<td data-l="Status">' + (me ? "Active" : '<button class="btn g sm" data-act="' + esc(x.id) + '">' + (x.active ? "Active · deactivate" : "Deactivated · restore") + '</button>') + '</td>' +
   '<td data-l="Last sign-in">' + esc(ago(x.last_sign_in_at)) + '</td><td data-l="Papers" class="num">' + x.papers + '</td>' +
   '<td data-l="Manage"><div class="row" style="flex-wrap:nowrap"><button class="btn g sm" data-pw="' + esc(x.id) + '">Password</button>' + (me ? '' : '<button class="btn danger sm" data-del="' + esc(x.id) + '">Delete</button>') + '</div></td></tr>';
 }).join("") || '<tr><td colspan="6" class="muted">No accounts match.</td></tr>';
}
function renderLog() {
 $("alog").innerHTML = LOG.map(x => '<li><span class="dot ' + esc(x.action) + '"></span><div><span class="a">' + esc(NAMES[x.user_id] || (x.user_id ? "Someone" : "System")) + '</span> ' + esc(ACT[x.action] || x.action) + (x.detail ? ' <i>' + esc(x.detail) + '</i>' : '') + '<br><time>' + esc(ago(x.created_at)) + '</time></div></li>').join("") || '<li class="muted">No activity yet.</li>';
}
async function adminFn(body) {
 const { data: d, error } = await sb.functions.invoke("admin-users", { body });
 if (!error) return d;
 let msg = error.message;
 try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (x) { }
 if (/FunctionsFetchError|FunctionsRelayError/.test(error.name) || /not found|failed to send/i.test(msg)) msg = "The admin-users function isn't set up yet (README step 5). Until then, create accounts in Supabase → Authentication → Users → Add user, then set their role here.";
 throw new Error(msg);
}
$("c-gen").onclick = () => { $("c-pw").value = genPw(); };
$("cform").addEventListener("submit", async e => {
 e.preventDefault(); const err = $("cerr"), ok = $("cok"), b = $("csub"); err.textContent = ""; ok.textContent = "";
 const body = { action: "create", full_name: $("c-name").value.trim(), email: $("c-email").value.trim(), role: $("c-role").value, password: $("c-pw").value };
 if (!body.full_name) return err.textContent = "Enter the person's full name.";
 if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) return err.textContent = "Enter a valid email address.";
 if (body.password.length < 8) return err.textContent = "The starting password must have at least 8 characters.";
 b.disabled = true;
 try { await adminFn(body); ok.textContent = "Account created for " + body.full_name + " (" + ROLE_NAME[body.role] + "). Starting password: " + body.password; $("c-name").value = ""; $("c-email").value = ""; $("c-pw").value = genPw(); loadAdmin(); }
 catch (x) { err.textContent = x.message; }
 b.disabled = false;
});
$("utable").addEventListener("change", async e => {
 const s = e.target.closest("[data-role]"); if (!s) return;
 const { error } = await sb.from("profiles").update({ role: s.value }).eq("id", s.dataset.role);
 if (error) { toast("Couldn't change role: " + error.message); return loadAdmin(); }
 toast("Role changed to " + ROLE_NAME[s.value]); loadAdmin();
});
$("utable").addEventListener("click", async e => {
 const t = e.target.closest("button"); if (!t) return;
 if (t.dataset.act) {
  const x = USERS.find(u => u.id === t.dataset.act);
  const { error } = await sb.from("profiles").update({ active: !x.active }).eq("id", x.id);
  if (error) return toast("Couldn't update: " + error.message);
  toast(x.active ? "Account deactivated. They can no longer sign in to submit or review." : "Account restored."); loadAdmin();
 } else if (t.dataset.pw) {
  const x = USERS.find(u => u.id === t.dataset.pw);
  $("authbody").innerHTML = '<div class="authhead"><img src="' + SEAL + '" alt=""><h2>Set a new password</h2><p class="muted" id="pwfor"></p></div><form class="form" id="setpw" novalidate><label for="np">New password</label><div class="pw"><input id="np" value="' + genPw() + '"><button type="button" class="btn g sm" id="npg">New</button></div><div class="err" id="nperr"></div><div class="ok" id="npok"></div><button class="btn full">Save password</button></form>';
  $("pwfor").textContent = "For " + (x.full_name || x.email) + " · " + x.email + ". Give it to them privately; they can change it in Account settings.";
  $("npg").onclick = () => { $("np").value = genPw(); };
  $("setpw").onsubmit = async ev => {
   ev.preventDefault(); $("nperr").textContent = ""; const pw = $("np").value;
   if (pw.length < 8) return $("nperr").textContent = "At least 8 characters.";
   try { await adminFn({ action: "set_password", id: x.id, password: pw }); $("npok").textContent = "Saved. New password: " + pw; loadAdmin(); } catch (y) { $("nperr").textContent = y.message; }
  };
  $("auth").showModal();
 } else if (t.dataset.del) {
  if (!t.dataset.sure) { t.dataset.sure = "1"; t.textContent = "Confirm delete"; return; }
  try { await adminFn({ action: "delete", id: t.dataset.del }); toast("Account deleted."); loadAdmin(); } catch (x) { toast(x.message); }
 }
});
$("usearch").addEventListener("input", renderUsers);
$("ufilter").addEventListener("click", e => { const t = e.target.closest("button"); if (!t) return; ufilter = t.dataset.f; document.querySelectorAll("#ufilter button").forEach(b => b.classList.toggle("on", b === t)); renderUsers(); });
$("arefresh").onclick = () => { loadAdmin(); loadQueue(); loadPapers(); loadNews(); toast("Refreshed"); };
function renderAdmin() {
 if (!isAdmin()) { $("abody").classList.add("hide"); $("agate").innerHTML = gate("Administrators only", live ? "Sign in with an administrator account to manage accounts and see activity." : "The Administrator page works once Supabase is connected."); return; }
 $("agate").innerHTML = ""; $("abody").classList.remove("hide"); if (!$("c-pw").value) $("c-pw").value = genPw(); loadAdmin(); loadNews();
}

/* ---------- account settings ---------- */
function renderAccount() {
 if (!signed()) { $("accbody").classList.add("hide"); $("accgate").innerHTML = gate("Sign in to change your settings", "Update your name or password."); return; }
 $("accgate").innerHTML = ""; $("accbody").classList.remove("hide");
 $("accemail").textContent = USER.email + " · " + ROLE_NAME[PROFILE.role]; $("a-name").value = PROFILE.full_name || "";
}
$("nameform").addEventListener("submit", async e => {
 e.preventDefault(); const n = $("a-name").value.trim(); $("nerr").textContent = "";
 if (!n) return $("nerr").textContent = "Enter your name.";
 const { error } = await sb.from("profiles").update({ full_name: n }).eq("id", USER.id);
 if (error) return $("nerr").textContent = error.message;
 PROFILE.full_name = n; authUI(); toast("Name saved.");
});
$("pwform").addEventListener("submit", async e => {
 e.preventDefault(); const a = $("a-pw").value, b = $("a-pw2").value; $("perr").textContent = "";
 if (a.length < 8) return $("perr").textContent = "At least 8 characters.";
 if (a !== b) return $("perr").textContent = "The two passwords don't match.";
 const { error } = await sb.auth.updateUser({ password: a });
 if (error) return $("perr").textContent = error.message;
 $("a-pw").value = ""; $("a-pw2").value = ""; toast("Password changed.");
});

/* ---------- news and events ---------- */
let NEWS = [], NEWS_ERR = "", ntab = "all", nediting = null;
const NEWS_BUCKET = "news-images";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const nWhen = n => new Date(n.kind === "event" && n.event_date ? n.event_date + "T00:00:00" : n.created_at);
const todayStr = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const isUpcoming = n => n.kind === "event" && n.event_date && n.event_date >= todayStr();
const fmtDay = ds => ds ? new Date(ds + "T00:00:00").toLocaleDateString("en-PH", { weekday: "long", year: "numeric", month: "long", day: "numeric" }) : "";
async function loadNews() {
 if (!live) { NEWS = []; NEWS_ERR = ""; renderNews(); return; }
 const { data: rows, error } = await sb.from("news").select("*").order("created_at", { ascending: false }).limit(300);
 NEWS = error ? [] : rows || []; NEWS_ERR = error ? error.message : "";
 renderNews(); if (isAdmin() && view() === "admin") renderNewsAdmin();
}
function newsCard(n) {
 const d = nWhen(n), ex = String(n.body || "");
 return '<article class="ncard" data-news="' + esc(n.id) + '" tabindex="0">' +
  '<div class="nimg">' + (n.image_url ? '<img src="' + esc(n.image_url) + '" alt="" loading="lazy">' : '<img class="ph" src="' + SEAL + '" alt="">') +
  '<div class="ndate"><b>' + d.getDate() + '</b><span>' + MON[d.getMonth()] + " " + d.getFullYear() + '</span></div></div>' +
  '<div class="nbody"><span class="nkind ' + esc(n.kind) + '">' + (n.kind === "event" ? (isUpcoming(n) ? "Upcoming event" : "Event") : "News") + '</span>' +
  '<h3>' + esc(n.title) + '</h3>' + (n.location ? '<div class="nloc">' + esc(n.location) + '</div>' : '') +
  '<p>' + esc(ex.length > 150 ? ex.slice(0, 150).replace(/\s+\S*$/, "") + "…" : ex) + '</p><span class="nmore">Read more →</span></div></article>';
}
function renderNews() {
 const pub = NEWS.filter(n => n.published);
 // home page: up to 3 newest published posts
 $("hnews").classList.toggle("hide", !pub.length);
 $("hnewslist").innerHTML = pub.slice(0, 3).map(newsCard).join("");
 // news page
 document.querySelectorAll("#ntabs button").forEach(b => b.classList.toggle("on", b.dataset.n === ntab));
 const up = pub.filter(isUpcoming).sort((a, b) => a.event_date.localeCompare(b.event_date));
 $("upnext").innerHTML = up.length && ntab !== "news" ? '<div class="box upnext"><h3>Upcoming events</h3>' + up.slice(0, 5).map(n => '<button class="uprow" data-news="' + esc(n.id) + '"><span class="upd"><b>' + nWhen(n).getDate() + '</b>' + MON[nWhen(n).getMonth()] + '</span><span><b>' + esc(n.title) + '</b><small>' + esc(fmtDay(n.event_date)) + (n.location ? " · " + esc(n.location) : "") + '</small></span></button>').join("") + '</div>' : "";
 const list = pub.filter(n => ntab === "all" || n.kind === ntab);
 $("newslist").innerHTML = list.map(newsCard).join("") || '<div class="box empty" style="grid-column:1/-1">' + (NEWS_ERR ? "News couldn't be loaded. An administrator needs to run <code>supabase/news.sql</code> in Supabase." : live ? "No " + (ntab === "event" ? "events" : ntab === "news" ? "news" : "news or events") + " posted yet." : "News and events appear here once Supabase is connected.") + '</div>';
}
function openNews(n) {
 if (!n) return;
 const link = /^https:\/\//i.test(n.link || "") ? n.link : "";
 $("dbody").innerHTML = (n.image_url ? '<img class="nhero" src="' + esc(n.image_url) + '" alt="">' : '') +
  '<div class="chips"><span class="chip s">' + (n.kind === "event" ? "Event" : "News") + '</span></div><h2>' + esc(n.title) + '</h2>' +
  '<dl class="meta2">' + (n.kind === "event" && n.event_date ? '<dt>Date</dt><dd>' + esc(fmtDay(n.event_date)) + '</dd>' : '') + (n.location ? '<dt>Venue</dt><dd>' + esc(n.location) + '</dd>' : '') + '<dt>Posted</dt><dd>' + fmtDate(n.created_at) + '</dd></dl>' +
  String(n.body || "").split(/\n\s*\n/).map(p => '<p>' + esc(p).replace(/\n/g, "<br>") + '</p>').join("") +
  (link ? '<p><a class="btn" href="' + esc(link) + '" target="_blank" rel="noopener">Learn more</a></p>' : '');
 cur = null; $("dlg").showModal();
}
const newsById = id => NEWS.find(n => n.id === id);
document.addEventListener("click", e => { const c = e.target.closest("[data-news]"); if (c && !e.target.closest("#nposts")) openNews(newsById(c.dataset.news)); });
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches && e.target.matches(".ncard")) openNews(newsById(e.target.dataset.news)); });
$("ntabs").addEventListener("click", e => { const t = e.target.closest("button"); if (t) { ntab = t.dataset.n; renderNews(); } });

/* administrator: post, edit, hide and delete news */
function renderNewsAdmin() {
 $("nposts").innerHTML = NEWS_ERR ? '<div class="note">The news table isn\'t set up yet. Run <code>supabase/news.sql</code> in Supabase → SQL Editor, then click Refresh.</div>' :
  NEWS.map(n => '<div class="sub"><span class="st ' + (n.published ? "approved" : "pending") + '">' + (n.published ? "Published" : "Hidden") + '</span> <span class="muted">' + (n.kind === "event" ? "Event" + (n.event_date ? " · " + esc(fmtDay(n.event_date)) : "") : "News") + '</span><h3>' + esc(n.title) + '</h3><div class="meta">Posted ' + fmtDate(n.created_at) + '</div>' +
   '<div class="row"><button class="btn g sm" data-ne="' + esc(n.id) + '">Edit</button><button class="btn g sm" data-nh="' + esc(n.id) + '">' + (n.published ? "Hide" : "Publish") + '</button><button class="btn danger sm" data-nd="' + esc(n.id) + '">Delete</button></div></div>').join("") || '<div class="box empty">Nothing posted yet.</div>';
}
function fillNews(n) {
 nediting = n ? n.id : null; $("nfh").textContent = n ? "Edit post" : "New post"; $("nsub").textContent = n ? "Save changes" : "Post"; $("ncancel").classList.toggle("hide", !n);
 $("n-kind").value = n ? n.kind : "news"; $("n-date").value = n && n.event_date || ""; $("n-title").value = n ? n.title : ""; $("n-loc").value = n && n.location || "";
 $("n-body").value = n ? n.body : ""; $("n-link").value = n && n.link || ""; $("n-pub").checked = n ? n.published : true; $("n-img").value = "";
 $("nimgnow").textContent = n && n.image_url ? "A photo is attached. Choose a new file only to replace it." : ""; $("nferr").textContent = "";
}
$("ncancel").onclick = () => fillNews(null);
$("nform").addEventListener("submit", async e => {
 e.preventDefault(); const err = $("nferr"), ok = $("nfok"); err.textContent = ""; ok.textContent = "";
 const v = id => $(id).value.trim(), kind = v("n-kind"), file = $("n-img").files[0], link = v("n-link"), old = nediting ? newsById(nediting) : null;
 if (!v("n-title")) return err.textContent = "Enter a title.";
 if (!v("n-body")) return err.textContent = "Enter the details.";
 if (kind === "event" && !v("n-date")) return err.textContent = "Choose the event date.";
 if (link && !/^https:\/\//i.test(link)) return err.textContent = "The link must start with https://";
 if (file && (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024)) return err.textContent = "The photo must be a JPG, PNG or WebP file of 5 MB or less.";
 const b = $("nsub"); b.disabled = true;
 try {
  const row = { kind, title: v("n-title"), body: v("n-body"), event_date: kind === "event" ? v("n-date") : null, location: v("n-loc") || null, link: link || null, published: $("n-pub").checked };
  if (file) {
   const path = Date.now() + "-" + (file.name.replace(/\.[a-z]+$/i, "").replace(/[^a-z0-9]+/gi, "-").slice(0, 50) || "photo") + "." + file.type.split("/")[1];
   const up = await sb.storage.from(NEWS_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
   if (up.error) throw up.error;
   row.image_path = path; row.image_url = sb.storage.from(NEWS_BUCKET).getPublicUrl(path).data.publicUrl;
   if (old && old.image_path) sb.storage.from(NEWS_BUCKET).remove([old.image_path]).then(() => { });
  }
  const r = nediting ? await sb.from("news").update(row).eq("id", nediting) : await sb.from("news").insert(row);
  if (r.error) throw r.error;
  ok.textContent = nediting ? "Changes saved." : row.published ? "Posted! It now appears on the home page." : "Saved as hidden."; fillNews(null); loadNews();
 } catch (x) { err.textContent = "Couldn't save: " + (x.message || x) + (/relation|does not exist|bucket/i.test(x.message || "") ? " (Run supabase/news.sql in Supabase first.)" : ""); }
 b.disabled = false;
});
$("nposts").addEventListener("click", async e => {
 const t = e.target.closest("button"); if (!t) return;
 if (t.dataset.ne) { fillNews(newsById(t.dataset.ne)); $("nform").scrollIntoView({ behavior: "smooth" }); }
 else if (t.dataset.nh) { const n = newsById(t.dataset.nh); const { error } = await sb.from("news").update({ published: !n.published }).eq("id", n.id); if (error) return toast("Couldn't update: " + error.message); toast(n.published ? "Post hidden" : "Post published"); loadNews(); }
 else if (t.dataset.nd) {
  if (!t.dataset.sure) { t.dataset.sure = "1"; t.textContent = "Confirm delete"; return; }
  const n = newsById(t.dataset.nd); const { error } = await sb.from("news").delete().eq("id", n.id);
  if (error) return toast("Couldn't delete: " + error.message);
  if (n.image_path) sb.storage.from(NEWS_BUCKET).remove([n.image_path]).then(() => { });
  if (nediting === n.id) fillNews(null); toast("Post deleted"); loadNews();
 }
});

/* ---------- routing ---------- */
const VIEWS = ["repository", "submit", "mine", "review", "admin", "account", "news", "about", "policy"];
const view = () => { const h = location.hash.slice(1); return VIEWS.includes(h) ? h : "repository"; };
function route() {
 const v = view();
 VIEWS.forEach(x => $("v-" + x).classList.toggle("hide", x !== v)); $("hero").classList.toggle("hide", v !== "repository");
 document.querySelectorAll("#nav a").forEach(a => a.classList.toggle("on", a.dataset.v === v));
 if (v === "submit") renderSubmit(); if (v === "mine") renderMine(); if (v === "review") renderReview(); if (v === "admin") renderAdmin(); if (v === "account") renderAccount(); if (v === "news") renderNews();
}
let lastView = view();
window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (!h || VIEWS.includes(h)) { route(); if (view() !== lastView) window.scrollTo(0, 0); lastView = view(); } });

/* ---------- page events ---------- */
$("sform").addEventListener("submit", e => { e.preventDefault(); render(); $("list").scrollIntoView({ behavior: "smooth" }); });
$("q").addEventListener("input", render);
["fy", "fg", "sort", "fsaved"].forEach(i => $(i).addEventListener("change", render)); $("subs").addEventListener("change", render);
const clearF = () => { $("q").value = ""; $("fy").value = ""; $("fg").value = ""; $("fsaved").checked = false; document.querySelectorAll("#subs input").forEach(c => { c.checked = false; }); render(); };
$("clear").onclick = clearF;
$("list").addEventListener("click", e => {
 if (e.target.closest("[data-clear]")) return clearF();
 const kw = e.target.closest("[data-kw]"); if (kw) { $("q").value = kw.dataset.kw; render(); $("q").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
 const bm = e.target.closest("[data-bm]"); if (bm) return toggleSave(bm.dataset.bm);
 const c = e.target.closest(".item"); if (c) openStudy(byId(c.dataset.id));
});
$("n-search").onclick = () => { location.hash = "#repository"; setTimeout(() => $("q").focus(), 50); };
document.querySelectorAll("dialog").forEach(d => {
 d.addEventListener("click", e => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
 d.addEventListener("close", () => { if (d.id === "dlg" && "speechSynthesis" in window) speechSynthesis.cancel(); });
});

/* ---------- start ---------- */
route();
if (!live) {
 $("demo").classList.remove("hide"); loadPapers(); loadNews(); authUI();
 if (CFG.SUPABASE_URL && !window.supabase) note("The Supabase library couldn't load. Check your internet connection.");
} else {
 loadPapers(); loadNews();
 sb.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY") setTimeout(() => openAuth("recover"), 0);
  setTimeout(() => applySession(session), 0);
 });
}
})();
