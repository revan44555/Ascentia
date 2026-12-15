"use strict";
function planLine(todayTrades, weekTrades) {
  const tg = l => unitize(l).filter(t => t.plan === "evet" || t.plan === "hayır");
  const tt = tg(todayTrades),
    y = tt.filter(t => t.plan === "evet").length;
  const a = adherence(todayTrades);
  if (a != null) return Math.round(a) + "%";
  const w = adherence(weekTrades);
  if (w != null)
    return "Hafta %" + Math.round(w) + (tt.length ? " · bugün " + y + "/" + tt.length : "");
  if (tt.length) return "Bugün " + y + "/" + tt.length;
  return `<a href="#/trades" class="plan-cta">Etiketle</a>`;
}
function bigMoney(n) {
  const s = money(n),
    i = s.lastIndexOf(",");
  return i < 0 ? s : s.slice(0, i) + `<span class="cents">${s.slice(i)}</span>`;
}
function plHidden() {
  return lsGet("tj_hidepl") === "1";
}
const MARK = `<svg class="brand-mark" viewBox="0 0 36 36" aria-hidden="true"><path d="M4 30 14 18l6 4 10-14" fill="none" stroke="#ffc62b" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 9V2l-9 3.5L30 9z" fill="#fff"/></svg>`;
const EYE = hidden =>
  `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${hidden ? '<path d="M3 3l18 18M10.6 6.1A9.7 9.7 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.7M6.6 6.7C3.9 8.4 2 12 2 12s4 7 10 7a9.6 9.6 0 0 0 4.4-1"/>' : '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'}</svg>`;
const todayTitle = () =>
  new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" });
function viewHome() {
  if (!state.trades.length) {
    return `<div class="empty-hero">
<svg class="mark" viewBox="0 0 120 40" aria-hidden="true"><path class="draw" pathLength="1" d="M2 36 18 27 28 31 46 16 58 23 76 12 88 17 112 3"/><path d="M112 4V-4l-9 4z" fill="#fff"/></svg>
<p class="eyebrow" lang="en">Ascentia</p>
<h1>Bugünü yaz.</h1>
<p class="sub">Her işlem rotanda bir adım. Risk, R ve duygu bu cihazda kalır, sunucuya gitmez.</p>
<div class="acts">
<a href="#/add" class="btn lg primary">İlk işlemi kaydet</a>
<a href="#/more/data" class="btn lg secondary">CSV veya yedekten içe aktar</a>
</div></div>`;
  }
  const trades = filterAccount(state.trades, state.filterAccountId);
  const today = todayStamp(),
    week = weekStartStamp();
  const todayTrades = trades.filter(t => closedAt(t).startsWith(today));
  const weekTrades = trades.filter(t => closedAt(t) >= week);
  const todayNet = todayTrades.reduce((s, t) => s + (pnl(t) ?? 0), 0);
  const weekSum = summarize(weekTrades);
  const leak = topLeak(trades),
    best = bestSetup(trades);
  const hide = plHidden();
  const recent = trades
    .filter(t => t.exit != null)
    .sort((a, b) => byTime(b.date, a.date))
    .slice(0, 5);
  const opens = trades.filter(t => t.exit == null).sort((a, b) => byTime(a.date, b.date));
  const stat = (name, value, wide) =>
    `<div${wide ? ' class="wide"' : ""}><dt>${name}</dt><dd>${value}</dd></div>`;
  return `<div class="stack home-view${hide ? " pl-hide" : ""}">
<section class="wall">
<header class="home-page-h"><div class="brand-lockup">${MARK}<span class="brand-name">Ascentia</span></div><div class="home-tools"><button type="button" class="home-settings" data-act="hidepl" aria-pressed="${hide}" aria-label="${hide ? "P&amp;L göster" : "P&amp;L gizle"}">${EYE(hide)}</button><a href="#/more" class="home-settings" aria-label="Ayarlar"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2.4"/><circle cx="8" cy="17" r="2.4"/></svg></a></div></header>
<p class="wall-date">${esc(todayTitle())}</p>
<h2>Bugün gerçekleşen</h2>
<p class="big blur-pl ${todayNet > 0 ? "up" : todayNet < 0 ? "dn" : "muted"}">${todayTrades.some(t => pnl(t) != null) ? bigMoney(todayNet) : "—"}</p>
${routeProfile(trades)}
</section>
${state.memoryOnly ? `<div class="card notice">Depolama kullanılamıyor. Veriler yalnızca bu oturumda durur.</div>` : ""}
<div class="home-cols">
<div class="home-side stack4">
<dl class="gear">
${stat("Bugün işlem", todayTrades.length)}
${stat("Hafta", `<span class="blur-pl ${pnlClass(weekSum.net)}">${money(weekSum.net)}</span>`)}
${stat("Plan uyumu", planLine(todayTrades, weekTrades), true)}
${best && best.net > 0 ? stat("En iyi setup", `${esc(best.key)} <span class="blur-pl ${pnlClass(best.net)}">${money(best.net)}</span>`, true) : ""}
${leak ? stat("En büyük sızıntı", `${esc(leak.key)} <span class="blur-pl dn">${money(leak.net)}</span>`, true) : ""}
</dl>
${Core.fill("home.cards", { trades, todayTrades, weekTrades })}
</div>
<div class="home-main stack">
${opens.length ? `<div class="gap2"><h2 class="h2t">Açık pozisyonlar (${opens.length})</h2>${opens.map(tradeCard).join("")}</div>` : ""}
<div class="gap2">
<div class="sechead"><h2 class="h2t">Son işlemler</h2><a href="#/trades" class="more-link">Tümünü gör</a></div>
${recent.length ? recent.map(tradeCard).join("") : `<p class="blank">Kapanmış işlem henüz yok.</p>`}
</div>
</div>
</div>
${state.file === "need" ? `<div class="card notice"><p><b>Otomatik kaydetme duraklatıldı</b></p><p class="muted">${esc(state.fileName)} dosyasına yazmak için izin ver.</p><button type="button" class="btn lg secondary" style="margin-top:12px" data-act="fileresume">Devam et</button></div>` : ""}
${Core.fill("home.bottom", { trades })}
</div>`;
}

const listState = { q: "", side: "", result: "", limit: 20 };
function filteredTrades() {
  let list = filterAccount(state.trades, state.filterAccountId).filter(inRange);
  const needle = listState.q.trim().toLowerCase();
  if (needle) {
    const nu = listState.q
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, ""),
      al = ALIAS[nu] ? ALIAS[nu].toLowerCase() : "";
    list = list.filter(t => {
      const h = [t.symbol, t.setup, t.emo, t.mist, t.notes].join(" ").toLowerCase();
      return h.includes(needle) || (al && h.includes(al));
    });
  }
  if (listState.side) list = list.filter(t => t.dir === listState.side);
  if (listState.result === "open") list = list.filter(t => t.exit == null);
  if (listState.result === "win") list = list.filter(t => (pnl(t) ?? 0) > 0);
  if (listState.result === "loss") list = list.filter(t => (pnl(t) ?? 0) < 0);
  return list.slice().sort((a, b) => byTime(b.date, a.date));
}
const dayLabel = stamp => {
  const d = new Date(stamp.slice(0, 10) + "T00:00");
  return Number.isNaN(d.getTime())
    ? "Tarihsiz"
    : d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
};
/** Açılış gününe göre başlıklar; başlıktaki toplam süzülmüş listenin tamamından (yalnız görünenlerden değil). */
function dayGroups(list, limit) {
  const nets = new Map();
  for (const t of list) {
    const day = t.date.slice(0, 10),
      p = pnl(t);
    if (p != null) nets.set(day, (nets.get(day) || 0) + p);
  }
  const groups = [];
  for (const t of list.slice(0, limit)) {
    const day = t.date.slice(0, 10);
    if (!groups.length || groups[groups.length - 1].day !== day) groups.push({ day, items: [] });
    groups[groups.length - 1].items.push(t);
  }
  return groups
    .map(({ day, items }) => {
      const net = nets.get(day);
      return `<section class="day-group"><h2 class="day-h"><span>${esc(dayLabel(day))}</span><span class="${net == null ? "muted" : pnlClass(net)}">${net == null ? "açık" : money(net)}</span></h2>${items.map(tradeCard).join("")}</section>`;
    })
    .join("");
}
function tradesListHtml() {
  const list = filteredTrades();
  if (!list.length)
    return state.trades.length
      ? `<p class="blank">Eşleşen işlem yok. Aramayı ya da filtreleri gevşet.</p>`
      : `<div class="blank"><p>Henüz işlem yok.</p><a class="btn primary" href="#/add">İlk işlemini kaydet</a></div>`;
  return `${dayGroups(list, listState.limit)}${list.length > listState.limit ? `<button type="button" class="btn lg secondary" style="margin-top:12px" data-act="more">Daha fazla göster (${list.length - listState.limit})</button>` : ""}`;
}
function viewTrades() {
  return `<div class="stack4 narrow">
<h1 class="vh">İşlemler</h1>
<div class="searchwrap"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
<input class="inp" aria-label="Ara" placeholder="Sembol, setup, not…" value="${esc(listState.q)}" data-lq="1"></div>
<details class="filt"${state.filterAccountId !== "all" || RANGE !== "all" || listState.side || listState.result ? " open" : ""}><summary>Filtreler</summary><div class="s3" style="margin-top:8px">${accChips()}${rangeChips()}<div class="chips scroll">
${[
  ["side", "LONG", "Long"],
  ["side", "SHORT", "Short"],
  ["result", "win", "Kazanan"],
  ["result", "loss", "Kaybeden"],
  ["result", "open", "Açık"],
]
  .map(
    ([k, v, l]) =>
      `<button type="button" aria-pressed="${listState[k] === v}" class="chip ${listState[k] === v ? "on" : "off"}" data-lchip="${k}:${v}">${l}</button>`
  )
  .join("")}
</div></div></details>
<p class="rt-legend">Cetvelde kalın çizgi giriş (0R), kırmızı çizgi stop (−1R), halka hedef.</p>
<div id="tradeList">${tradesListHtml()}</div>
</div>`;
}
// son 72 saatte kapanan, değerlendirilmemiş işlem için hızlı duygu+not kartı
/* ---- Bu ekranın durumu ve etkileşimleri ---- */
/** İşlemler listesindeki filtre düğmesi (data-lchip="alan:değer"): aynı düğmeye tekrar basınca kalkar. */
function onListChip(el) {
  const [key, value] = el.dataset.lchip.split(":");
  listState[key] = listState[key] === value ? "" : value;
  const list = $("#tradeList");
  if (list) list.innerHTML = tradesListHtml();
  document.querySelectorAll("[data-lchip]").forEach(chip => {
    const [k, v] = chip.dataset.lchip.split(":");
    chip.classList.toggle("on", listState[k] === v);
    chip.setAttribute("aria-pressed", listState[k] === v);
  });
}
Core.nav({
  path: "/",
  label: "Bugün",
  order: 10,
  side: `<path d="M2 20 9 8l4 6 3-4 6 10z"/>`,
  bottom: `<path d="M2 20 9 8l4 6 3-4 6 10z"/>`,
});
Core.nav({
  path: "/trades",
  label: "İşlemler",
  order: 20,
  side: `<path d="M10 3v18M10 7h10M10 17h6M10 12H4"/>`,
  bottom: `<path d="M10 3v18M10 7h10M10 17h6M10 12H4"/>`,
});
Core.route("/", { view: viewHome });
Core.route("/trades", { nav: "/trades", view: viewTrades });
Core.click("lchip", { run: onListChip });
Core.action("hidepl", () => {
  lsSet("tj_hidepl", plHidden() ? "0" : "1");
  Core.refresh();
});
Core.action("more", () => {
  listState.limit += 30;
  const list = $("#tradeList");
  if (list) list.innerHTML = tradesListHtml();
});
Core.listen(
  "input",
  e => {
    const t = e.target;
    if (t.dataset.lq !== undefined) {
      listState.q = t.value;
      const tl = $("#tradeList");
      if (tl) tl.innerHTML = tradesListHtml();
      return true;
    }
  },
  { when: e => e.target.dataset.lq !== undefined }
);
