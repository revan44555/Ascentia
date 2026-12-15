"use strict";
let RANGE = "all";
let LASTLOT = {};
try {
  LASTLOT = JSON.parse(lsGet("tj_lastlot_v1") || "{}") || {};
} catch (e) {}
const dateStamp = d =>
  d.getFullYear() +
  "-" +
  String(d.getMonth() + 1).padStart(2, "0") +
  "-" +
  String(d.getDate()).padStart(2, "0");
function inRange(t) {
  if (RANGE === "all") return true;
  const d = new Date();
  let f;
  if (RANGE === "7") {
    d.setDate(d.getDate() - 6);
    f = dateStamp(d);
  } else if (RANGE === "30") {
    d.setDate(d.getDate() - 29);
    f = dateStamp(d);
  } else if (RANGE === "month") f = todayStamp().slice(0, 8) + "01";
  else f = todayStamp().slice(0, 5) + "01-01";
  return closedAt(t) >= f;
}
function rangeChips() {
  return `<div class="chips scroll">${[
    ["all", "Tümü"],
    ["7", "7 gün"],
    ["30", "30 gün"],
    ["month", "Bu ay"],
    ["year", "Bu yıl"],
  ]
    .map(
      ([v, l]) =>
        `<button type="button" aria-pressed="${RANGE === v}" class="chip ${RANGE === v ? "on" : "off"}" data-rng="${v}">${l}</button>`
    )
    .join("")}</div>`;
}
function toast(msg, kind, ms, action) {
  const box = $("#toasts");
  // art arda gelen bildirimler (ör. "N işlem yüklendi" + "kur eksik") birbirini silmesin: en çok 3 tane
  while (box.children && box.children.length >= 3) box.firstChild.remove();
  const t = document.createElement("div");
  t.className = "toast" + (kind ? " " + kind : "");
  t.setAttribute("role", "status");
  const s = document.createElement("span");
  s.textContent = msg;
  t.appendChild(s);
  t.style.pointerEvents = "auto";
  let done = false;
  const rm = () => {
    t.classList.remove("show");
    setTimeout(() => t.remove(), 250);
  };
  if (action) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "toast-act";
    b.textContent = action.label;
    b.onclick = e => {
      e.stopPropagation();
      if (done) return;
      done = true;
      rm();
      action.fn();
    };
    t.appendChild(b);
  } else t.onclick = () => t.remove();
  box.appendChild(t);
  requestAnimationFrame(() => t.classList.add("show"));
  setTimeout(rm, ms || (action ? 6000 : 2200));
}

function kpi(label, value, tone, cls, tip) {
  return `<div class="card kpi ${cls || ""}"${tip ? ` data-tip="${esc(tip)}" tabindex="0" role="button"` : ""}><p>${esc(label)}</p><p class="mono ${tone || ""}">${esc(value)}</p></div>`;
}
function badge(txt, tone) {
  return `<span class="badge ${tone || "muted"}">${esc(txt)}</span>`;
}
const decimalPlaces = v => (String(v).split(".")[1] || "").length;
const priceDecimals = t =>
  Math.min(
    6,
    Math.max.apply(
      null,
      [t.entry, t.exit, t.stop, t.tp, t.stop0].filter(v => v != null).map(decimalPlaces)
    )
  );
const formatPrice = (v, d) => {
  if (v == null) return "—";
  const k = d == null ? Math.min(6, decimalPlaces(v)) : d;
  return v.toLocaleString("tr-TR", {
    minimumFractionDigits: k,
    maximumFractionDigits: k,
    useGrouping: false,
  });
};
/* ---- R cetveli: her işlem aynı giriş çizgisine (0R) oturur. Ölçek -2R … +4R. ---- */
const R_MIN = -2,
  R_MAX = 4;
const rPos = v => ((Math.min(R_MAX, Math.max(R_MIN, v)) - R_MIN) / (R_MAX - R_MIN)) * 100;
/** İşlemin stop'a göre ölçülen hedefi (R cinsinden); hedef ya da stop yoksa null. */
function targetR(t) {
  const s = t.stop0 != null ? t.stop0 : t.stop;
  if (t.tp == null || s == null || s === t.entry) return null;
  return Math.abs(t.tp - t.entry) / Math.abs(t.entry - s);
}
function rTrack(t) {
  if (risk(t) == null) {
    const s = t.stop0 != null ? t.stop0 : t.stop;
    return `<span class="rt none">${s == null ? "Stop girilmedi, R hesaplanamıyor" : "Stop geçersiz, R hesaplanamıyor"}</span>`;
  }
  const v = rr(t),
    tp = targetR(t),
    zero = rPos(0);
  let bar = "";
  if (v != null) {
    const x = rPos(v);
    bar = `<i class="rt-bar ${v < 0 ? "dn" : ""}" style="left:${Math.min(x, zero).toFixed(1)}%;width:${Math.abs(x - zero).toFixed(1)}%"></i>`;
  } else if (tp != null)
    bar = `<i class="rt-bar plan" style="left:${zero.toFixed(1)}%;width:${(rPos(tp) - zero).toFixed(1)}%"></i>`;
  const label =
    "R cetveli: " +
    (v != null ? "sonuç " + formatR(v) : "açık işlem") +
    (tp != null ? ", hedef " + formatR(tp) : "");
  return `<span class="rt" role="img" aria-label="${esc(label)}">${bar}<i class="rt-stop" style="left:${rPos(-1).toFixed(1)}%"></i><i class="rt-zero" style="left:${zero.toFixed(1)}%"></i>${tp != null ? `<i class="rt-tp" style="left:${rPos(tp).toFixed(1)}%"></i>` : ""}</span>`;
}

/* ---- Fiyat merdiveni: stop, giriş, hedef ve çıkış fiyat sırasıyla dikey dizilir. ---- */
const RUNG_GAP = 32;
function priceLadder({ dir, entry, stop, stop0, tp, exit, digits }) {
  const base = stop0 != null ? stop0 : stop;
  const sign = dir === "SHORT" ? -1 : 1;
  // R yalnız stop doğru taraftaysa anlamlıdır
  const unit = entry != null && base != null ? (entry - base) * sign : null;
  const rungs = [
    { cls: "tp", name: "Hedef", v: tp },
    { cls: "ex", name: "Çıkış", v: exit },
    { cls: "en", name: "Giriş", v: entry },
    { cls: "sl", name: "Stop", v: stop },
    { cls: "sl", name: "İlk stop", v: stop0 },
  ].filter(x => x.v != null && x.v > 0);
  if (entry == null || rungs.length < 2) return "";
  rungs.sort((a, b) => b.v - a.v);
  const hi = rungs[0].v,
    lo = rungs[rungs.length - 1].v,
    span = hi - lo || 1,
    height = Math.max(150, (rungs.length - 1) * RUNG_GAP);
  let prev = -RUNG_GAP;
  for (const r of rungs) {
    r.y = Math.max(prev + RUNG_GAP, ((hi - r.v) / span) * height);
    prev = r.y;
  }
  const total = prev;
  const y = cls => (rungs.find(r => r.cls === cls) || {}).y;
  const zone = (a, b, kind) =>
    a == null || b == null
      ? ""
      : `<i class="zone ${kind}" style="top:${(Math.min(a, b) + 16).toFixed(0)}px;height:${Math.abs(a - b).toFixed(0)}px"></i>`;
  return `<div class="ladder" style="height:${(total + 32).toFixed(0)}px">${zone(y("en"), y("sl"), "risk")}${zone(y("en"), y("tp"), "gain")}${rungs
    .map(
      r =>
        `<div class="rung ${r.cls}" style="top:${(r.y + 16).toFixed(0)}px"><span>${r.name}</span><b>${esc(formatPrice(r.v, digits))}</b><em>${unit > 0 && r.cls !== "en" ? formatR(((r.v - entry) * sign) / unit) : ""}</em></div>`
    )
    .join("")}</div>`;
}

/* ---- Rota: kapanmış işlemlerin kümülatif P&L'i bir yükseklik profili olarak ---- */
function routeProfile(trades) {
  const points = equityPoints(trades).slice(-41);
  if (points.length < 3)
    return `<p class="route-empty">İki işlem kapandığında rotan burada çizilir.</p>`;
  const values = points.map(p => p.equity),
    hi = Math.max(...values),
    lo = Math.min(...values),
    span = hi - lo || 1,
    X = i => (i / (points.length - 1)) * 100,
    Y = v => 6 + (1 - (v - lo) / span) * 88,
    line = points
      .map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(2)} ${Y(p.equity).toFixed(2)}`)
      .join(""),
    top = values.lastIndexOf(hi),
    last = points.length - 1,
    fall = hi - values[last];
  const dot = (i, cls) =>
    `<i class="${cls}" style="left:${X(i).toFixed(2)}%;top:${Y(values[i]).toFixed(2)}%"></i>`;
  return `<div class="route"><div class="route-plot">
<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="${line}L100 100L0 100Z"/>${lo <= 0 && hi >= 0 ? `<line class="base" x1="0" x2="100" y1="${Y(0).toFixed(2)}" y2="${Y(0).toFixed(2)}"/>` : ""}<path class="line" d="${line}"/></svg>
${dot(top, "flag")}${dot(last, "pt now")}</div>
<p class="route-key"><span>Son ${last} kapanış</span><span>Zirve <b class="blur-pl">${money(hi)}</b></span><span>${fall > 0.004 ? `Zirveden <b class="blur-pl">${money(-fall)}</b>` : "<b>Zirvedesin</b>"}</span></p></div>`;
}

function tradeCard(t) {
  const p = pnl(t),
    r = rr(t),
    digits = priceDecimals(t);
  const bits = [t.setup, t.emo, t.plan === "hayır" ? "plan dışı" : "", t.mist].filter(Boolean);
  return `<a href="#/trades/${encodeURIComponent(t.id)}" class="block"><div class="card trade-card">
<div class="tc-sym"><b class="truncate">${esc(t.symbol)}</b>${badge(t.dir === "LONG" ? "Long" : "Short", t.dir === "LONG" ? "up" : "dn")}</div>
<p class="tc-pl ${p == null ? "" : pnlClass(p)}">${p == null ? "Açık" : money(p)}</p>
<p class="tc-px"><span class="nw">${esc(formatPrice(t.entry, digits))}${t.exit != null ? " → " + esc(formatPrice(t.exit, digits)) : ""}</span> <span class="muted nw">× ${esc(String(t.qty))}</span></p>
<p class="tc-when">${esc(formatWhen(t.date))}</p>
<div class="tc-track">${rTrack(t)}<span class="tc-r ${r == null ? "muted" : pnlClass(r)}">${r == null ? "" : formatR(r)}</span></div>
${bits.length ? `<p class="tc-bits truncate">${esc(bits.join(", "))}</p>` : ""}
</div></a>`;
}
function chipRow(items, value, group, allowOff) {
  return `<div class="chips">${items
    .map(it => {
      const on = value === it.v;
      return `<button type="button" aria-pressed="${on}" class="chip ${on ? "on" : "off"}" data-chip="${group}" data-v="${esc(it.v)}" data-off="${allowOff === false ? "0" : "1"}">${esc(it.l)}</button>`;
    })
    .join("")}</div>`;
}
function accChips() {
  if (state.accounts.length <= 1) return "";
  return `<div class="chips scroll"><button type="button" class="chip ${state.filterAccountId === "all" ? "on" : "off"}" data-facc="all">Tüm hesaplar</button>${state.accounts.map(a => `<button type="button" class="chip ${state.filterAccountId === a.id ? "on" : "off"}" data-facc="${esc(a.id)}">${esc(a.name)}</button>`).join("")}</div>`;
}

/* klavye açıkken alt menüyü gizle, Kaydet çubuğunu klavyenin hemen üstüne indir */
(function () {
  const vv = window.visualViewport;
  if (!vv) return;
  const f = () => {
    const open = window.innerHeight - vv.height > 150;
    document.body.classList.toggle("kb", open);
  };
  vv.addEventListener("resize", f);
  f();
})();

/* ---- Onay penceresi ----
 * Tarayıcı <dialog> destekliyorsa uygulamanın kendi penceresi; desteklemiyorsa (ve testlerin sahte
 * DOM'unda) tarayıcının confirm/prompt'u. Her iki yolda da onay gelince onYes çalışır. */
const hasDialog = () => typeof HTMLDialogElement === "function";
const isDeleteWord = v =>
  v != null && v.trim().toLocaleUpperCase("tr-TR").replace("İ", "I") === "SIL";

/** Kendi penceremiz: Promise<boolean>. typed: onay için "SİL" yazdırır. */
function askDialog(message, { title, ok, cancel = "Vazgeç", typed = false, alt = "" }) {
  return new Promise(resolve => {
    const d = document.createElement("dialog");
    d.className = "ask" + (typed ? " danger" : "");
    d.setAttribute("aria-labelledby", "askT");
    d.innerHTML = `<form method="dialog"><h2 id="askT">${esc(title)}</h2>${message ? `<p class="msg">${esc(message)}</p>` : ""}
${typed ? `<label class="fld"><span>Onaylamak için SİL yaz</span><input class="inp" name="word" autocomplete="off" autocapitalize="characters"></label>` : ""}
<div class="row"><button class="btn ${typed ? "danger" : "primary"}" value="yes"${typed ? " disabled" : ""}>${esc(ok)}</button><button class="btn secondary" value="no" formnovalidate${typed ? "" : " autofocus"}>${esc(cancel)}</button>${alt ? `<button class="btn danger alt" value="alt" formnovalidate>${esc(alt)}</button>` : ""}</div></form>`;
    const word = d.querySelector("[name=word]"),
      yes = d.querySelector('[value="yes"]');
    // Enter formun ilk düğmesini (onay) gönderir; düğme kapalıyken tarayıcı hiçbir şey yapmaz
    if (word) word.addEventListener("input", () => (yes.disabled = !isDeleteWord(word.value)));
    const dismiss = () => d.close("no");
    window.addEventListener("hashchange", dismiss);
    d.addEventListener("close", () => {
      window.removeEventListener("hashchange", dismiss);
      d.remove();
      // alt verilmişse üç yönlü sonuç ("yes" | "alt" | "no"); değilse true/false
      resolve(alt ? d.returnValue || "no" : d.returnValue === "yes");
    });
    document.body.appendChild(d);
    d.showModal();
  });
}
/** Geri dönüşü zor işlemler: kullanıcı "SİL" yazarsa onYes çalışır. detail: neyin silineceği. */
function typedConfirm(title, onYes, { ok = "Sil", detail = "" } = {}) {
  if (!hasDialog()) {
    const text = title + (detail ? "\n" + detail : "");
    if (isDeleteWord(prompt(text + "\n\nOnaylamak için SİL yaz."))) onYes();
    return;
  }
  askDialog(detail, { title, ok, typed: true }).then(yes => {
    if (yes) onYes();
  });
}

/* Ortak tıklamalar: ipucu, tarih aralığı, hesap filtresi */
Core.click("tip", { when: el => !el.dataset.act, run: el => toast(el.getAttribute("data-tip")) });
// KPI kartları tabindex=0 role=button: Enter / Boşluk ile de ipucu açılır (yalnız tıklama değildi)
Core.listen(
  "keydown",
  e => {
    e.preventDefault();
    toast(e.target.getAttribute("data-tip"));
    return true;
  },
  {
    when: e =>
      (e.key === "Enter" || e.key === " ") &&
      e.target.dataset.tip !== undefined &&
      e.target.dataset.act === undefined,
  }
);
Core.click("facc", {
  run: el => {
    setAccountFilter(el.dataset.facc);
    Core.refresh();
  },
});
Core.click("rng", {
  run: el => {
    RANGE = el.dataset.rng;
    Core.refresh();
  },
});

/** Etiket ekleme sonucunu kullanıcıya yansıtır (hem form hem Etiketler sayfası kullanır). */
function addTagFeedback(kind, value) {
  const result = addTag(kind, value);
  if (result === "exists") toast("Bu etiket zaten var");
  else if (result === "ok") Core.refresh();
}
