// Public page: reads data/watch.json from the same folder and draws it with text nodes only.
const TITLE = "散熱與模組化資料中心情報";
const LEAD_REPORT = "https://sourceblue.com/news-insights";
const OLD_NEWS = "/thermal/news.html";
const TYPES = { Rule: "最終規則", "Proposed Rule": "提案", Notice: "公告", "Presidential Document": "總統文件" };
const KINDS = { standards: "標準", rules: "公報" };

const arr = (x) => (Array.isArray(x) ? x : []);
const text = (x) => (typeof x === "string" ? x : "");
const isDay = (s) => /^\d{4}-\d\d-\d\d/.test(text(s));
const md = (s) => (isDay(s) ? s.slice(5, 10) : "");

export function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (!v) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c) node.appendChild(c);
  return node;
}
const line = (t, cls) => (t ? el("p", { class: cls, text: t }) : null);
const link = (href, label) => (/^https?:\/\//i.test(text(href))
  ? el("a", { href, target: "_blank", rel: "noopener noreferrer", text: label })
  : el("span", { text: label }));
const tags = (x) => arr(x).map((t) => el("span", { class: "tag", text: t }));
const cards = (items) => el("ul", { class: "cards" }, items);
const card = (...children) => el("li", {}, ...children);

/** Today in Taipei, `YYYY-MM-DD`, whatever the device's own zone is. */
export const taipeiToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA",
  { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
const count = (x) => (Number.isInteger(x) && x > 0 ? x : 0);
const left = (n) => (n === 0 ? "今天" : `還有 ${n} 天`);

function variants(r) {
  const all = arr(r.variants);
  return all.length < 2 ? "" : `同案共 ${all.length} 個${all.length > 8 ? "，例如 " : "："}${all.slice(0, 8).join("、")}`;
}

// the date sentence and the same-case list: open where there is room, one tap away on a phone
const roomy = () => typeof matchMedia === "function" && matchMedia("(min-width:640px)").matches;
const RELATIVE = "另有相對期限（例如聽證後幾天），請開原文";

// what the reader has opened or closed (by name) outlives a redraw; anything new gets its usual state
let opened = new Map();
const fold = (name, cls, open, ...children) => el("details",
  { class: cls, "data-k": name, open: (opened.has(name) ? opened.get(name) : open) ? "open" : null }, ...children);

function detail(chips, r, quote, where) {
  const same = variants(r);
  const label = [quote && "日期原句", same && `同案 ${arr(r.variants).length} 個`].filter(Boolean).join("・");
  if (!label) return chips.length ? el("p", {}, chips) : null;
  return fold([where, r.url, r.date, r.kind].join("|"), "more", roomy(),
    el("summary", {}, chips, el("span", { text: label })),
    line(same, "note"), line(quote && `日期原句：${quote}`, "note"));
}

function section(title, ...body) {
  return el("section", { class: "cell" }, el("h2", { text: title }), ...body);
}

function header(d, today) {
  const rules = d.rules_read_on, standards = d.standards_read_on;
  let warn = null;
  if (!isDay(rules)) warn = "公報還沒有完整讀到過，內容可能漏列";
  else if (daysBetween(rules, today) > 2) warn = `資料停在 ${md(rules)}，之後的新公告可能漏列`;
  const unread = count(d.standards_unread), partial = count(d.dates_partial);
  return el("header", { class: "cell" },
    el("h1", { text: TITLE }),
    line(`公報最後讀到 ${md(rules) || "（尚無）"}`, "dates"),
    line(`標準版本：自動查的最舊一項讀到 ${md(standards) || "（尚無）"}${unread ? `，${unread} 項讀不到` : ""}`, "dates"),
    line("關稅與進出口只涵蓋美國", "note"),
    line(warn, "warn"),
    line(partial && `有 ${partial} 則公報只讀到部分日期，期限請開原文`, "warn"),
    Object.entries(d.stale_since || {}).filter(([k]) => KINDS[k] && !(k === "rules" && warn)).map(([k, at]) =>
      line(`${KINDS[k]}${isDay(at) ? `停在 ${md(at)}` : "還沒讀到過"}，可能漏列`, "warn")));
}

function upcoming(d, today) {
  const rows = arr(d.upcoming).filter((r) => isDay(r.date) && r.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const body = rows.map((r) => card(
    el("p", { class: "when" }, el("strong", { text: r.date }), el("span", { text: left(daysBetween(today, r.date)) }),
      text(r.kind) ? el("span", { class: "muted", text: r.kind }) : null),
    el("div", {},
      el("div", {}, link(r.url, text(r.title) || "看原文")),
      detail(tags([...arr(r.focus), ...(r.manual ? ["人工維護"] : [])]), r, text(r.dates), "upcoming"),
      line(r.relative === true && RELATIVE, "note"))));
  const behind = !isDay(d.rules_read_on) || daysBetween(d.rules_read_on, today) > 2;
  return section("近期日期（45 天內）", body.length ? el("ul", { class: "timeline" }, body)
    : line(behind ? "公報沒有讀全，這裡可能漏列" : "未來 45 天沒有已知日期", "note"));
}

const statusText = (s) => {
  const last = md(s.ok_at) ? `上次讀到 ${md(s.ok_at)}` : "還沒成功讀到過";
  if (s.status === "changed") return `改版（${md(s.changed_on) || "近期"}）`;
  if (s.status === "same") return `沒變（${last}）`;
  if (s.status === "unreadable") return `讀不到（${last}）`;
  if (s.status === "manual") return `要人工看：${text(s.why) || "原因未註明"}`;
  return "尚未檢查";
};

const standard = (s) => card(
  el("div", {}, link(s.url, text(s.label) || "看原文")),
  line(text(s.value)),
  line(text(s.prev) && `${md(s.changed_on)} 改版：${s.prev} → ${text(s.value)}`, "note"),
  el("p", {}, el("span", { class: `status ${text(s.status) || "never"}`, text: statusText(s) })));

function changes(d) {
  const rows = arr(d.changes), unread = arr(d.standards).filter((s) => s.status === "unreadable").length;
  return section("近 30 天改版的標準",
    rows.length ? cards(rows.map(standard)) : null,
    unread ? line(`有 ${unread} 項讀不到，可能漏列`, "warn") : null,
    !rows.length && !unread ? line((d.stale_since || {}).standards !== undefined
      ? "標準監看停擺，這裡可能漏列" : "近 30 天沒有讀到改版", "note") : null);
}

function notice(r) {
  const judged = [isDay(r.effective_on) && `生效 ${r.effective_on}`,
    isDay(r.comments_close_on) && `意見截止 ${r.comments_close_on}`].filter(Boolean).join("・");
  const quote = text(r.dates);
  return card(
    line([r.publication_date, r.label, TYPES[r.type] || r.type].filter(Boolean).join("・"), "note"),
    el("div", {}, link(r.url, text(r.title) || "看原文")),
    line(judged),
    line(!judged && !/\d{4}/.test(quote) && "沒有列出日期，生效日請開原文", "note"),
    line(r.relative === true && RELATIVE, "note"),
    detail(tags(r.focus), r, judged ? "" : quote.length > 160 ? `${quote.slice(0, 160)}…` : quote, "rules"));
}

function rules(d) {
  const all = arr(d.rules), hit = all.filter((r) => arr(r.focus).length), rest = all.filter((r) => !arr(r.focus).length);
  const excluded = Number.isFinite(d.rules_excluded) ? d.rules_excluded : 0;
  return section("新規與提案",
    line("美國聯邦公報，近 60 天", "note"),
    hit.length ? cards(hit.map(notice)) : null,
    rest.length ? fold("rest", "", false, el("summary", { text: `其他 ${rest.length} 則` }), cards(rest.map(notice))) : null,
    all.length ? null : line("沒有讀到相關公告", "note"),
    line(`另排除 ${excluded} 則（外貿區、例行公告等）`, "note"));
}

function standards(d) {
  const groups = new Map();
  for (const s of arr(d.standards)) {
    const g = text(s.group) || "其他";
    groups.set(g, [...(groups.get(g) || []), s]);
  }
  // one closed row per group; what needs a look is counted on the row itself
  const summary = (g, rows) => {
    const n = (status) => rows.filter((s) => s.status === status).length;
    const unread = n("unreadable");
    return `${g}（${rows.length} 項・改版 ${n("changed")}・要人工看 ${n("manual")}${unread ? `・讀不到 ${unread}` : ""}）`;
  };
  return section("標準版本", [...groups].map(([g, rows]) =>
    fold(`group|${g}`, "", false, el("summary", { text: summary(g, rows) }), cards(rows.map(standard)))),
  groups.size ? null : line("還沒有標準清單", "note"));
}

function footer() {
  return el("footer", {},
    el("p", {}, el("span", { text: "設備交期請看原報告：" }), link(LEAD_REPORT, "SourceBlue 季度成本報告")),
    el("p", {}, el("a", { href: OLD_NEWS, text: "新聞（舊版，停在 11-24）" })),
    el("p", {}, el("span", { text: "資料來源：" }), link("https://www.federalregister.gov/", "美國聯邦公報"),
      el("span", { text: "、各標準機構頁面（見每一項的連結）" })),
    line("這不是法律或採購建議。"));
}

/** Every summary and link, named by the block it is in, what it is, and its turn among the same ones there. */
function stops(root) {
  const out = new Map();
  [...root.children].forEach((block, i) => ["summary", "a"].forEach((tag) => {
    for (const node of block.getElementsByTagName(tag)) {
      const what = `${i}|${tag === "a" ? node.getAttribute("href") : node.parentNode.getAttribute("data-k")}`;
      let turn = 0;
      while (out.has(`${what}|${turn}`)) turn += 1;
      out.set(`${what}|${turn}`, node);
    }
  }));
  return out;
}

export function render(root, data, today = taipeiToday(), kept = new Map()) {
  opened = kept;
  root.textContent = "";
  for (const part of [header(data, today), upcoming(data, today), changes(data), rules(data), standards(data), footer()]) {
    root.appendChild(part);
  }
}

/** The page on screen. `resume` reads again after a day change or an hour; a failed read never empties it. */
export function watcher(root, get = fetch, clock = () => new Date()) {
  let shown = null, seen = "", day = "", at = 0, notice = null, busy = false;
  const draw = (today) => {
    if (notice) root.removeChild(notice);
    notice = null;
    const [held] = [...stops(root)].find(([, node]) => node === document.activeElement) || [];
    render(root, shown, today, new Map([...root.getElementsByTagName("details")]
      .map((d) => [d.getAttribute("data-k"), d.getAttribute("open") !== null])));
    if (held) stops(root).get(held)?.focus({ preventScroll: true });
    day = today;
  };
  const say = (t) => { // the box first, then its words: a screen reader reads what changes inside it
    const box = el("p", { class: "warn offline", role: "status" });
    root.insertBefore(box, root.firstChild);
    box.textContent = t;
    return box;
  };
  async function load() {
    if (busy) return;
    busy = true;
    try {
      const res = await get("data/watch.json", { cache: "no-cache" });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json(), raw = JSON.stringify(data), today = taipeiToday(clock());
      if (raw !== seen || today !== day) { // unchanged: leave the screen, and what is opened on it, alone
        shown = data;
        draw(today);
        seen = raw;
      } else if (notice) {
        root.removeChild(notice);
        notice = null;
      }
      at = +clock();
    } catch {
      if (!shown) {
        root.textContent = "";
        say("現在讀不到資料，請稍後重新整理頁面。");
      } else {
        const today = taipeiToday(clock());
        if (today !== day) draw(today); // the old data, with the days counted from today
        if (!notice) notice = say("現在讀不到新資料，畫面上是先前讀到的內容。");
      }
    } finally {
      busy = false;
    }
  }
  const resume = () => (shown && taipeiToday(clock()) === day && clock() - at <= 3600000 ? Promise.resolve() : load());
  return { load, resume };
}

if (typeof window !== "undefined") {
  const page = watcher(document.getElementById("app"));
  page.load();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") page.resume(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) page.resume(); });
}
