/* Faewox Home Panel v0.5.0 — Lemur-Inspired Obsidian Studio + Clean UX + Light Tile Studio */
(function () {
  // Ensure frontend bundle (Clock/Weather + Light Tile + 1,751 colored icons) is always loaded even on cold /faewox-home loads
  if (!window.__FAEWOX_FRONTEND_LOADED && !document.querySelector('script[data-faewox-fe]')) {
    const s = document.createElement("script");
    s.src = "/faewox_home/faewox-home-frontend.js?v=2.4.5";
    s.dataset.faewoxFe = "1";
    s.onload = () => window.dispatchEvent(new CustomEvent("faewox-frontend-ready"));
    document.head.appendChild(s);
  }

  const NOISE_RE = /(auto_off|auto_update|child_lock|power_outage|network_indicator|detach_relay|overload|proportional|multiline|text_font|screen_size|water_flow|active_map|cloud_connection|clock_format|clock_show|display_mode|text_animation|text_color|text_perfect|power_on_behavior|turbo_mode|delayed_power|outlet_control|_led$|_mute)/i;

  const DAYS = [
    ["mon", "Pazartesi"],
    ["tue", "Salı"],
    ["wed", "Çarşamba"],
    ["thu", "Perşembe"],
    ["fri", "Cuma"],
    ["sat", "Cumartesi"],
    ["sun", "Pazar"],
  ];

  const STATE_TR = { idle: "Boş", running: "Çalışıyor", done: "Bitti" };

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function slugify(s) {
    return (
      String(s || "item")
        .toLowerCase()
        .replace(/[ç]/g, "c")
        .replace(/[ğ]/g, "g")
        .replace(/[ıİ]/g, "i")
        .replace(/[ö]/g, "o")
        .replace(/[ş]/g, "s")
        .replace(/[ü]/g, "u")
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "") || "item"
    );
  }

  async function copyText(text) {
    if (window.isSecureContext && navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {}
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  function iconSvg(name, fallbackMdi) {
    if (window.__FAEWOX_RESOLVE_SVG) {
      const svg = window.__FAEWOX_RESOLVE_SVG(name);
      if (svg) return `<span class="fic">${svg}</span>`;
    }
    return `<ha-icon icon="${esc(fallbackMdi || "mdi:circle-outline")}" style="--mdc-icon-size:18px"></ha-icon>`;
  }

  class FaewoxHomePanel extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._hass = null;
      this._tab = "cards";
      this._data = null;
      this._dirty = false;
      this._iconQuery = "";
      this._chipFilters = {};
      this._openPickers = {};
      this._studioMode = "clock"; // clock | light
      this._loaded = false;
      this._cw = {
        entity: "",
        layout: "stacked",
        show_clock: true,
        show_date: true,
        show_weather: true,
        transparent: false,
        align: "center",
        clock_size: 52,
        info_size: 19,
        icon_size: 26,
      };
      this._lt = {
        entity: "",
        name: "",
        icon: "faewox:ceiling-light",
        tap_action: "toggle",
        hold_action: "popup",
        preset_entity: "",
        segments: [],
      };
      this._onIcons = () => {
        if (this._loaded) this._render();
      };
      this._onFeReady = () => {
        if (window.__FAEWOX_ICONS) window.__FAEWOX_ICONS.listeners.add(this._onIcons);
        if (window.__FAEWOX_LOAD_ICONS) window.__FAEWOX_LOAD_ICONS();
        if (this._loaded) this._render();
      };
    }

    connectedCallback() {
      window.addEventListener("faewox-frontend-ready", this._onFeReady);
    }

    set hass(hass) {
      const first = !this._hass;
      this._hass = hass;
      if (first) {
        const keys = Object.keys(hass.states || {});
        const w = keys.find((e) => e.startsWith("weather.")) || "";
        const l = keys.find((e) => e.startsWith("light.")) || "";
        if (!this._cw.entity && w) this._cw.entity = w;
        if (!this._lt.entity && l) this._lt.entity = l;
        if (window.__FAEWOX_ICONS) window.__FAEWOX_ICONS.listeners.add(this._onIcons);
        if (window.__FAEWOX_LOAD_ICONS) window.__FAEWOX_LOAD_ICONS();
        this._load();
      }
    }

    disconnectedCallback() {
      window.removeEventListener("faewox-frontend-ready", this._onFeReady);
      if (window.__FAEWOX_ICONS) window.__FAEWOX_ICONS.listeners.delete(this._onIcons);
    }

    async _load() {
      if (!this._hass) return;
      try {
        this._data = await this._hass.callWS({ type: "faewox_home/get_state" });
        if (this._data?.config?.language && window.__FAEWOX_SET_LANG) {
          window.__FAEWOX_SET_LANG(this._data.config.language);
        }
        this._loaded = true;
        this._dirty = false;
        this._render();
      } catch (e) {
        this.shadowRoot.innerHTML = `<div style="padding:24px;color:#EE6A5F;font-family:sans-serif">Faewox Home yüklenemedi: ${esc(e.message || e)}</div>`;
      }
    }

    _markDirty() {
      this._dirty = true;
      const bar = this.shadowRoot.querySelector(".save-bar");
      if (bar) bar.classList.add("show");
    }

    _toast(msg) {
      const el = this.shadowRoot.querySelector(".toast");
      if (!el) return;
      el.textContent = msg;
      el.classList.add("show");
      clearTimeout(this._toastT);
      this._toastT = setTimeout(() => el.classList.remove("show"), 2400);
    }

    async _save() {
      if (!this._hass || !this._data) return;
      await this._hass.callWS({
        type: "faewox_home/save_config",
        config: this._data.config,
      });
      this._dirty = false;
      this._toast(this._t("Kaydedildi", "Saved"));
      await this._load();
    }

    _entities(domains, filterNoise = false) {
      if (!this._hass) return [];
      const set = new Set(domains);
      return Object.values(this._hass.states)
        .filter((s) => {
          if (!set.has(s.entity_id.split(".")[0])) return false;
          if (filterNoise && NOISE_RE.test(s.entity_id)) return false;
          return true;
        })
        .sort((a, b) =>
          (a.attributes.friendly_name || a.entity_id).localeCompare(
            b.attributes.friendly_name || b.entity_id,
            "tr"
          )
        );
    }

    _powerEntities() {
      if (!this._hass) return [];
      return Object.values(this._hass.states)
        .filter(
          (s) =>
            s.entity_id.startsWith("sensor.") &&
            !s.entity_id.startsWith("sensor.faewox_") &&
            (s.attributes.device_class === "power" ||
              s.attributes.unit_of_measurement === "W" ||
              s.entity_id.includes("power"))
        )
        .sort((a, b) => a.entity_id.localeCompare(b.entity_id));
    }

    _energyEntities() {
      if (!this._hass) return [];
      return Object.values(this._hass.states)
        .filter(
          (s) =>
            s.entity_id.startsWith("sensor.") &&
            !s.entity_id.startsWith("sensor.faewox_") &&
            (s.attributes.device_class === "energy" ||
              s.attributes.unit_of_measurement === "kWh" ||
              s.entity_id.includes("energy"))
        )
        .sort((a, b) => a.entity_id.localeCompare(b.entity_id));
    }

    _tgHtml(id, label, checked, extraAttr = "") {
      return `
        <label class="tg-row">
          <input type="checkbox" ${id ? `id="${id}"` : ""} ${extraAttr} ${checked ? "checked" : ""} />
          <span class="tg"></span>
          <span class="tg-lbl">${esc(label)}</span>
        </label>
      `;
    }

    _isEn() {
      const cfg = this._data?.config || {};
      if (cfg.language === "en") return true;
      if (cfg.language === "tr") return false;
      return window.__FAEWOX_GET_LANG ? window.__FAEWOX_GET_LANG(this._hass) === "en" : false;
    }

    _t(tr, en) {
      return this._isEn() ? en : tr;
    }

    _chipPickerHtml(pickerId, items, selectedList, placeholder = "") {
      const ph = placeholder || this._t("Ara...", "Search...");
      const sel = new Set(selectedList || []);
      const open = Boolean(this._openPickers[pickerId]);
      const selectedItems = items.filter((it) => sel.has(it.id));
      const q = (this._chipFilters[pickerId] || "").toLowerCase().trim();
      const filtered = items.filter(
        (it) =>
          !q ||
          it.label.toLowerCase().includes(q) ||
          it.id.toLowerCase().includes(q)
      );

      return `
        <div class="picker" data-picker="${esc(pickerId)}">
          <div class="row" style="justify-content:space-between;${open ? "margin-bottom:8px" : ""}">
            <div class="chips" style="max-height:none;flex:1">
              ${
                selectedItems.length
                  ? selectedItems
                      .map((it) => {
                        const dot = it.dot ? `<span class="dot" style="background:${it.dot}"></span>` : "";
                        return `<button type="button" class="chip on" data-pid="${esc(pickerId)}" data-val="${esc(it.id)}" title="${this._t("Kaldırmak için tıkla", "Click to remove")}">${dot}<span>${esc(it.label)}</span><span class="ck">×</span></button>`;
                      })
                      .join("")
                  : `<span class="mu">${this._t("Henüz seçilmedi", "None selected")}</span>`
              }
            </div>
            <button type="button" class="btn sm" data-ptog="${esc(pickerId)}">${open ? this._t("Tamam", "Done") : `${this._t("+ Seç", "+ Select")} (${items.length})`}</button>
          </div>
          ${
            open
              ? `
                <div style="border-top:1px solid var(--ln);padding-top:8px">
                  ${
                    items.length > 5
                      ? `<input type="text" class="inp p-search" data-psearch="${esc(pickerId)}" placeholder="${esc(ph)}" value="${esc(this._chipFilters[pickerId] || "")}" />`
                      : ""
                  }
                  <div class="chips">
                    ${
                      filtered.length
                        ? filtered
                            .map((it) => {
                              const on = sel.has(it.id);
                              const dot = it.dot ? `<span class="dot" style="background:${it.dot}"></span>` : "";
                              return `<button type="button" class="chip ${on ? "on" : ""}" data-pid="${esc(pickerId)}" data-val="${esc(it.id)}" title="${esc(it.id)}">${dot}<span>${esc(it.label)}</span>${on ? '<span class="ck">✓</span>' : ""}</button>`;
                            })
                            .join("")
                        : `<span class="mu">${this._t("Eşleşen öğe yok", "No matching items")}</span>`
                    }
                  </div>
                </div>
              `
              : ""
          }
        </div>
      `;
    }

    _bindChipPicker(root, pickerId, getArr, setArr) {
      const tog = root.querySelector(`[data-ptog="${pickerId}"]`);
      if (tog) {
        tog.onclick = () => {
          this._openPickers[pickerId] = !this._openPickers[pickerId];
          this._render();
        };
      }
      const search = root.querySelector(`[data-psearch="${pickerId}"]`);
      if (search) {
        search.oninput = (e) => {
          this._chipFilters[pickerId] = e.target.value;
          const pos = e.target.selectionStart;
          this._render();
          const inp = this.shadowRoot.querySelector(`[data-psearch="${pickerId}"]`);
          if (inp) {
            inp.focus();
            inp.setSelectionRange(pos, pos);
          }
        };
      }
      root.querySelectorAll(`[data-pid="${pickerId}"]`).forEach((btn) => {
        btn.onclick = () => {
          const val = btn.dataset.val;
          const cur = new Set(getArr() || []);
          if (cur.has(val)) cur.delete(val);
          else cur.add(val);
          setArr(Array.from(cur));
          this._markDirty();
          this._render();
        };
      });
    }

    _render() {
      if (!this._loaded || !this._data) return;
      const cfg = this._data.config;
      const en = this._data.energy_snapshot || {};
      const apps = cfg.appliances || [];
      const rts = this._data.appliances_runtime || {};
      const runningCount = apps.filter((a) => (rts[a.id]?.state || "idle") === "running").length;
      const doneCount = apps.filter((a) => (rts[a.id]?.state || "idle") === "done").length;
      const combiSt = cfg.combi?.climate_entity ? this._hass?.states[cfg.combi.climate_entity] : null;
      const persons = cfg.presence?.persons || [];
      const homeCount = persons.filter((p) => this._hass?.states[p]?.state === "home").length;
      const lowBats = (this._data.batteries || []).filter((b) => b.low).length;

      const curLang = cfg.language === "en" || cfg.language === "tr" ? cfg.language : window.__FAEWOX_GET_LANG ? window.__FAEWOX_GET_LANG(this._hass) : "tr";
      const isEn = curLang === "en";
      const tabs = [
        ["energy", isEn ? "Energy" : "Enerji", "mdi:lightning-bolt", `${en.total_power ?? 0} W`],
        ["appliances", isEn ? "Appliances" : "Makineler", "mdi:washing-machine", doneCount ? `${doneCount} ${isEn ? "Done" : "Bitti"}` : runningCount ? `${runningCount} ${isEn ? "Active" : "Aktif"}` : `${apps.length}`],
        ["combi", isEn ? "Boiler / HVAC" : "Kombi", "mdi:radiator", combiSt ? `${combiSt.attributes.current_temperature ?? "—"}°` : "—"],
        ["presence", isEn ? "People & Battery" : "Kişiler & Piller", "mdi:account-group", lowBats ? `⚠ ${lowBats}` : `${homeCount}/${persons.length}`],
        ["scenes", isEn ? "Scenes" : "Sahneler", "mdi:palette", `${(cfg.rooms || []).reduce((a, r) => a + (r.scenes || []).length, 0)}`],
        ["cards", isEn ? "Cards & Icons" : "Kartlar & İkonlar", "mdi:lightbulb", "1.751"],
      ];

      this.shadowRoot.innerHTML = `
        <style>
          :host {
            display: block; min-height: 100vh;
            --bg: #0B0C0E; --s1: #131417; --s2: #18191D; --s3: #1F2125; --s4: #272A2F; --s5: #30333A;
            --ln: rgba(255,255,255,.06); --ln2: rgba(255,255,255,.10); --ln3: rgba(255,255,255,.18);
            --tx: #ECEDEE; --tx2: #B3B7BE; --mu: #7C818A;
            --ac: #DE541E; --ac2: #D6D6B1;
            --acs: rgba(222,84,30,.14); --acl: rgba(222,84,30,.52); --actx: #FFF7F4;
            --tint: #1E1411;
            --red: #EE6A5F; --reds: rgba(238,106,95,.12);
            --grn: #2DD4A7; --grns: rgba(45,212,167,.13);
            --r1: 22px; --r2: 14px; --r3: 10px;
            background: var(--bg); color: var(--tx);
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            font-size: 14px; line-height: 1.4;
          }
          * { box-sizing: border-box; }
          button, input, select { font-family: inherit; color: inherit; font-size: inherit; }
          button { cursor: pointer; }
          .app { max-width: 1260px; margin: 0 auto; padding: 0 18px 88px; display: flex; flex-direction: column; gap: 12px; }
          .fic { display: inline-flex; width: 20px; height: 20px; align-items: center; justify-content: center; flex: none; }
          .fic svg { width: 100%; height: 100%; display: block; }
          .mu { color: var(--mu); font-size: 12.5px; }

          /* Lemur-style compact top bar */
          .top { display: flex; align-items: center; gap: 10px; min-height: 62px; flex-wrap: wrap; }
          .lg { width: 34px; height: 34px; border-radius: 10px; overflow: hidden; flex: none; border: 1px solid rgba(34,230,245,.35); }
          .lg img { width: 100%; height: 100%; display: block; }
          .top h1 { font-size: 17px; font-weight: 700; margin: 0 4px 0 2px; letter-spacing: -.01em; }
          .badge { font-size: 11.5px; font-weight: 600; padding: 3px 10px; border-radius: 99px; background: var(--acs); color: var(--ac); border: 1px solid var(--acl); }
          .grow { flex: 1; }

          /* Buttons (Lemur crisp 34px) */
          .btn {
            display: inline-flex; align-items: center; justify-content: center; gap: 7px;
            height: 34px; padding: 0 13px; border-radius: var(--r3);
            border: 1px solid var(--ln2); background: var(--s2); font-size: 13px; font-weight: 500;
            color: var(--tx); white-space: nowrap; transition: background .12s, border-color .12s;
          }
          .btn:hover { background: var(--s3); border-color: var(--ln3); }
          .btn.pri { background: var(--ac); color: var(--actx); border-color: var(--ac); font-weight: 700; }
          .btn.pri:hover { filter: brightness(1.06); }
          .btn.dan { color: var(--red); border-color: rgba(238,106,95,.28); background: var(--reds); }
          .btn.sm { height: 30px; font-size: 12.5px; padding: 0 10px; }

          /* Lemur-style Tab Dock */
          .rblock { background: var(--s1); border: 1px solid var(--ln); border-radius: var(--r1); padding: 8px; }
          .rooms { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; }
          .rooms::-webkit-scrollbar { display: none; }
          .rb {
            display: flex; align-items: center; gap: 7px; padding: 9px 13px; border-radius: var(--r2);
            background: var(--s2); border: 1px solid transparent; font-weight: 600; font-size: 13px;
            white-space: nowrap; color: var(--tx2); flex: none; transition: all .14s;
          }
          .rb:hover { background: var(--s3); color: var(--tx); }
          .rb.on { background: var(--tint); color: var(--ac); border-color: var(--acl); }
          .rb .cb { font-size: 11px; font-weight: 600; padding: 2px 7px; border-radius: 99px; background: var(--s4); color: var(--tx2); }
          .rb.on .cb { background: var(--acs); color: var(--ac); }

          /* Containers & Surfaces */
          #content { display: flex; flex-direction: column; gap: 12px; }
          .panel { background: var(--s1); border: 1px solid var(--ln); border-radius: var(--r1); padding: 16px; }
          .g3-fixed { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
          .g3-fixed > * { min-width: 0; }
          .phd { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
          .ptitle { display: inline-flex; align-items: center; gap: 9px; font-size: 15px; font-weight: 700; color: var(--tx); }
          .sec-lbl { font-size: 11px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: var(--mu); margin: 14px 0 8px; }

          /* Split Studio Layout (Lemur .main: Preview left + Inspector right) */
          .studio { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(340px, 420px); gap: 12px; align-items: start; }
          @media (max-width: 900px) { .studio { grid-template-columns: 1fr; } }
          .pvbox {
            border-radius: var(--r2); background: #08090B; border: 1px solid var(--ln);
            min-height: 220px; display: flex; align-items: center; justify-content: center; padding: 28px 20px;
          }
          .pvbox > * { width: 100%; max-width: 520px; }

          /* Grids */
          .g2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; }
          .g3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; }
          .g4 { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 10px; }
          .g2 > *, .g3 > *, .g4 > * { min-width: 0; overflow: hidden; }
          select.inp { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }

          /* Sub-cards (Lemur .s2) */
          .sub { background: var(--s2); border: 1px solid var(--ln); border-radius: var(--r2); padding: 14px; }
          .stat-val { font-size: 24px; font-weight: 700; letter-spacing: -.02em; margin-top: 4px; color: var(--tx); }

          /* Fields & Lemur Inputs */
          .fld { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
          .fld > span { font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--mu); }
          .inp {
            height: 36px; border-radius: var(--r3); border: 1px solid var(--ln2);
            background: var(--s2); padding: 0 11px; color: var(--tx); outline: none;
            min-width: 0; width: 100%; text-overflow: ellipsis;
          }
          .inp:focus { border-color: var(--acl); background: var(--s3); }
          input[type="range"] { width: 100%; accent-color: var(--ac); cursor: pointer; }

          /* Lemur Segmented Control (.seg) */
          .seg { display: inline-flex; padding: 3px; gap: 2px; border-radius: 11px; background: var(--s2); border: 1px solid var(--ln2); width: 100%; }
          .seg button {
            flex: 1; height: 30px; padding: 0 10px; border: none; border-radius: 8px;
            background: none; color: var(--tx2); font-weight: 500; font-size: 12.5px; white-space: nowrap;
          }
          .seg button:hover { color: var(--tx); }
          .seg button.on { background: var(--s4); color: var(--ac); font-weight: 700; box-shadow: 0 1px 2px rgba(0,0,0,.35); }

          /* Lemur Toggle (.tg) */
          .tg-row { display: inline-flex; align-items: center; gap: 10px; cursor: pointer; user-select: none; }
          .tg-row input { display: none; }
          .tg { width: 40px; height: 22px; border-radius: 99px; background: var(--s5); position: relative; flex: none; transition: background .15s; }
          .tg::after { content: ''; position: absolute; left: 3px; top: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: left .15s; }
          .tg-row input:checked + .tg { background: var(--ac); }
          .tg-row input:checked + .tg::after { left: 21px; background: var(--actx); }
          .tg-lbl { font-size: 13.5px; color: var(--tx); }

          /* Chip Picker */
          .picker { background: var(--s2); border: 1px solid var(--ln); border-radius: var(--r2); padding: 10px; }
          .p-search { margin-bottom: 8px; height: 32px !important; font-size: 12.5px !important; }
          .chips { display: flex; flex-wrap: wrap; gap: 6px; max-height: 170px; overflow-y: auto; }
          .chip {
            border: 1px solid var(--ln2); background: var(--s3); color: var(--tx2);
            border-radius: 99px; padding: 5px 11px; font-size: 12px; font-weight: 500;
            display: inline-flex; align-items: center; gap: 6px; transition: all .12s;
          }
          .chip:hover { border-color: var(--ln3); color: var(--tx); }
          .chip.on { background: var(--acs); border-color: var(--acl); color: var(--ac); font-weight: 600; }
          .chip .dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }

          /* Rows & Pills */
          .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
          .pill { font-size: 11.5px; padding: 3px 9px; border-radius: 99px; font-weight: 600; display: inline-flex; align-items: center; gap: 5px; background: var(--s3); color: var(--tx2); }
          .pill.ac { background: var(--acs); color: var(--ac); }
          .pill.grn { background: var(--grns); color: var(--grn); }
          .pill.red { background: var(--reds); color: var(--red); }

          /* Bars */
          .bar-bg { height: 7px; border-radius: 99px; background: var(--s4); overflow: hidden; margin-top: 8px; }
          .bar-fill { height: 100%; border-radius: 99px; transition: width .25s; }

          /* Schedule Day Rows */
          .day-row {
            display: grid; grid-template-columns: 140px 1fr 1fr 64px; gap: 8px; align-items: center;
            padding: 7px 10px; border-radius: var(--r3); background: var(--s2); border: 1px solid var(--ln); margin-bottom: 6px;
          }

          /* Scene Cards */
          .sc-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 10px; margin-top: 12px; }
          .sc-card { background: var(--s2); border: 1px solid var(--ln2); border-radius: var(--r2); padding: 12px; display: flex; flex-direction: column; gap: 10px; }
          .swatches { display: flex; gap: 5px; flex-wrap: wrap; }
          .swatch { width: 15px; height: 15px; border-radius: 50%; border: 1px solid rgba(255,255,255,.2); }

          /* Code & Icon Grid */
          .code {
            background: #08090B; padding: 12px 14px; border-radius: var(--r2);
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px;
            white-space: pre-wrap; border: 1px solid var(--ln); color: var(--tx2); margin-top: 10px;
          }
          .ic-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; margin-top: 10px; max-height: 430px; overflow-y: auto; }
          .ic-tile {
            background: var(--s2); border: 1px solid var(--ln); border-radius: var(--r2);
            padding: 11px 8px; display: flex; flex-direction: column; align-items: center; gap: 7px;
            cursor: pointer; text-align: center; transition: all .13s;
          }
          .ic-tile:hover { border-color: var(--acl); background: var(--tint); }
          .ic-tile .svg { width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; }
          .ic-tile .svg svg { width: 100%; height: 100%; }
          .ic-tile .nm { font-size: 11px; color: var(--tx2); word-break: break-all; }

          /* Floating Save Bar & Toast */
          .save-bar {
            position: fixed; bottom: 18px; left: 50%; transform: translate(-50%, 90px);
            background: var(--s1); border: 1px solid var(--acl);
            box-shadow: 0 12px 36px rgba(0,0,0,.65); border-radius: 14px;
            padding: 10px 14px; display: flex; align-items: center; gap: 12px; z-index: 900; transition: transform .2s;
          }
          .save-bar.show { transform: translate(-50%, 0); }
          .toast {
            position: fixed; top: 18px; right: 18px; background: var(--ac); color: var(--actx);
            padding: 9px 16px; border-radius: 10px; font-weight: 700; font-size: 13px;
            opacity: 0; pointer-events: none; transition: opacity .18s; z-index: 999;
          }
          .toast.show { opacity: 1; }
        </style>

        <div class="app">
          <div class="top">
            <div class="lg"><img src="/faewox_home/icon.png" alt="Faewox Home" /></div>
            <h1>Faewox Home</h1>
            <span class="badge">v${esc(this._data.version)}</span>
            <span class="grow"></span>
            <div class="seg" style="width:auto;min-width:96px">
              <button type="button" data-lang="tr" class="${!isEn ? "on" : ""}">TR</button>
              <button type="button" data-lang="en" class="${isEn ? "on" : ""}">EN</button>
            </div>
            <button class="btn" id="btn-reload">${isEn ? "Refresh" : "Yenile"}</button>
            <button class="btn pri" id="btn-save">${isEn ? "Save" : "Kaydet"}</button>
          </div>

          <div class="rblock">
            <div class="rooms">
              ${tabs
                .map(
                  ([k, label, ic, meta]) =>
                    `<button class="rb ${this._tab === k ? "on" : ""}" data-tab="${k}">${iconSvg(ic, ic)}<span>${label}</span><span class="cb">${esc(meta)}</span></button>`
                )
                .join("")}
            </div>
          </div>

          <div id="content"></div>
        </div>

        <div class="save-bar ${this._dirty ? "show" : ""}">
          <span style="font-size:13px;font-weight:600">${this._t("Kaydedilmemiş değişiklikler var", "You have unsaved changes")}</span>
          <button class="btn sm" id="bar-discard">${this._t("Vazgeç", "Discard")}</button>
          <button class="btn pri sm" id="bar-save">${this._t("Kaydet", "Save")}</button>
        </div>
        <div class="toast"></div>
      `;

      this.shadowRoot.querySelectorAll(".rb").forEach((b) => {
        b.onclick = () => {
          this._tab = b.dataset.tab;
          this._render();
        };
      });
      this.shadowRoot.querySelectorAll("[data-lang]").forEach((b) => {
        b.onclick = async () => {
          const lang = b.dataset.lang;
          cfg.language = lang;
          if (window.__FAEWOX_SET_LANG) window.__FAEWOX_SET_LANG(lang);
          this._render();
          await this._save();
        };
      });
      this.shadowRoot.getElementById("btn-reload").onclick = () => this._load();
      this.shadowRoot.getElementById("btn-save").onclick = () => this._save();
      this.shadowRoot.getElementById("bar-save").onclick = () => this._save();
      this.shadowRoot.getElementById("bar-discard").onclick = () => this._load();

      const content = this.shadowRoot.getElementById("content");
      if (this._tab === "energy") this._renderEnergy(content, cfg);
      else if (this._tab === "appliances") this._renderAppliances(content, cfg);
      else if (this._tab === "combi") this._renderCombi(content, cfg);
      else if (this._tab === "presence") this._renderPresence(content, cfg);
      else if (this._tab === "scenes") this._renderScenes(content, cfg);
      else if (this._tab === "cards") this._renderCards(content);
    }

    // =========================================================================
    // TAB: KARTLAR & İKONLAR (Interactive Split Studio — Lemur-style!)
    // =========================================================================
    _cwYaml() {
      const c = this._cw;
      return [
        `type: custom:faewox-clock-weather-card`,
        c.entity ? `entity: ${c.entity}` : null,
        `layout: ${c.layout}`,
        `show_clock: ${c.show_clock}`,
        `show_date: ${c.show_date}`,
        `show_weather: ${c.show_weather}`,
        `align: ${c.align}`,
        `transparent: ${c.transparent}`,
        `clock_size: ${c.clock_size}`,
        `info_size: ${c.info_size}`,
        `icon_size: ${c.icon_size}`,
      ]
        .filter(Boolean)
        .join("\n");
    }

    _ltYaml() {
      const l = this._lt;
      const lines = [
        `type: custom:faewox-light-tile-card`,
        l.entity ? `entity: ${l.entity}` : null,
        l.name ? `name: ${l.name}` : null,
        l.icon ? `icon: ${l.icon}` : null,
        `tap_action: ${l.tap_action}`,
        `hold_action: ${l.hold_action}`,
        l.preset_entity ? `preset_entity: ${l.preset_entity}` : null,
      ].filter(Boolean);
      if (l.segments && l.segments.length) {
        lines.push("segments:");
        l.segments.forEach((s) => lines.push(`  - ${s}`));
      }
      return lines.join("\n");
    }

    _renderCards(el) {
      const c = this._cw;
      const l = this._lt;
      const weathers = this._entities(["weather"]);
      const lights = this._entities(["light"]);
      const selects = this._entities(["select"], true);
      if (!c.entity && weathers.length) c.entity = weathers[0].entity_id;
      if (!l.entity && lights.length) l.entity = lights[0].entity_id;

      const isClock = this._studioMode === "clock";

      el.innerHTML = `
        <div class="panel" style="padding:12px 16px">
          <div class="row" style="justify-content:space-between;align-items:center">
            <div>
              <span class="ptitle">${iconSvg("mdi:lightbulb", "mdi:lightbulb")}<span>${this._t("Kart Kataloğu & İkon Stüdyosu", "Card Catalog & Icon Studio")}</span></span>
              <div class="mu" style="margin-top:4px">${this._t(
                "Tüm Faewox kartları (Akıllı Karo · Kombi · Enerji · Sistem Hub · Stor Perde · Kişi · Sahne Seçici · Mobil Alt Menü) artık doğrudan Home Assistant <strong>Kart Ekle / Düzenle</strong> ekranından tam görsel editörle özelleştirilebilir.",
                "All Faewox cards (Smart Tile · Boiler · Energy · System Hub · Cover · Person · Select Box · Mobile Footer) can be customized directly from Home Assistant's <strong>Add / Edit Card</strong> visual editor."
              )}</div>
            </div>
          </div>
        </div>

        ${
          true
            ? `
              <div class="studio">
                <div class="panel">
                  <div class="phd">
                    <span class="ptitle">${iconSvg("mdi:weather-partly-cloudy", "mdi:weather-partly-cloudy")}<span>Canlı Önizleme · Saat &amp; Hava Durumu</span></span>
                    <button class="btn pri sm" id="copy-yaml">YAML Kopyala</button>
                  </div>
                  <div class="pvbox" id="cw-stage"></div>
                  <div class="code" id="cw-yaml">${esc(this._cwYaml())}</div>
                </div>

                <div class="panel">
                  <div class="phd">
                    <span class="ptitle">Kart Ayarları</span>
                    <span class="mu">Evim panosuna kopyala</span>
                  </div>

                  <div class="sec-lbl" style="margin-top:0">Bileşenler (Ekle / Çıkar)</div>
                  <div class="row" style="gap:14px;margin-bottom:12px">
                    ${this._tgHtml("cw-clock", "Saat", c.show_clock)}
                    ${this._tgHtml("cw-date", "Tarih", c.show_date)}
                    ${this._tgHtml("cw-weather", "Hava Durumu", c.show_weather)}
                    ${this._tgHtml("cw-trans", "Şeffaf Zemin", c.transparent)}
                  </div>

                  <label class="fld" style="margin-bottom:12px">
                    <span>Hava Durumu Varlığı</span>
                    <select class="inp" id="cw-ent">
                      <option value="">Seçilmedi</option>
                      ${weathers.map((w) => `<option value="${esc(w.entity_id)}" ${c.entity === w.entity_id ? "selected" : ""}>${esc(w.attributes.friendly_name || w.entity_id)} (${esc(w.entity_id)})</option>`).join("")}
                    </select>
                  </label>

                  <label class="fld" style="margin-bottom:12px">
                    <span>Yerleşim Düzeni</span>
                    <div class="seg">
                      <button type="button" data-lay="stacked" class="${c.layout === "stacked" ? "on" : ""}">Alt Alta</button>
                      <button type="button" data-lay="horizontal" class="${c.layout === "horizontal" ? "on" : ""}">Yan Yana</button>
                      <button type="button" data-lay="inline" class="${c.layout === "inline" ? "on" : ""}">Tek Satır</button>
                    </div>
                  </label>

                  <label class="fld" style="margin-bottom:14px">
                    <span>Hizalama</span>
                    <div class="seg">
                      <button type="button" data-al="left" class="${c.align === "left" ? "on" : ""}">Sol</button>
                      <button type="button" data-al="center" class="${c.align === "center" ? "on" : ""}">Orta</button>
                      <button type="button" data-al="right" class="${c.align === "right" ? "on" : ""}">Sağ</button>
                    </div>
                  </label>

                  <div class="sec-lbl">Boyutlar</div>
                  <label class="fld" style="margin-bottom:10px">
                    <span>Saat Boyutu: <strong style="color:var(--tx)">${c.clock_size} px</strong></span>
                    <input id="cw-cs" type="range" min="24" max="88" value="${c.clock_size}" />
                  </label>
                  <label class="fld" style="margin-bottom:10px">
                    <span>Tarih / Hava Yazı Boyutu: <strong style="color:var(--tx)">${c.info_size} px</strong></span>
                    <input id="cw-is" type="range" min="11" max="32" value="${c.info_size}" />
                  </label>
                  <label class="fld">
                    <span>Hava İkon Boyutu: <strong style="color:var(--tx)">${c.icon_size} px</strong></span>
                    <input id="cw-ics" type="range" min="16" max="52" value="${c.icon_size}" />
                  </label>
                </div>
              </div>
            `
            : `
              <div class="studio">
                <div class="panel">
                  <div class="phd">
                    <span class="ptitle">${iconSvg("mdi:lightbulb", "mdi:lightbulb")}<span>Canlı Önizleme · Işık Karosu (Basılı Tut = Pencere)</span></span>
                    <div class="row">
                      <button class="btn sm" id="lt-test-pop">Pencereyi Aç</button>
                      <button class="btn pri sm" id="copy-lt-yaml">YAML Kopyala</button>
                    </div>
                  </div>
                  <div class="pvbox" id="lt-stage"></div>
                  <div class="code" id="lt-yaml">${esc(this._ltYaml())}</div>
                </div>

                <div class="panel">
                  <div class="phd"><span class="ptitle">Işık Karosu Ayarları</span></div>
                  <label class="fld" style="margin-bottom:10px">
                    <span>Işık Varlığı</span>
                    <select class="inp" id="lt-ent">
                      ${lights.map((x) => `<option value="${esc(x.entity_id)}" ${l.entity === x.entity_id ? "selected" : ""}>${esc(x.attributes.friendly_name || x.entity_id)} (${esc(x.entity_id)})</option>`).join("")}
                    </select>
                  </label>
                  <div class="g2" style="margin-bottom:10px">
                    <label class="fld"><span>Ad (opsiyonel)</span><input class="inp" id="lt-name" type="text" value="${esc(l.name)}" placeholder="Otomatik" /></label>
                    <label class="fld"><span>İkon</span><input class="inp" id="lt-icon" type="text" value="${esc(l.icon)}" placeholder="faewox:ceiling-light" /></label>
                  </div>
                  <label class="fld" style="margin-bottom:10px">
                    <span>Tek Tıklama</span>
                    <div class="seg">
                      <button type="button" data-ltap="toggle" class="${l.tap_action === "toggle" ? "on" : ""}">Aç / Kapat</button>
                      <button type="button" data-ltap="popup" class="${l.tap_action === "popup" ? "on" : ""}">Işık Penceresi</button>
                    </div>
                  </label>
                  <label class="fld" style="margin-bottom:10px">
                    <span>Basılı Tutma</span>
                    <div class="seg">
                      <button type="button" data-lhold="popup" class="${l.hold_action === "popup" ? "on" : ""}">Işık Penceresi</button>
                      <button type="button" data-lhold="toggle" class="${l.hold_action === "toggle" ? "on" : ""}">Aç / Kapat</button>
                    </div>
                  </label>
                  <label class="fld" style="margin-bottom:10px">
                    <span>WLED Preset Seçici (opsiyonel)</span>
                    <select class="inp" id="lt-pre">
                      <option value="">Yok</option>
                      ${selects.map((x) => `<option value="${esc(x.entity_id)}" ${l.preset_entity === x.entity_id ? "selected" : ""}>${esc(x.attributes.friendly_name || x.entity_id)}</option>`).join("")}
                    </select>
                  </label>
                  <div class="sec-lbl">Segment Işıkları (TV Ünitesi vb. için opsiyonel)</div>
                  ${this._chipPickerHtml("lt_segs", lights.map((x) => ({ id: x.entity_id, label: x.attributes.friendly_name || x.entity_id })), l.segments, "Segment ara...")}
                </div>
              </div>
            `
        }

        <div class="panel">
          <div class="phd">
            <span class="ptitle">${iconSvg("mdi:lightbulb", "mdi:lightbulb")}<span>${this._t("Renkli İkon Tarayıcı", "Colored Icon Browser")} (<code>faewox:</code> · 1.751)</span></span>
            <span class="mu">${this._t("Tıkla & kopyala · Bubble Card dahil tüm kartlarda çalışır", "Click to copy · Works across all cards including Bubble Card")}</span>
          </div>
          <input type="text" class="inp" id="ic-search" placeholder="${this._t("İkon ara (ör. washing, weather, lamp, desk, tv, battery...)", "Search icons (e.g. washing, weather, lamp, desk, tv, battery...)")}" value="${esc(this._iconQuery)}" />
          <div class="ic-grid" id="ic-grid"><span class="mu">${this._t("İkonlar yükleniyor...", "Loading icons...")}</span></div>
        </div>
      `;

      el.querySelectorAll("[data-sm]").forEach((b) => {
        b.onclick = () => { this._studioMode = b.dataset.sm; this._render(); };
      });

      if (isClock) {
        const mountPreview = () => {
          const stage = el.querySelector("#cw-stage");
          stage.innerHTML = "";
          if (customElements.get("faewox-clock-weather-card")) {
            const card = document.createElement("faewox-clock-weather-card");
            card.setConfig(Object.assign({}, this._cw));
            card.hass = this._hass;
            stage.appendChild(card);
          }
          el.querySelector("#cw-yaml").textContent = this._cwYaml();
        };
        mountPreview();
        el.querySelector("#copy-yaml").onclick = async () => {
          const ok = await copyText(this._cwYaml());
          this._toast(ok ? "YAML kopyalandı" : "Kopyalama başarısız");
        };
        el.querySelector("#cw-clock").onchange = (e) => { c.show_clock = e.target.checked; mountPreview(); };
        el.querySelector("#cw-date").onchange = (e) => { c.show_date = e.target.checked; mountPreview(); };
        el.querySelector("#cw-weather").onchange = (e) => { c.show_weather = e.target.checked; mountPreview(); };
        el.querySelector("#cw-trans").onchange = (e) => { c.transparent = e.target.checked; mountPreview(); };
        el.querySelector("#cw-ent").onchange = (e) => { c.entity = e.target.value; mountPreview(); };
        el.querySelector("#cw-cs").oninput = (e) => { c.clock_size = Number(e.target.value); this._render(); };
        el.querySelector("#cw-is").oninput = (e) => { c.info_size = Number(e.target.value); this._render(); };
        el.querySelector("#cw-ics").oninput = (e) => { c.icon_size = Number(e.target.value); this._render(); };
        el.querySelectorAll("[data-lay]").forEach((b) => { b.onclick = () => { c.layout = b.dataset.lay; this._render(); }; });
        el.querySelectorAll("[data-al]").forEach((b) => { b.onclick = () => { c.align = b.dataset.al; this._render(); }; });
      } else {
        const mountLt = () => {
          const stage = el.querySelector("#lt-stage");
          stage.innerHTML = "";
          if (customElements.get("faewox-light-tile-card")) {
            const tile = document.createElement("faewox-light-tile-card");
            tile.style.maxWidth = "155px";
            tile.setConfig(Object.assign({}, this._lt));
            tile.hass = this._hass;
            stage.appendChild(tile);
          }
          el.querySelector("#lt-yaml").textContent = this._ltYaml();
        };
        mountLt();
        el.querySelector("#copy-lt-yaml").onclick = async () => {
          const ok = await copyText(this._ltYaml());
          this._toast(ok ? "YAML kopyalandı" : "Kopyalama başarısız");
        };
        el.querySelector("#lt-test-pop").onclick = () => {
          if (window.__FAEWOX_OPEN_LIGHT_POPUP) window.__FAEWOX_OPEN_LIGHT_POPUP(this._hass, this._lt);
        };
        el.querySelector("#lt-ent").onchange = (e) => { l.entity = e.target.value; mountLt(); };
        el.querySelector("#lt-name").oninput = (e) => { l.name = e.target.value; mountLt(); };
        el.querySelector("#lt-icon").oninput = (e) => { l.icon = e.target.value; mountLt(); };
        el.querySelector("#lt-pre").onchange = (e) => { l.preset_entity = e.target.value; mountLt(); };
        el.querySelectorAll("[data-ltap]").forEach((b) => { b.onclick = () => { l.tap_action = b.dataset.ltap; this._render(); }; });
        el.querySelectorAll("[data-lhold]").forEach((b) => { b.onclick = () => { l.hold_action = b.dataset.lhold; this._render(); }; });
        this._bindChipPicker(el, "lt_segs", () => l.segments, (v) => { l.segments = v; });
      }

      const renderIcons = () => {
        const grid = el.querySelector("#ic-grid");
        const store = window.__FAEWOX_ICONS;
        if (!store || !store.map || !store.list) return;
        const q = (this._iconQuery || "").toLowerCase().trim();
        const matches = store.list.filter((i) => !q || i.name.includes(q)).slice(0, 120);
        grid.innerHTML = matches
          .map((i) => {
            const full = "faewox:" + i.name;
            const svg = window.__FAEWOX_RESOLVE_SVG(full) || "";
            return `<div class="ic-tile" data-copy-ic="${esc(full)}"><span class="svg">${svg}</span><span class="nm">${esc(full)}</span></div>`;
          })
          .join("");
        grid.querySelectorAll("[data-copy-ic]").forEach((tile) => {
          tile.onclick = async () => {
            const ok = await copyText(tile.dataset.copyIc);
            this._toast(ok ? `Kopyalandı: ${tile.dataset.copyIc}` : "Kopyalama başarısız");
          };
        });
      };
      el.querySelector("#ic-search").oninput = (e) => { this._iconQuery = e.target.value; renderIcons(); };
      if (window.__FAEWOX_LOAD_ICONS) window.__FAEWOX_LOAD_ICONS().then(renderIcons);
    }

    // =========================================================================
    // TAB: ENERJİ
    // =========================================================================
    _renderEnergy(el, cfg) {
      const en = cfg.energy;
      const snap = this._data.energy_snapshot || {};
      const t = en.tariff || {};
      const cats = en.categories || [];
      const devs = en.devices || [];
      const untracked = snap.untracked || [];
      const cur = t.currency || "₺";
      const pct = snap.annual_pct || 0;
      const barColor = pct > 85 ? "#EE6A5F" : pct > 65 ? "#F2A93B" : "#22E6F5";
      const maxP = Math.max(1, ...(snap.devices || []).map((d) => d.net_power || 0));

      el.innerHTML = `
        <div class="panel">
          <div class="phd">
            <span class="ptitle">${iconSvg("mdi:lightning-bolt", "mdi:flash")}<span>${this._t("Enerji & EPDK Yıllık Sınır", "Energy & Annual Limit")}</span></span>
            <span class="pill ac">${this._t("Aktif Birim", "Active Rate")}: ${snap.unit_price ?? t.tier1_price ?? 3.24} ${esc(cur)}/kWh</span>
          </div>
          <div class="g3">
            <div class="sub">
              <div class="mu">${this._t("Anlık Toplam Güç", "Live Total Power")}</div>
              <div class="stat-val">${snap.total_power ?? 0} W</div>
              <div class="mu" style="margin-top:4px"><code>sensor.faewox_ev_gucu</code></div>
            </div>
            <div class="sub">
              <div class="mu">${this._t("Bugün Tüketim & Maliyet", "Today's Usage & Cost")}</div>
              <div class="stat-val">${snap.total_today_kwh ?? 0} kWh · ${snap.today_cost ?? 0} ${esc(cur)}</div>
              <div class="mu" style="margin-top:4px"><code>sensor.faewox_gunluk_maliyet</code></div>
            </div>
            <div class="sub">
              <div class="mu">${this._t("EPDK 3.000 kWh Sınırı", "Annual Limit")} (${snap.ytd_kwh ?? 0} kWh)</div>
              <div class="stat-val">${this._isEn() ? `${pct}%` : `%${pct}`} <span class="mu" style="font-weight:400">(~${snap.projected_year_kwh ?? 0} kWh/${this._t("yıl", "yr")})</span></div>
              <div class="bar-bg"><div class="bar-fill" style="width:${pct}%;background:${barColor}"></div></div>
            </div>
          </div>
          ${
            (snap.categories || []).length
              ? `<div class="row" style="margin-top:12px">
                  ${(snap.categories || [])
                    .map(
                      (c) =>
                        `<span class="pill"><span class="dot" style="width:8px;height:8px;border-radius:50%;background:${esc(c.color)}"></span>${esc(c.name)}: <strong style="color:var(--tx)">${c.power} W</strong> · ${c.today_kwh} kWh</span>`
                    )
                    .join("")}
                </div>`
              : ""
          }
        </div>

        ${
          untracked.length
            ? `<div class="panel">
                <div class="phd"><span class="ptitle">Otomatik Bulunan Güç Sensörleri</span><span class="mu">Tek tıkla ekle</span></div>
                <div class="row">
                  ${untracked.map((u, idx) => `<button class="btn sm" data-add-u="${idx}">+ ${esc(u.name)} (${u.power} W)</button>`).join("")}
                </div>
              </div>`
            : ""
        }

        <div class="panel">
          <div class="phd"><span class="ptitle">${this._t("Takip Edilen Cihazlar", "Tracked Devices")} (${devs.length})</span></div>
          ${
            devs.length
              ? devs
                  .map((d, idx) => {
                    const row = (snap.devices || []).find((r) => r.id === d.id) || { net_power: 0, raw_power: 0, today_kwh: 0 };
                    const wPct = Math.round(((row.net_power || 0) / maxP) * 100);
                    return `
                      <div class="sub" style="margin-bottom:10px" data-edev="${idx}">
                        <div class="row" style="justify-content:space-between;margin-bottom:10px">
                          <span class="row"><strong>${esc(d.name)}</strong><span class="pill ac">${row.net_power} W</span><span class="mu">${row.today_kwh} kWh</span></span>
                          <button class="btn dan sm" data-del-edev="${idx}">${this._t("Kaldır", "Remove")}</button>
                        </div>
                        <div class="g4">
                          <label class="fld"><span>${this._t("Ad", "Name")}</span><input class="inp" type="text" data-ek="name" value="${esc(d.name)}" /></label>
                          <label class="fld"><span>${this._t("Kategori", "Category")}</span>
                            <select class="inp" data-ek="category_id">
                              ${cats.map((c) => `<option value="${esc(c.id)}" ${d.category_id === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
                            </select>
                          </label>
                          <label class="fld"><span>${this._t("Üst Sigorta / Paylaşımlı", "Parent Breaker")}</span>
                            <select class="inp" data-ek="parent_id">
                              <option value="">${this._t("Bağımsız", "Independent")}</option>
                              ${devs.filter((o) => o.id !== d.id).map((o) => `<option value="${esc(o.id)}" ${d.parent_id === o.id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}
                            </select>
                          </label>
                          <label class="fld"><span>${this._t("Enerji Sensörü", "Energy Sensor")}</span>
                            <select class="inp" data-ek="energy_entity">
                              <option value="">${this._t("Yok", "None")}</option>
                              ${this._energyEntities().map((e) => `<option value="${esc(e.entity_id)}" ${d.energy_entity === e.entity_id ? "selected" : ""}>${esc(e.entity_id)}</option>`).join("")}
                            </select>
                          </label>
                        </div>
                        <div class="bar-bg"><div class="bar-fill" style="width:${wPct}%;background:linear-gradient(90deg,#22E6F5,#D946EF)"></div></div>
                      </div>
                    `;
                  })
                  .join("")
              : `<div class="mu">${this._t("Henüz cihaz eklenmedi.", "No devices added yet.")}</div>`
          }
        </div>

        <div class="g2">
          <div class="panel">
            <div class="phd">
              <span class="ptitle">${this._t("Tarife & Birim Fiyat", "Tariff & Unit Price")}</span>
              <button class="btn sm" id="epdk-fill" title="${this._t("Güncel Türkiye EPDK resmi fiyatlarını doldur", "Fill official Turkey EPDK rates")}">⚡ ${this._t("EPDK Güncel Fiyatlar", "EPDK Rates")}</button>
            </div>
            <label class="fld" style="margin-bottom:12px">
              <span>${this._t("Tarife Türü", "Tariff Mode")}</span>
              <div class="seg">
                <button type="button" data-tm="tiered" class="${t.mode === "tiered" ? "on" : ""}">${this._t("Kademeli", "Tiered")}</button>
                <button type="button" data-tm="single" class="${t.mode === "single" ? "on" : ""}">${this._t("Tek Fiyat", "Flat")}</button>
                <button type="button" data-tm="tou" class="${t.mode === "tou" ? "on" : ""}">${this._t("3 Zamanlı", "Time-of-Use")}</button>
              </div>
            </label>
            <div class="g2">
              <label class="fld"><span>${this._t("Yıllık Sınır (kWh)", "Annual Limit (kWh)")}</span><input class="inp" id="t-ann" type="number" step="100" value="${t.annual_limit_kwh ?? 3000}" /></label>
              <label class="fld"><span>${this._t("Yıl Başı Baz (kWh)", "YTD Base (kWh)")}</span><input class="inp" id="t-ytd" type="number" step="1" value="${t.ytd_base_kwh ?? 0}" /></label>
              ${
                t.mode === "single"
                  ? `<label class="fld"><span>${this._t("Birim Fiyat", "Unit Price")} (${esc(cur)})</span><input class="inp" id="t-s" type="number" step="0.01" value="${t.single_price ?? 3.24}" /></label>`
                  : t.mode === "tou"
                  ? `
                    <label class="fld"><span>${this._t("Gündüz", "Day")} 06-17</span><input class="inp" id="t-d" type="number" step="0.01" value="${t.tou_day_price ?? 3.90}" /></label>
                    <label class="fld"><span>${this._t("Puant", "Peak")} 17-22</span><input class="inp" id="t-p" type="number" step="0.01" value="${t.tou_peak_price ?? 5.80}" /></label>
                    <label class="fld"><span>${this._t("Gece", "Night")} 22-06</span><input class="inp" id="t-n" type="number" step="0.01" value="${t.tou_night_price ?? 2.40}" /></label>
                  `
                  : `
                    <label class="fld"><span>${this._t("1. Kademe", "Tier 1")} (${esc(cur)})</span><input class="inp" id="t-1" type="number" step="0.01" value="${t.tier1_price ?? 3.24}" /></label>
                    <label class="fld"><span>${this._t("2. Kademe", "Tier 2")} (${esc(cur)})</span><input class="inp" id="t-2" type="number" step="0.01" value="${t.tier2_price ?? 4.88}" /></label>
                    <label class="fld"><span>${this._t("Günlük Sınır (kWh)", "Daily Limit (kWh)")}</span><input class="inp" id="t-lim" type="number" step="0.5" value="${t.daily_limit_kwh ?? 8}" /></label>
                  `
              }
            </div>
          </div>

          <div class="panel">
            <div class="phd">
              <span class="ptitle">${this._t("Faturalar", "Invoices")} (${(en.invoices || []).length})</span>
              <div class="row">
                ${snap.avg_invoice_unit_price ? `<span class="pill grn">${this._t("Ort", "Avg")}: ${snap.avg_invoice_unit_price} ${esc(cur)}/kWh</span>` : ""}
                <button class="btn pri sm" id="add-inv">${this._t("+ Fatura Ekle", "+ Add Invoice")}</button>
              </div>
            </div>
            <div class="g3-fixed" style="margin-bottom:10px">
              <label class="fld"><span>${this._t("Dönem", "Period")}</span><input class="inp" id="inv-per" type="text" placeholder="2026-12" /></label>
              <label class="fld"><span>kWh</span><input class="inp" id="inv-kwh" type="number" placeholder="240" /></label>
              <label class="fld"><span>${this._t("Tutar", "Amount")} (${esc(cur)})</span><input class="inp" id="inv-amt" type="number" step="0.01" placeholder="850" /></label>
            </div>
            <div style="margin-top:10px">
              ${(en.invoices || [])
                .map(
                  (inv, idx) => `
                  <div class="row" style="justify-content:space-between;padding:7px 10px;background:var(--s2);border-radius:10px;margin-bottom:6px">
                    <span><strong>${esc(inv.period)}</strong> · ${inv.kwh} kWh · ${inv.amount} ${esc(cur)}</span>
                    <button class="btn dan sm" data-del-inv="${idx}">✕</button>
                  </div>`
                )
                .join("")}
            </div>
          </div>
        </div>
      `;

      el.querySelectorAll("[data-add-u]").forEach((btn) => {
        btn.onclick = () => {
          const u = untracked[Number(btn.dataset.addU)];
          const isW = u.power_entity.toLowerCase().includes("camasir");
          const isC = u.power_entity.toLowerCase().includes("sigorta") || u.power_entity.toLowerCase().includes("dualr3");
          devs.push({
            id: slugify(u.name) + "_" + (Date.now() % 10000),
            name: u.name.replace(/ Power$/i, ""),
            power_entity: u.power_entity,
            energy_entity: u.energy_entity || "",
            category_id: isW ? "beyaz_esya" : isC ? "cave" : "genel",
            parent_id: "",
          });
          this._markDirty();
          this._render();
        };
      });
      el.querySelectorAll("[data-del-edev]").forEach((btn) => {
        btn.onclick = () => { devs.splice(Number(btn.dataset.delEdev), 1); this._markDirty(); this._render(); };
      });
      el.querySelectorAll("[data-edev]").forEach((box) => {
        const d = devs[Number(box.dataset.edev)];
        box.querySelectorAll("[data-ek]").forEach((inp) => {
          inp.onchange = () => { d[inp.dataset.ek] = inp.value; this._markDirty(); };
        });
      });
      el.querySelectorAll("[data-tm]").forEach((b) => {
        b.onclick = () => { t.mode = b.dataset.tm; this._markDirty(); this._render(); };
      });
      el.querySelector("#epdk-fill").onclick = () => {
        t.single_price = 3.24;
        t.tier1_price = 3.24;
        t.tier2_price = 4.88;
        t.daily_limit_kwh = 8;
        t.tou_day_price = 3.90;
        t.tou_peak_price = 5.80;
        t.tou_night_price = 2.40;
        t.annual_limit_kwh = 3000;
        this._markDirty();
        this._toast("Güncel EPDK fiyatları dolduruldu");
        this._render();
      };
      const bn = (id, k) => { const i = el.querySelector(id); if (i) i.onchange = (e) => { t[k] = Number(e.target.value); this._markDirty(); }; };
      bn("#t-ann", "annual_limit_kwh"); bn("#t-ytd", "ytd_base_kwh"); bn("#t-s", "single_price");
      bn("#t-1", "tier1_price"); bn("#t-2", "tier2_price"); bn("#t-lim", "daily_limit_kwh");
      bn("#t-d", "tou_day_price"); bn("#t-p", "tou_peak_price"); bn("#t-n", "tou_night_price");
      el.querySelector("#add-inv").onclick = () => {
        const per = el.querySelector("#inv-per").value.trim();
        const kwh = Number(el.querySelector("#inv-kwh").value);
        const amt = Number(el.querySelector("#inv-amt").value);
        if (!per || !kwh || !amt) return this._toast("Dönem, kWh ve tutar girin");
        en.invoices.push({ period: per, kwh, amount: amt });
        this._markDirty();
        this._render();
      };
      el.querySelectorAll("[data-del-inv]").forEach((b) => {
        b.onclick = () => { en.invoices.splice(Number(b.dataset.delInv), 1); this._markDirty(); this._render(); };
      });
    }

    // =========================================================================
    // TAB: MAKİNELER
    // =========================================================================
    _renderAppliances(el, cfg) {
      const apps = cfg.appliances || [];
      const presets = this._data.presets || {};
      const runtimes = this._data.appliances_runtime || {};
      const powers = this._powerEntities();
      const energies = this._energyEntities();
      const notifies = (this._data.notify_services || []).map((n) => ({ id: n, label: n.replace(/^notify\./, "") }));

      el.innerHTML = `
        <div class="panel">
          <div class="phd">
            <span class="ptitle">${iconSvg("mdi:washing-machine", "mdi:washing-machine")}<span>${this._t("Akıllı Makine Takibi", "Smart Appliance Tracking")}</span></span>
            <button class="btn pri sm" id="add-app">${this._t("+ Makine Ekle", "+ Add Appliance")}</button>
          </div>
          <div class="mu">${this._t(
            "Akıllı prizin gücünden makinenin başladığını ve bittiğini algılar; <code>sensor.&lt;ad&gt;_durumu</code> ve <code>button.&lt;ad&gt;_bosaltildi</code> üretir.",
            "Automatically detects cycle start & finish from smart plug wattage; creates <code>sensor.&lt;name&gt;_durumu</code> and <code>button.&lt;name&gt;_bosaltildi</code>."
          )}</div>
        </div>
        ${apps
          .map((a, idx) => {
            const rt = runtimes[a.id] || { state: "idle", power: 0, duration_min: 0, cycle_kwh: 0 };
            return `
              <div class="panel" data-app="${idx}">
                <div class="phd">
                  <span class="row">
                    <span class="ptitle">${esc(a.name || this._t("Yeni Makine", "New Appliance"))}</span>
                    <span class="pill ${rt.state === "done" ? "grn" : rt.state === "running" ? "ac" : ""}">${this._isEn() ? rt.state : STATE_TR[rt.state] || rt.state}</span>
                    <span class="mu">${rt.power} W${rt.state === "running" ? ` · ${rt.duration_min} ${this._t("dk", "min")}` : ""}</span>
                  </span>
                  <span class="row">
                    ${rt.state === "done" ? `<button class="btn pri sm" data-emptied="${esc(a.id)}">${this._t("Boşaltıldı", "Mark Emptied")}</button>` : ""}
                    <button class="btn sm" data-test-app="${idx}">${this._t("Test Bildirimi", "Test Notify")}</button>
                    <button class="btn dan sm" data-del-app="${idx}">${this._t("Sil", "Delete")}</button>
                  </span>
                </div>
                <div class="row" style="gap:18px;margin-bottom:14px">
                  ${this._tgHtml("", this._t("Takip aktif", "Tracking enabled"), a.enabled !== false, 'data-k="enabled"')}
                  ${this._tgHtml("", this._t("Bitince bildirim gönder", "Notify when finished"), a.notify_enabled !== false, 'data-k="notify_enabled"')}
                </div>
                <div class="g4">
                  <label class="fld"><span>Ad</span><input class="inp" type="text" data-k="name" value="${esc(a.name)}" /></label>
                  <label class="fld"><span>Tür</span>
                    <select class="inp" data-k="kind">
                      ${Object.entries(presets).map(([k, p]) => `<option value="${k}" ${a.kind === k ? "selected" : ""}>${esc(p.label)}</option>`).join("")}
                    </select>
                  </label>
                  <label class="fld"><span>${this._t("Güç Sensörü (W)", "Power Sensor (W)")}</span>
                    <select class="inp" data-k="power_entity">
                      <option value="">Seçin</option>
                      ${powers.map((p) => `<option value="${p.entity_id}" ${a.power_entity === p.entity_id ? "selected" : ""}>${esc(p.entity_id)}</option>`).join("")}
                    </select>
                  </label>
                  <label class="fld"><span>${this._t("Enerji Sensörü (kWh)", "Energy Sensor (kWh)")}</span>
                    <select class="inp" data-k="energy_entity">
                      <option value="">Yok</option>
                      ${energies.map((p) => `<option value="${p.entity_id}" ${a.energy_entity === p.entity_id ? "selected" : ""}>${esc(p.entity_id)}</option>`).join("")}
                    </select>
                  </label>
                  <label class="fld"><span>${this._t("Başlama (W)", "Start (W)")}</span><input class="inp" type="number" data-k="start_w" value="${a.start_w ?? 50}" /></label>
                  <label class="fld"><span>${this._t("Başlama (dk)", "Start (min)")}</span><input class="inp" type="number" step="0.5" data-k="start_min" value="${a.start_min ?? 2}" /></label>
                  <label class="fld"><span>${this._t("Bitiş (W)", "End (W)")}</span><input class="inp" type="number" data-k="end_w" value="${a.end_w ?? 12}" /></label>
                  <label class="fld"><span>${this._t("Bitiş (dk)", "End (min)")}</span><input class="inp" type="number" data-k="end_min" value="${a.end_min ?? 10}" /></label>
                  <label class="fld"><span>${this._t("Hatırlatma (saat)", "Reminder (hrs)")}</span><input class="inp" type="number" step="0.5" data-k="remind_hours" value="${a.remind_hours ?? 1}" /></label>
                </div>
                <div class="sec-lbl">${this._t("Bildirim Cihazları", "Notify Devices")}</div>
                ${this._chipPickerHtml(`app_not_${idx}`, notifies, a.notify_services || [])}
              </div>
            `;
          })
          .join("")}
      `;

      el.querySelector("#add-app").onclick = () => {
        cfg.appliances.push({
          id: "makine_" + (Date.now() % 100000), name: "Çamaşır Makinesi", kind: "washer", enabled: true,
          power_entity: "", energy_entity: "", start_w: 50, start_min: 2, end_w: 12, end_min: 10, min_kwh: 0.05,
          remind_hours: 1, notify_enabled: true, notify_services: (this._data.notify_services || []).filter((n) => n.includes("mobile_app")),
        });
        this._markDirty(); this._render();
      };
      el.querySelectorAll("[data-del-app]").forEach((b) => { b.onclick = () => { cfg.appliances.splice(Number(b.dataset.delApp), 1); this._markDirty(); this._render(); }; });
      el.querySelectorAll("[data-emptied]").forEach((b) => { b.onclick = async () => { await this._hass.callWS({ type: "faewox_home/mark_emptied", id: b.dataset.emptied }); this._toast("Boşaltıldı"); await this._load(); }; });
      el.querySelectorAll("[data-test-app]").forEach((b) => {
        b.onclick = async () => {
          const svc = (cfg.appliances[Number(b.dataset.testApp)].notify_services || [])[0];
          if (!svc) return this._toast("Önce bir bildirim cihazı seçin");
          await this._hass.callWS({ type: "faewox_home/test_notify", service: svc });
          this._toast("Test bildirimi gönderildi");
        };
      });
      el.querySelectorAll("[data-app]").forEach((card) => {
        const idx = Number(card.dataset.app);
        const app = cfg.appliances[idx];
        this._bindChipPicker(card, `app_not_${idx}`, () => app.notify_services, (v) => (app.notify_services = v));
        card.querySelectorAll("[data-k]").forEach((inp) => {
          inp.onchange = () => {
            const k = inp.dataset.k;
            if (inp.type === "checkbox") app[k] = inp.checked;
            else if (inp.type === "number") app[k] = Number(inp.value);
            else {
              app[k] = inp.value;
              if (k === "kind" && presets[inp.value]) {
                Object.assign(app, { start_w: presets[inp.value].start_w, start_min: presets[inp.value].start_min, end_w: presets[inp.value].end_w, end_min: presets[inp.value].end_min, min_kwh: presets[inp.value].min_kwh });
                this._render();
              }
            }
            this._markDirty();
          };
        });
      });
    }

    // =========================================================================
    // TAB: KOMBİ
    // =========================================================================
    _renderCombi(el, cfg) {
      const c = cfg.combi;
      const climates = this._entities(["climate"]);

      const dayNamesEn = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
      el.innerHTML = `
        <div class="panel">
          <div class="phd">
            <span class="ptitle">${iconSvg("mdi:radiator", "mdi:radiator")}<span>${this._t("Kombi Termostat & Haftalık Zamanlama", "Boiler Thermostat & Weekly Schedule")}</span></span>
            ${this._tgHtml("c-en", this._t("Zamanlama aktif", "Schedule enabled"), Boolean(c.enabled))}
          </div>
          <div class="g2" style="align-items:start">
            <div class="sub">
              <div class="g2" style="margin-bottom:12px">
                <label class="fld"><span>${this._t("Termostat", "Thermostat")}</span>
                  <select class="inp" id="c-ent">
                    <option value="">${this._t("Seçin", "Select")}</option>
                    ${climates.map((x) => `<option value="${x.entity_id}" ${c.climate_entity === x.entity_id ? "selected" : ""}>${esc(x.attributes.friendly_name || x.entity_id)}</option>`).join("")}
                  </select>
                </label>
                <label class="fld"><span>${this._t("Saat Dışı / Ev Boş", "Off-Hours / Away")}</span>
                  <div class="seg">
                    <button type="button" data-ca="off" class="${c.away_mode === "off" ? "on" : ""}">${this._t("Kapat", "Turn Off")}</button>
                    <button type="button" data-ca="eco" class="${c.away_mode === "eco" ? "on" : ""}">${this._t("Eko Derece", "Eco Temp")}</button>
                  </div>
                </label>
                <label class="fld"><span>${this._t("Eko (°C)", "Eco (°C)")}</span><input class="inp" id="c-eco" type="number" step="0.5" value="${c.eco_temp ?? 18}" /></label>
                <label class="fld"><span>${this._t("Konfor (°C)", "Comfort (°C)")}</span><input class="inp" id="c-comf" type="number" step="0.5" value="${c.comfort_temp ?? 22}" /></label>
              </div>
              ${this._tgHtml("c-pres", this._t("Evde kimse yoksa Eko / Kapalı moda al", "Switch to Eco / Off when nobody is home"), Boolean(c.use_presence))}
              <div class="mu" style="margin-top:10px">${this._t("00:00 bitiş saati gece yarısı (gün sonu) olarak çalışır; çalışma saatleri içinde elinle değiştirdiğin dereceye müdahale etmez.", "00:00 end time acts as midnight (end of day); manual temperature changes during active windows are respected.")}</div>
            </div>
            <div>
              <div class="sec-lbl" style="margin-top:0">${this._t("Haftalık Çalışma Saatleri", "Weekly Active Hours")}</div>
              ${DAYS.map(([dk, label]) => {
                const blk = (c.schedule[dk] && c.schedule[dk][0]) || { start: "09:00", end: "00:00" };
                const on = Boolean(c.schedule[dk] && c.schedule[dk].length);
                return `
                  <div class="day-row">
                    ${this._tgHtml("", this._isEn() ? dayNamesEn[dk] : label, on, `data-day-on="${dk}"`)}
                    <input class="inp" type="time" data-day-start="${dk}" value="${esc(blk.start)}" ${on ? "" : "disabled"} />
                    <input class="inp" type="time" data-day-end="${dk}" value="${esc(blk.end)}" ${on ? "" : "disabled"} />
                    <span class="pill ${on ? "grn" : ""}" style="justify-content:center">${on ? this._t("Açık", "On") : this._t("Kapalı", "Off")}</span>
                  </div>`;
              }).join("")}
            </div>
          </div>
        </div>
      `;

      el.querySelector("#c-ent").onchange = (e) => { c.climate_entity = e.target.value; this._markDirty(); };
      el.querySelectorAll("[data-ca]").forEach((b) => { b.onclick = () => { c.away_mode = b.dataset.ca; this._markDirty(); this._render(); }; });
      el.querySelector("#c-eco").onchange = (e) => { c.eco_temp = Number(e.target.value); this._markDirty(); };
      el.querySelector("#c-comf").onchange = (e) => { c.comfort_temp = Number(e.target.value); this._markDirty(); };
      el.querySelector("#c-en").onchange = (e) => { c.enabled = e.target.checked; this._markDirty(); };
      el.querySelector("#c-pres").onchange = (e) => { c.use_presence = e.target.checked; this._markDirty(); };
      DAYS.forEach(([dk]) => {
        const chk = el.querySelector(`[data-day-on="${dk}"]`);
        const st = el.querySelector(`[data-day-start="${dk}"]`);
        const en = el.querySelector(`[data-day-end="${dk}"]`);
        const sync = () => { c.schedule[dk] = chk.checked ? [{ start: st.value || "09:00", end: en.value || "00:00" }] : []; this._markDirty(); };
        chk.onchange = () => { sync(); this._render(); };
        st.onchange = sync; en.onchange = sync;
      });
    }

    // =========================================================================
    // TAB: KİŞİLER & PİLLER
    // =========================================================================
    _renderPresence(el, cfg) {
      const p = cfg.presence;
      const b = cfg.battery;
      const br = (cfg.briefing = Object.assign(
        {
          enabled: false,
          time: "08:30",
          weather_entity: "",
          notify_services: [],
          include_weather: true,
          include_energy: true,
          include_batteries: true,
          include_doors: true,
        },
        cfg.briefing || {}
      ));
      const weatherItems = this._entities(["weather"]);
      const personItems = this._entities(["person"]).map((x) => ({ id: x.entity_id, label: x.attributes.friendly_name || x.entity_id, dot: x.state === "home" ? "#2DD4A7" : "#EE6A5F" }));
      const notifyItems = (this._data.notify_services || []).map((n) => ({ id: n, label: n.replace(/^notify\./, "") }));
      const devItems = this._entities(["light", "switch", "media_player", "climate"], true).map((x) => ({ id: x.entity_id, label: x.attributes.friendly_name || x.entity_id, dot: x.state === "on" || x.state === "heat" ? "#22E6F5" : "#475569" }));
      const doorItems = this._entities(["binary_sensor"]).filter((x) => x.attributes.device_class === "door" || x.entity_id.includes("contact") || x.entity_id.includes("kapi")).map((x) => ({ id: x.entity_id, label: x.attributes.friendly_name || x.entity_id, dot: x.state === "on" ? "#EE6A5F" : "#2DD4A7" }));
      const bats = this._data.batteries || [];

      el.innerHTML = `
        <div class="panel">
          <div class="phd">
            <span class="ptitle">${iconSvg("mdi:account-group", "mdi:account-group")}<span>${this._t("Kişiler & Evde / Dışarıda", "People & Home / Away")}</span></span>
            ${this._tgHtml("p-en", this._t("Kişi otomasyonları aktif", "Presence automations enabled"), Boolean(p.enabled))}
          </div>
          <div class="row" style="gap:16px;margin-bottom:14px">
            ${this._tgHtml("p-nl", this._t("Evden çıkınca bildir", "Notify on leave"), Boolean(p.notify_on_leave))}
            ${this._tgHtml("p-na", this._t("Eve gelince bildir", "Notify on arrive"), Boolean(p.notify_on_arrive))}
            ${this._tgHtml("p-sun", this._t("Sadece gün batımından sonra aç", "Only turn on after sunset"), Boolean(p.arrive_only_after_sunset))}
          </div>
          <div class="g2">
            <div><div class="sec-lbl" style="margin-top:0">${this._t("Kişiler", "People")}</div>${this._chipPickerHtml("p_persons", personItems, p.persons)}</div>
            <div><div class="sec-lbl" style="margin-top:0">${this._t("Bildirim Cihazları", "Notify Devices")}</div>${this._chipPickerHtml("p_notify", notifyItems, p.notify_services)}</div>
            <div><div class="sec-lbl">${this._t("Evden Çıkınca Kapatılacaklar", "Turn Off When Leaving")}</div>${this._chipPickerHtml("p_off", devItems, p.leave_turn_off || [], this._t("Cihaz ara...", "Search device..."))}</div>
            <div><div class="sec-lbl">${this._t("Evden Çıkınca Açılacaklar (Kamera/Priz)", "Turn On When Leaving (Camera/Plug)")}</div>${this._chipPickerHtml("p_lon", devItems, p.leave_turn_on || [], this._t("Cihaz ara...", "Search device..."))}</div>
            <div><div class="sec-lbl">${this._t("Eve Gelince Açılacaklar", "Turn On When Arriving")}</div>${this._chipPickerHtml("p_on", devItems, p.arrive_turn_on || [], this._t("Cihaz ara...", "Search device..."))}</div>
            <div><div class="sec-lbl">${this._t("Eve Gelince Kapatılacaklar", "Turn Off When Arriving")}</div>${this._chipPickerHtml("p_aoff", devItems, p.arrive_turn_off || [], this._t("Cihaz ara...", "Search device..."))}</div>
          </div>
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--ln)">
            <div style="margin-bottom:8px">${this._tgHtml("p-door-en", this._t("Ev boşken kapı açılırsa acil bildirim gönder", "Send critical alert if door opens while away"), Boolean(p.door_alert_enabled))}</div>
            ${this._chipPickerHtml("p_doors", doorItems, p.door_sensors)}
          </div>
        </div>

        <div class="panel">
          <div class="phd">
            <span class="ptitle">${iconSvg("mdi:battery-charging", "mdi:battery")}<span>${this._t("Otomatik Pil Takibi", "Auto Battery Monitor")} (${bats.length})</span></span>
            <div class="row">${this._tgHtml("b-en", this._t("Günlük bildirim aktif", "Daily alert enabled"), Boolean(b.enabled))}<button class="btn sm" id="b-check">${this._t("Şimdi Kontrol Et", "Check Now")}</button></div>
          </div>
          <div class="g3" style="margin-bottom:12px">
            <label class="fld"><span>${this._t("Düşük Pil Eşiği (%)", "Low Battery Threshold (%)")}</span><input class="inp" id="b-thr" type="number" min="5" max="80" value="${b.threshold ?? 20}" /></label>
            <label class="fld"><span>${this._t("Kontrol Saati", "Check Time")}</span><input class="inp" id="b-time" type="time" value="${esc(b.check_time || "10:00")}" /></label>
          </div>
          <div class="sec-lbl">${this._t("Pil Bildirim Cihazları", "Battery Notify Devices")}</div>
          ${this._chipPickerHtml("b_notify", notifyItems, b.notify_services)}
          <div class="sec-lbl">${this._t("Canlı Pil Seviyeleri", "Live Battery Levels")}</div>
          <div class="row">${bats.map((x) => `<span class="pill ${x.low ? "red" : "grn"}">${esc(x.name)}: ${this._isEn() ? `${x.level}%` : `%${x.level}`}</span>`).join("")}</div>
        </div>

        <div class="panel">
          <div class="phd">
            <span class="ptitle">${iconSvg("mdi:bell-ring-outline", "mdi:bell")}<span>${this._t("Günlük Ev Özeti (Sabah / Akşam Brifingi)", "Daily Home Briefing")}</span></span>
            <div class="row">
              ${this._tgHtml("br-en", this._t("Günlük özet aktif", "Daily briefing enabled"), Boolean(br.enabled))}
              <button class="btn pri sm" id="br-send">📨 ${this._t("Şimdi Gönder (Test)", "Send Now (Test)")}</button>
            </div>
          </div>
          <div class="mu" style="margin-bottom:12px">${this._t(
            "Her gün belirlediğin saatte hava durumu, günlük enerji tüketimi, düşük piller ve açık kapıların özetini telefonuna gönderir.",
            "Sends a daily summary of weather, energy usage, low batteries, and open doors to your chosen devices at your scheduled time."
          )}</div>
          <div class="g2" style="margin-bottom:12px">
            <label class="fld"><span>${this._t("Gönderim Saati", "Delivery Time")}</span><input class="inp" id="br-time" type="time" value="${esc(br.time || "08:30")}" /></label>
            <label class="fld"><span>${this._t("Hava Durumu Varlığı", "Weather Entity")}</span>
              <select class="inp" id="br-weather">
                <option value="">${this._t("Otomatik (İlk weather varlığı)", "Auto (First weather entity)")}</option>
                ${weatherItems.map((x) => `<option value="${esc(x.entity_id)}" ${br.weather_entity === x.entity_id ? "selected" : ""}>${esc(x.attributes.friendly_name || x.entity_id)}</option>`).join("")}
              </select>
            </label>
          </div>
          <div class="sec-lbl">${this._t("Özete Dahil Edilecekler", "Include in Briefing")}</div>
          <div class="row" style="gap:16px;margin-bottom:14px">
            ${this._tgHtml("br-inc-w", this._t("Hava Durumu", "Weather"), br.include_weather !== false)}
            ${this._tgHtml("br-inc-e", this._t("Enerji & Maliyet", "Energy & Cost"), br.include_energy !== false)}
            ${this._tgHtml("br-inc-b", this._t("Düşük Piller", "Low Batteries"), br.include_batteries !== false)}
            ${this._tgHtml("br-inc-d", this._t("Açık Kapılar", "Open Doors"), br.include_doors !== false)}
          </div>
          <div class="sec-lbl">${this._t("Özet Bildirim Cihazları (Boşsa Kişi Bildirim Cihazlarını Kullanır)", "Briefing Notify Devices (Defaults to Presence Devices if empty)")}</div>
          ${this._chipPickerHtml("br_notify", notifyItems, br.notify_services || [])}
        </div>
      `;

      el.querySelector("#p-en").onchange = (e) => { p.enabled = e.target.checked; this._markDirty(); };
      el.querySelector("#p-nl").onchange = (e) => { p.notify_on_leave = e.target.checked; this._markDirty(); };
      el.querySelector("#p-na").onchange = (e) => { p.notify_on_arrive = e.target.checked; this._markDirty(); };
      el.querySelector("#p-sun").onchange = (e) => { p.arrive_only_after_sunset = e.target.checked; this._markDirty(); };
      el.querySelector("#p-door-en").onchange = (e) => { p.door_alert_enabled = e.target.checked; this._markDirty(); };
      el.querySelector("#b-en").onchange = (e) => { b.enabled = e.target.checked; this._markDirty(); };
      el.querySelector("#b-thr").onchange = (e) => { b.threshold = Number(e.target.value) || 20; this._markDirty(); };
      el.querySelector("#b-time").onchange = (e) => { b.check_time = e.target.value; this._markDirty(); };
      this._bindChipPicker(el, "p_persons", () => p.persons, (v) => (p.persons = v));
      this._bindChipPicker(el, "p_notify", () => p.notify_services, (v) => (p.notify_services = v));
      this._bindChipPicker(el, "p_off", () => p.leave_turn_off || [], (v) => (p.leave_turn_off = v));
      this._bindChipPicker(el, "p_lon", () => p.leave_turn_on || [], (v) => (p.leave_turn_on = v));
      this._bindChipPicker(el, "p_on", () => p.arrive_turn_on || [], (v) => (p.arrive_turn_on = v));
      this._bindChipPicker(el, "p_aoff", () => p.arrive_turn_off || [], (v) => (p.arrive_turn_off = v));
      this._bindChipPicker(el, "p_doors", () => p.door_sensors, (v) => (p.door_sensors = v));
      this._bindChipPicker(el, "b_notify", () => b.notify_services, (v) => (b.notify_services = v));
      el.querySelector("#b-check").onclick = async () => {
        const res = await this._hass.callWS({ type: "faewox_home/check_batteries" });
        this._toast(res.low?.length ? this._t(`${res.low.length} düşük pil bildirildi`, `${res.low.length} low battery alert(s) sent`) : this._t("Tüm piller iyi", "All batteries healthy"));
        await this._load();
      };
      el.querySelector("#br-en").onchange = (e) => { br.enabled = e.target.checked; this._markDirty(); };
      el.querySelector("#br-time").onchange = (e) => { br.time = e.target.value || "08:30"; this._markDirty(); };
      el.querySelector("#br-weather").onchange = (e) => { br.weather_entity = e.target.value; this._markDirty(); };
      el.querySelector("#br-inc-w").onchange = (e) => { br.include_weather = e.target.checked; this._markDirty(); };
      el.querySelector("#br-inc-e").onchange = (e) => { br.include_energy = e.target.checked; this._markDirty(); };
      el.querySelector("#br-inc-b").onchange = (e) => { br.include_batteries = e.target.checked; this._markDirty(); };
      el.querySelector("#br-inc-d").onchange = (e) => { br.include_doors = e.target.checked; this._markDirty(); };
      this._bindChipPicker(el, "br_notify", () => br.notify_services || [], (v) => (br.notify_services = v));
      el.querySelector("#br-send").onclick = async () => {
        if (this._dirty) await this._save();
        const res = await this._hass.callWS({ type: "faewox_home/send_briefing" });
        this._toast(
          res?.ok
            ? this._t("Günlük özet bildirimi gönderildi", "Daily briefing sent")
            : this._t("Bildirim cihazı seçilmedi veya gönderilemedi", "No notify device configured")
        );
      };
    }

    // =========================================================================
    // TAB: SAHNELER
    // =========================================================================
    _renderScenes(el, cfg) {
      const rooms = cfg.rooms || [];
      const lightItems = this._entities(["light", "select", "switch", "cover"], true).map((x) => {
        const rgb = x.attributes.rgb_color;
        const dot = x.state === "on" ? (rgb ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})` : "#22E6F5") : "#475569";
        return { id: x.entity_id, label: x.attributes.friendly_name || x.entity_id, dot };
      });

      el.innerHTML = `
        <div class="panel">
          <div class="phd">
            <span class="ptitle">${iconSvg("mdi:palette", "mdi:palette")}<span>${this._t("Tek Tıkla Işık & WLED Sahneleri", "One-Click Light & WLED Scenes")}</span></span>
            <button class="btn pri sm" id="add-room">${this._t("+ Yeni Oda Grubu", "+ New Room Group")}</button>
          </div>
          <div class="mu">${this._t(
            "Işıklarını istediğin renk/parlaklığa getirip <strong>Kaydet</strong>'e bas; HA'da otomatik <code>select.&lt;oda&gt;_sahne</code> oluşur.",
            "Set your lights to your desired color/brightness and click <strong>Capture</strong>; creates <code>select.&lt;room&gt;_sahne</code> automatically in HA."
          )}</div>
        </div>
        ${rooms
          .map(
            (r, idx) => `
          <div class="panel" data-room="${idx}">
            <div class="phd">
              <span class="ptitle">${esc(r.name || this._t("Oda", "Room"))} <span class="pill ac">${(r.scenes || []).length} ${this._t("sahne", "scenes")}</span></span>
              <button class="btn dan sm" data-del-room="${idx}">${this._t("Grubu Sil", "Delete Group")}</button>
            </div>
            <div class="g2" style="margin-bottom:10px">
              <label class="fld"><span>${this._t("Oda Adı", "Room Name")}</span><input class="inp" type="text" data-rk="name" value="${esc(r.name)}" /></label>
              <div style="display:flex;align-items:flex-end;gap:8px">
                <input class="inp" type="text" placeholder="${this._t("Yeni sahne adı (Sinema, Chinatown...)", "New scene name (Cinema, Chill...)")}" data-sc-name="${idx}" />
                <button class="btn pri" data-capture="${idx}">📸 ${this._t("Kaydet", "Capture")}</button>
              </div>
            </div>
            <div class="sec-lbl">${this._t("1. Odadaki Işıkların Rengini Hızlıca Ayarla (Anlık Uygular)", "1. Quick Color Preview (Applies Live)")}</div>
            <div class="row" style="margin-bottom:12px;background:var(--s2);padding:10px 12px;border-radius:12px;border:1px solid var(--ln)">
              <span class="mu">${this._t("Hızlı Renk:", "Quick Color:")}</span>
              ${[
                ["#FF4848", "255,72,72"],
                ["#DE541E", "222,84,30"],
                ["#F59E0B", "245,158,11"],
                ["#10B981", "16,185,129"],
                ["#38BDF8", "56,189,248"],
                ["#A855F7", "168,85,247"],
                ["#FFF1E0", "255,241,224"],
              ]
                .map(
                  ([hx, rgb]) =>
                    `<button type="button" data-qcol-room="${idx}" data-qrgb="${rgb}" style="width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.22);background:${hx};cursor:pointer" title="${this._t("Seçili ışıklara uygula", "Apply to selected lights")}"></button>`
                )
                .join("")}
              <input type="color" data-qpick-room="${idx}" value="#DE541E" style="width:32px;height:28px;border:none;background:none;cursor:pointer" title="${this._t("Özel renk seç", "Pick custom color")}" />
              <span class="mu" style="margin-left:auto">${this._t("Sonra sağ üstten sahne adı yazıp <b>📸 Kaydet</b>'e bas", "Then enter a name above and click <b>📸 Capture</b>")}</span>
            </div>
            <div class="sec-lbl">${this._t("2. Dahil Işıklar & WLED Presetleri", "2. Included Lights & WLED Presets")}</div>
            ${this._chipPickerHtml(`room_ent_${idx}`, lightItems, r.entities, this._t("Işık veya WLED ara...", "Search light or WLED..."))}
            ${
              (r.scenes || []).length
                ? `<div class="sc-grid">
                    ${(r.scenes || [])
                      .map((s, sidx) => {
                        const dots = Object.values(s.states || {}).map((st) => (st.state === "off" ? "#334155" : st.rgb_color ? `rgb(${st.rgb_color[0]},${st.rgb_color[1]},${st.rgb_color[2]})` : "#22E6F5")).slice(0, 8);
                        return `
                          <div class="sc-card">
                            <div class="row" style="justify-content:space-between"><strong>${esc(s.name)}</strong><span class="mu">${Object.keys(s.states || {}).length} ${this._t("cihaz", "devices")}</span></div>
                            <div class="swatches">${dots.map((d) => `<span class="swatch" style="background:${d}"></span>`).join("")}</div>
                            <div class="row">
                              <button class="btn pri sm" style="flex:1" data-act-room="${esc(r.id)}" data-act-scene="${esc(s.name)}">▶ ${this._t("Uygula", "Apply")}</button>
                              <button class="btn sm" data-recap-room="${idx}" data-recap-name="${esc(s.name)}" title="${this._t("Güncelle", "Update")}">⟳</button>
                              <button class="btn dan sm" data-del-sc-room="${idx}" data-del-sc-idx="${sidx}" title="${this._t("Sil", "Delete")}">✕</button>
                            </div>
                          </div>`;
                      })
                      .join("")}
                  </div>`
                : `<div class="mu" style="margin-top:10px">${this._t("Henüz sahne yok.", "No scenes yet.")}</div>`
            }
          </div>`
          )
          .join("")}
      `;

      el.querySelector("#add-room").onclick = () => { cfg.rooms.push({ id: "cave_" + (Date.now() % 10000), name: "Cave", entities: [], scenes: [] }); this._markDirty(); this._render(); };
      el.querySelectorAll("[data-del-room]").forEach((b) => { b.onclick = () => { cfg.rooms.splice(Number(b.dataset.delRoom), 1); this._markDirty(); this._render(); }; });
      el.querySelectorAll("[data-room]").forEach((card) => {
        const idx = Number(card.dataset.room);
        const room = cfg.rooms[idx];
        card.querySelector('[data-rk="name"]').onchange = (e) => { room.name = e.target.value; this._markDirty(); };
        this._bindChipPicker(card, `room_ent_${idx}`, () => room.entities, (v) => (room.entities = v));
      });
      const doCapture = async (idx, nm) => {
        const room = cfg.rooms[idx];
        if (!room.entities?.length) return this._toast("Önce en az bir ışık seçin");
        await this._save();
        await this._hass.callWS({ type: "faewox_home/capture_scene", room_id: room.id, scene_name: nm });
        this._toast(`"${nm}" kaydedildi`);
        await this._load();
      };
      el.querySelectorAll("[data-capture]").forEach((b) => {
        b.onclick = async () => {
          const idx = Number(b.dataset.capture);
          const nm = (el.querySelector(`[data-sc-name="${idx}"]`).value || "").trim();
          if (!nm) return this._toast("Sahne adı yazın");
          await doCapture(idx, nm);
        };
      });
      el.querySelectorAll("[data-recap-room]").forEach((b) => { b.onclick = () => doCapture(Number(b.dataset.recapRoom), b.dataset.recapName); });
      el.querySelectorAll("[data-qcol-room]").forEach((b) => {
        b.onclick = () => {
          const room = cfg.rooms[Number(b.dataset.qcolRoom)];
          const rgb = b.dataset.qrgb.split(",").map(Number);
          const lights = (room.entities || []).filter((e) => e.startsWith("light."));
          if (!lights.length) return this._toast("Önce ışık seçin");
          this._hass.callService("light", "turn_on", { entity_id: lights, rgb_color: rgb });
          this._toast("Renk odadaki ışıklara uygulandı — şimdi 📸 Kaydet diyebilirsin");
        };
      });
      el.querySelectorAll("[data-qpick-room]").forEach((inp) => {
        inp.onchange = (e) => {
          const room = cfg.rooms[Number(inp.dataset.qpickRoom)];
          const hex = e.target.value;
          const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
          const lights = (room.entities || []).filter((x) => x.startsWith("light."));
          if (!m || !lights.length) return;
          this._hass.callService("light", "turn_on", { entity_id: lights, rgb_color: [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] });
          this._toast("Özel renk uygulandı — şimdi 📸 Kaydet diyebilirsin");
        };
      });
      el.querySelectorAll("[data-act-scene]").forEach((b) => {
        b.onclick = async () => {
          await this._hass.callWS({ type: "faewox_home/activate_scene", room_id: b.dataset.actRoom, scene_name: b.dataset.actScene });
          this._toast(`"${b.dataset.actScene}" uygulandı`);
        };
      });
      el.querySelectorAll("[data-del-sc-idx]").forEach((b) => {
        b.onclick = () => { cfg.rooms[Number(b.dataset.delScRoom)].scenes.splice(Number(b.dataset.delScIdx), 1); this._markDirty(); this._render(); };
      });
    }
  }

  if (!customElements.get("faewox-home-panel")) {
    customElements.define("faewox-home-panel", FaewoxHomePanel);
  }
})();
