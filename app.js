import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://yhtmvuhejwqthgzdxmnc.supabase.co";
const SUPABASE_KEY = "sb_publishable_bQp8Da6TJEUwvWjE6y7zuw_-Hg2axTH";
const VAPID_PUBLIC = "BCTNWYl7AQ5X0FJvei9gIh7gO9Kbv3l8Vrzolr6WDVHbPeLHKBNkA9U6EsvNA-pjrK6T7qv66_hmivQXsIEQoV0";

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (id) => document.getElementById(id);
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

const DEFAULT_ITEMS = [
  { title: "Take my medicine", times: ["09:00"] },
  { title: "Drink water", times: ["10:00", "14:00", "18:00"] },
  { title: "Mindfulness moment", times: ["08:30", "13:00", "20:00"] },
  { title: "Write in my journal", times: ["21:00"] },
];

const FEELING_GROUPS = {
  "Good": ["Happy", "Calm", "Peaceful", "Grateful", "Hopeful", "Content", "Proud", "Loved",
    "Confident", "Energized", "Excited", "Motivated", "Relieved", "Connected", "Productive", "Relaxed"],
  "Low": ["Tired", "Sad", "Lonely", "Bored", "Numb", "Drained", "Unmotivated", "Disappointed",
    "Hurt", "Empty", "Discouraged", "Guilty"],
  "Tense": ["Anxious", "Stressed", "Worried", "Overwhelmed", "Irritable", "Frustrated", "Angry",
    "Restless", "Scared", "Ashamed", "Jealous", "Insecure"],
};

// Original gentle reminders; one per day, chosen by the date.
const QUOTES = [
  "Small steps still move you forward.",
  "You don't have to do everything today. Just the next kind thing.",
  "Rest is part of the work, not a break from it.",
  "Your feelings are visitors. Let them come and go.",
  "Progress, not perfection.",
  "Be as patient with yourself as you would be with a friend.",
  "One glass of water, one deep breath, one moment at a time.",
  "Hard days end. Tomorrow is a fresh page.",
  "You've survived every difficult day so far.",
  "Taking care of yourself is a quiet act of courage.",
  "It's okay to slow down. You're still on your way.",
  "Notice one good thing today, however small.",
  "Your worth isn't measured by how much you got done.",
  "Breathe in calm, breathe out what you can't control.",
  "Showing up for yourself counts, even imperfectly.",
  "Gentle is still strong.",
  "You are allowed to ask for help.",
  "Today, try being on your own side.",
  "Little habits build a steady life.",
  "You're doing better than your worries say you are.",
  "Feelings are information, not instructions.",
  "Make room for joy, even five minutes of it.",
  "A pause is not a failure.",
  "Water your mind the way you'd water a plant: a little, every day.",
  "Be proud of the effort, not just the outcome.",
  "Whatever today held, you made it here.",
  "You can begin again at any moment.",
  "Kind words count, especially the ones you say to yourself.",
  "Let today be enough.",
  "Peace can start with one slow breath.",
];
const RATING_LABELS = { 1: "Great", 2: "Good", 3: "Okay", 4: "Hard", 5: "Rough" };
const FACES = {
  1: { bg: "#e4eaf5", fg: "#2c4f86", mouth: "M8 13.5c1 2 2.4 3 4 3s3-1 4-3" },
  2: { bg: "#e8edf6", fg: "#4a6fa8", mouth: "M8.5 14c1 1.2 2.2 1.8 3.5 1.8s2.5-.6 3.5-1.8" },
  3: { bg: "#eef1f4", fg: "#647587", mouth: "M8.5 15h7" },
  4: { bg: "#fdeee2", fg: "#b8622f", mouth: "M8.5 16c1-1.2 2.2-1.8 3.5-1.8s2.5.6 3.5 1.8" },
  5: { bg: "#fbe4e0", fg: "#b5523b", mouth: "M8 17c1-2 2.4-3 4-3s3 1 4 3" },
};
let mood = { rating: null, feelings: [] };
let moodDay = null;   // the day the mood check-in is showing (null = today)
const MOOD_BACK_DAYS = 60;
let moodHistory = {}; // day -> { rating, feelings }
let lastTotal = 0;    // checkboxes on today's list
let insightRange = 30;
const GROUP_COLORS = { Good: "#2f6fb0", Tense: "#d9822b", Low: "#8b6cc7" }; // validated for color-blind separation
const groupOf = (f) => Object.keys(FEELING_GROUPS).find((g) => FEELING_GROUPS[g].includes(f));

let user = null;
let items = [];
let completions = []; // today's
let weekCounts = {};  // day -> completions count
let editing = false;
let signUpMode = false;
let editingItem = null;

// ---------- helpers ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ymd = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const sortedTimes = (it) => [...(it.times || [])].sort();
const slotsFor = (it) => Math.max(1, (it.times || []).length);
const fmtTime = (hm) => {
  const [h, m] = hm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h < 12 ? "a" : "p"}`;
};
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2600);
}
function show(screen) {
  for (const s of ["auth", "today", "insights"]) $(s).classList.toggle("hidden", s !== screen);
  $("tabbar").classList.toggle("hidden", screen === "auth");
  for (const b of $("tabbar").querySelectorAll("button")) b.classList.toggle("on", b.dataset.tab === screen);
  window.scrollTo(0, 0);
  if (screen === "insights") renderInsights();
}
for (const b of document.querySelectorAll("#tabbar button")) b.onclick = () => show(b.dataset.tab);

// ---------- auth ----------
$("auth-toggle").onclick = () => {
  signUpMode = !signUpMode;
  $("auth-submit").textContent = signUpMode ? "Create account" : "Sign in";
  $("auth-toggle").textContent = signUpMode ? "Have an account? Sign in" : "New here? Create an account";
  $("password").autocomplete = signUpMode ? "new-password" : "current-password";
  $("auth-msg").textContent = "";
};

$("auth-form").onsubmit = async (e) => {
  e.preventDefault();
  const email = $("email").value.trim();
  const password = $("password").value;
  const msg = $("auth-msg");
  msg.className = "msg";
  msg.textContent = "";
  $("auth-submit").disabled = true;
  try {
    if (signUpMode) {
      const { data, error } = await sb.auth.signUp({
        email, password, options: { emailRedirectTo: location.origin + location.pathname },
      });
      if (error) throw error;
      if (!data.session) {
        msg.className = "msg ok";
        msg.textContent = "Check your email to confirm your account, then sign in here.";
      }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (err) {
    msg.textContent = err.message || "Something went wrong.";
  } finally {
    $("auth-submit").disabled = false;
  }
};

$("sign-out").onclick = async () => {
  $("settings-dialog").close();
  await sb.auth.signOut();
};

sb.auth.onAuthStateChange((_event, session) => {
  const next = session?.user ?? null;
  if (next?.id === user?.id) return;
  user = next;
  if (user) start();
  else show("auth");
});

// ---------- data ----------
async function start() {
  show("today");
  $("user-email").textContent = user.email;
  $("tz-label").textContent = tz;
  renderHeader();
  await sb.from("settings").upsert({ user_id: user.id, timezone: tz, updated_at: new Date().toISOString() });
  await load();
  if (!items.length && !localStorageGet("seeded-" + user.id)) {
    await sb.from("items").insert(DEFAULT_ITEMS.map((it, i) => ({ ...it, sort: i })));
    localStorageSet("seeded-" + user.id, "1");
    await load();
  }
  refreshNotifUI();
  registerSW();
}

function localStorageGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function localStorageSet(k, v) { try { localStorage.setItem(k, v); } catch {} }

async function load() {
  await flushMood();
  const today = ymd();
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - 6);
  const yearStart = new Date();
  yearStart.setDate(yearStart.getDate() - 400);
  const histStart = new Date();
  histStart.setDate(histStart.getDate() - 185);
  const [{ data: its }, { data: comps }, { data: moods }, { data: sets }] = await Promise.all([
    sb.from("items").select("*").eq("active", true).order("sort").order("created_at"),
    sb.from("completions").select("item_id,day,slot").gte("day", ymd(yearStart)),
    sb.from("mood_logs").select("day,rating,feelings").gte("day", ymd(histStart)),
    sb.from("settings").select("mood_time").eq("user_id", user.id),
  ]);
  moodHistory = {};
  for (const m of moods || []) moodHistory[m.day] = { rating: m.rating, feelings: m.feelings || [] };
  loadMoodFor(moodDay || today);
  if (sets?.[0]?.mood_time) $("mood-time").value = sets[0].mood_time;
  items = its || [];
  const all = comps || [];
  completions = all.filter((c) => c.day === today);
  weekCounts = {};
  for (const c of all) weekCounts[c.day] = (weekCounts[c.day] || 0) + 1;
  render();
}

// ---------- render ----------
function renderHeader() {
  const now = new Date();
  $("date-label").textContent = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const h = now.getHours();
  $("greeting").textContent = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function isDone(it, slot) {
  return completions.some((c) => c.item_id === it.id && c.slot === slot);
}

// Colored icon for each checklist item, picked from its name.
const ICONS = {
  pill:  { bg: "#ffe3cf", fg: "#c46a35", d: '<rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="M9.5 8.5l5 7"/>' },
  water: { bg: "#dbe4f3", fg: "#2c4f86", d: '<path d="M12 3c-4 4.5-6 7.5-6 10.5a6 6 0 0 0 12 0c0-3-2-6-6-10.5z"/>' },
  lotus: { bg: "#e6e1f6", fg: "#6a5aa8", d: '<path d="M12 19c-3-2-4-5-4-8 2 1 3.5 2.5 4 4 .5-1.5 2-3 4-4 0 3-1 6-4 8z"/><path d="M12 19c-4 0-7-2-8-5 2 0 4 .5 5.5 2"/><path d="M12 19c4 0 7-2 8-5-2 0-4 .5-5.5 2"/>' },
  book:  { bg: "#f6ead2", fg: "#a07a2c", d: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M9 9h6M9 13h4"/>' },
  walk:  { bg: "#dcefe4", fg: "#3d7a5a", d: '<circle cx="13" cy="4.5" r="1.8"/><path d="M10 21l2-6 3 3v3M9 12l2-4 4 1 2 3M12 8l-1 5"/>' },
  moon:  { bg: "#e1e6f4", fg: "#3b5185", d: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>' },
  food:  { bg: "#fde6df", fg: "#b5523b", d: '<path d="M12 7c-3-3-8-1-8 4 0 5 4 9 6 9 1 0 1.5-.5 2-.5s1 .5 2 .5c2 0 6-4 6-9 0-5-5-7-8-4z"/><path d="M12 7c0-2 1-3 3-4"/>' },
  heart: { bg: "#fbeedb", fg: "#c8872f", d: '<path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z"/>' },
};
function iconFor(title) {
  const t = title.toLowerCase();
  if (/(med|pill|vitamin|tablet|prescri)/.test(t)) return ICONS.pill;
  if (/(water|drink|hydrat)/.test(t)) return ICONS.water;
  if (/(mindful|meditat|breath|calm|pray|yoga)/.test(t)) return ICONS.lotus;
  if (/(journal|write|read|gratitude|diary)/.test(t)) return ICONS.book;
  if (/(walk|run|exercise|stretch|move|gym|outside)/.test(t)) return ICONS.walk;
  if (/(sleep|bed|rest|nap)/.test(t)) return ICONS.moon;
  if (/(eat|meal|breakfast|lunch|dinner|food|fruit)/.test(t)) return ICONS.food;
  return ICONS.heart;
}
const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const fmtLong = (hm) => { const [h, m] = hm.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };

function render() {
  renderHeader();
  const list = $("items");
  list.innerHTML = "";
  const total = items.reduce((n, it) => n + slotsFor(it), 0);
  const done = items.reduce((n, it) => {
    let k = 0;
    for (let s = 0; s < slotsFor(it); s++) if (isDone(it, s)) k++;
    return n + k;
  }, 0);

  if (!items.length) {
    list.innerHTML = `<li class="empty">Your checklist is empty. Tap <b>Edit</b> to add something.</li>`;
  }

  items.forEach((it, idx) => {
    const li = document.createElement("li");
    const n = slotsFor(it);
    const times = sortedTimes(it);
    const doneCount = [...Array(n).keys()].filter((s) => isDone(it, s)).length;
    const allDone = doneCount === n;
    li.className = "item" + (allDone && !editing ? " done" : "");

    const ic = iconFor(it.title);
    const icon = document.createElement("div");
    icon.className = "ico";
    icon.style.background = ic.bg;
    icon.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${ic.fg}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ic.d}</svg>`;
    li.appendChild(icon);

    const text = document.createElement("div");
    text.className = "text";
    const title = document.createElement("p");
    title.className = "title";
    title.textContent = it.title;
    const meta = document.createElement("p");
    meta.className = "meta";
    if (!times.length) meta.textContent = allDone ? "Done" : "Any time today";
    else if (n === 1) meta.textContent = allDone ? `Done · ${fmtLong(times[0])}` : fmtLong(times[0]);
    else if (allDone) meta.textContent = `All ${n} done`;
    else {
      const next = times.find((t, s) => !isDone(it, s) && t >= nowHM()) || times.find((_, s) => !isDone(it, s));
      meta.textContent = `${doneCount} of ${n} · next ${fmtLong(next)}`;
    }
    text.append(title, meta);
    li.appendChild(text);

    if (editing) {
      const a = document.createElement("div");
      a.className = "edit-actions";
      a.innerHTML =
        `<button aria-label="Move ${esc(it.title)} up"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 15l6-6 6 6"/></svg></button>` +
        `<button aria-label="Move ${esc(it.title)} down"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg></button>` +
        `<button aria-label="Edit ${esc(it.title)}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button>`;
      const [up, down, ed] = a.children;
      up.onclick = () => move(idx, -1);
      down.onclick = () => move(idx, 1);
      ed.onclick = () => openItem(it);
      li.appendChild(a);
    } else {
      const checks = document.createElement("div");
      checks.className = "checks" + (n > 1 ? " multi" : "");
      for (let s = 0; s < n; s++) {
        const b = document.createElement("button");
        const on = isDone(it, s);
        b.className = "check" + (on ? " on" : "");
        b.setAttribute("aria-pressed", on);
        b.setAttribute("aria-label", `${it.title}${times[s] ? " at " + fmtLong(times[s]) : ""}`);
        b.innerHTML = `<span class="dot"></span>`;
        b.onclick = () => toggle(it, s);
        checks.appendChild(b);
      }
      li.appendChild(checks);
    }
    list.appendChild(li);
  });

  $("progress-sub").textContent = total ? `${done} of ${total}` : "";
  $("edit-toggle").textContent = editing ? "Done" : "Edit";
  $("add-item").classList.toggle("hidden", !editing);
  renderCount(total, done);
  renderQuote();
  renderMood();
}

// A day counts as "self-care complete" when every checkbox on the list was ticked.
function renderCount(total, doneToday) {
  lastTotal = total;
  weekCounts[ymd()] = doneToday;
  const counts = { ...weekCounts };
  const full = (d) => total > 0 && (counts[d] || 0) >= total;
  const days = Object.keys(counts).filter(full).length;
  let streak = 0;
  const d = new Date();
  if (!full(ymd(d))) d.setDate(d.getDate() - 1); // today isn't over yet
  while (full(ymd(d))) { streak++; d.setDate(d.getDate() - 1); }
  $("count-days").textContent = days;
  $("count-sub").textContent = days === 0
    ? "Finish your list to start"
    : streak > 1 ? `${streak}-day streak` : full(ymd()) ? "Today's list is done" : "Keep going";
}

function renderQuote() {
  const now = new Date();
  const dayNum = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000) + now.getFullYear() * 366;
  $("quote-text").textContent = QUOTES[dayNum % QUOTES.length];
}

function toggleFeeling(f, on) {
  mood.feelings = on ? [...new Set([...mood.feelings, f])] : mood.feelings.filter((x) => x !== f);
  renderMood(); saveMood();
}

function loadMoodFor(day) {
  const t = moodHistory[day];
  mood = t ? { rating: t.rating, feelings: [...t.feelings] } : { rating: null, feelings: [] };
}
const shiftDay = (key, n) => { const [y, m, d] = key.split("-").map(Number); return ymd(new Date(y, m - 1, d + n)); };
function setMoodDay(day) {
  flushMood();
  moodDay = day === ymd() ? null : day;
  loadMoodFor(day);
  renderMood();
}
$("mood-prev").onclick = () => setMoodDay(shiftDay(moodDay || ymd(), -1));
$("mood-next").onclick = () => setMoodDay(shiftDay(moodDay || ymd(), 1));
$("mood-today").onclick = () => setMoodDay(ymd());

function renderMood() {
  const day = moodDay || ymd();
  const isToday = day === ymd();
  const isYesterday = day === shiftDay(ymd(), -1);
  $("mood-title").textContent = isToday ? "How was today?" : isYesterday ? "How was yesterday?" : `How was ${fmtDay(day, { weekday: "long" })}?`;
  $("mood-day-label").textContent = isToday ? "Today" : isYesterday ? "Yesterday" : fmtDay(day, { weekday: "short", month: "short", day: "numeric" });
  $("mood-next").disabled = isToday;
  $("mood-prev").disabled = day <= shiftDay(ymd(), -MOOD_BACK_DAYS);
  $("mood-today").classList.toggle("hidden", isToday);
  $("mood").classList.toggle("past", !isToday);
  // dropdown options (checkboxes, grouped)
  const groups = $("feel-groups");
  groups.innerHTML = "";
  for (const [name, list] of Object.entries(FEELING_GROUPS)) {
    const g = document.createElement("div");
    g.className = "feel-group";
    g.innerHTML = `<h3>${name}</h3><div class="feel-opts"></div>`;
    for (const f of list) {
      const lab = document.createElement("label");
      lab.className = "feel-opt";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = mood.feelings.includes(f);
      cb.onchange = () => toggleFeeling(f, cb.checked);
      lab.append(cb, document.createTextNode(f));
      g.lastChild.appendChild(lab);
    }
    groups.appendChild(g);
  }
  const n = mood.feelings.length;
  $("feel-summary").textContent = n === 0 ? "How are you feeling?" : `Feeling: ${mood.feelings.slice(0, 3).join(", ")}${n > 3 ? ` +${n - 3}` : ""}`;

  // selected feelings as removable chips
  const chips = $("feelings");
  chips.innerHTML = "";
  for (const f of mood.feelings) {
    const b = document.createElement("button");
    b.className = "chip sel";
    b.setAttribute("aria-label", `Remove ${f}`);
    b.textContent = f + " ";
    const x = document.createElement("span");
    x.textContent = "×";
    b.appendChild(x);
    b.onclick = () => toggleFeeling(f, false);
    chips.appendChild(b);
  }
  const rating = $("rating");
  rating.innerHTML = "";
  for (let v = 1; v <= 5; v++) {
    const f = FACES[v];
    const on = mood.rating === v;
    const b = document.createElement("button");
    b.className = "face" + (on ? " on" : "");
    b.setAttribute("aria-pressed", on);
    b.setAttribute("aria-label", `${v}, ${RATING_LABELS[v]} day`);
    b.innerHTML = `<span class="disc" style="background:${on ? f.fg : f.bg}"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="${on ? "#fff" : f.fg}" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="${f.mouth}"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.4"/></svg></span>${RATING_LABELS[v]}`;
    b.onclick = () => { mood.rating = on ? null : v; renderMood(); saveMood(); };
    rating.appendChild(b);
  }
  const logged = mood.rating || mood.feelings.length;
  $("mood-status").textContent = logged ? "Saved ✓" : "";
}

let pendingMood = null;
function saveMood() {
  const day = moodDay || ymd();
  moodHistory[day] = { rating: mood.rating, feelings: [...mood.feelings] };
  pendingMood = { day, rating: mood.rating, feelings: [...mood.feelings] };
  clearTimeout(saveMood._t);
  saveMood._t = setTimeout(flushMood, 400);
}
// Saves right away (used before switching days, so nothing is lost).
async function flushMood() {
  clearTimeout(saveMood._t);
  if (!pendingMood) return;
  const p = pendingMood; pendingMood = null;
  {
    const { error } = await sb.from("mood_logs").upsert(
      { user_id: user.id, day: p.day, rating: p.rating, feelings: p.feelings, updated_at: new Date().toISOString() },
      { onConflict: "user_id,day" },
    );
    if (error) toast("Couldn't save your mood — check your connection");
  }
}

function setFeelPanel(open) {
  $("feel-panel").classList.toggle("hidden", !open);
  $("feel-btn").setAttribute("aria-expanded", open);
}
$("feel-btn").onclick = () => setFeelPanel($("feel-panel").classList.contains("hidden"));
$("feel-done").onclick = () => setFeelPanel(false);
document.addEventListener("click", (e) => {
  if (!e.target.closest(".multi") && !$("feel-panel").classList.contains("hidden")) setFeelPanel(false);
});

$("mood-time").onchange = async (e) => {
  if (!e.target.value) return;
  await sb.from("settings").upsert({ user_id: user.id, timezone: tz, mood_time: e.target.value });
  toast("Mood reminder set for " + fmtTime(e.target.value));
};

// ---------- actions ----------
async function toggle(it, slot) {
  const day = ymd();
  if (isDone(it, slot)) {
    completions = completions.filter((c) => !(c.item_id === it.id && c.slot === slot));
    render();
    const { error } = await sb.from("completions").delete().match({ item_id: it.id, day, slot });
    if (error) { toast("Couldn't save — check your connection"); await load(); }
  } else {
    completions.push({ item_id: it.id, day, slot });
    render();
    if (navigator.vibrate) navigator.vibrate(15);
    const { error } = await sb.from("completions").insert({ item_id: it.id, day, slot });
    if (error) { toast("Couldn't save — check your connection"); await load(); }
  }
}

async function move(idx, dir) {
  const j = idx + dir;
  if (j < 0 || j >= items.length) return;
  [items[idx], items[j]] = [items[j], items[idx]];
  render();
  await Promise.all(items.map((it, i) => sb.from("items").update({ sort: i }).eq("id", it.id)));
}

$("edit-toggle").onclick = () => { editing = !editing; render(); };
$("add-item").onclick = () => openItem(null);

// ---------- item dialog ----------
function addTimeRow(value = "") {
  const row = document.createElement("div");
  row.className = "time-row";
  row.innerHTML = `<input type="time" required><button type="button" aria-label="Remove time">✕</button>`;
  row.querySelector("input").value = value;
  row.querySelector("button").onclick = () => row.remove();
  $("times").appendChild(row);
}

function openItem(it) {
  editingItem = it;
  $("item-dialog-title").textContent = it ? "Edit item" : "New item";
  $("item-title").value = it?.title || "";
  $("times").innerHTML = "";
  sortedTimes(it || {}).forEach((t) => addTimeRow(t));
  $("delete-item").classList.toggle("hidden", !it);
  $("item-dialog").showModal();
}

$("add-time").onclick = () => addTimeRow("");
$("cancel-item").onclick = () => $("item-dialog").close();

$("item-form").onsubmit = async (e) => {
  e.preventDefault();
  const title = $("item-title").value.trim();
  if (!title) return;
  const times = [...new Set([...$("times").querySelectorAll("input")].map((i) => i.value).filter(Boolean))].sort();
  $("item-dialog").close();
  if (editingItem) {
    const changedTimes = JSON.stringify(sortedTimes(editingItem)) !== JSON.stringify(times);
    await sb.from("items").update({ title, times }).eq("id", editingItem.id);
    // Slots shift when times change, so clear today's checks for this item.
    if (changedTimes) await sb.from("completions").delete().match({ item_id: editingItem.id, day: ymd() });
  } else {
    await sb.from("items").insert({ title, times, sort: items.length });
  }
  await load();
  toast("Saved");
};

$("delete-item").onclick = async () => {
  if (!editingItem) return;
  if (!confirm(`Delete "${editingItem.title}"? Its history will be removed too.`)) return;
  $("item-dialog").close();
  await sb.from("items").delete().eq("id", editingItem.id);
  await load();
  toast("Deleted");
};

// ---------- settings & push ----------
$("open-settings").onclick = () => { refreshNotifUI(); $("settings-msg").textContent = ""; $("settings-dialog").showModal(); };
$("close-settings").onclick = () => $("settings-dialog").close();

let swReg = null;
async function registerSW() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    swReg = await navigator.serviceWorker.register("sw.js");
    await navigator.serviceWorker.ready;
  } catch (e) { console.warn(e); }
  refreshNotifUI();
  return swReg;
}

function b64ToUint8(b64) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function currentSub() {
  if (!swReg) return null;
  return swReg.pushManager.getSubscription();
}

async function refreshNotifUI() {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const status = $("notif-status");
  const btn = $("notif-enable");
  const banner = $("notif-banner");
  if (!supported) {
    status.textContent = "This browser can't receive push notifications. Open the app in Chrome.";
    btn.classList.add("hidden"); banner.classList.add("hidden"); $("notif-test").classList.add("hidden");
    return;
  }
  const sub = await currentSub();
  const perm = Notification.permission;
  if (perm === "denied") {
    status.textContent = "Blocked. Allow notifications for this site in Chrome's site settings.";
    btn.classList.add("hidden");
  } else if (sub && perm === "granted") {
    status.textContent = "On — you'll get a nudge at each reminder time.";
    btn.textContent = "Turn off";
    btn.classList.remove("hidden");
  } else {
    status.textContent = "Off";
    btn.textContent = "Turn on";
    btn.classList.remove("hidden");
  }
  const on = !!sub && perm === "granted";
  $("notif-test").classList.toggle("hidden", !on);
  banner.classList.toggle("hidden", on || perm === "denied");
}

async function enablePush() {
  const reg = swReg || (await registerSW());
  if (!reg) return toast("Notifications aren't supported here");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") { refreshNotifUI(); return toast("Notifications not allowed"); }
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(VAPID_PUBLIC) });
  const j = sub.toJSON();
  const { error } = await sb.from("push_subscriptions").upsert(
    { user_id: user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth },
    { onConflict: "endpoint" },
  );
  if (error) toast("Couldn't save reminder settings"); else toast("Reminders are on 🔔");
  refreshNotifUI();
}

async function disablePush() {
  const sub = await currentSub();
  if (sub) {
    await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe();
  }
  toast("Reminders are off");
  refreshNotifUI();
}

$("notif-enable").onclick = async () => ((await currentSub()) && Notification.permission === "granted" ? disablePush() : enablePush());
$("banner-enable").onclick = enablePush;

$("notif-test").onclick = async () => {
  const msg = $("settings-msg");
  msg.className = "msg";
  msg.textContent = "Sending…";
  const { data: { session } } = await sb.auth.getSession();
  try {
    const r = await fetch(`${SUPABASE_URL}/functions/v1/send-reminders?test=1`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_KEY },
    });
    const j = await r.json();
    if (j.sent > 0) { msg.className = "msg ok"; msg.textContent = "Sent! It should appear in a few seconds."; }
    else msg.textContent = "Nothing was sent. Try turning reminders off and on again.";
  } catch {
    msg.textContent = "Couldn't reach the reminder service.";
  }
};

// ---------- insights ----------
const ratingWord = (r) => RATING_LABELS[Math.min(5, Math.max(1, Math.round(r)))];
const daysBack = (n, offset = 0) => [...Array(n).keys()].map((i) => {
  const d = new Date(); d.setDate(d.getDate() - offset - (n - 1 - i)); return ymd(d);
});
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const fmtDay = (key, opts = { month: "short", day: "numeric" }) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
};

for (const b of document.querySelectorAll("#range button")) {
  b.onclick = () => {
    insightRange = Number(b.dataset.r);
    for (const x of document.querySelectorAll("#range button")) x.classList.toggle("on", x === b);
    renderInsights();
  };
}

function renderInsights() {
  const n = insightRange;
  const days = daysBack(n);
  const prevDays = daysBack(n, n);
  const ratings = days.map((d) => moodHistory[d]?.rating ?? null);
  const cur = avg(ratings.filter((r) => r != null));
  const prev = avg(prevDays.map((d) => moodHistory[d]?.rating).filter((r) => r != null));
  const logged = days.filter((d) => moodHistory[d] && (moodHistory[d].rating || moodHistory[d].feelings.length)).length;

  // tiles
  $("t-avg").textContent = cur == null ? "–" : cur.toFixed(1);
  $("t-avg-sub").textContent = cur == null ? "No ratings yet" : `${ratingWord(cur)} on average`;
  const trend = $("t-trend");
  trend.className = "tile-num";
  if (cur == null || prev == null) {
    trend.textContent = "–";
    $("t-trend-sub").textContent = "Needs more check-ins";
  } else {
    const diff = prev - cur; // lower rating = better day
    if (Math.abs(diff) < 0.25) { trend.textContent = "Steady"; $("t-trend-sub").textContent = `About the same as the ${n} days before`; }
    else if (diff > 0) { trend.textContent = "↑ Better"; trend.classList.add("up"); $("t-trend-sub").textContent = `${diff.toFixed(1)} better than the ${n} days before`; }
    else { trend.textContent = "↓ Harder"; trend.classList.add("down"); $("t-trend-sub").textContent = `${(-diff).toFixed(1)} harder than the ${n} days before`; }
  }
  $("t-logged").textContent = logged;
  $("t-logged-sub").textContent = `of the last ${n} days`;

  $("chart-title").textContent = `How your days have felt, last ${n} days`;
  drawMoodChart(days, ratings);
  renderCalendar();

  // list view (table) for the chart
  const rows = days.slice().reverse().filter((d) => moodHistory[d]?.rating || moodHistory[d]?.feelings.length);
  $("mood-table").innerHTML = rows.length
    ? `<table><tr><th>Day</th><th>Rating</th><th>Feelings</th></tr>${rows.map((d) => {
        const m = moodHistory[d];
        return `<tr><td>${esc(fmtDay(d, { weekday: "short", month: "short", day: "numeric" }))}</td><td>${m.rating ? `${m.rating} · ${RATING_LABELS[m.rating]}` : "–"}</td><td>${esc(m.feelings.join(", ") || "–")}</td></tr>`;
      }).join("")}</table>`
    : `<p class="empty-note">No check-ins in this period yet.</p>`;

  // feelings mix + top feelings
  const tally = (ds) => {
    const byFeeling = {}, byGroup = { Good: 0, Tense: 0, Low: 0 };
    for (const d of ds) for (const f of moodHistory[d]?.feelings || []) {
      byFeeling[f] = (byFeeling[f] || 0) + 1;
      const g = groupOf(f); if (g) byGroup[g]++;
    }
    return { byFeeling, byGroup, total: Object.values(byGroup).reduce((a, b) => a + b, 0) };
  };
  const t = tally(days), tp = tally(prevDays);
  const order = ["Good", "Tense", "Low"];
  const pct = (g, x) => (x.total ? Math.round((x.byGroup[g] / x.total) * 100) : 0);
  if (!t.total) {
    $("mix").innerHTML = "";
    $("mix-legend").innerHTML = `<p class="empty-note">Pick feelings in your evening check-in to see your mix here.</p>`;
    $("mix-compare").textContent = "";
    $("top-feelings").innerHTML = `<p class="empty-note">Nothing here yet.</p>`;
  } else {
    $("mix").innerHTML = order.filter((g) => t.byGroup[g]).map((g) =>
      `<i style="flex:${t.byGroup[g]};background:${GROUP_COLORS[g]}" title="${g} ${pct(g, t)}%"></i>`).join("");
    $("mix-legend").innerHTML = order.map((g) =>
      `<span><i style="background:${GROUP_COLORS[g]}"></i>${g} ${pct(g, t)}%</span>`).join("");
    $("mix-compare").textContent = tp.total
      ? `The ${n} days before: Good ${pct("Good", tp)}%, Tense ${pct("Tense", tp)}%, Low ${pct("Low", tp)}%.`
      : "";
    const top = Object.entries(t.byFeeling).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const max = top[0][1];
    $("top-feelings").innerHTML = top.map(([f, c]) =>
      `<div class="bar-row"><span class="name">${esc(f)}</span><div class="bar-track"><div class="bar-fill" style="width:${(c / max) * 100}%;background:${GROUP_COLORS[groupOf(f)] || "#8f9cab"}" title="${esc(f)}: ${c} days"></div></div><span class="val">${c} day${c > 1 ? "s" : ""}</span></div>`).join("");
  }

  // does finishing the list go with better days?
  const full = (d) => lastTotal > 0 && (weekCounts[d] || 0) >= lastTotal;
  const withList = days.filter((d) => full(d) && moodHistory[d]?.rating).map((d) => moodHistory[d].rating);
  const without = days.filter((d) => !full(d) && moodHistory[d]?.rating).map((d) => moodHistory[d].rating);
  const box = $("list-insight");
  if (withList.length >= 2 && without.length >= 2) {
    const a = avg(withList), b = avg(without);
    const better = a < b - 0.2, worse = a > b + 0.2;
    box.innerHTML = `<h2>Self-care and your mood</h2>
      <p>On days you finished your list, your average day was <b>${a.toFixed(1)} (${ratingWord(a)})</b>.</p>
      <p>On other days, it was <b>${b.toFixed(1)} (${ratingWord(b)})</b>.</p>
      <p class="note">${better ? "Your self-care days tend to feel better. Keep it up." : worse ? "No clear boost yet. That's okay; patterns take time to show." : "About the same so far. Patterns take time to show."}</p>`;
  } else {
    box.innerHTML = `<h2>Self-care and your mood</h2><p class="note">Keep checking in. After a few days with and without a finished list, you'll see whether self-care days feel better.</p>`;
  }
}

// ---------- mood calendar ----------
// Diverging scale: blues for good days, gray for okay, oranges for hard days (checked for color-blind separation).
const CAL_COLORS = { 1: "#2c4f86", 2: "#6f8fc4", 3: "#bcc3cc", 4: "#d9834a", 5: "#b5452f" };
let calMonth = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })();
let calSelected = null;

$("cal-prev").onclick = () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); calSelected = null; renderCalendar(); };
$("cal-next").onclick = () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); calSelected = null; renderCalendar(); };

function renderCalendar() {
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  const today = ymd();
  const now = new Date();
  $("cal-title").textContent = calMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  $("cal-next").disabled = y === now.getFullYear() && m === now.getMonth();
  const oldest = new Date(); oldest.setDate(oldest.getDate() - 180);
  $("cal-prev").disabled = new Date(y, m, 1) <= new Date(oldest.getFullYear(), oldest.getMonth(), 1);

  const grid = $("cal-grid");
  grid.innerHTML = "";
  const firstDow = new Date(y, m, 1).getDay();
  for (let i = 0; i < firstDow; i++) { const b = document.createElement("span"); b.className = "cal-blank"; grid.appendChild(b); }
  const daysIn = new Date(y, m + 1, 0).getDate();
  const fullList = (d) => lastTotal > 0 && (weekCounts[d] || 0) >= lastTotal;

  for (let dnum = 1; dnum <= daysIn; dnum++) {
    const key = ymd(new Date(y, m, dnum));
    const md = moodHistory[key];
    const r = md?.rating;
    const future = key > today;
    const b = document.createElement("button");
    b.className = "cal-day" + (r ? " rated" : "") + (r === 3 ? " light" : "") + (future ? " future" : "") +
      (key === today ? " today" : "") + (key === calSelected ? " sel" : "");
    if (r) b.style.background = CAL_COLORS[r];
    b.textContent = dnum;
    if (!future && fullList(key)) { const dot = document.createElement("span"); dot.className = "done-dot"; b.appendChild(dot); }
    const label = fmtDay(key, { weekday: "long", month: "long", day: "numeric" });
    b.setAttribute("aria-label", `${label}: ${r ? `${RATING_LABELS[r]} day` : "no check-in"}${fullList(key) ? ", list finished" : ""}`);
    if (future) b.disabled = true;
    else b.onclick = () => { calSelected = calSelected === key ? null : key; renderCalendar(); };
    grid.appendChild(b);
  }

  $("cal-legend").innerHTML = [1, 2, 3, 4, 5].map((v) =>
    `<span><i style="background:${CAL_COLORS[v]}"></i>${RATING_LABELS[v]}</span>`).join("") +
    `<span class="dotkey"><i></i>List done</span>`;

  const det = $("cal-detail");
  if (!calSelected) { det.innerHTML = ""; return; }
  const md = moodHistory[calSelected];
  const when = esc(fmtDay(calSelected, { weekday: "long", month: "long", day: "numeric" }));
  const listLine = fullList(calSelected) ? "Finished your self-care list." : (weekCounts[calSelected] ? `Checked off ${weekCounts[calSelected]} of ${lastTotal}.` : "No checklist items ticked.");
  det.innerHTML = md && (md.rating || md.feelings.length)
    ? `<b>${when}</b><br>${md.rating ? `${md.rating} · ${RATING_LABELS[md.rating]} day` : "No rating"}${md.feelings.length ? `<br>Feeling: ${esc(md.feelings.join(", "))}` : ""}<br><span class="note">${listLine}</span>`
    : `<b>${when}</b><br>No mood check-in this day.<br><span class="note">${listLine}</span>`;
  if (calSelected >= shiftDay(ymd(), -MOOD_BACK_DAYS)) {
    const has = md && (md.rating || md.feelings.length);
    const btn = document.createElement("button");
    btn.className = "btn small primary";
    btn.textContent = has ? "Edit this check-in" : "Add a check-in for this day";
    const day = calSelected;
    btn.onclick = () => {
      setMoodDay(day);
      show("today");
      requestAnimationFrame(() => $("mood").scrollIntoView({ behavior: "smooth", block: "start" }));
    };
    det.appendChild(document.createElement("br"));
    det.appendChild(btn);
  }
}

function drawMoodChart(days, ratings) {
  const svg = $("mood-chart");
  const W = svg.clientWidth || 340, H = 210;
  const pad = { l: 64, r: 10, t: 10, b: 24 };
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const x = (i) => pad.l + (days.length === 1 ? iw / 2 : (i / (days.length - 1)) * iw);
  const y = (r) => pad.t + ((r - 1) / 4) * ih; // 1 (Great) at top
  // 7-day rolling average over logged days
  const roll = ratings.map((_, i) => avg(ratings.slice(Math.max(0, i - 6), i + 1).filter((r) => r != null)));
  let s = "";
  for (const r of [1, 2, 3, 4, 5]) {
    s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(r)}" y2="${y(r)}" stroke="#dfe5ef" stroke-width="1"/>`;
    s += `<text x="${pad.l - 8}" y="${y(r) + 4}" text-anchor="end" font-size="11" fill="#5d7790">${r} ${RATING_LABELS[r]}</text>`;
  }
  const ticks = days.length <= 7 ? days.map((_, i) => i) : [0, Math.floor((days.length - 1) / 2), days.length - 1];
  for (const i of ticks) {
    const anchor = i === 0 ? "start" : i === days.length - 1 ? "end" : "middle";
    s += `<text x="${x(i)}" y="${H - 6}" text-anchor="${anchor}" font-size="11" fill="#5d7790">${esc(days.length <= 7 ? fmtDay(days[i], { weekday: "short" }) : fmtDay(days[i]))}</text>`;
  }
  // average line (breaks where there's no data yet)
  let path = "", pen = false;
  roll.forEach((r, i) => { if (r == null) { pen = false; return; } path += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(r).toFixed(1)}`; pen = true; });
  // daily dots
  ratings.forEach((r, i) => { if (r != null) s += `<circle cx="${x(i)}" cy="${y(r)}" r="4" fill="#9db2d6" stroke="#fff" stroke-width="2"/>`; });
  s += `<path d="${path}" fill="none" stroke="#2c4f86" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  s += `<line id="xhair" y1="${pad.t}" y2="${pad.t + ih}" stroke="#9fb3c8" stroke-width="1" visibility="hidden"/>`;
  s += `<rect x="${pad.l}" y="0" width="${iw}" height="${H}" fill="transparent" id="hit"/>`;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = s;
  if (!ratings.some((r) => r != null)) {
    svg.innerHTML += `<text x="${pad.l + iw / 2}" y="${H / 2}" text-anchor="middle" font-size="13" fill="#5d7790">No ratings in this period yet</text>`;
  }

  // hover / touch tooltip
  const tip = $("tip"), hit = svg.querySelector("#hit"), xh = svg.querySelector("#xhair");
  const move = (ev) => {
    const pt = ev.touches ? ev.touches[0] : ev;
    const rect = svg.getBoundingClientRect();
    const px = ((pt.clientX - rect.left) / rect.width) * W;
    const i = Math.max(0, Math.min(days.length - 1, Math.round(((px - pad.l) / iw) * (days.length - 1))));
    const m = moodHistory[days[i]];
    xh.setAttribute("x1", x(i)); xh.setAttribute("x2", x(i)); xh.setAttribute("visibility", "visible");
    tip.innerHTML = `<b>${esc(fmtDay(days[i], { weekday: "short", month: "short", day: "numeric" }))}</b><br>` +
      (m?.rating ? `Day: ${m.rating} · ${RATING_LABELS[m.rating]}` : "No rating") +
      (roll[i] != null ? `<br>7-day avg: ${roll[i].toFixed(1)}` : "") +
      (m?.feelings?.length ? `<br>${esc(m.feelings.join(", "))}` : "");
    tip.classList.remove("hidden");
    const left = (x(i) / W) * rect.width;
    tip.style.left = Math.min(rect.width - tip.offsetWidth, Math.max(0, left - tip.offsetWidth / 2)) + "px";
  };
  const leave = () => { tip.classList.add("hidden"); xh.setAttribute("visibility", "hidden"); };
  hit.addEventListener("mousemove", move);
  hit.addEventListener("touchstart", move, { passive: true });
  hit.addEventListener("touchmove", move, { passive: true });
  hit.addEventListener("mouseleave", leave);
  hit.addEventListener("touchend", () => setTimeout(leave, 1500));
}
window.addEventListener("resize", () => { if (!$("insights").classList.contains("hidden")) renderInsights(); });

// Refresh when the app comes back to the foreground (new day, changes elsewhere)
document.addEventListener("visibilitychange", () => { if (!document.hidden && user) load(); });

// Initial session
const { data: { session } } = await sb.auth.getSession();
if (!session) show("auth");
