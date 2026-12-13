/* Faewox Home Management Panel v0.2.0 — Frictionless Modern UI + Phase 2 Energy */
(function () {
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
    return `<ha-icon icon="${esc(fallbackMdi || "mdi:circle-outline")}" style="--mdc-icon-size:20px"></ha-icon>`;
  }

  class FaewoxHomePanel extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._hass = null;
      this._tab = "energy";
      this._data = null;
      this._dirty = false;
      this._iconQuery = "";
      this._chipFilters = {};
      this._loaded = false;
      this._onIcons = () => {
        if (this._loaded) this._render();
      };
    }

    set hass(hass) {
      const first = !this._hass;
      this._hass = hass;
      if (first) {
        if (window.__FAEWOX_ICONS) window.__FAEWOX_ICONS.listeners.add(this._onIcons);
        if (window.__FAEWOX_LOAD_ICONS) window.__FAEWOX_LOAD_ICONS();
        this._load();
      }
    }

    disconnectedCallback() {
      if (window.__FAEWOX_ICONS) window.__FAEWOX_ICONS.listeners.delete(this._onIcons);
    }

    async _load() {
      if (!this._hass) return;
      try {
        this._data = await this._hass.callWS({ type: "faewox_home/get_state" });
        this._loaded = true;
        this._dirty = false;
        this._render();
      } catch (e) {
        this.shadowRoot.innerHTML = `<div style="padding:24px;color:#f87171;font-family:sans-serif">Faewox Home yüklenemedi: ${esc(e.message || e)}</div>`;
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
      this._toastT = setTimeout(() => el.classList.remove("show"), 2600);
    }

    async _save() {
      if (!this._hass || !this._data) return;
      await this._hass.callWS({
        type: "faewox_home/save_config",
        config: this._data.config,
      });
      this._dirty = false;
      this._toast("Kaydedildi");
      await this._load();
    }

    _entities(domains) {
      if (!this._hass) return [];
      const set = new Set(domains);
      return Object.values(this._hass.states)
        .filter((s) => set.has(s.entity_id.split(".")[0]))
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

    _toggleHtml(id, label, checked, extraAttr = "") {
      return `
        <label class="sw-wrap">
          <input type="checkbox" ${id ? `id="${id}"` : ""} ${extraAttr} ${checked ? "checked" : ""} />
          <span class="sw-track"><span class="sw-thumb"></span></span>
          <span class="sw-lbl">${esc(label)}</span>
        </label>
      `;
    }

    /**
     * Renders a frictionless searchable clickable chip picker (no Ctrl/Cmd needed!).
     */
    _chipPickerHtml(pickerId, items, selectedList, placeholder = "Filtrele...") {
      const sel = new Set(selectedList || []);
      const q = (this._chipFilters[pickerId] || "").toLowerCase().trim();
      const filtered = items.filter(
        (it) =>
          !q ||
          it.label.toLowerCase().includes(q) ||
          it.id.toLowerCase().includes(q)
      );
      return `
        <div class="picker" data-picker="${esc(pickerId)}">
          ${
            items.length > 6
              ? `<input type="text" class="p-search" data-psearch="${esc(pickerId)}" placeholder="${esc(placeholder)}" value="${esc(this._chipFilters[pickerId] || "")}" />`
              : ""
          }
          <div class="chips">
            ${
              filtered.length
                ? filtered
                    .map((it) => {
                      const on = sel.has(it.id);
                      const dot = it.dot
                        ? `<span class="dot" style="background:${it.dot}"></span>`
                        : "";
                      return `<button type="button" class="chip ${on ? "on" : ""}" data-pid="${esc(pickerId)}" data-val="${esc(it.id)}" title="${esc(it.id)}">${dot}<span>${esc(it.label)}</span>${on ? '<span class="ck">✓</span>' : ""}</button>`;
                    })
                    .join("")
                : `<span class="muted">Eşleşen öğe yok</span>`
            }
          </div>
        </div>
      `;
    }

    _bindChipPicker(root, pickerId, getArr, setArr) {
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

    _renderKpis(cfg) {
      const en = this._data.energy_snapshot || {};
      const apps = cfg.appliances || [];
      const rts = this._data.appliances_runtime || {};
      const runningCount = apps.filter((a) => (rts[a.id]?.state || "idle") === "running").length;
      const doneCount = apps.filter((a) => (rts[a.id]?.state || "idle") === "done").length;
      const appText = doneCount
        ? `${doneCount} Bitti`
        : runningCount
        ? `${runningCount} Çalışıyor`
        : apps.length
        ? "Hepsi Boş"
        : "Ekli değil";

      const combiId = cfg.combi?.climate_entity;
      const combiSt = combiId && this._hass ? this._hass.states[combiId] : null;
      const combiCur = combiSt?.attributes?.current_temperature;
      const combiTgt = combiSt?.attributes?.temperature;
      const combiVal = combiSt
        ? `${combiCur ?? "—"}° → ${combiTgt ?? "—"}°`
        : "Seçilmedi";
      const combiSub = combiSt
        ? combiSt.state === "heat"
          ? "Isıtıyor"
          : "Kapalı"
        : "Kombi ayarla";

      const persons = cfg.presence?.persons || [];
      const homeCount = persons.filter(
        (p) => this._hass?.states[p]?.state === "home"
      ).length;
      const lowBats = (this._data.batteries || []).filter((b) => b.low).length;

      return `
        <div class="kpis">
          <div class="kpi" data-jump="energy">
            <div class="kpi-ic">${iconSvg("mdi:lightning-bolt", "mdi:flash")}</div>
            <div>
              <div class="kpi-lbl">Anlık Ev Gücü</div>
              <div class="kpi-val">${en.total_power ?? 0} W</div>
              <div class="kpi-sub">Bugün ${en.total_today_kwh ?? 0} kWh · ${en.today_cost ?? 0} ${esc(en.currency || "₺")}</div>
            </div>
          </div>
          <div class="kpi" data-jump="appliances">
            <div class="kpi-ic">${iconSvg("mdi:washing-machine", "mdi:washing-machine")}</div>
            <div>
              <div class="kpi-lbl">Makineler</div>
              <div class="kpi-val">${esc(appText)}</div>
              <div class="kpi-sub">${apps.length} cihaz takip ediliyor</div>
            </div>
          </div>
          <div class="kpi" data-jump="combi">
            <div class="kpi-ic">${iconSvg("mdi:radiator", "mdi:radiator")}</div>
            <div>
              <div class="kpi-lbl">Kombi</div>
              <div class="kpi-val">${esc(combiVal)}</div>
              <div class="kpi-sub">${esc(combiSub)}${cfg.combi?.enabled ? " · Programlı" : ""}</div>
            </div>
          </div>
          <div class="kpi" data-jump="presence">
            <div class="kpi-ic">${iconSvg("mdi:account-group", "mdi:account-group")}</div>
            <div>
              <div class="kpi-lbl">Kişiler &amp; Piller</div>
              <div class="kpi-val">${persons.length ? `${homeCount}/${persons.length} Evde` : "Ayarlı değil"}</div>
              <div class="kpi-sub">${lowBats ? `⚠️ ${lowBats} düşük pil` : "Tüm piller iyi"}</div>
            </div>
          </div>
        </div>
      `;
    }

    _render() {
      if (!this._loaded || !this._data) return;
      const cfg = this._data.config;
      const tabs = [
        ["energy", "Enerji", "mdi:lightning-bolt"],
        ["appliances", "Makineler", "mdi:washing-machine"],
        ["combi", "Kombi", "mdi:radiator"],
        ["presence", "Kişiler & Piller", "mdi:account-group"],
        ["scenes", "Sahneler", "mdi:palette"],
        ["cards", "Kartlar & İkonlar", "mdi:sparkles"],
      ];

      this.shadowRoot.innerHTML = `
        <style>
          :host {
            display: block; min-height: 100vh;
            --fx-cyan: #22e6f5;
            --fx-purple: #8b5cf6;
            --fx-magenta: #d946ef;
            --fx-grad: linear-gradient(135deg, #22e6f5 0%, #8b5cf6 52%, #d946ef 100%);
            --fx-grad-soft: linear-gradient(135deg, rgba(34,230,245,.16), rgba(217,70,239,.16));
            background:
              radial-gradient(640px circle at 12% 0%, rgba(34,230,245,.11), transparent 60%),
              radial-gradient(640px circle at 88% 0%, rgba(217,70,239,.13), transparent 60%),
              linear-gradient(180deg, #120d24 0%, #0b0916 100%);
            color: #f4f2ff;
            font-family: var(--paper-font-body1_-_font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            box-sizing: border-box;
          }
          * { box-sizing: border-box; }
          .shell { max-width: 1200px; margin: 0 auto; padding: 26px 22px 96px; }
          .topbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 20px; }
          .brand { display: flex; align-items: center; gap: 14px; }
          .brand-logo {
            width: 46px; height: 46px; border-radius: 14px;
            box-shadow: 0 0 22px rgba(34,230,245,.25), 0 0 26px rgba(217,70,239,.25);
            border: 1px solid rgba(34,230,245,.35);
          }
          .brand h1 {
            margin: 0; font-size: 23px; font-weight: 800; letter-spacing: -0.4px;
            background: var(--fx-grad); -webkit-background-clip: text; -webkit-text-fill-color: transparent;
          }
          .ver { font-size: 11px; padding: 3px 10px; border-radius: 99px; background: rgba(34,230,245,.12); color: #67f3ff; font-weight: 700; border: 1px solid rgba(34,230,245,.32); }
          .fic { display: inline-flex; width: 22px; height: 22px; align-items: center; justify-content: center; flex-shrink: 0; }
          .fic svg { width: 100%; height: 100%; display: block; }

          /* Live KPI Strip */
          .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 13px; margin-bottom: 20px; }
          .kpi {
            background: linear-gradient(180deg, rgba(28, 22, 52, 0.82), rgba(18, 14, 34, 0.88));
            border: 1px solid rgba(168, 85, 247, 0.22);
            border-radius: 16px; padding: 15px 16px; display: flex; align-items: center; gap: 14px;
            cursor: pointer; transition: transform .16s, border-color .16s, box-shadow .16s;
          }
          .kpi:hover {
            transform: translateY(-2px);
            border-color: rgba(34, 230, 245, 0.55);
            box-shadow: 0 8px 24px rgba(34, 230, 245, 0.12), 0 4px 16px rgba(217, 70, 239, 0.12);
          }
          .kpi-ic {
            width: 44px; height: 44px; border-radius: 13px;
            background: var(--fx-grad-soft); border: 1px solid rgba(255,255,255,.08);
            display: flex; align-items: center; justify-content: center; flex-shrink: 0;
          }
          .kpi-ic .fic { width: 26px; height: 26px; }
          .kpi-lbl { font-size: 11px; text-transform: uppercase; letter-spacing: .6px; color: #a79ec7; font-weight: 700; }
          .kpi-val { font-size: 19px; font-weight: 800; margin-top: 2px; color: #fff; }
          .kpi-sub { font-size: 12px; color: #a79ec7; margin-top: 2px; }

          /* Tabs */
          .tabs {
            display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 20px;
            background: rgba(20, 15, 38, 0.78); padding: 6px; border-radius: 15px;
            border: 1px solid rgba(168, 85, 247, 0.2);
          }
          .tab {
            border: 1px solid transparent; background: transparent; color: #c4bddb;
            padding: 9px 16px; border-radius: 11px; cursor: pointer; font-size: 13.5px; font-weight: 600;
            display: inline-flex; align-items: center; gap: 8px; transition: all .15s;
          }
          .tab:hover { background: rgba(255,255,255,.05); color: #fff; }
          .tab.active {
            background: var(--fx-grad);
            color: #0b0816; font-weight: 800;
            box-shadow: 0 4px 18px rgba(34,230,245,.28), 0 4px 18px rgba(217,70,239,.25);
          }
          .tab .fic { width: 18px; height: 18px; }

          /* Cards */
          .card {
            background: linear-gradient(180deg, rgba(24, 19, 44, 0.88), rgba(16, 12, 30, 0.92));
            backdrop-filter: blur(14px);
            border: 1px solid rgba(168, 85, 247, 0.2);
            border-radius: 18px; padding: 20px; margin-bottom: 16px;
            box-shadow: 0 12px 32px rgba(5, 3, 14, 0.4);
          }
          .card-hd { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; }
          .card-title { display: inline-flex; align-items: center; gap: 10px; font-size: 16px; font-weight: 700; color: #fff; }
          .sub-title { font-size: 12.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .4px; color: #b8aee0; margin: 14px 0 8px; }
          .muted { font-size: 12.5px; color: #9c93bd; line-height: 1.5; }
          .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 16px; }
          .grid3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
          .grid4 { display: grid; grid-template-columns: repeat(auto-fit, minmax(155px, 1fr)); gap: 10px; }

          /* Inputs */
          label.fld { display: grid; gap: 6px; font-size: 12px; font-weight: 600; color: #a79ec7; }
          input[type="text"], input[type="number"], input[type="time"], input[type="color"], select {
            width: 100%; padding: 9px 12px; border-radius: 10px;
            border: 1px solid rgba(168, 85, 247, 0.25); background: rgba(9, 7, 20, 0.72);
            color: #fff; font-size: 13px; font-family: inherit; outline: none; transition: border-color .15s, box-shadow .15s;
          }
          input:focus, select:focus { border-color: var(--fx-cyan); box-shadow: 0 0 0 2px rgba(34,230,245,.18); }
          input[type="color"] { height: 38px; padding: 4px; cursor: pointer; }

          /* Modern Toggle Switch */
          .sw-wrap { display: inline-flex; align-items: center; gap: 10px; cursor: pointer; user-select: none; }
          .sw-wrap input { display: none; }
          .sw-track {
            width: 42px; height: 23px; border-radius: 99px; background: rgba(255,255,255,.14);
            position: relative; transition: background .2s; flex-shrink: 0;
          }
          .sw-thumb {
            width: 17px; height: 17px; border-radius: 50%; background: #fff;
            position: absolute; top: 3px; left: 3px; transition: transform .2s;
            box-shadow: 0 2px 6px rgba(0,0,0,.4);
          }
          .sw-wrap input:checked + .sw-track { background: var(--fx-grad); }
          .sw-wrap input:checked + .sw-track .sw-thumb { transform: translateX(19px); }
          .sw-lbl { font-size: 13.5px; color: #eae6ff; font-weight: 500; }

          /* Clickable Chip Picker */
          .picker {
            background: rgba(9, 7, 20, 0.58); border: 1px solid rgba(168, 85, 247, 0.2);
            border-radius: 12px; padding: 10px;
          }
          .p-search { margin-bottom: 8px; padding: 7px 10px !important; font-size: 12px !important; }
          .chips { display: flex; flex-wrap: wrap; gap: 6px; max-height: 175px; overflow-y: auto; }
          .chip {
            border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.04);
            color: #c8c1df; border-radius: 99px; padding: 5px 12px; font-size: 12px; font-weight: 500;
            cursor: pointer; display: inline-flex; align-items: center; gap: 6px; transition: all .12s;
          }
          .chip:hover { border-color: rgba(34,230,245,.55); color: #fff; }
          .chip.on {
            background: var(--fx-grad-soft); border-color: var(--fx-cyan); color: #fff; font-weight: 600;
            box-shadow: 0 0 12px rgba(34,230,245,.15);
          }
          .chip .dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
          .chip .ck { color: var(--fx-cyan); font-weight: 800; }

          /* Buttons & Pills */
          .btn {
            border: none; border-radius: 10px; padding: 9px 16px; font-size: 13px; font-weight: 700;
            cursor: pointer; background: var(--fx-grad); color: #0b0816;
            display: inline-flex; align-items: center; gap: 6px; transition: opacity .15s, transform .1s, box-shadow .15s;
            box-shadow: 0 4px 14px rgba(139,92,246,.3);
          }
          .btn:hover { opacity: .94; box-shadow: 0 6px 20px rgba(34,230,245,.28); }
          .btn:active { transform: scale(.98); }
          .btn.sec { background: rgba(255,255,255,.08); color: #eae6ff; box-shadow: none; border: 1px solid rgba(255,255,255,.12); }
          .btn.sec:hover { border-color: rgba(34,230,245,.45); }
          .btn.ok { background: linear-gradient(135deg, #22e6f5, #10b981); color: #05201a; }
          .btn.danger { background: rgba(239,68,68,.16); color: #fca5a5; border: 1px solid rgba(239,68,68,.3); box-shadow: none; }
          .btn.sm { padding: 6px 11px; font-size: 12px; }
          .row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
          .pill { font-size: 12px; padding: 4px 11px; border-radius: 99px; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; }
          .pill.idle { background: rgba(168,85,247,.14); color: #d8ccf5; }
          .pill.running { background: rgba(34,230,245,.18); color: #67f3ff; border: 1px solid rgba(34,230,245,.3); }
          .pill.done { background: rgba(16,185,129,.22); color: #6ee7b7; }
          .pill.low { background: rgba(239,68,68,.22); color: #fca5a5; }
          .pill.good { background: rgba(16,185,129,.16); color: #6ee7b7; }

          /* Progress bars */
          .bar-bg { height: 8px; border-radius: 99px; background: rgba(255,255,255,.08); overflow: hidden; margin-top: 6px; }
          .bar-fill { height: 100%; border-radius: 99px; transition: width .3s; }

          /* Scene Cards */
          .scene-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(215px, 1fr)); gap: 12px; margin-top: 14px; }
          .sc-card {
            background: rgba(255,255,255,.035); border: 1px solid rgba(168,85,247,.22);
            border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 10px;
          }
          .swatches { display: flex; gap: 5px; flex-wrap: wrap; }
          .swatch { width: 16px; height: 16px; border-radius: 50%; border: 1px solid rgba(255,255,255,.28); }

          /* Schedule day rows */
          .day-row {
            display: grid; grid-template-columns: 145px 1fr 1fr 68px; gap: 10px; align-items: center;
            padding: 7px 12px; border-radius: 12px; background: rgba(255,255,255,.03); margin-bottom: 6px;
            border: 1px solid rgba(255,255,255,.04);
          }

          /* Code & Icon grid */
          .code {
            background: rgba(8, 6, 18, 0.72); padding: 12px 14px; border-radius: 12px;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px;
            white-space: pre-wrap; border: 1px solid rgba(168,85,247,.22); color: #e2dcff;
          }
          .ic-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(135px, 1fr)); gap: 10px; margin-top: 12px; max-height: 460px; overflow-y: auto; }
          .ic-tile {
            background: rgba(255,255,255,.035); border: 1px solid rgba(168,85,247,.16);
            border-radius: 12px; padding: 12px 8px; display: flex; flex-direction: column; align-items: center; gap: 8px;
            cursor: pointer; text-align: center; transition: all .15s;
          }
          .ic-tile:hover { border-color: var(--fx-cyan); background: var(--fx-grad-soft); transform: translateY(-2px); }
          .ic-tile .svg { width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; }
          .ic-tile .svg svg { width: 100%; height: 100%; }
          .ic-tile .nm { font-size: 11px; color: #d8ccf5; word-break: break-all; }

          /* Floating Save Bar & Toast */
          .save-bar {
            position: fixed; bottom: 20px; left: 50%; transform: translate(-50%, 90px);
            background: rgba(18, 13, 36, 0.96); border: 1px solid rgba(34,230,245,.55);
            box-shadow: 0 12px 40px rgba(0,0,0,.6), 0 0 24px rgba(217,70,239,.2); border-radius: 16px;
            padding: 12px 18px; display: flex; align-items: center; gap: 16px; z-index: 900;
            transition: transform .22s ease;
          }
          .save-bar.show { transform: translate(-50%, 0); }
          .toast {
            position: fixed; top: 22px; right: 22px; background: var(--fx-grad); color: #0b0816;
            padding: 10px 18px; border-radius: 12px; font-weight: 800; font-size: 13px;
            opacity: 0; pointer-events: none; transition: opacity .2s; z-index: 999;
            box-shadow: 0 8px 24px rgba(34,230,245,.32);
          }
          .toast.show { opacity: 1; }
        </style>
        <div class="shell">
          <div class="topbar">
            <div class="brand">
              <div class="brand-logo" style="padding:0;overflow:hidden;background:transparent"><img src="/faewox_home/icon.png" alt="Faewox Home" style="width:42px;height:42px;display:block;border-radius:12px" /></div>
              <div>
                <div class="row" style="gap:8px">
                  <h1>Faewox Home</h1>
                  <span class="ver">v${esc(this._data.version)}</span>
                </div>
                <div class="muted">Tek panelden Enerji, Makineler, Kombi, Kişiler, Sahneler ve İkonlar</div>
              </div>
            </div>
            <div class="row">
              <button class="btn sec" id="btn-reload">Yenile</button>
              <button class="btn ok" id="btn-save">Kaydet</button>
            </div>
          </div>

          ${this._renderKpis(cfg)}

          <div class="tabs">
            ${tabs
              .map(
                ([k, label, ic]) =>
                  `<button class="tab ${this._tab === k ? "active" : ""}" data-tab="${k}">${iconSvg(ic, ic)}<span>${label}</span></button>`
              )
              .join("")}
          </div>

          <div id="content"></div>
        </div>

        <div class="save-bar ${this._dirty ? "show" : ""}">
          <span style="font-size:13px;font-weight:600">Kaydedilmemiş değişiklikler var</span>
          <button class="btn sec sm" id="bar-discard">Vazgeç</button>
          <button class="btn ok sm" id="bar-save">Değişiklikleri Kaydet</button>
        </div>
        <div class="toast"></div>
      `;

      this.shadowRoot.querySelectorAll(".tab").forEach((b) => {
        b.onclick = () => {
          this._tab = b.dataset.tab;
          this._render();
        };
      });
      this.shadowRoot.querySelectorAll("[data-jump]").forEach((k) => {
        k.onclick = () => {
          this._tab = k.dataset.jump;
          this._render();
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
    // TAB 1: ENERJİ (Phase 2)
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
      const barColor = pct > 85 ? "#ef4444" : pct > 65 ? "#f59e0b" : "#10b981";
      const maxP = Math.max(1, ...(snap.devices || []).map((d) => d.net_power || 0));

      el.innerHTML = `
        <div class="card">
          <div class="card-hd">
            <span class="card-title">${iconSvg("mdi:lightning-bolt", "mdi:flash")}<span>Enerji Özeti &amp; EPDK Yıllık Sınır</span></span>
            <span class="pill idle">Aktif Birim Fiyat: ${snap.unit_price ?? t.tier1_price ?? 3.24} ${esc(cur)}/kWh</span>
          </div>
          <div class="grid3">
            <div style="background:rgba(255,255,255,.03);padding:14px;border-radius:12px">
              <div class="muted">Anlık Toplam Güç</div>
              <div style="font-size:26px;font-weight:800;margin-top:4px">${snap.total_power ?? 0} W</div>
              <div class="muted" style="margin-top:4px">Sensör: <code>sensor.faewox_ev_gucu</code></div>
            </div>
            <div style="background:rgba(255,255,255,.03);padding:14px;border-radius:12px">
              <div class="muted">Bugünkü Tüketim &amp; Maliyet</div>
              <div style="font-size:26px;font-weight:800;margin-top:4px">${snap.total_today_kwh ?? 0} kWh · ${snap.today_cost ?? 0} ${esc(cur)}</div>
              <div class="muted" style="margin-top:4px">Sensör: <code>sensor.faewox_gunluk_maliyet</code></div>
            </div>
            <div style="background:rgba(255,255,255,.03);padding:14px;border-radius:12px">
              <div class="muted">EPDK Yıllık Sınır (${snap.ytd_kwh ?? 0} / ${snap.annual_limit_kwh ?? 3000} kWh)</div>
              <div style="font-size:22px;font-weight:800;margin-top:4px">%${pct} <span class="muted" style="font-weight:400">(Yıl sonu tahmini ~${snap.projected_year_kwh ?? 0} kWh)</span></div>
              <div class="bar-bg"><div class="bar-fill" style="width:${pct}%;background:${barColor}"></div></div>
            </div>
          </div>
          ${
            (snap.categories || []).length
              ? `<div class="row" style="margin-top:14px">
                  ${(snap.categories || [])
                    .map(
                      (c) =>
                        `<span class="pill idle" style="border:1px solid ${esc(c.color)}55"><span class="dot" style="width:8px;height:8px;border-radius:50%;background:${esc(c.color)}"></span>${esc(c.name)}: <strong>${c.power} W</strong> · ${c.today_kwh} kWh</span>`
                    )
                    .join("")}
                </div>`
              : ""
          }
        </div>

        ${
          untracked.length
            ? `<div class="card">
                <div class="card-hd">
                  <span class="card-title">${iconSvg("mdi:radar", "mdi:radar")}<span>Otomatik Bulunan Güç Sensörleri (Tek Tıkla Ekle)</span></span>
                </div>
                <div class="row">
                  ${untracked
                    .map(
                      (u, idx) =>
                        `<button class="btn sec sm" data-add-u="${idx}">+ ${esc(u.name)} (${u.power} W)</button>`
                    )
                    .join("")}
                </div>
              </div>`
            : ""
        }

        <div class="card">
          <div class="card-hd">
            <span class="card-title">${iconSvg("mdi:power-socket-eu", "mdi:power-socket-eu")}<span>Takip Edilen Enerji Cihazları (${devs.length})</span></span>
          </div>
          ${
            devs.length
              ? devs
                  .map((d, idx) => {
                    const row = (snap.devices || []).find((r) => r.id === d.id) || {
                      net_power: 0,
                      raw_power: 0,
                      today_kwh: 0,
                    };
                    const wPct = Math.round(((row.net_power || 0) / maxP) * 100);
                    return `
                      <div style="background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:12px;margin-bottom:10px" data-edev="${idx}">
                        <div class="row" style="justify-content:space-between;margin-bottom:8px">
                          <span class="row"><strong>${esc(d.name)}</strong><span class="pill running">${row.net_power} W</span><span class="muted">${row.today_kwh} kWh${row.has_children ? ` (Ham: ${row.raw_power} W, alt cihazlar düşüldü)` : ""}</span></span>
                          <button class="btn danger sm" data-del-edev="${idx}">Kaldır</button>
                        </div>
                        <div class="grid4">
                          <label class="fld">Ad <input type="text" data-ek="name" value="${esc(d.name)}" /></label>
                          <label class="fld">Kategori
                            <select data-ek="category_id">
                              ${cats
                                .map(
                                  (c) =>
                                    `<option value="${esc(c.id)}" ${d.category_id === c.id ? "selected" : ""}>${esc(c.name)}</option>`
                                )
                                .join("")}
                            </select>
                          </label>
                          <label class="fld">Üst Sigorta / Paylaşımlı Priz
                            <select data-ek="parent_id">
                              <option value="">Bağımsız</option>
                              ${devs
                                .filter((o) => o.id !== d.id)
                                .map(
                                  (o) =>
                                    `<option value="${esc(o.id)}" ${d.parent_id === o.id ? "selected" : ""}>${esc(o.name)} altında</option>`
                                )
                                .join("")}
                            </select>
                          </label>
                          <label class="fld">Günlük Enerji Sensörü
                            <select data-ek="energy_entity">
                              <option value="">Yok</option>
                              ${this._energyEntities()
                                .map(
                                  (e) =>
                                    `<option value="${esc(e.entity_id)}" ${d.energy_entity === e.entity_id ? "selected" : ""}>${esc(e.entity_id)}</option>`
                                )
                                .join("")}
                            </select>
                          </label>
                        </div>
                        <div class="bar-bg"><div class="bar-fill" style="width:${wPct}%;background:var(--fx-grad)"></div></div>
                      </div>
                    `;
                  })
                  .join("")
              : `<p class="muted">Henüz cihaz eklenmedi. Yukarıdaki otomatik bulunan güç sensörlerinden tek tıkla ekleyebilirsin (ör. Sonoff_Sigorta ve Sonoff_Priz_Camasir_Makinesi).</p>`
          }
        </div>

        <div class="grid2">
          <div class="card">
            <div class="card-hd">
              <span class="card-title">${iconSvg("mdi:cash-multiple", "mdi:cash")}<span>Tarife &amp; Birim Fiyat</span></span>
            </div>
            <div class="grid2">
              <label class="fld">Tarife Türü
                <select id="t-mode">
                  <option value="tiered" ${t.mode === "tiered" ? "selected" : ""}>Kademeli (EPDK)</option>
                  <option value="single" ${t.mode === "single" ? "selected" : ""}>Tek Fiyat</option>
                  <option value="tou" ${t.mode === "tou" ? "selected" : ""}>Üç Zamanlı (Gündüz/Puant/Gece)</option>
                </select>
              </label>
              <label class="fld">Yıllık Sınır (kWh) <input id="t-ann" type="number" step="100" value="${t.annual_limit_kwh ?? 3000}" /></label>
              ${
                t.mode === "single"
                  ? `<label class="fld">Birim Fiyat (${esc(cur)}/kWh) <input id="t-s" type="number" step="0.01" value="${t.single_price ?? 3.24}" /></label>`
                  : t.mode === "tou"
                  ? `
                    <label class="fld">Gündüz 06-17 (${esc(cur)}) <input id="t-d" type="number" step="0.01" value="${t.tou_day_price ?? 3.90}" /></label>
                    <label class="fld">Puant 17-22 (${esc(cur)}) <input id="t-p" type="number" step="0.01" value="${t.tou_peak_price ?? 5.80}" /></label>
                    <label class="fld">Gece 22-06 (${esc(cur)}) <input id="t-n" type="number" step="0.01" value="${t.tou_night_price ?? 2.40}" /></label>
                  `
                  : `
                    <label class="fld">1. Kademe (${esc(cur)}/kWh) <input id="t-1" type="number" step="0.01" value="${t.tier1_price ?? 3.24}" /></label>
                    <label class="fld">2. Kademe (${esc(cur)}/kWh) <input id="t-2" type="number" step="0.01" value="${t.tier2_price ?? 4.88}" /></label>
                    <label class="fld">Günlük Sınır (kWh) <input id="t-lim" type="number" step="0.5" value="${t.daily_limit_kwh ?? 8}" /></label>
                  `
              }
              <label class="fld">Yıl Başı Başlangıç (kWh) <input id="t-ytd" type="number" step="1" value="${t.ytd_base_kwh ?? 0}" /></label>
            </div>
          </div>

          <div class="card">
            <div class="card-hd">
              <span class="card-title">${iconSvg("mdi:receipt-text", "mdi:receipt")}<span>Faturalar (${(en.invoices || []).length})</span></span>
              ${snap.avg_invoice_unit_price ? `<span class="pill good">Fatura Ort: ${snap.avg_invoice_unit_price} ${esc(cur)}/kWh</span>` : ""}
            </div>
            <div class="grid3" style="margin-bottom:10px">
              <label class="fld">Dönem <input id="inv-per" type="text" placeholder="2026-12" /></label>
              <label class="fld">Tüketim (kWh) <input id="inv-kwh" type="number" step="1" placeholder="240" /></label>
              <label class="fld">Tutar (${esc(cur)}) <input id="inv-amt" type="number" step="0.01" placeholder="850" /></label>
            </div>
            <button class="btn sec sm" id="add-inv">+ Fatura Ekle</button>
            <div style="margin-top:12px">
              ${(en.invoices || [])
                .map(
                  (inv, idx) => `
                  <div class="row" style="justify-content:space-between;padding:6px 10px;background:rgba(255,255,255,.03);border-radius:8px;margin-bottom:6px">
                    <span><strong>${esc(inv.period)}</strong> · ${inv.kwh} kWh · ${inv.amount} ${esc(cur)} <span class="muted">(${inv.kwh ? (inv.amount / inv.kwh).toFixed(2) : "—"} ${esc(cur)}/kWh)</span></span>
                    <button class="btn danger sm" data-del-inv="${idx}">✕</button>
                  </div>
                `
                )
                .join("")}
            </div>
          </div>
        </div>
      `;

      el.querySelectorAll("[data-add-u]").forEach((btn) => {
        btn.onclick = () => {
          const u = untracked[Number(btn.dataset.addU)];
          const isWasher = u.power_entity.toLowerCase().includes("camasir");
          const isCave = u.power_entity.toLowerCase().includes("sigorta") || u.power_entity.toLowerCase().includes("dualr3");
          devs.push({
            id: slugify(u.name) + "_" + (Date.now() % 10000),
            name: u.name.replace(/ Power$/i, ""),
            power_entity: u.power_entity,
            energy_entity: u.energy_entity || "",
            category_id: isWasher ? "beyaz_esya" : isCave ? "cave" : "genel",
            parent_id: "",
          });
          this._markDirty();
          this._render();
        };
      });

      el.querySelectorAll("[data-del-edev]").forEach((btn) => {
        btn.onclick = () => {
          devs.splice(Number(btn.dataset.delEdev), 1);
          this._markDirty();
          this._render();
        };
      });

      el.querySelectorAll("[data-edev]").forEach((box) => {
        const d = devs[Number(box.dataset.edev)];
        box.querySelectorAll("[data-ek]").forEach((inp) => {
          inp.onchange = () => {
            d[inp.dataset.ek] = inp.value;
            this._markDirty();
          };
        });
      });

      el.querySelector("#t-mode").onchange = (e) => {
        t.mode = e.target.value;
        this._markDirty();
        this._render();
      };
      const bindNum = (id, key) => {
        const i = el.querySelector(id);
        if (i)
          i.onchange = (e) => {
            t[key] = Number(e.target.value);
            this._markDirty();
          };
      };
      bindNum("#t-ann", "annual_limit_kwh");
      bindNum("#t-ytd", "ytd_base_kwh");
      bindNum("#t-s", "single_price");
      bindNum("#t-1", "tier1_price");
      bindNum("#t-2", "tier2_price");
      bindNum("#t-lim", "daily_limit_kwh");
      bindNum("#t-d", "tou_day_price");
      bindNum("#t-p", "tou_peak_price");
      bindNum("#t-n", "tou_night_price");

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
        b.onclick = () => {
          en.invoices.splice(Number(b.dataset.delInv), 1);
          this._markDirty();
          this._render();
        };
      });
    }

    // =========================================================================
    // TAB 2: MAKİNELER
    // =========================================================================
    _renderAppliances(el, cfg) {
      const apps = cfg.appliances || [];
      const presets = this._data.presets || {};
      const runtimes = this._data.appliances_runtime || {};
      const powers = this._powerEntities();
      const energies = this._energyEntities();
      const notifies = (this._data.notify_services || []).map((n) => ({
        id: n,
        label: n.replace(/^notify\./, ""),
      }));

      el.innerHTML = `
        <div class="card">
          <div class="card-hd">
            <span class="card-title">${iconSvg("mdi:washing-machine", "mdi:washing-machine")}<span>Akıllı Makine Takibi</span></span>
            <button class="btn" id="add-app">+ Makine Ekle</button>
          </div>
          <div class="muted">
            Akıllı prizin gücünden makinenin başladığını ve bittiğini algılar. Otomatik olarak <code>sensor.&lt;ad&gt;_durumu</code> ve <code>button.&lt;ad&gt;_bosaltildi</code> üretir.
          </div>
        </div>
        ${apps
          .map((a, idx) => {
            const rt = runtimes[a.id] || { state: "idle", power: 0, duration_min: 0, cycle_kwh: 0 };
            return `
              <div class="card" data-app="${idx}">
                <div class="card-hd">
                  <span class="row">
                    <span class="card-title">${esc(a.name || "Yeni Makine")}</span>
                    <span class="pill ${rt.state}">${STATE_TR[rt.state] || rt.state}</span>
                    <span class="muted">${rt.power} W${rt.state === "running" ? ` · ${rt.duration_min} dk` : ""}${rt.cycle_kwh ? ` · ${rt.cycle_kwh} kWh` : ""}</span>
                  </span>
                  <span class="row">
                    ${rt.state === "done" ? `<button class="btn ok sm" data-emptied="${esc(a.id)}">Boşaltıldı</button>` : ""}
                    <button class="btn sec sm" data-test-app="${idx}">Test Bildirimi</button>
                    <button class="btn danger sm" data-del-app="${idx}">Sil</button>
                  </span>
                </div>
                <div class="row" style="margin-bottom:14px">
                  ${this._toggleHtml("", "Takip aktif", a.enabled !== false, 'data-k="enabled"')}
                  ${this._toggleHtml("", "Bitince bildirim gönder", a.notify_enabled !== false, 'data-k="notify_enabled"')}
                </div>
                <div class="grid4">
                  <label class="fld">Ad <input type="text" data-k="name" value="${esc(a.name)}" /></label>
                  <label class="fld">Tür
                    <select data-k="kind">
                      ${Object.entries(presets)
                        .map(([k, p]) => `<option value="${k}" ${a.kind === k ? "selected" : ""}>${esc(p.label)}</option>`)
                        .join("")}
                    </select>
                  </label>
                  <label class="fld">Güç Sensörü (W)
                    <select data-k="power_entity">
                      <option value="">Seçin</option>
                      ${powers.map((p) => `<option value="${p.entity_id}" ${a.power_entity === p.entity_id ? "selected" : ""}>${esc(p.entity_id)}</option>`).join("")}
                    </select>
                  </label>
                  <label class="fld">Enerji Sensörü (kWh)
                    <select data-k="energy_entity">
                      <option value="">Yok</option>
                      ${energies.map((p) => `<option value="${p.entity_id}" ${a.energy_entity === p.entity_id ? "selected" : ""}>${esc(p.entity_id)}</option>`).join("")}
                    </select>
                  </label>
                  <label class="fld">Başlama (W üstü) <input type="number" data-k="start_w" value="${a.start_w ?? 50}" /></label>
                  <label class="fld">Başlama Süresi (dk) <input type="number" step="0.5" data-k="start_min" value="${a.start_min ?? 2}" /></label>
                  <label class="fld">Bitiş (W altı) <input type="number" data-k="end_w" value="${a.end_w ?? 12}" /></label>
                  <label class="fld">Bitiş Bekleme (dk) <input type="number" data-k="end_min" value="${a.end_min ?? 10}" /></label>
                  <label class="fld">Hatırlatma (saat, 0=kapalı) <input type="number" step="0.5" data-k="remind_hours" value="${a.remind_hours ?? 1}" /></label>
                </div>
                <div class="sub-title">Bildirim Gönderilecek Cihazlar (tıkla seç)</div>
                ${this._chipPickerHtml(`app_not_${idx}`, notifies, a.notify_services || [])}
              </div>
            `;
          })
          .join("")}
      `;

      el.querySelector("#add-app").onclick = () => {
        cfg.appliances.push({
          id: "makine_" + (Date.now() % 100000),
          name: "Çamaşır Makinesi",
          kind: "washer",
          enabled: true,
          power_entity: "",
          energy_entity: "",
          start_w: 50,
          start_min: 2,
          end_w: 12,
          end_min: 10,
          min_kwh: 0.05,
          remind_hours: 1,
          notify_enabled: true,
          notify_services: (this._data.notify_services || []).filter((n) => n.includes("mobile_app")),
        });
        this._markDirty();
        this._render();
      };

      el.querySelectorAll("[data-del-app]").forEach((btn) => {
        btn.onclick = () => {
          cfg.appliances.splice(Number(btn.dataset.delApp), 1);
          this._markDirty();
          this._render();
        };
      });

      el.querySelectorAll("[data-emptied]").forEach((btn) => {
        btn.onclick = async () => {
          await this._hass.callWS({ type: "faewox_home/mark_emptied", id: btn.dataset.emptied });
          this._toast("Boşaltıldı olarak işaretlendi");
          await this._load();
        };
      });

      el.querySelectorAll("[data-test-app]").forEach((btn) => {
        btn.onclick = async () => {
          const a = cfg.appliances[Number(btn.dataset.testApp)];
          const svc = (a.notify_services || [])[0];
          if (!svc) return this._toast("Önce bir bildirim cihazı seçin");
          await this._hass.callWS({ type: "faewox_home/test_notify", service: svc });
          this._toast("Test bildirimi gönderildi");
        };
      });

      el.querySelectorAll("[data-app]").forEach((card) => {
        const idx = Number(card.dataset.app);
        const app = cfg.appliances[idx];
        this._bindChipPicker(
          card,
          `app_not_${idx}`,
          () => app.notify_services,
          (v) => (app.notify_services = v)
        );
        card.querySelectorAll("[data-k]").forEach((inp) => {
          inp.onchange = () => {
            const k = inp.dataset.k;
            if (inp.type === "checkbox") app[k] = inp.checked;
            else if (inp.type === "number") app[k] = Number(inp.value);
            else {
              app[k] = inp.value;
              if (k === "kind" && presets[inp.value]) {
                const p = presets[inp.value];
                app.start_w = p.start_w;
                app.start_min = p.start_min;
                app.end_w = p.end_w;
                app.end_min = p.end_min;
                app.min_kwh = p.min_kwh;
                this._render();
              }
            }
            this._markDirty();
          };
        });
      });
    }

    // =========================================================================
    // TAB 3: KOMBİ
    // =========================================================================
    _renderCombi(el, cfg) {
      const c = cfg.combi;
      const climates = this._entities(["climate"]);

      el.innerHTML = `
        <div class="card">
          <div class="card-hd">
            <span class="card-title">${iconSvg("mdi:radiator", "mdi:radiator")}<span>Kombi Termostat &amp; Haftalık Zamanlama</span></span>
            ${this._toggleHtml("c-en", "Zamanlama aktif", Boolean(c.enabled))}
          </div>
          <div class="muted" style="margin-bottom:14px">
            Sadece başlangıç ve bitiş geçişlerinde müdahale eder; çalışma saatleri içinde termostattan elinle değiştirdiğin dereceye dokunmaz. <strong>00:00</strong> bitiş saati gece yarısı (gün sonu) olarak çalışır.
          </div>
          <div class="grid2" style="align-items:start">
            <div>
              <div class="grid2" style="margin-bottom:14px">
                <label class="fld">Termostat Varlığı
                  <select id="c-ent">
                    <option value="">Seçin</option>
                    ${climates.map((x) => `<option value="${x.entity_id}" ${c.climate_entity === x.entity_id ? "selected" : ""}>${esc(x.attributes.friendly_name || x.entity_id)}</option>`).join("")}
                  </select>
                </label>
                <label class="fld">Saat Dışı / Ev Boş Davranışı
                  <select id="c-away">
                    <option value="off" ${c.away_mode === "off" ? "selected" : ""}>Kombiyi Kapat (Off)</option>
                    <option value="eco" ${c.away_mode === "eco" ? "selected" : ""}>Eko Dereceye Düşür</option>
                  </select>
                </label>
                <label class="fld">Eko Derece (°C) <input id="c-eco" type="number" step="0.5" value="${c.eco_temp ?? 18}" /></label>
                <label class="fld">Konfor Derece (°C) <input id="c-comf" type="number" step="0.5" value="${c.comfort_temp ?? 22}" /></label>
              </div>
              <div style="margin-bottom:12px">
                ${this._toggleHtml("c-pres", "Evde kimse yoksa otomatik Eko / Kapalı moda al", Boolean(c.use_presence))}
              </div>
            </div>
            <div>
              <div class="sub-title" style="margin-top:0">Haftalık Çalışma Saatleri</div>
              ${DAYS.map(([dk, label]) => {
                const blk = (c.schedule[dk] && c.schedule[dk][0]) || { start: "09:00", end: "00:00" };
                const on = Boolean(c.schedule[dk] && c.schedule[dk].length);
                return `
                  <div class="day-row">
                    ${this._toggleHtml("", label, on, `data-day-on="${dk}"`)}
                    <input type="time" data-day-start="${dk}" value="${esc(blk.start)}" ${on ? "" : "disabled"} />
                    <input type="time" data-day-end="${dk}" value="${esc(blk.end)}" ${on ? "" : "disabled"} />
                    <span class="pill ${on ? "good" : "idle"}" style="justify-content:center">${on ? "Açık" : "Kapalı"}</span>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        </div>
      `;

      el.querySelector("#c-ent").onchange = (e) => { c.climate_entity = e.target.value; this._markDirty(); };
      el.querySelector("#c-away").onchange = (e) => { c.away_mode = e.target.value; this._markDirty(); };
      el.querySelector("#c-eco").onchange = (e) => { c.eco_temp = Number(e.target.value); this._markDirty(); };
      el.querySelector("#c-comf").onchange = (e) => { c.comfort_temp = Number(e.target.value); this._markDirty(); };
      el.querySelector("#c-en").onchange = (e) => { c.enabled = e.target.checked; this._markDirty(); };
      el.querySelector("#c-pres").onchange = (e) => { c.use_presence = e.target.checked; this._markDirty(); };

      DAYS.forEach(([dk]) => {
        const chk = el.querySelector(`[data-day-on="${dk}"]`);
        const st = el.querySelector(`[data-day-start="${dk}"]`);
        const en = el.querySelector(`[data-day-end="${dk}"]`);
        const sync = () => {
          if (!chk.checked) c.schedule[dk] = [];
          else c.schedule[dk] = [{ start: st.value || "09:00", end: en.value || "00:00" }];
          this._markDirty();
        };
        chk.onchange = () => { sync(); this._render(); };
        st.onchange = sync;
        en.onchange = sync;
      });
    }

    // =========================================================================
    // TAB 4: KİŞİLER & PİLLER
    // =========================================================================
    _renderPresence(el, cfg) {
      const p = cfg.presence;
      const b = cfg.battery;
      const personItems = this._entities(["person"]).map((x) => ({
        id: x.entity_id,
        label: x.attributes.friendly_name || x.entity_id,
        dot: x.state === "home" ? "#10b981" : "#ef4444",
      }));
      const notifyItems = (this._data.notify_services || []).map((n) => ({
        id: n,
        label: n.replace(/^notify\./, ""),
      }));
      const devItems = this._entities(["light", "switch", "media_player", "climate"]).map((x) => ({
        id: x.entity_id,
        label: x.attributes.friendly_name || x.entity_id,
        dot: x.state === "on" || x.state === "heat" ? "#fbbf24" : "#475569",
      }));
      const doorItems = this._entities(["binary_sensor"])
        .filter((x) => x.attributes.device_class === "door" || x.entity_id.includes("contact") || x.entity_id.includes("kapi"))
        .map((x) => ({
          id: x.entity_id,
          label: x.attributes.friendly_name || x.entity_id,
          dot: x.state === "on" ? "#ef4444" : "#10b981",
        }));
      const bats = this._data.batteries || [];

      el.innerHTML = `
        <div class="card">
          <div class="card-hd">
            <span class="card-title">${iconSvg("mdi:account-group", "mdi:account-group")}<span>Kişiler &amp; Evde / Dışarıda Senaryoları</span></span>
            ${this._toggleHtml("p-en", "Kişi otomasyonları aktif", Boolean(p.enabled))}
          </div>
          <div class="row" style="margin-bottom:14px">
            ${this._toggleHtml("p-nl", "Evden çıkınca bildir", Boolean(p.notify_on_leave))}
            ${this._toggleHtml("p-na", "Eve gelince bildir", Boolean(p.notify_on_arrive))}
            ${this._toggleHtml("p-sun", "Eve gelince ışıkları sadece gün batımından sonra aç", Boolean(p.arrive_only_after_sunset))}
          </div>
          <div class="grid2">
            <div>
              <div class="sub-title">Takip Edilecek Kişiler</div>
              ${this._chipPickerHtml("p_persons", personItems, p.persons)}
            </div>
            <div>
              <div class="sub-title">Bildirim Gönderilecek Cihazlar</div>
              ${this._chipPickerHtml("p_notify", notifyItems, p.notify_services)}
            </div>
            <div>
              <div class="sub-title">Herkes Evden Çıkınca Kapatılacaklar</div>
              ${this._chipPickerHtml("p_off", devItems, p.leave_turn_off, "Işık veya priz ara...")}
            </div>
            <div>
              <div class="sub-title">Eve Gelince Açılacaklar</div>
              ${this._chipPickerHtml("p_on", devItems, p.arrive_turn_on, "Işık veya priz ara...")}
            </div>
          </div>
          <div style="margin-top:16px;padding-top:14px;border-top:1px solid rgba(255,255,255,.08)">
            <div style="margin-bottom:8px">${this._toggleHtml("p-door-en", "Evde kimse yokken kapı açılırsa acil bildirim gönder", Boolean(p.door_alert_enabled))}</div>
            ${this._chipPickerHtml("p_doors", doorItems, p.door_sensors)}
          </div>
        </div>

        <div class="card">
          <div class="card-hd">
            <span class="card-title">${iconSvg("mdi:battery-charging", "mdi:battery")}<span>Otomatik Pil Takibi (${bats.length} cihaz)</span></span>
            <div class="row">
              ${this._toggleHtml("b-en", "Günlük bildirim aktif", Boolean(b.enabled))}
              <button class="btn sec sm" id="b-check">Şimdi Kontrol Et</button>
            </div>
          </div>
          <div class="grid3" style="margin-bottom:12px">
            <label class="fld">Düşük Pil Eşiği (%) <input id="b-thr" type="number" min="5" max="80" value="${b.threshold ?? 20}" /></label>
            <label class="fld">Günlük Kontrol Saati <input id="b-time" type="time" value="${esc(b.check_time || "10:00")}" /></label>
          </div>
          <div class="sub-title">Pil Bildirim Cihazları</div>
          ${this._chipPickerHtml("b_notify", notifyItems, b.notify_services)}
          <div class="sub-title">Canlı Pil Seviyeleri</div>
          <div class="row">
            ${bats.map((x) => `<span class="pill ${x.low ? "low" : "good"}">${esc(x.name)}: %${x.level}</span>`).join("")}
          </div>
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
      this._bindChipPicker(el, "p_off", () => p.leave_turn_off, (v) => (p.leave_turn_off = v));
      this._bindChipPicker(el, "p_on", () => p.arrive_turn_on, (v) => (p.arrive_turn_on = v));
      this._bindChipPicker(el, "p_doors", () => p.door_sensors, (v) => (p.door_sensors = v));
      this._bindChipPicker(el, "b_notify", () => b.notify_services, (v) => (b.notify_services = v));

      el.querySelector("#b-check").onclick = async () => {
        const res = await this._hass.callWS({ type: "faewox_home/check_batteries" });
        this._toast(res.low?.length ? `${res.low.length} düşük pil bildirildi` : "Tüm piller eşiğin üstünde");
        await this._load();
      };
    }

    // =========================================================================
    // TAB 5: SAHNELER (Visual 3-step Snapshot UX)
    // =========================================================================
    _renderScenes(el, cfg) {
      const rooms = cfg.rooms || [];
      const lightItems = this._entities(["light", "select", "switch", "cover"]).map((x) => {
        const rgb = x.attributes.rgb_color;
        const dot =
          x.state === "on"
            ? rgb
              ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
              : "#fbbf24"
            : "#475569";
        return { id: x.entity_id, label: x.attributes.friendly_name || x.entity_id, dot };
      });

      el.innerHTML = `
        <div class="card">
          <div class="card-hd">
            <span class="card-title">${iconSvg("mdi:palette", "mdi:palette")}<span>Tek Tıkla Işık &amp; WLED Sahneleri</span></span>
            <button class="btn" id="add-room">+ Yeni Oda Grubu</button>
          </div>
          <div class="grid3">
            <div style="background:rgba(255,255,255,.03);padding:12px;border-radius:12px">
              <strong>1. Odanın Işıklarını Seç</strong>
              <div class="muted" style="margin-top:4px">Oda grubu aç ve o odadaki lambaları / WLED presetlerini tıklayarak işaretle.</div>
            </div>
            <div style="background:rgba(255,255,255,.03);padding:12px;border-radius:12px">
              <strong>2. Işıkları İstediğin Hale Getir</strong>
              <div class="muted" style="margin-top:4px">Lambalarını şu an istediğin renk, parlaklık ve efekte ayarla (YAML yok!).</div>
            </div>
            <div style="background:rgba(255,255,255,.03);padding:12px;border-radius:12px">
              <strong>3. Fotoğrafla &amp; Kullan</strong>
              <div class="muted" style="margin-top:4px">Sahne adını yazıp <em>Anlık Durumu Kaydet</em>'e bas. HA'da otomatik <code>select.&lt;oda&gt;_sahne</code> oluşur!</div>
            </div>
          </div>
        </div>

        ${rooms
          .map(
            (r, idx) => `
          <div class="card" data-room="${idx}">
            <div class="card-hd">
              <span class="card-title">${esc(r.name || "Oda")} <span class="pill idle">${(r.scenes || []).length} sahne</span></span>
              <button class="btn danger sm" data-del-room="${idx}">Grubu Sil</button>
            </div>
            <div class="grid2" style="margin-bottom:12px">
              <label class="fld">Oda / Grup Adı <input type="text" data-rk="name" value="${esc(r.name)}" /></label>
              <div style="display:flex;align-items:flex-end;gap:8px">
                <input type="text" placeholder="Yeni sahne adı (ör. Sinema, Chinatown...)" data-sc-name="${idx}" />
                <button class="btn ok" style="white-space:nowrap" data-capture="${idx}">📸 Anlık Durumu Kaydet</button>
              </div>
            </div>
            <div class="sub-title">Bu Odaya Dahil Işıklar &amp; WLED Presetleri (sarı/renkli nokta = şu an açık)</div>
            ${this._chipPickerHtml(`room_ent_${idx}`, lightItems, r.entities, "Işık veya WLED ara...")}

            ${
              (r.scenes || []).length
                ? `<div class="scene-grid">
                    ${(r.scenes || [])
                      .map((s, sidx) => {
                        const dots = Object.values(s.states || {})
                          .map((st) => {
                            if (st.state === "off") return "#334155";
                            if (st.rgb_color) return `rgb(${st.rgb_color[0]},${st.rgb_color[1]},${st.rgb_color[2]})`;
                            return "#fbbf24";
                          })
                          .slice(0, 8);
                        return `
                          <div class="sc-card">
                            <div class="row" style="justify-content:space-between">
                              <strong>${esc(s.name)}</strong>
                              <span class="muted">${Object.keys(s.states || {}).length} cihaz</span>
                            </div>
                            <div class="swatches">${dots.map((d) => `<span class="swatch" style="background:${d}"></span>`).join("")}</div>
                            <div class="row">
                              <button class="btn sm" style="flex:1;justify-content:center" data-act-room="${esc(r.id)}" data-act-scene="${esc(s.name)}">▶ Uygula</button>
                              <button class="btn sec sm" data-recap-room="${idx}" data-recap-name="${esc(s.name)}" title="Şu anki durumla güncelle">⟳</button>
                              <button class="btn danger sm" data-del-sc-room="${idx}" data-del-sc-idx="${sidx}" title="Sil">✕</button>
                            </div>
                          </div>
                        `;
                      })
                      .join("")}
                  </div>`
                : `<p class="muted" style="margin-top:12px">Henüz sahne kaydedilmedi. Yukarıdan ışıklarını seçip ilk sahneni fotoğrafla.</p>`
            }
          </div>
        `
          )
          .join("")}
      `;

      el.querySelector("#add-room").onclick = () => {
        cfg.rooms.push({
          id: "cave_" + (Date.now() % 10000),
          name: "Cave",
          entities: [],
          scenes: [],
        });
        this._markDirty();
        this._render();
      };

      el.querySelectorAll("[data-del-room]").forEach((btn) => {
        btn.onclick = () => {
          cfg.rooms.splice(Number(btn.dataset.delRoom), 1);
          this._markDirty();
          this._render();
        };
      });

      el.querySelectorAll("[data-room]").forEach((card) => {
        const idx = Number(card.dataset.room);
        const room = cfg.rooms[idx];
        card.querySelector('[data-rk="name"]').onchange = (e) => {
          room.name = e.target.value;
          this._markDirty();
        };
        this._bindChipPicker(
          card,
          `room_ent_${idx}`,
          () => room.entities,
          (v) => (room.entities = v)
        );
      });

      const doCapture = async (idx, sceneName) => {
        const room = cfg.rooms[idx];
        if (!room.entities?.length) return this._toast("Önce en az bir ışık seçin");
        await this._save();
        await this._hass.callWS({
          type: "faewox_home/capture_scene",
          room_id: room.id,
          scene_name: sceneName,
        });
        this._toast(`"${sceneName}" sahnesi kaydedildi`);
        await this._load();
      };

      el.querySelectorAll("[data-capture]").forEach((btn) => {
        btn.onclick = async () => {
          const idx = Number(btn.dataset.capture);
          const nm = (el.querySelector(`[data-sc-name="${idx}"]`).value || "").trim();
          if (!nm) return this._toast("Önce bir sahne adı yazın");
          await doCapture(idx, nm);
        };
      });

      el.querySelectorAll("[data-recap-room]").forEach((btn) => {
        btn.onclick = () => doCapture(Number(btn.dataset.recapRoom), btn.dataset.recapName);
      });

      el.querySelectorAll("[data-act-scene]").forEach((btn) => {
        btn.onclick = async () => {
          await this._hass.callWS({
            type: "faewox_home/activate_scene",
            room_id: btn.dataset.actRoom,
            scene_name: btn.dataset.actScene,
          });
          this._toast(`"${btn.dataset.actScene}" uygulandı`);
        };
      });

      el.querySelectorAll("[data-del-sc-idx]").forEach((btn) => {
        btn.onclick = () => {
          cfg.rooms[Number(btn.dataset.delScRoom)].scenes.splice(Number(btn.dataset.delScIdx), 1);
          this._markDirty();
          this._render();
        };
      });
    }

    // =========================================================================
    // TAB 6: KARTLAR & İKONLAR (Live Preview + 1,751 Colored Icons)
    // =========================================================================
    _renderCards(el) {
      const weatherEnt =
        this._entities(["weather"]).map((x) => x.entity_id)[0] || "weather.forecast_evim";
      const cardYaml = `type: custom:faewox-clock-weather-card\nentity: ${weatherEnt}\nshow_date: true\nshow_weather: true\ntransparent: false\nalign: center\nclock_size: 48`;

      el.innerHTML = `
        <div class="card">
          <div class="card-hd">
            <span class="card-title">${iconSvg("mdi:weather-partly-cloudy", "mdi:weather-partly-cloudy")}<span>Saat + Tarih + Renkli Hava Durumu Kartı</span></span>
            <button class="btn sec sm" id="copy-yaml">YAML Kopyala</button>
          </div>
          <div class="grid2" style="align-items:center">
            <div id="live-cw-preview"></div>
            <div>
              <div class="muted" style="margin-bottom:8px">
                <code>Evim</code> panonda "+ Kart Ekle" menüsünden <strong>Faewox Saat &amp; Hava Durumu</strong> olarak ekleyebilir veya aşağıdaki YAML'ı kullanabilirsin:
              </div>
              <div class="code">${esc(cardYaml)}</div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd">
            <span class="card-title">${iconSvg("mdi:sparkles", "mdi:star-four-points")}<span>Renkli İkon Tarayıcı (<code>faewox:</code> · 1.751 ikon)</span></span>
          </div>
          <div class="muted" style="margin-bottom:10px">
            Bubble Card dahil tüm Home Assistant kartlarında <code>icon: faewox:...</code> şeklinde çalışır. Kopyalamak için ikona tıkla.
          </div>
          <input type="text" id="ic-search" placeholder="İkon ara (ör. washing, weather, lamp, desk, tv, battery, sofa...)" value="${esc(this._iconQuery)}" />
          <div class="ic-grid" id="ic-grid"><span class="muted">İkonlar yükleniyor...</span></div>
        </div>
      `;

      // Mount live preview of faewox-clock-weather-card
      const previewHost = el.querySelector("#live-cw-preview");
      if (customElements.get("faewox-clock-weather-card")) {
        const cw = document.createElement("faewox-clock-weather-card");
        cw.setConfig({
          entity: weatherEnt,
          show_date: true,
          show_weather: true,
          transparent: false,
          align: "center",
          clock_size: 52,
        });
        cw.hass = this._hass;
        previewHost.appendChild(cw);
      }

      el.querySelector("#copy-yaml").onclick = async () => {
        const ok = await copyText(cardYaml);
        this._toast(ok ? "YAML kopyalandı" : "Kopyalama başarısız");
      };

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

      el.querySelector("#ic-search").oninput = (e) => {
        this._iconQuery = e.target.value;
        renderIcons();
      };

      if (window.__FAEWOX_LOAD_ICONS) {
        window.__FAEWOX_LOAD_ICONS().then(renderIcons);
      }
    }
  }

  if (!customElements.get("faewox-home-panel")) {
    customElements.define("faewox-home-panel", FaewoxHomePanel);
  }
})();
