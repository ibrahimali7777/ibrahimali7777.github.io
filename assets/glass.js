/* ===========================================================================
   RS Limited — shared "liquid glass" runtime.
   Builds the shell (animated bg, pill nav, theme switcher, toasts, sheet) and
   provides small helpers + a hash router. Apps call G.mount({...}).
   =========================================================================== */
(function (w, d) {
  "use strict";
  const G = w.G = {};
  const $ = G.$ = (s, r = d) => r.querySelector(s);
  const $$ = G.$$ = (s, r = d) => [...r.querySelectorAll(s)];
  G.uid = () => Math.random().toString(36).slice(2, 9);
  G.esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  G.money = (n, cur = "£") => cur + (Math.round(n * 100) / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  G.sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  G.dstr = x => new Date(x).toISOString().slice(0, 10);
  G.today = () => G.dstr(Date.now());
  G.fmtDate = x => new Date(x).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  G.fmtShort = x => new Date(x).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  G.fmtTime = x => new Date(x).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  G.initials = n => (String(n || "").trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("") || "?").toUpperCase();
  G.hue = s => { let h = 0; for (const c of String(s || "")) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

  const ICONS = {
    sun: "M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
    moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z",
    drop: "M12 3s6 6.4 6 10.5A6 6 0 0 1 6 13.5C6 9.4 12 3 12 3Z"
  };
  function icon(path) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`; }
  G.icon = icon;

  /* ---- storage ---- */
  G.store = function (key, fallback) {
    return {
      get() { try { const r = JSON.parse(localStorage.getItem(key)); return r == null ? (typeof fallback === "function" ? fallback() : fallback) : r; } catch (e) { return typeof fallback === "function" ? fallback() : fallback; } },
      set(v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { } }
    };
  };

  /* ---- toasts ---- */
  const CHECK = "M5 13l4 4L19 7", INFO = "M12 8h.01M11 12h1v4h1";
  G.toast = function (title, opts = {}) {
    let host = $("#toasts"); if (!host) { host = d.createElement("div"); host.id = "toasts"; host.className = "toasts"; d.body.appendChild(host); }
    const kind = opts.kind || "ok";
    const el = d.createElement("div"); el.className = "toast glass " + kind;
    el.innerHTML = `<div class="ic">${icon(kind === "ok" ? CHECK : INFO)}</div><div><b>${G.esc(title)}</b>${opts.sub ? `<span>${G.esc(opts.sub)}</span>` : ""}</div>`;
    host.appendChild(el);
    setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 300); }, opts.ms || 2600);
  };

  /* ---- sheet / modal ---- */
  G.sheet = function (html, opts = {}) {
    let wrap = $("#sheetWrap");
    if (!wrap) { wrap = d.createElement("div"); wrap.id = "sheetWrap"; wrap.className = "sheet-wrap"; wrap.innerHTML = '<div class="sheet-scrim" data-close></div><div class="sheet glass" role="dialog" aria-modal="true"></div>'; d.body.appendChild(wrap); }
    wrap.hidden = false;
    const sheet = $(".sheet", wrap); sheet.innerHTML = html;
    $$("[data-close]", wrap).forEach(b => b.onclick = G.closeSheet);
    $(".sheet-scrim", wrap).onclick = G.closeSheet;
    if (opts.onOpen) opts.onOpen(sheet);
    const f = sheet.querySelector("input,select,textarea"); if (f && !opts.noFocus) setTimeout(() => f.focus(), 60);
    return sheet;
  };
  G.closeSheet = function () { const w = $("#sheetWrap"); if (w) w.hidden = true; };
  d.addEventListener("keydown", e => { if (e.key === "Escape") G.closeSheet(); });

  /* ---- theme ---- */
  let THEME_KEY = "rs:theme";
  function curTheme() { return d.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light"); }
  function setTheme(t) { if (t === "light") delete d.documentElement.dataset.theme; else d.documentElement.dataset.theme = t; try { localStorage.setItem(THEME_KEY, t); } catch (e) { } paintTheme(); }
  G.setTheme = setTheme;
  function paintTheme() {
    const t = curTheme();
    $$("#themeSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.t === t));
  }

  /* ---- mount shell ---- */
  G.mount = function (cfg) {
    THEME_KEY = (cfg.app || "rs") + ":theme";
    try { const t = localStorage.getItem(THEME_KEY); if (t && t !== "light") d.documentElement.dataset.theme = t; } catch (e) { }
    if (cfg.brand) d.documentElement.style.setProperty("--brand", cfg.brand);

    if (!$(".bg")) { const bg = d.createElement("div"); bg.className = "bg"; bg.setAttribute("aria-hidden", "true"); bg.innerHTML = "<i class='b1'></i><i class='b2'></i><i class='b3'></i>"; d.body.prepend(bg); }

    const tabs = (cfg.tabs || []).map(t => `<a class="tab" href="#/${t[0]}" data-route="${t[0]}">${icon(t[2])}<span>${G.esc(t[1])}</span></a>`).join("");
    const bar = d.createElement("header"); bar.className = "topbar";
    bar.innerHTML = `<div class="topbar-in glass">
      <a class="brand" href="#/${cfg.home || (cfg.tabs && cfg.tabs[0][0])}"><span class="logo">${cfg.logo || icon("M4 7h16M4 12h16M4 17h16")}</span><span class="brand-name">${G.esc(cfg.name || "")}</span></a>
      <nav class="tabs" id="tabs" aria-label="Main">${tabs}</nav>
      <div class="theme-seg" id="themeSeg" role="group" aria-label="Theme">
        <button data-t="light" title="Light" aria-label="Light">${icon(ICONS.sun)}</button>
        <button data-t="grey" title="Grey" aria-label="Grey">${icon(ICONS.drop)}</button>
        <button data-t="dark" title="Dark" aria-label="Dark">${icon(ICONS.moon)}</button>
      </div>
    </div>`;
    d.body.appendChild(bar);

    if (!$("#view")) { const m = d.createElement("main"); m.id = "view"; m.tabIndex = -1; d.body.appendChild(m); }
    if (!$("#toasts")) { const t = d.createElement("div"); t.id = "toasts"; t.className = "toasts"; d.body.appendChild(t); }

    $$("#themeSeg button").forEach(b => b.onclick = () => setTheme(b.dataset.t));
    paintTheme();

    G._cfg = cfg;
    const run = () => {
      const parts = (location.hash.slice(2) || cfg.home || cfg.tabs[0][0]).split("/");
      const route = parts[0];
      $$("#tabs .tab").forEach(a => a.setAttribute("aria-current", a.dataset.route === route ? "page" : "false"));
      const view = $("#view"); view.classList.remove("view-enter"); void view.offsetWidth; view.classList.add("view-enter");
      G.closeSheet();
      (cfg.render || function () { })(route, parts.slice(1), view);
    };
    w.addEventListener("hashchange", run);
    G.go = r => { location.hash = "#/" + r; };
    G.refresh = run;
    run();
  };
})(window, document);
