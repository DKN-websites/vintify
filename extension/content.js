// Vintify content script for Vinted and Depop.
//
// Rules it follows (so your accounts stay safe):
//  - Does nothing until you click the Vintify button, except auto-search and the Selling watcher if you switch them on, and "Search Vinted" below.
//  - Auto-search (off by default): the extension opens one of your saved searches in a background
//    tab, this script scrolls it slowly, reads the listings on screen and the tab closes.
//  - "Search Vinted" on Vintify: your click opens the search, this script reads the first page of
//    results once and takes you back to Vintify.
//  - Never makes extra requests to Vinted or Depop beyond the page itself.
//  - Never presses "Upload" / "Post" for you: you check the form and post it yourself.

(() => {
  if (window.__vintify) return;
  window.__vintify = true;

  const PLATFORM = location.hostname.includes("depop") ? "depop" : "vinted";
  const PNAME = PLATFORM === "depop" ? "Depop" : "Vinted";
  const MAX_PHOTOS = PLATFORM === "depop" ? 8 : 20;

  // ---------- messaging ----------
  const send = (msg) => new Promise((res) => chrome.runtime.sendMessage(msg, (r) => res(r ?? { ok: false, data: { error: chrome.runtime.lastError?.message || "Extension error" } })));
  const api = (path, body) => send({ type: "api", path, method: body ? "POST" : "GET", body });

  // ---------- page type ----------
  const ITEM_HREF = PLATFORM === "depop" ? /\/products\/[^/?#]+\/?$/ : /\/items\/\d+/;
  function pageKind() {
    const p = location.pathname;
    if (/\/items\/new|\/products\/create|\/sell(\/|$)/.test(p)) return "sell";
    if (/my_orders|sold|sales|sellinghub/.test(p)) return "sold";
    return "browse";
  }

  // ---------- UI (shadow DOM so the page's styles can't clash) ----------
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:2147483646;";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
  <style>
    :host { all: initial; }
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif; }
    .fab { display:flex; align-items:center; gap:8px; padding:10px 16px; border:0; border-radius:999px; background:#059669; color:#fff; font-size:14px; font-weight:600; cursor:pointer; box-shadow:0 8px 24px rgba(5,150,105,.35); }
    .fab:hover { background:#047857; }
    .panel { position:absolute; right:0; bottom:56px; width:360px; max-height:72vh; display:none; flex-direction:column; background:#fff; color:#18181b; border:1px solid #e4e4e7; border-radius:16px; box-shadow:0 20px 50px rgba(0,0,0,.18); overflow:hidden; font-size:14px; }
    .panel.open { display:flex; }
    .head { display:flex; align-items:center; justify-content:space-between; padding:12px 14px; background:#064e3b; color:#fff; font-weight:600; }
    .head button { background:none; border:0; color:#a7f3d0; font-size:18px; cursor:pointer; line-height:1; }
    .body { padding:12px 14px; overflow:auto; }
    .muted { color:#71717a; font-size:13px; }
    .btn { display:inline-flex; align-items:center; justify-content:center; gap:6px; width:100%; margin-top:8px; padding:9px 12px; border:1px solid #e4e4e7; border-radius:10px; background:#fff; color:#18181b; font-size:14px; font-weight:600; cursor:pointer; }
    .btn:hover { background:#f4f4f5; }
    .btn.primary { background:#059669; border-color:#059669; color:#fff; }
    .btn.primary:hover { background:#047857; }
    .btn:disabled { opacity:.55; cursor:default; }
    .item { display:flex; gap:10px; align-items:center; width:100%; padding:8px; margin-top:6px; border:1px solid #e4e4e7; border-radius:12px; background:#fff; text-align:left; cursor:pointer; }
    .item:hover { border-color:#10b981; background:#ecfdf5; }
    .item img, .item .ph { width:44px; height:44px; flex:none; border-radius:8px; object-fit:cover; background:#f4f4f5; }
    .item .t { font-weight:600; font-size:13px; line-height:1.3; }
    .item .s { color:#71717a; font-size:12px; }
    .pill { display:inline-block; padding:1px 7px; border-radius:999px; background:#ecfdf5; color:#047857; font-size:11px; font-weight:600; }
    .row { display:flex; align-items:center; gap:8px; padding:6px 0; border-bottom:1px solid #f4f4f5; font-size:13px; }
    .row:last-child { border-bottom:0; }
    .row .k { width:84px; flex:none; color:#71717a; }
    .row .v { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .ok { color:#059669; font-weight:700; } .warn { color:#d97706; font-weight:700; }
    .copy { flex:none; padding:3px 8px; border:1px solid #e4e4e7; border-radius:7px; background:#fff; font-size:12px; cursor:pointer; }
    .err { margin-top:8px; padding:8px 10px; border-radius:10px; background:#fef2f2; color:#b91c1c; font-size:13px; }
    .note { margin-top:8px; padding:8px 10px; border-radius:10px; background:#f4f4f5; color:#3f3f46; font-size:12px; }
    label.chk { display:flex; gap:8px; align-items:flex-start; padding:7px 0; border-bottom:1px solid #f4f4f5; font-size:13px; cursor:pointer; }
    input[type=search] { width:100%; padding:8px 10px; border:1px solid #d4d4d8; border-radius:10px; font-size:13px; }
  </style>
  <div class="panel" part="panel"><div class="head"><span>Vintify · ${PNAME}</span><button title="Close">×</button></div><div class="body"></div></div>
  <button class="fab"><svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#fff"/><path d="M6.2 8.3 Q5.8 7.3 6.9 7.3 H11.2 Q12 7.3 12.3 8.1 L16.4 19.4 L20.4 8.1 Q20.7 7.3 21.5 7.3 H25.1 Q26.2 7.3 25.8 8.3 L19.2 24.2 Q18.8 25.1 17.8 25.1 H14.6 Q13.6 25.1 13.2 24.2 Z" fill="#059669"/></svg>Vintify</button>`;
  document.documentElement.appendChild(host);

  const panel = root.querySelector(".panel");
  const body = root.querySelector(".body");
  root.querySelector(".fab").onclick = () => { panel.classList.toggle("open"); if (panel.classList.contains("open")) home(); };
  root.querySelector(".head button").onclick = () => panel.classList.remove("open");

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => `£${Number(n).toFixed(2).replace(/\.00$/, "")}`;
  const set = (html) => { body.innerHTML = html; };
  const error = (msg) => `<div class="err">${esc(msg)}</div>`;

  function home() {
    const kind = pageKind();
    const hint = {
      sell: `You're on the ${PNAME} sell page. Pick one of your Vintify items to fill the form.`,
      sold: `You're on your sales page. Vintify can find items that sold here and tell you where to remove them.`,
      browse: `Score the listings on this page against recent resale prices. Only what's on screen is read.`,
    }[kind];
    const mine = kind === "browse" && !!profileUrl();
    const onItem = ITEM_HREF.test(location.pathname) && kind === "browse";
    set(`<div class="muted">${onItem ? `You're looking at a ${PNAME} listing. Check how likely it is to be fake and whether it's worth buying.` : hint}</div>
      ${onItem ? `<button class="btn primary" data-a="check">Check this listing (Fakeometer)</button>
      <button class="btn" data-a="stats">My listing: send views to Vintify</button>` : ""}
      ${mine ? `<button class="btn primary" data-a="mine">Add my page to Selling</button>` : ""}
      <button class="btn ${kind === "sell" ? "primary" : ""}" data-a="fill">Fill this form from Vintify</button>
      <button class="btn ${kind === "browse" && !onItem && !mine ? "primary" : ""}" data-a="score">Score deals on this page</button>
      <button class="btn ${kind === "sold" ? "primary" : ""}" data-a="sold">Sync sold items from this page</button>`);
    body.querySelector('[data-a="fill"]').onclick = pickItem;
    if (onItem) body.querySelector('[data-a="check"]').onclick = checkListing;
    if (onItem) body.querySelector('[data-a="stats"]').onclick = sendStats;
    if (mine) body.querySelector('[data-a="mine"]').onclick = addMyPage;
    body.querySelector('[data-a="score"]').onclick = scoreDeals;
    body.querySelector('[data-a="sold"]').onclick = syncSold;
  }
  const back = () => `<button class="btn" data-back>← Back</button>`;
  const wireBack = () => body.querySelectorAll("[data-back]").forEach((b) => (b.onclick = home));

  // ======================================================================
  // 1. Fill the sell form
  // ======================================================================
  async function pickItem() {
    set(`<div class="muted">Loading your items…</div>`);
    const r = await api(`/api/ext/items?platform=${PLATFORM}`);
    if (!r.ok) return set(error(r.data.error) + back()), wireBack();
    const items = r.data.items;
    if (!items.length) return set(`<div class="muted">No items with a ${PNAME} listing yet. In Vintify, open an item and generate listings first.</div>${back()}`), wireBack();
    const draw = (q = "") => {
      const list = items.filter((i) => !q || `${i.name} ${i.title}`.toLowerCase().includes(q.toLowerCase()));
      body.querySelector(".list").innerHTML = list.map((i) => `
        <button class="item" data-id="${esc(i.id)}">
          ${i.thumb ? `<img src="${esc(i.thumb)}" alt="">` : `<div class="ph"></div>`}
          <div style="min-width:0"><div class="t">${esc(i.title)}</div><div class="s">${money(i.price)} · ${esc(i.size || "no size")} ${i.live ? `<span class="pill">already live</span>` : ""}</div></div>
        </button>`).join("") || `<div class="muted" style="margin-top:8px">No match.</div>`;
      body.querySelectorAll(".item").forEach((b) => (b.onclick = () => fill(items.find((i) => i.id === b.dataset.id))));
    };
    set(`<input type="search" placeholder="Search your items" /><div class="list"></div>${back()}`);
    body.querySelector("input").oninput = (e) => draw(e.target.value);
    draw();
    wireBack();
  }

  // React/Vue ignore plain .value writes, so use the native setter and fire the events they listen to.
  function setValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }
  const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  function describe(el) {
    const bits = [el.name, el.id, el.placeholder, el.getAttribute("aria-label"), el.getAttribute("data-testid")];
    if (el.id) { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) bits.push(l.textContent); }
    const wrap = el.closest("label"); if (wrap) bits.push(wrap.textContent);
    const by = el.getAttribute("aria-labelledby"); if (by) by.split(" ").forEach((id) => bits.push(document.getElementById(id)?.textContent));
    let p = el.parentElement;
    for (let i = 0; i < 3 && p; i++, p = p.parentElement) { const t = p.querySelector("label, h2, h3, span"); if (t && t.textContent.length < 40) { bits.push(t.textContent); break; } }
    return bits.filter(Boolean).join(" ").toLowerCase();
  }
  function findField(re, { textarea = false, exclude } = {}) {
    const els = [...document.querySelectorAll(textarea ? "textarea" : "input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]):not([type=submit])")].filter(visible);
    return els.find((el) => { const d = describe(el); return re.test(d) && !(exclude && exclude.test(d)); }) || null;
  }
  function findSelect(re) {
    return [...document.querySelectorAll("select")].filter(visible).find((s) => re.test(describe(s))) || null;
  }
  function chooseOption(select, value) {
    const v = value.toLowerCase();
    const opt = [...select.options].find((o) => o.text.trim().toLowerCase() === v) || [...select.options].find((o) => o.text.toLowerCase().includes(v));
    if (!opt) return false;
    select.value = opt.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  async function addPhotos(urls) {
    const input = [...document.querySelectorAll('input[type=file]')].find((i) => !i.accept || /image|jpe?g|png/.test(i.accept));
    if (!input) return { ok: false, why: "No photo upload box found on this page." };
    const files = [];
    for (const [n, url] of urls.slice(0, MAX_PHOTOS).entries()) {
      const r = await send({ type: "image", url });
      if (!r.ok) continue;
      const bytes = Uint8Array.from(atob(r.b64), (c) => c.charCodeAt(0));
      files.push(new File([bytes], `vintify-${n + 1}.jpg`, { type: r.type }));
    }
    if (!files.length) return { ok: false, why: "Couldn't download the photos from Vintify." };
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    try {
      input.files = dt.files;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } catch {}
    // Some uploaders only react to a drop, so offer the files that way too.
    const zone = input.closest("[class*=drop], [class*=upload], [class*=photo], label, div");
    if (zone && (!input.files || !input.files.length)) {
      for (const type of ["dragenter", "dragover", "drop"]) zone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    }
    return { ok: true, count: files.length };
  }

  async function fill(item) {
    set(`<div class="muted">Filling the form with “${esc(item.title)}”…</div>`);
    const results = [];
    const photo = await addPhotos(item.photos);
    results.push(["Photos", photo.ok ? `${photo.count} added` : photo.why, photo.ok, null]);

    const text = (label, re, value, opts) => {
      if (!value) return;
      const el = findField(re, opts);
      if (el) { setValue(el, String(value)); results.push([label, String(value), true, null]); }
      else results.push([label, String(value), false, String(value)]);
    };
    text("Title", /title|name of (the )?item/, item.title, { exclude: /search/ });
    const desc = findField(/descri|tell buyers|about (this|the) item/, { textarea: true }) || document.querySelector("textarea");
    if (desc && visible(desc)) { setValue(desc, item.description); results.push(["Description", "filled", true, null]); }
    else results.push(["Description", "copy and paste it", false, item.description]);
    text("Price", /price/, String(item.price), { exclude: /search|shipping|postage/ });

    // Brand, size, condition, colour, category are pickers on both sites. Fill a plain field or
    // dropdown if there is one, otherwise show the value to copy.
    for (const [label, re, value] of [["Brand", /brand/, item.brand], ["Size", /\bsize/, item.size], ["Condition", /condition/, item.condition], ["Colour", /colou?r/, item.colour], ["Category", /categor/, item.category], ["Parcel", /parcel|package size/, item.parcel]]) {
      if (!value) continue;
      const sel = findSelect(re);
      if (sel && chooseOption(sel, value)) { results.push([label, value, true, null]); continue; }
      const el = findField(re, { exclude: /search/ });
      if (el && label === "Brand") { setValue(el, value); results.push([label, `${value} (pick it from the list)`, false, value]); continue; }
      results.push([label, value, false, value]);
    }

    set(`
      <div style="font-weight:600">${esc(item.title)}</div>
      <div class="muted" style="margin-bottom:6px">${money(item.price)}</div>
      ${results.map(([k, v, ok, copy], i) => `
        <div class="row"><span class="${ok ? "ok" : "warn"}">${ok ? "✓" : "!"}</span><span class="k">${esc(k)}</span><span class="v" title="${esc(v)}">${esc(v)}</span>
        ${copy ? `<button class="copy" data-copy="${i}">Copy</button>` : ""}</div>`).join("")}
      <div class="note">Fields marked ! need one click from you (${PNAME}'s pickers). Check everything, then press ${PNAME}'s own Upload/Post button.</div>
      <button class="btn primary" data-posted>I've posted it: mark as live on ${PNAME}</button>
      ${back()}`);
    body.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = async () => {
      await navigator.clipboard.writeText(results[+b.dataset.copy][3]);
      b.textContent = "Copied";
      setTimeout(() => (b.textContent = "Copy"), 1200);
    }));
    const posted = body.querySelector("[data-posted]");
    posted.onclick = async () => {
      posted.disabled = true;
      const url = ITEM_HREF.test(location.pathname) ? location.href : null;
      const r = await api(`/api/ext/items/${encodeURIComponent(item.id)}/listed`, { platform: PLATFORM, url });
      posted.textContent = r.ok ? `✓ Marked live on ${PNAME}` : r.data.error;
    };
    wireBack();
  }

  // ======================================================================
  // Reading listing cards on the page that's on screen
  // ======================================================================
  function itemAnchors() {
    const seen = new Map();
    for (const a of document.querySelectorAll("a[href]")) {
      let u;
      try { u = new URL(a.href); } catch { continue; }
      if (u.hostname !== location.hostname || !ITEM_HREF.test(u.pathname) || !visible(a)) continue;
      const key = u.origin + u.pathname;
      if (!seen.has(key)) seen.set(key, a);
    }
    return [...seen.entries()];
  }
  function cardFor(a, href) {
    let el = a;
    while (el.parentElement && el.parentElement !== document.body) {
      const p = el.parentElement;
      const others = [...p.querySelectorAll("a[href]")].some((x) => { try { const u = new URL(x.href); return ITEM_HREF.test(u.pathname) && u.origin + u.pathname !== href; } catch { return false; } });
      if (others) break;
      el = p;
    }
    return el;
  }
  const PRICE = /£\s?(\d{1,5}(?:[.,]\d{1,2})?)/;
  const PRICE_ALL = /£\s?\d{1,5}(?:[.,]\d{1,2})?(\s*incl\.?)?/g;
  function readCard(href, a) {
    const card = cardFor(a, href);
    const text = card.innerText || "";
    const m = text.match(PRICE);
    const img = card.querySelector("img");
    const alt = img?.alt || "";
    // Vinted puts everything in one label: "Jacket, brand: Carhartt, condition: Good, size: L, £12".
    const label = a.getAttribute("title") || alt;
    const part = (name) => ((`${label}\n${alt}`).match(new RegExp(`${name}:\\s*([^,\\n]+)`, "i")) || [])[1] || "";
    let title = label.split(/,\s*(?:brand|condition|size):/i)[0];
    let brand = part("brand");
    const size = part("size");
    const own = (a.innerText || "").replace(PRICE_ALL, " ").trim();
    if (!title && own.length > 3) title = own.split("\n").sort((x, y) => y.length - x.length)[0];
    if (!title) title = text.split("\n").map((s) => s.replace(PRICE_ALL, " ").trim()).filter((s) => s.length > 3).sort((x, y) => y.length - x.length)[0] || "";
    if (PLATFORM === "depop" && title.length < 12) {
      const slug = new URL(href).pathname.split("/").filter(Boolean).pop() || "";
      const words = slug.split("-").slice(1).filter((w) => !/^[0-9a-f]{3,}$/.test(w));
      title = [title, words.join(" ")].filter(Boolean).join(" ");
      if (!brand) brand = text.split("\n").map((s) => s.trim()).find((s) => s && !PRICE.test(s) && s.length < 25) || "";
    }
    const id = PLATFORM === "vinted" ? (href.match(/\/items\/(\d+)/) || [])[1] : new URL(href).pathname.split("/").filter(Boolean).pop();
    return { card, listing: { id: id || href, title: title.trim().slice(0, 290), price: m ? parseFloat(m[1].replace(",", ".")) : 0, url: href, image: img?.currentSrc || img?.src || null, brand: brand.trim().slice(0, 90) || null, size: size.trim().slice(0, 40) || null } };
  }

  // ======================================================================
  // 2. Score deals on this page
  // ======================================================================
  async function scoreDeals() {
    const cards = itemAnchors().map(([href, a]) => readCard(href, a)).filter((c) => c.listing.price > 0 && c.listing.title);
    if (!cards.length) return set(`<div class="muted">No listings with prices found on screen. Open a search results page, scroll so the items load, and try again.</div>${back()}`), wireBack();
    set(`<div class="muted">Checking ${cards.length} listing${cards.length > 1 ? "s" : ""} against resale prices…</div>`);
    const r = await api("/api/ext/score", { platform: PLATFORM, listings: cards.map((c) => c.listing) });
    if (!r.ok) return set(error(r.data.error) + back()), wireBack();
    const byId = new Map(r.data.results.map((x) => [x.id, x]));
    document.querySelectorAll(".vintify-badge").forEach((b) => b.remove());
    const ranked = [];
    for (const c of cards) {
      const s = byId.get(c.listing.id);
      if (!s) continue;
      ranked.push({ ...c, s });
      badge(c, s);
    }
    ranked.sort((a, b) => b.s.score - a.s.score);
    const good = ranked.filter((x) => x.s.score >= 40);
    const demo = r.data.results.some((x) => x.demo);
    set(`
      <div style="font-weight:600">${good.length} good deal${good.length === 1 ? "" : "s"} out of ${ranked.length}</div>
      <div class="muted">Scores are now shown on each listing. Profit is after postage and fees.</div>
      ${demo ? `<div class="note">Demo estimates: add your eBay keys to Vintify for real resale prices.</div>` : ""}
      ${ranked.slice(0, 12).map((x, i) => `
        <div class="item" style="cursor:default">
          ${x.listing.image ? `<img src="${esc(x.listing.image)}" alt="">` : `<div class="ph"></div>`}
          <div style="min-width:0;flex:1"><div class="t" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(x.listing.title)}</div>
          <div class="s">${money(x.listing.price)} → resells ~${money(x.s.est_resale)} · <b style="color:${x.s.profit > 0 ? "#047857" : "#b91c1c"}">${x.s.profit >= 0 ? "+" : "-"}${money(Math.abs(x.s.profit))}</b> · ${x.s.score}/100</div></div>
          <button class="copy" data-save="${i}">Save</button>
        </div>`).join("")}
      ${back()}`);
    body.querySelectorAll("[data-save]").forEach((b) => (b.onclick = () => save(ranked[+b.dataset.save].listing, b)));
    wireBack();
  }
  async function save(listing, btn) {
    btn.disabled = true;
    const r = await api("/api/ext/deals", { platform: PLATFORM, listing });
    btn.textContent = r.ok ? "Saved ✓" : "Error";
    if (!r.ok) btn.title = r.data.error;
  }
  function badge(c, s) {
    const el = document.createElement("div");
    el.className = "vintify-badge";
    const colour = s.score >= 60 ? "#059669" : s.score >= 40 ? "#d97706" : "#71717a";
    el.style.cssText = `position:absolute;top:6px;left:6px;z-index:5;display:flex;gap:6px;align-items:center;padding:4px 8px;border-radius:999px;background:${colour};color:#fff;font:600 12px/1.2 -apple-system,Segoe UI,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.2);`;
    el.textContent = s.est_resale ? `${s.profit >= 0 ? "+" : "-"}£${Math.abs(Math.round(s.profit))} · ${s.score}/100` : "no data";
    if (s.score >= 40) {
      const b = document.createElement("button");
      b.textContent = "Save";
      b.style.cssText = "border:0;border-radius:999px;padding:2px 8px;background:#fff;color:#065f46;font:600 11px sans-serif;cursor:pointer;";
      b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); save(c.listing, b); };
      el.appendChild(b);
    }
    if (getComputedStyle(c.card).position === "static") c.card.style.position = "relative";
    c.card.appendChild(el);
  }

  // ======================================================================
  // 3. Sync sold items from your own sales page
  // ======================================================================
  function soldEntries() {
    const fromLinks = itemAnchors().map(([href, a]) => { const { listing } = readCard(href, a); return { title: listing.title, url: href, id: listing.id }; });
    if (fromLinks.length) return fromLinks;
    // Order lists don't always link to the item, so fall back to rows that show a price.
    const rows = [...document.querySelectorAll("main li, main [role=row], main article, main a, li, article")]
      .filter((el) => visible(el) && PRICE.test(el.innerText || "") && (el.innerText || "").length < 400)
      .filter((el, _, all) => !all.some((o) => o !== el && el.contains(o)));
    return rows.map((el) => {
      const lines = el.innerText.split("\n").map((s) => s.trim()).filter((s) => s && !PRICE.test(s) && s.length > 3);
      return { title: lines.sort((a, b) => b.length - a.length)[0] || "", url: null, id: null };
    }).filter((e) => e.title).slice(0, 100);
  }

  async function syncSold() {
    const entries = soldEntries();
    if (!entries.length) return set(`<div class="muted">No sold items found on screen. Open your ${PNAME} sold items or orders page and scroll so they load.</div>${back()}`), wireBack();
    set(`<div class="muted">Matching ${entries.length} sale${entries.length > 1 ? "s" : ""} to your Vintify items…</div>`);
    const r = await api("/api/ext/sold/match", { platform: PLATFORM, entries });
    if (!r.ok) return set(error(r.data.error) + back()), wireBack();
    const matches = r.data.matches.filter((m) => m.match);
    const fresh = matches.filter((m) => !m.match.already_sold);
    if (!fresh.length) return set(`<div class="muted">${matches.length ? "Everything here is already marked sold in Vintify." : `None of the ${entries.length} items here match your Vintify items.`}</div>${back()}`), wireBack();
    set(`
      <div style="font-weight:600">${fresh.length} new sale${fresh.length > 1 ? "s" : ""} found</div>
      <div class="muted">Tick the ones that really sold. Vintify marks them sold and tells you where to remove them${fresh.some((m) => m.match.live_elsewhere.includes("ebay")) ? " (and ends eBay listings for you if eBay is connected)" : ""}.</div>
      ${fresh.map((m, i) => `
        <label class="chk"><input type="checkbox" data-i="${i}" ${m.match.confidence >= 0.8 ? "checked" : ""}>
          <span><b>${esc(m.match.name)}</b><br><span class="muted">On ${PNAME}: “${esc(m.title)}”${m.match.live_elsewhere.length ? ` · still live on ${esc(m.match.live_elsewhere.join(", "))}` : ""}${m.match.confidence < 0.8 ? " · check this match" : ""}</span></span></label>`).join("")}
      <button class="btn primary" data-go>Mark sold and alert me</button>
      ${back()}`);
    const go = body.querySelector("[data-go]");
    go.onclick = async () => {
      const ids = [...body.querySelectorAll("input[type=checkbox]:checked")].map((c) => fresh[+c.dataset.i].match.id);
      if (!ids.length) return;
      go.disabled = true;
      const res = await api("/api/ext/sold/confirm", { platform: PLATFORM, ids });
      if (!res.ok) return set(error(res.data.error) + back()), wireBack();
      set(`<div style="font-weight:600">✓ ${res.data.done.length} marked sold</div>
        ${res.data.done.map((d) => `<div class="row"><span class="ok">✓</span><span class="v">${esc(d.name)}${d.endedOnEbay ? " · eBay listing ended" : ""}</span></div>`).join("")}
        <div class="note">Check Vintify's notifications for anything still live on another site, and remove it there.</div>${back()}`);
      wireBack();
    };
    wireBack();
  }

  // ======================================================================
  // 4. Fakeometer + Worth it for the listing you're looking at
  // ======================================================================
  // Reads the photos and price already on this page; nothing else is fetched from Vinted or Depop.
  function listingPhotos() {
    const cdn = PLATFORM === "depop" ? /(^|\.)depop\.com$/ : /(^|\.)vinted\.net$/;
    const seen = new Set(), out = [];
    const add = (src) => {
      if (!src) return;
      let u; try { u = new URL(src, location.href); } catch { return; }
      if (u.protocol !== "https:" || !cdn.test(u.hostname)) return;
      const key = u.origin + u.pathname;
      if (seen.has(key)) return;
      seen.add(key); out.push(u.href);
    };
    add(document.querySelector('meta[property="og:image"]')?.content);
    for (const img of document.querySelectorAll("img")) {
      const shown = img.getBoundingClientRect().width;
      if ((img.naturalWidth || img.width) < 250 || (shown > 0 && shown < 120)) continue;   // skip avatars, icons and small thumbnails
      if (img.closest("a[href]") && !img.closest("a[href]").href.includes(location.pathname)) continue;
      add(img.currentSrc || img.src);
    }
    return out.slice(0, 8);
  }
  function listingPrice() {
    const meta = document.querySelector('meta[property="product:price:amount"], meta[itemprop="price"]')?.content;
    if (meta && !isNaN(+meta)) return +meta;
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try { const j = JSON.parse(s.textContent); const o = [].concat(j).flatMap((x) => [].concat(x.offers ?? [])); const p = o.find((x) => x?.price)?.price; if (p && !isNaN(+p)) return +p; } catch {}
    }
    const el = document.querySelector('[data-testid*="price" i], [class*="price" i]');
    const m = el?.textContent.match(/£\s?(\d+(?:[.,]\d{1,2})?)/);
    return m ? +m[1].replace(",", ".") : null;
  }

  // The listing's own text, as shown on this page: title, the item details block and the seller's description.
  const clean = (t, max) => (t || "").replace(/\n{3,}/g, "\n\n").replace(/[ \t]+/g, " ").trim().slice(0, max);
  function listingText() {
    const title = document.querySelector('meta[property="og:title"]')?.content || document.querySelector("h1")?.textContent;
    const descEl = document.querySelector('[itemprop="description"], [data-testid*="description" i]');
    const description = descEl?.innerText || document.querySelector('meta[property="og:description"], meta[name="description"]')?.content;
    const detailEls = document.querySelectorAll('[data-testid*="item-attributes" i], [data-testid*="item-details" i], [data-testid*="product-attributes" i], dl');
    const details = [...new Set([...detailEls].map((e) => e.innerText.trim()).filter((t) => t && t.length < 1500))].join("\n");
    return { title: clean(title, 300), description: clean(description, 5000), details: clean(details, 2000) };
  }

  async function checkListing() {
    const photos = listingPhotos();
    const price = listingPrice();
    if (!photos.length) return set(error("Couldn't find the listing photos on this page. Scroll to the photos and try again, or use screenshots on the Vintify Fakeometer page.") + back()), wireBack();
    set(`<div class="muted">Found ${photos.length} photo${photos.length > 1 ? "s" : ""} on this listing.</div>
      <div style="display:flex;gap:8px;margin-top:8px">
        <label style="flex:1" class="muted">Price £<input id="vp" type="search" inputmode="decimal" value="${price ?? ""}" /></label>
        <label style="flex:1" class="muted">Postage £<input id="vs" type="search" inputmode="decimal" value="${PLATFORM === "vinted" ? "2.89" : "3.50"}" /></label>
      </div>
      <button class="btn primary" data-go>Check it</button>${back()}
      <div class="note">Uses one item from your monthly allowance. Photos are checked and then discarded.</div>`);
    wireBack();
    body.querySelector("[data-go]").onclick = async () => {
      const p = parseFloat(body.querySelector("#vp").value), sh = parseFloat(body.querySelector("#vs").value);
      set(`<div class="muted">Checking the photos… this takes about 20 seconds.</div>`);
      const text = listingText();
      const r = await send({ type: "check", photos, body: { price: isNaN(p) ? null : p, postage: isNaN(sh) ? 0 : sh, platform: PLATFORM, url: location.href.split("?")[0], ...Object.fromEntries(Object.entries(text).filter(([, v]) => v)) } });
      if (!r.ok) return set(error(r.data?.error || r.error || "Check failed.") + back()), wireBack();
      showCheck(r.data);
    };
  }

  function showCheck({ check, worth, reportUrl }) {
    const a = check.authenticity;
    const risk = a.applies ? a.fake_risk : null;
    const col = risk == null ? "#71717a" : a.verdict === "likely_fake" ? "#dc2626" : a.verdict === "looks_genuine" ? "#059669" : "#d97706";
    const label = { looks_genuine: "Looks genuine", some_doubts: "Some doubts", likely_fake: "Likely fake", cant_tell: "Can't tell from these photos" }[a.verdict];
    const v = { worth_it: ["Worth it", "#059669"], maybe: ["Maybe", "#d97706"], skip: ["Skip it", "#dc2626"], no_price: [worth.max_buy > 0 ? `Pay up to ${money(worth.max_buy)}` : "Don't buy", "#2563eb"] }[worth.verdict];
    const li = (arr, c) => arr.slice(0, 3).map((t) => `<div style="display:flex;gap:6px;font-size:12px;margin-top:4px"><span style="color:${c}">●</span><span>${esc(t)}</span></div>`).join("");
    set(`<div class="t" style="font-weight:700">${esc(check.item)}</div>
      <div class="muted">${esc([check.size !== "unknown" ? "Size " + check.size : "", check.condition].filter(Boolean).join(" · "))}</div>
      <div style="display:flex;gap:8px;margin-top:10px">
        <div style="flex:1;padding:10px;border-radius:12px;background:#f4f4f5;text-align:center">
          <div class="muted" style="font-size:11px">Fakeometer</div>
          <div style="font-size:22px;font-weight:800;color:${col}">${risk == null ? "n/a" : risk + "/100"}</div>
          <div style="font-size:11px;color:${col};font-weight:600">${risk == null ? "Fakes not a concern" : esc(label)}</div>
        </div>
        <div style="flex:1;padding:10px;border-radius:12px;background:${v[1]};color:#fff;text-align:center">
          <div style="font-size:11px;opacity:.85">Worth it?</div>
          <div style="font-size:18px;font-weight:800;margin-top:2px">${esc(v[0])}</div>
          ${worth.profit != null ? `<div style="font-size:11px;opacity:.9">${worth.profit >= 0 ? "+" : ""}${money(worth.profit)} profit</div>` : ""}
        </div>
      </div>
      <div class="note">${esc(worth.reason)}</div>
      <div class="row"><span class="k">Resells</span><span class="v">~${money(worth.resale)} ${worth.resale_source === "ebay" ? "(eBay)" : "(AI estimate)"}</span></div>
      ${worth.cost != null ? `<div class="row"><span class="k">Your cost</span><span class="v">${money(worth.cost)} incl. fees</span></div>` : ""}
      <div class="row"><span class="k">Max to pay</span><span class="v">${worth.max_buy > 0 ? money(worth.max_buy) : "–"}</span></div>
      ${a.applies && a.red_flags.length ? `<div style="margin-top:8px;font-size:12px;font-weight:700">Red flags</div>${li(a.red_flags, "#dc2626")}` : ""}
      ${a.applies && a.ask_seller_for.length ? `<div style="margin-top:8px;font-size:12px;font-weight:700">Ask the seller for</div>${li(a.ask_seller_for, "#2563eb")}` : ""}
      ${check.look_for?.length ? `<div style="margin-top:8px;font-size:12px;font-weight:700">What to look for</div>${li(check.look_for, "#d97706")}` : ""}
      ${reportUrl ? `<a class="btn primary" href="${esc(reportUrl)}" target="_blank" rel="noopener" style="text-decoration:none">Open full report on Vintify ↗</a>` : ""}
      <div class="muted" style="font-size:11px;margin-top:8px">An AI opinion from photos, not a guarantee.</div>${back()}`);
    wireBack();
  }
  // ======================================================================
  // 4b. Views and likes on your own listing, so Vintify can tell you when to refresh it
  // ======================================================================
  // Reads the numbers shown on this page only. You check them before anything is sent.
  function readStats() {
    const text = document.body.innerText.replace(/\u00a0/g, " ");
    const num = (res) => { for (const re of res) { const m = text.match(re); if (m) return parseInt(m[1].replace(/[,.]/g, ""), 10); } return null; };
    const aria = (re) => { for (const el of document.querySelectorAll("[aria-label]")) { const m = el.getAttribute("aria-label").match(re); if (m) return parseInt(m[1], 10); } return null; };
    const views = num([/(\d[\d,.]*)\s+views?\b/i, /\bviews?\s*:?\s*(\d[\d,.]*)/i]);
    const likes = num([/(\d[\d,.]*)\s+(?:favourites?|favorites?|likes?|people like this)\b/i, /\b(?:favourites?|favorites?|likes?)\s*:?\s*(\d[\d,.]*)/i]) ?? aria(/(\d+)\s*(?:favourites?|favorites?|likes?)/i);
    return { views, likes };
  }
  async function readListingStats() {
    for (let i = 0; i < 8; i++) {
      const s = readStats();
      if (s.views != null) return { ok: true, ...s };
      if (askedForCheck()) return { ok: false, blocked: true };
      await pause(700, 700);
    }
    return { ok: true, ...readStats() };
  }
  function sendStats() {
    const { views, likes } = readStats();
    const lk = PLATFORM === "vinted" ? "Favourites" : "Likes";
    set(`<div class="muted">${views != null || likes != null ? "Found these on the page. Check them, then send." : "Couldn't spot the numbers on this page. Type them in from your listing."}</div>
      <div style="display:flex;gap:8px;margin-top:8px">
        <label style="flex:1" class="muted">Views<input id="sv" type="search" inputmode="numeric" value="${views ?? ""}" /></label>
        <label style="flex:1" class="muted">${lk}<input id="sl" type="search" inputmode="numeric" value="${likes ?? ""}" /></label>
      </div>
      <button class="btn primary" data-go>Send to Vintify</button>${back()}
      <div class="note">Only works on your own listing, once it's on your Selling page.</div>`);
    wireBack();
    body.querySelector("[data-go]").onclick = async () => {
      const n = (id) => { const v = body.querySelector(id).value.replace(/\D/g, ""); return v === "" ? null : +v; };
      const r = await api("/api/ext/stats", { platform: PLATFORM, url: location.href.split("?")[0], views: n("#sv"), likes: n("#sl") });
      if (!r.ok) return set(error(r.data.error) + back()), wireBack();
      const h = r.data.health;
      const col = { repost: "#dc2626", slow: "#d97706", ok: "#059669", new: "#71717a", check: "#2563eb" }[h.level];
      set(`<div class="t" style="font-weight:700">${esc(r.data.name)}</div>
        <div style="margin-top:8px;font-size:16px;font-weight:800;color:${col}">${esc(h.title)}</div>
        <div class="note">${esc(h.detail)}</div>
        <div class="muted" style="margin-top:8px">Saved. Vintify will remind you if it needs a refresh.</div>${back()}`);
      wireBack();
    };
  }

  // ======================================================================
  // 4c. Your own page: show everything you have up on Vintify's Selling page
  // ======================================================================
  function profileUrl() {
    const p = location.pathname;
    const m = PLATFORM === "vinted" ? p.match(/^\/member\/\d+[^/]*/) : p.match(/^\/(?!(?:search|products|category|explore|sell|about|help|login|signup|brands|theme|settings|likes|bag|messages|notifications|purchases|blog)\/?$)[a-z0-9_.-]+\/?$/i);
    return m ? location.origin + m[0] : null;
  }
  // Only a short label that says exactly "Sold", so a title or a "Sold" tab above the listings doesn't count.
  const soldLabel = (card) => (card.innerText || "").length < 400 && [...card.querySelectorAll("*")].some((e) => !e.children.length && /^sold$/i.test(e.textContent.trim()));
  // Views and likes shown on a listing's card. Views only appear on your own listings, if at all.
  function cardStats(card) {
    const text = (card.innerText || "").replace(/\u00a0/g, " ");
    if (text.length >= 400) return { views: null, likes: null };
    const n = (m) => (m ? parseInt(m[1].replace(/[,.]/g, ""), 10) : null);
    const views = n(text.match(/(?:^|\n|·|\s)(\d[\d,.]*)\s+views?\b/i));
    let likes = n(text.match(/(?:^|\n|·|\s)(\d[\d,.]*)\s+(?:favourites?|favorites?|likes?)\b/i));
    if (likes == null) {
      const heart = card.querySelector('[data-testid*="favourite" i], [data-testid*="favorite" i], button[aria-label*="favourite" i], button[aria-label*="like" i]');
      if (heart) likes = n(`${heart.innerText || ""} ${heart.getAttribute("aria-label") || ""}`.match(/(\d[\d,.]*)/)) ?? 0; // a heart with no number means none
    }
    return { views, likes };
  }
  function readMine() {
    const seller = PLATFORM === "depop" ? location.pathname.split("/")[1].toLowerCase() : null;
    return itemAnchors()
      .filter(([href]) => !seller || new URL(href).pathname.toLowerCase().startsWith(`/products/${seller}-`)) // skip suggestions from other shops
      .map(([href, a]) => { const { card, listing } = readCard(href, a); return { ...listing, ...cardStats(card), sold: soldLabel(card) }; })
      .filter((l) => l.title && (l.price > 0 || l.sold));
  }
  // Scrolls to the bottom so every listing loads. In a background tab the page may stop loading
  // early, so only a tab you're looking at counts as the whole page.
  async function readWholePage() {
    const all = new Map();
    let still = 0;
    for (let i = 0; i < 40 && still < 3 && all.size < 500; i++) {
      const before = all.size;
      for (const l of readMine()) all.set(l.id, l);
      still = all.size === before ? still + 1 : 0;
      window.scrollTo(0, document.documentElement.scrollHeight);
      await pause(900, 900);
    }
    window.scrollTo(0, 0);
    if (!all.size && askedForCheck()) return { ok: false, blocked: true };
    return { ok: true, listings: [...all.values()].slice(0, 500), complete: still >= 3 && all.size < 500 && !document.hidden };
  }
  async function addMyPage() {
    const url = profileUrl();
    const { myPages = {} } = await chrome.storage.local.get("myPages");
    const other = myPages[PLATFORM] && myPages[PLATFORM].split("-")[0] !== url.split("-")[0];
    set(`<div style="font-weight:600">Is this your own ${PNAME} page?</div>
      <div class="muted" style="margin-top:4px">Vintify scrolls down this page, reads your listings and shows them on your Selling page. Press it again any time to update them.</div>
      ${other ? `<div class="note">You added a different ${PNAME} page before. This one will replace it.</div>` : ""}
      <button class="btn primary" data-go>Yes, add my listings</button>${back()}`);
    wireBack();
    body.querySelector("[data-go]").onclick = async () => {
      set(`<div class="muted">Reading your listings. Keep this tab open…</div>`);
      const read = await readWholePage();
      if (!read.listings?.length) return set(error("Couldn't see any listings on this page. Scroll down so they load, then try again.") + back()), wireBack();
      const r = await send({ type: "myPageSave", platform: PLATFORM, url, read });
      if (!r.ok) return set(error(r.data?.error || r.error || "That didn't work.") + back()), wireBack();
      const n = r.data.found.length;
      set(`<div style="font-weight:600">✓ ${r.data.live} listing${r.data.live === 1 ? "" : "s"} on your Selling page</div>
        ${n ? `<div class="note">${n} may have sold. Open Selling on Vintify to confirm.</div>` : ""}
        <div class="muted" style="margin-top:8px">Want this to update by itself? Click the Vintify icon in Chrome's toolbar and look for <b>Watch my pages</b>.</div>${back()}`);
      wireBack();
    };
  }

  // ======================================================================
  // 5. Auto-search: read a saved-search page the extension opened in the background
  // ======================================================================
  const pause = (min, max) => new Promise((r) => setTimeout(r, min + Math.random() * (max - min)));
  async function autoRead() {
    if (askedForCheck()) return { ok: false, blocked: true };
    // Scroll down a few screens slowly so the newest listings load.
    const steps = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < steps; i++) {
      window.scrollBy({ top: Math.round(window.innerHeight * (0.6 + Math.random() * 0.5)), behavior: "smooth" });
      await pause(2500, 5000);
    }
    const listings = itemAnchors().map(([href, a]) => readCard(href, a).listing).filter((l) => l.price > 0 && l.title).slice(0, 60);
    window.scrollTo({ top: 0 });
    return { ok: true, platform: PLATFORM, listings };
  }
  // "Search Vinted": no scrolling, just the first page of results as soon as it has settled.
  async function quickRead() {
    const read = () => itemAnchors().map(([href, a]) => readCard(href, a).listing).filter((l) => l.price > 0 && l.title);
    let last = -1;
    for (const end = Date.now() + 10000; Date.now() < end; ) {
      const n = itemAnchors().length;
      if (n && n === last) return { ok: true, listings: read().slice(0, 60) };
      last = n;
      if (!n && document.readyState === "complete" && askedForCheck()) return { ok: false, blocked: true };
      await pause(500, 700);
    }
    return askedForCheck() ? { ok: false, blocked: true } : { ok: true, listings: read().slice(0, 60) };
  }
  const askedForCheck = () => !!document.querySelector('iframe[src*="captcha"], iframe[src*="challenge"]')
    || /captcha|verify (that )?you are (a )?human|are you a (robot|human)|access denied|unusual (traffic|activity)|just a moment/i.test(`${document.title} ${(document.body?.innerText || "").slice(0, 2000)}`);

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    const job = { autoread: autoRead, mypageread: readWholePage, statsread: readListingStats }[msg?.type];
    if (!job) return false;
    job().then(reply, (e) => reply({ ok: false, error: String(e) }));
    return true;
  });

  // Did you just press "Search Vinted" on Vintify? Then read this page once and go back.
  if (PLATFORM === "vinted" && location.pathname.startsWith("/catalog")) (async () => {
    const { id } = await send({ type: "visitCheck" });
    if (!id) return;
    panel.classList.add("open");
    set(`<div class="muted">Reading these results. You'll go back to Vintify automatically in a few seconds, so there's nothing to click.</div>`);
    const result = await quickRead().catch(() => ({ ok: false }));
    const r = await send({ type: "visitDone", id, result });
    if (r.ok) return;
    set(`<div class="muted">${result.blocked ? "Vinted wants to check you're a person, so Vintify stopped. Nothing more will be read."
      : r.gone ? "Your Vintify page was closed or refreshed, so the results couldn't go back. Search again from Vintify."
      : "Vintify couldn't read this page. You can still browse it here."}</div>${back()}`);
    wireBack();
  })();
})();
