/* Faewox Home Frontend v0.4.0: Colored Icon Engine (faewox:) + Configurable Clock/Weather Card */
(function () {
  if (window.__FAEWOX_FRONTEND_LOADED) return;
  window.__FAEWOX_FRONTEND_LOADED = true;

  const ICONS_URL = "/faewox_home/mdi-color.json";
  const STORE = (window.__FAEWOX_ICONS = {
    map: null,
    list: null,
    loading: null,
    listeners: new Set(),
  });

  function loadIcons() {
    if (STORE.map) return Promise.resolve(STORE.map);
    if (STORE.loading) return STORE.loading;
    STORE.loading = fetch(ICONS_URL)
      .then((r) => (r.ok ? r.json() : {}))
      .then((data) => {
        STORE.map = data || {};
        const names = new Set();
        for (const key of Object.keys(STORE.map)) {
          const short = key.replace(/^(lhd|mdi):/, "");
          names.add(short);
        }
        STORE.list = Array.from(names)
          .sort()
          .map((name) => ({ name }));
        STORE.listeners.forEach((fn) => {
          try {
            fn();
          } catch (_) {}
        });
        return STORE.map;
      })
      .catch(() => {
        STORE.map = {};
        STORE.list = [];
        return STORE.map;
      });
    return STORE.loading;
  }

  function resolveSvg(iconName) {
    if (!STORE.map || !iconName) return null;
    const raw = String(iconName).trim();
    if (STORE.map[raw]) return STORE.map[raw];
    const clean = raw.replace(/^(faewox|lhd|mdi):/, "");
    return STORE.map["lhd:" + clean] || STORE.map["mdi:" + clean] || null;
  }

  window.__FAEWOX_RESOLVE_SVG = resolveSvg;
  window.__FAEWOX_LOAD_ICONS = loadIcons;

  // Global fuzzy icon autocomplete picker for all Faewox visual editors
  function searchFaewoxIcons(query, limit = 24) {
    const list = STORE.list || [];
    const q = String(query || "")
      .trim()
      .toLowerCase()
      .replace(/^(faewox|lhd|mdi):/, "");
    if (!q) {
      const featured = [
        "lightbulb", "ceiling-light", "ceiling-plafonnier", "desk-backlight", "light-bars-monitor-sides",
        "tv-ambient-sync", "strip-tv", "door", "washing-machine", "dishwasher", "power-strip",
        "battery-charging", "palette", "clock-wall-smart", "gaming-desk-rgb", "speaker",
        "home-automation", "thermometer", "fire", "snowflake", "motion-sensor", "shield-home",
        "lightning-bolt", "router-wireless",
      ];
      const names = new Set(list.map((i) => i.name));
      return featured.filter((n) => names.has(n)).slice(0, limit);
    }
    const tokens = q.split(/[\s\-_]+/).filter(Boolean);
    const starts = [];
    const contains = [];
    for (const item of list) {
      const n = item.name;
      if (n.startsWith(q)) starts.push(n);
      else if (tokens.every((t) => n.includes(t))) contains.push(n);
      if (starts.length + contains.length >= limit * 2) break;
    }
    return starts.concat(contains).slice(0, limit);
  }

  function attachIconPicker(shadowRoot, inputEl, onPick) {
    if (!inputEl || inputEl.__faewoxPickerBound) return;
    inputEl.__faewoxPickerBound = true;
    const hostWrap = document.createElement("div");
    hostWrap.style.cssText = "position:relative;flex:1;min-width:0;";
    inputEl.parentNode.insertBefore(hostWrap, inputEl);
    hostWrap.appendChild(inputEl);

    const drop = document.createElement("div");
    drop.style.cssText =
      "display:none;position:absolute;left:0;right:0;top:calc(100% + 5px);z-index:200;background:#141519;border:1px solid rgba(255,255,255,.16);border-radius:12px;padding:6px;max-height:210px;overflow-y:auto;box-shadow:0 14px 32px rgba(0,0,0,.7);grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:4px;";
    hostWrap.appendChild(drop);

    const renderList = () => {
      const matches = searchFaewoxIcons(inputEl.value, 24);
      if (!matches.length) {
        drop.innerHTML = `<div style="grid-column:1/-1;padding:8px;font-size:11.5px;color:#8B919A;text-align:center">Eşleşen ikon yok (mdi:... yazabilirsiniz)</div>`;
        return;
      }
      drop.innerHTML = matches
        .map((n) => {
          const svg = resolveSvg("faewox:" + n) || "";
          return `<button type="button" data-pick="faewox:${n}" style="display:flex;align-items:center;gap:6px;padding:5px 7px;border-radius:8px;border:1px solid rgba(255,255,255,.07);background:#1B1D22;color:#ECEDEE;font-size:11px;cursor:pointer;text-align:left;min-width:0;overflow:hidden">
            <span style="width:18px;height:18px;flex:none;display:inline-flex;align-items:center;justify-content:center">${svg}</span>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${n}</span>
          </button>`;
        })
        .join("");
      drop.querySelectorAll("[data-pick]").forEach((btn) => {
        btn.onmousedown = (e) => {
          e.preventDefault();
          const val = btn.dataset.pick;
          inputEl.value = val;
          drop.style.display = "none";
          onPick(val);
        };
      });
    };

    const open = () => {
      if (!STORE.map) {
        loadIcons().then(() => {
          renderList();
          drop.style.display = "grid";
        });
      } else {
        renderList();
        drop.style.display = "grid";
      }
    };

    inputEl.addEventListener("focus", open);
    inputEl.addEventListener("input", open);
    inputEl.addEventListener("blur", () => {
      setTimeout(() => {
        drop.style.display = "none";
      }, 150);
    });
  }

  // Register prefix for Home Assistant's icon picker autocomplete
  window.customIcons = window.customIcons || {};
  window.customIcons.faewox = {
    getIcon: async () => ({ path: "M12,2A10,10 0 1,0 22,12A10,10 0 0,0 12,2Z" }),
    getIconList: async () => {
      await loadIcons();
      return STORE.list || [];
    },
  };

  // Patch <ha-icon> so `icon="faewox:..."` renders full multi-color SVG everywhere (Bubble Card, Tile, etc.)
  function patchHaIcon() {
    customElements.whenDefined("ha-icon").then(() => {
      const HaIcon = customElements.get("ha-icon");
      if (!HaIcon || HaIcon.prototype.__faewoxPatched) return;
      HaIcon.prototype.__faewoxPatched = true;

      const origUpdated = HaIcon.prototype.updated;
      HaIcon.prototype.updated = function (changedProps) {
        if (origUpdated) origUpdated.call(this, changedProps);
        this.__faewoxRender();
      };

      HaIcon.prototype.__faewoxRender = function () {
        const icon = this.icon || "";
        const root = this.shadowRoot;
        if (!root) return;

        let wrap = root.querySelector(".faewox-color-svg");
        const nativeSvg = root.querySelector("ha-svg-icon");

        if (typeof icon === "string" && icon.startsWith("faewox:")) {
          if (!STORE.map) {
            loadIcons().then(() => this.__faewoxRender());
            return;
          }
          const svg = resolveSvg(icon);
          if (svg) {
            if (nativeSvg) nativeSvg.style.display = "none";
            if (!wrap) {
              wrap = document.createElement("span");
              wrap.className = "faewox-color-svg";
              wrap.style.cssText =
                "display:inline-flex;align-items:center;justify-content:center;width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px);line-height:0;";
              root.appendChild(wrap);
            }
            if (wrap.dataset.icon !== icon) {
              wrap.dataset.icon = icon;
              wrap.innerHTML = svg;
              const svgEl = wrap.querySelector("svg");
              if (svgEl) {
                svgEl.style.width = "100%";
                svgEl.style.height = "100%";
                svgEl.style.display = "block";
              }
            }
            return;
          }
        }

        if (wrap) wrap.remove();
        if (nativeSvg) nativeSvg.style.display = "";
      };
    });
  }

  patchHaIcon();
  loadIcons();

  // =========================================================================
  // Minimalist Clock + Date + Colored Weather Card (`custom:faewox-clock-weather-card`)
  // =========================================================================
  const WEATHER_ICON_MAP = {
    "clear-night": "mdi:weather-night",
    cloudy: "mdi:weather-cloudy",
    exceptional: "mdi:alert-circle-outline",
    fog: "mdi:weather-fog",
    hail: "mdi:weather-hail",
    lightning: "mdi:weather-lightning",
    "lightning-rainy": "mdi:weather-lightning-rainy",
    partlycloudy: "mdi:weather-partly-cloudy",
    pouring: "mdi:weather-pouring",
    rainy: "mdi:weather-rainy",
    snowy: "mdi:weather-snowy",
    "snowy-rainy": "mdi:weather-snowy-rainy",
    sunny: "mdi:weather-sunny",
    windy: "mdi:weather-windy",
    "windy-variant": "mdi:weather-windy-variant",
  };

  const WEATHER_TR = {
    "clear-night": "Açık gece",
    cloudy: "Bulutlu",
    exceptional: "Olağandışı",
    fog: "Sisli",
    hail: "Dolu",
    lightning: "Şimşekli",
    "lightning-rainy": "Gökgürültülü",
    partlycloudy: "Parçalı bulutlu",
    pouring: "Sağanak",
    rainy: "Yağmurlu",
    snowy: "Karlı",
    "snowy-rainy": "Karla karışık",
    sunny: "Güneşli",
    windy: "Rüzgarlı",
    "windy-variant": "Rüzgarlı",
  };

  const DAYS_TR = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
  const MONTHS_TR = [
    "Oca",
    "Şub",
    "Mar",
    "Nis",
    "May",
    "Haz",
    "Tem",
    "Ağu",
    "Eyl",
    "Eki",
    "Kas",
    "Ara",
  ];

  class FaewoxClockWeatherCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
      this._timer = null;
      this._onIcons = () => this._render();
    }

    static getConfigElement() {
      return document.createElement("faewox-clock-weather-card-editor");
    }

    static getStubConfig(hass) {
      const weather = hass
        ? Object.keys(hass.states).find((e) => e.startsWith("weather.")) || ""
        : "";
      return {
        entity: weather,
        layout: "stacked", // stacked | horizontal | inline
        show_clock: true,
        show_date: true,
        show_weather: true,
        transparent: false,
        align: "center",
        clock_size: 48,
        info_size: 19,
        icon_size: 26,
      };
    }

    setConfig(config) {
      this._config = Object.assign(
        {
          entity: "",
          layout: "stacked",
          show_clock: true,
          show_date: true,
          show_weather: true,
          transparent: false,
          align: "center",
          clock_size: 48,
          info_size: 19,
          icon_size: 26,
        },
        config || {}
      );
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this._render();
    }

    connectedCallback() {
      STORE.listeners.add(this._onIcons);
      loadIcons();
      this._render();
      this._timer = setInterval(() => this._render(), 10000);
    }

    disconnectedCallback() {
      STORE.listeners.delete(this._onIcons);
      if (this._timer) {
        clearInterval(this._timer);
        this._timer = null;
      }
    }

    getCardSize() {
      return this._config.layout === "inline" ? 1 : 2;
    }

    _render() {
      const cfg = this._config || {};
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      const dateStr = `${DAYS_TR[now.getDay()]}, ${now.getDate()} ${MONTHS_TR[now.getMonth()]}`;

      const showClock = cfg.show_clock !== false;
      const showDate = cfg.show_date !== false;
      const showWeather = cfg.show_weather !== false;
      const layout = cfg.layout || "stacked"; // stacked | horizontal | inline

      let weatherHtml = "";
      if (showWeather && this._hass && cfg.entity) {
        const st = this._hass.states[cfg.entity];
        if (st) {
          const state = st.state;
          const tempRaw = st.attributes && st.attributes.temperature;
          const tempStr =
            tempRaw !== undefined && tempRaw !== null && !Number.isNaN(Number(tempRaw))
              ? Number(tempRaw).toFixed(1).replace(".", ",") + "°"
              : "";
          const condStr = WEATHER_TR[state] || state;
          const iconKey = WEATHER_ICON_MAP[state] || "mdi:weather-cloudy";
          const svg = resolveSvg(iconKey);
          const iconMarkup = svg
            ? `<span class="w-ic">${svg}</span>`
            : `<ha-icon class="w-ic" icon="${iconKey}"></ha-icon>`;
          weatherHtml = `
            <div class="weather">
              ${iconMarkup}
              ${tempStr ? `<span class="temp">${tempStr}</span>` : ""}
              <span class="cond">${condStr}</span>
            </div>
          `;
        }
      }

      const clockHtml = showClock ? `<div class="clock">${hh}:${mm}</div>` : "";
      const dateHtml = showDate ? `<div class="date">${dateStr}</div>` : "";
      const hasRight = Boolean(dateHtml || weatherHtml);

      let bodyHtml = "";
      if (layout === "horizontal") {
        bodyHtml = `
          ${clockHtml}
          ${showClock && hasRight ? `<div class="vdiv"></div>` : ""}
          ${hasRight ? `<div class="meta">${dateHtml}${weatherHtml}</div>` : ""}
        `;
      } else if (layout === "inline") {
        const parts = [clockHtml, dateHtml, weatherHtml].filter(Boolean);
        bodyHtml = parts.join(`<span class="sep">·</span>`);
      } else {
        bodyHtml = `${clockHtml}${dateHtml}${weatherHtml}`;
      }

      const align = cfg.align || "center";
      const justify =
        align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center";
      const clockSize = Number(cfg.clock_size) || 48;
      const infoSize = Number(cfg.info_size) || Math.max(13, Math.round(clockSize * 0.4));
      const iconSize = Number(cfg.icon_size) || Math.max(20, Math.round(infoSize * 1.35));
      const bgStyle = cfg.transparent
        ? "background:transparent;box-shadow:none;border:none;"
        : "background:var(--ha-card-background, #131417);border:1px solid rgba(255,255,255,.06);border-radius:var(--ha-card-border-radius, 16px);";

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; height: 100%; }
          .card {
            ${bgStyle}
            height: 100%; box-sizing: border-box;
            padding: 14px 20px;
            display: flex;
            flex-direction: ${layout === "stacked" ? "column" : "row"};
            align-items: ${layout === "stacked" ? justify : "center"};
            justify-content: ${layout === "stacked" ? "center" : justify};
            gap: ${layout === "horizontal" ? "18px" : layout === "inline" ? "14px" : "4px"};
            flex-wrap: ${layout === "inline" ? "wrap" : "nowrap"};
            font-family: var(--paper-font-body1_-_font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: var(--primary-text-color, #ECEDEE);
            cursor: ${cfg.entity ? "pointer" : "default"};
          }
          .clock {
            font-size: ${clockSize}px;
            font-weight: 700;
            line-height: 1.02;
            letter-spacing: 0.4px;
            font-variant-numeric: tabular-nums;
          }
          .vdiv {
            width: 1px;
            align-self: stretch;
            min-height: ${Math.max(32, Math.round(clockSize * 0.85))}px;
            background: rgba(255,255,255,0.12);
          }
          .meta {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            gap: 4px;
          }
          .sep {
            color: rgba(255,255,255,0.28);
            font-size: ${infoSize}px;
          }
          .date {
            font-size: ${infoSize}px;
            font-weight: 400;
            color: var(--secondary-text-color, #B3B7BE);
            line-height: 1.25;
          }
          .weather {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            font-size: ${infoSize}px;
            line-height: 1.25;
            ${layout === "stacked" ? "margin-top:4px;" : ""}
          }
          .w-ic {
            width: ${iconSize}px;
            height: ${iconSize}px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex: none;
          }
          .w-ic svg {
            width: 100%;
            height: 100%;
            display: block;
          }
          .temp {
            font-weight: 700;
            color: var(--primary-text-color, #ECEDEE);
          }
          .cond {
            font-weight: 400;
            color: var(--secondary-text-color, #B3B7BE);
          }
        </style>
        <div class="card">${bodyHtml}</div>
      `;

      const cardEl = this.shadowRoot.querySelector(".card");
      if (cardEl && cfg.entity) {
        cardEl.onclick = () => {
          this.dispatchEvent(
            new CustomEvent("hass-more-info", {
              bubbles: true,
              composed: true,
              detail: { entityId: cfg.entity },
            })
          );
        };
      }
    }
  }

  class FaewoxClockWeatherCardEditor extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
    }

    setConfig(config) {
      this._config = Object.assign({}, config || {});
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      if (!this.shadowRoot.innerHTML) this._render();
    }

    _emit(patch) {
      this._config = Object.assign({}, this._config, patch);
      this.dispatchEvent(
        new CustomEvent("config-changed", {
          bubbles: true,
          composed: true,
          detail: { config: this._config },
        })
      );
      this._render();
    }

    _render() {
      const c = this._config || {};
      const weathers = this._hass
        ? Object.keys(this._hass.states)
            .filter((e) => e.startsWith("weather."))
            .sort()
        : [];
      const layout = c.layout || "stacked";
      const align = c.align || "center";

      this.shadowRoot.innerHTML = `
        <style>
          .wrap { display: grid; gap: 14px; padding: 8px 0; font-family: inherit; color: var(--primary-text-color, #ECEDEE); }
          label.fld { display: grid; gap: 5px; font-size: 12px; font-weight: 600; color: var(--secondary-text-color, #9aa0a6); }
          select, input[type="number"] {
            height: 36px; padding: 0 10px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14);
            background: var(--card-background-color, #18191D); color: var(--primary-text-color, #fff); font-size: 13px;
          }
          .seg { display: inline-flex; padding: 3px; gap: 2px; border-radius: 10px; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.1); }
          .seg button {
            flex: 1; height: 30px; padding: 0 10px; border: none; border-radius: 7px;
            background: none; color: #B3B7BE; font-size: 12.5px; font-weight: 500; cursor: pointer;
          }
          .seg button.on { background: #22E6F5; color: #0B0C0E; font-weight: 700; }
          .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
          .row { display: flex; gap: 14px; flex-wrap: wrap; align-items: center; }
          .chk { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer; }
        </style>
        <div class="wrap">
          <div class="row">
            <label class="chk"><input id="show_clock" type="checkbox" ${c.show_clock !== false ? "checked" : ""} /> Saat</label>
            <label class="chk"><input id="show_date" type="checkbox" ${c.show_date !== false ? "checked" : ""} /> Tarih</label>
            <label class="chk"><input id="show_weather" type="checkbox" ${c.show_weather !== false ? "checked" : ""} /> Hava Durumu</label>
            <label class="chk"><input id="transparent" type="checkbox" ${c.transparent ? "checked" : ""} /> Şeffaf Zemin</label>
          </div>

          <label class="fld">
            Hava Durumu Varlığı
            <select id="entity">
              <option value="">Seçilmedi</option>
              ${weathers.map((w) => `<option value="${w}" ${c.entity === w ? "selected" : ""}>${w}</option>`).join("")}
            </select>
          </label>

          <label class="fld">
            Yerleşim Düzeni
            <div class="seg">
              <button type="button" data-lay="stacked" class="${layout === "stacked" ? "on" : ""}">Alt Alta</button>
              <button type="button" data-lay="horizontal" class="${layout === "horizontal" ? "on" : ""}">Yan Yana</button>
              <button type="button" data-lay="inline" class="${layout === "inline" ? "on" : ""}">Tek Satır</button>
            </div>
          </label>

          <label class="fld">
            Hizalama
            <div class="seg">
              <button type="button" data-al="left" class="${align === "left" ? "on" : ""}">Sol</button>
              <button type="button" data-al="center" class="${align === "center" ? "on" : ""}">Orta</button>
              <button type="button" data-al="right" class="${align === "right" ? "on" : ""}">Sağ</button>
            </div>
          </label>

          <div class="grid3">
            <label class="fld">Saat (px)<input id="clock_size" type="number" min="20" max="96" value="${c.clock_size || 48}" /></label>
            <label class="fld">Yazı (px)<input id="info_size" type="number" min="11" max="36" value="${c.info_size || 19}" /></label>
            <label class="fld">İkon (px)<input id="icon_size" type="number" min="16" max="56" value="${c.icon_size || 26}" /></label>
          </div>
        </div>
      `;

      this.shadowRoot.getElementById("entity").onchange = (e) => this._emit({ entity: e.target.value });
      this.shadowRoot.getElementById("show_clock").onchange = (e) => this._emit({ show_clock: e.target.checked });
      this.shadowRoot.getElementById("show_date").onchange = (e) => this._emit({ show_date: e.target.checked });
      this.shadowRoot.getElementById("show_weather").onchange = (e) => this._emit({ show_weather: e.target.checked });
      this.shadowRoot.getElementById("transparent").onchange = (e) => this._emit({ transparent: e.target.checked });
      this.shadowRoot.getElementById("clock_size").onchange = (e) => this._emit({ clock_size: Number(e.target.value) || 48 });
      this.shadowRoot.getElementById("info_size").onchange = (e) => this._emit({ info_size: Number(e.target.value) || 19 });
      this.shadowRoot.getElementById("icon_size").onchange = (e) => this._emit({ icon_size: Number(e.target.value) || 26 });
      this.shadowRoot.querySelectorAll("[data-lay]").forEach((b) => {
        b.onclick = () => this._emit({ layout: b.dataset.lay });
      });
      this.shadowRoot.querySelectorAll("[data-al]").forEach((b) => {
        b.onclick = () => this._emit({ align: b.dataset.al });
      });
    }
  }

  if (!customElements.get("faewox-clock-weather-card")) {
    customElements.define("faewox-clock-weather-card", FaewoxClockWeatherCard);
  }
  if (!customElements.get("faewox-clock-weather-card-editor")) {
    customElements.define("faewox-clock-weather-card-editor", FaewoxClockWeatherCardEditor);
  }

  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === "faewox-clock-weather-card")) {
    window.customCards.push({
      type: "faewox-clock-weather-card",
      name: "Faewox Saat & Hava Durumu",
      description: "Alt alta, yan yana veya tek satır; boyut ve bileşen ayarlı saat + Türkçe tarih + renkli hava durumu kartı",
      preview: true,
    });
  }

  // =========================================================================
  // Lemur-Style Light Popup Modal (`window.__FAEWOX_OPEN_LIGHT_POPUP`)
  // =========================================================================
  const KELVIN_PRESETS = [
    { k: 2200, label: "2200K", bg: "#FF9E44" },
    { k: 2700, label: "2700K", bg: "#FFB86C" },
    { k: 3500, label: "3500K", bg: "#FFD6A5" },
    { k: 4500, label: "4500K", bg: "#FFF1E0" },
    { k: 6000, label: "6000K", bg: "#E6F2FF" },
  ];

  const COLOR_PRESETS = [
    [255, 72, 72],
    [255, 138, 43],
    [255, 208, 48],
    [74, 222, 128],
    [34, 230, 245],
    [59, 130, 246],
    [139, 92, 246],
    [217, 70, 239],
    [255, 92, 168],
    [255, 255, 255],
  ];

  function rgbToHex(rgb) {
    if (!Array.isArray(rgb) || rgb.length < 3) return "#22e6f5";
    return (
      "#" +
      rgb
        .slice(0, 3)
        .map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0"))
        .join("")
    );
  }

  function hexToRgb(hex) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || "");
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255];
  }

  function openLightPopup(hass, cfg) {
    if (!hass || !cfg || !cfg.entity) return;
    const old = document.getElementById("faewox-light-modal-host");
    if (old) old.remove();

    const host = document.createElement("div");
    host.id = "faewox-light-modal-host";
    const shadow = host.attachShadow({ mode: "open" });
    document.body.appendChild(host);

    let activeTab = "color";
    let targetId = cfg.entity;
    const segments = Array.isArray(cfg.segments) ? cfg.segments.filter(Boolean) : [];
    const presetEntity = cfg.preset_entity || "";

    const close = () => {
      window.removeEventListener("keydown", onKey);
      host.remove();
    };
    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);

    const callLight = (svc, data) => {
      hass.callService("light", svc, Object.assign({ entity_id: targetId }, data || {}));
      setTimeout(render, 220);
    };

    const render = () => {
      const st = hass.states[targetId] || hass.states[cfg.entity];
      if (!st) return close();
      const on = st.state === "on";
      const attrs = st.attributes || {};
      const briPct = on && attrs.brightness != null ? Math.round((attrs.brightness / 255) * 100) : 0;
      const rgb = Array.isArray(attrs.rgb_color) ? attrs.rgb_color : [34, 230, 245];
      const hex = rgbToHex(rgb);
      const effects = Array.isArray(attrs.effect_list) ? attrs.effect_list : [];
      const presetSt = presetEntity ? hass.states[presetEntity] : null;
      const presets = presetSt && Array.isArray(presetSt.attributes?.options) ? presetSt.attributes.options : [];
      const hasEffects = effects.length > 0 || presets.length > 0;
      const hasSegments = segments.length > 0;
      const title = cfg.name || attrs.friendly_name || cfg.entity;

      shadow.innerHTML = `
        <style>
          .ov {
            position: fixed; inset: 0; background: rgba(0,0,0,.68); backdrop-filter: blur(8px);
            display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 9999;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE;
          }
          .box {
            width: min(440px, 100%); background: #131417; border: 1px solid rgba(255,255,255,.12);
            border-radius: 22px; padding: 20px; box-shadow: 0 24px 64px rgba(0,0,0,.7);
          }
          .hd { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 16px; }
          .hd h2 { margin: 0; font-size: 17px; font-weight: 700; }
          .sub { font-size: 12px; color: #8B919A; }
          .xbtn {
            width: 34px; height: 34px; border-radius: 10px; border: 1px solid rgba(255,255,255,.1);
            background: #1F2125; color: #ECEDEE; cursor: pointer; font-size: 15px;
          }
          .bar-row { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; }
          .pwr {
            width: 48px; height: 48px; border-radius: 14px; border: 1px solid rgba(255,255,255,.12);
            background: ${on ? "rgba(34,230,245,.18)" : "#1F2125"}; color: ${on ? "#22E6F5" : "#8B919A"};
            cursor: pointer; font-size: 20px; flex: none; display: grid; place-items: center;
          }
          .slider-wrap { flex: 1; display: grid; gap: 6px; }
          .slider-lbl { display: flex; justify-content: space-between; font-size: 12px; color: #B3B7BE; }
          input[type="range"] { width: 100%; height: 10px; accent-color: ${hex}; cursor: pointer; }
          .tabs { display: flex; gap: 4px; background: #18191D; padding: 4px; border-radius: 12px; margin-bottom: 14px; border: 1px solid rgba(255,255,255,.07); }
          .tabs button {
            flex: 1; height: 32px; border: none; border-radius: 8px; background: none;
            color: #9AA0A6; font-size: 13px; font-weight: 600; cursor: pointer;
          }
          .tabs button.on { background: #272A2F; color: #22E6F5; }
          .lbl { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #7C818A; font-weight: 700; margin: 10px 0 8px; }
          .krow { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
          .kbtn {
            height: 36px; border-radius: 10px; border: 1px solid rgba(255,255,255,.1); cursor: pointer;
            font-size: 11px; font-weight: 700; color: #161616;
          }
          .crow { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 10px; }
          .cbtn { height: 36px; border-radius: 10px; border: 2px solid rgba(255,255,255,.15); cursor: pointer; }
          .cpick { width: 100%; height: 40px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: #18191D; cursor: pointer; padding: 3px; }
          .list { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; max-height: 220px; overflow-y: auto; }
          .lbtn {
            padding: 9px 10px; border-radius: 10px; border: 1px solid rgba(255,255,255,.08);
            background: #18191D; color: #D8DCE2; font-size: 12.5px; cursor: pointer; text-align: left;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
          }
          .lbtn.on { background: rgba(34,230,245,.15); border-color: rgba(34,230,245,.55); color: #22E6F5; font-weight: 700; }
        </style>
        <div class="ov" id="ov">
          <div class="box">
            <div class="hd">
              <div>
                <h2>${title}</h2>
                <div class="sub">${on ? `Açık · %${briPct}` : "Kapalı"}${targetId !== cfg.entity ? ` · ${hass.states[targetId]?.attributes?.friendly_name || targetId}` : ""}</div>
              </div>
              <button class="xbtn" id="xbtn">✕</button>
            </div>

            <div class="bar-row">
              <button class="pwr" id="pwr" title="Aç / Kapat">⏻</button>
              <div class="slider-wrap">
                <div class="slider-lbl"><span>Parlaklık</span><strong>%${briPct}</strong></div>
                <input id="bri" type="range" min="1" max="100" value="${Math.max(1, briPct)}" />
              </div>
            </div>

            ${
              hasEffects || hasSegments
                ? `<div class="tabs">
                    <button data-t="color" class="${activeTab === "color" ? "on" : ""}">Renk &amp; Beyaz</button>
                    ${hasEffects ? `<button data-t="effect" class="${activeTab === "effect" ? "on" : ""}">Efektler</button>` : ""}
                    ${hasSegments ? `<button data-t="segment" class="${activeTab === "segment" ? "on" : ""}">Segmentler</button>` : ""}
                  </div>`
                : ""
            }

            ${
              activeTab === "color"
                ? `
                  <div class="lbl">Beyaz Tonlar</div>
                  <div class="krow">
                    ${KELVIN_PRESETS.map((k) => `<button class="kbtn" data-k="${k.k}" style="background:${k.bg}">${k.label}</button>`).join("")}
                  </div>
                  <div class="lbl">Hazır Renkler</div>
                  <div class="crow">
                    ${COLOR_PRESETS.map((c) => `<button class="cbtn" data-rgb="${c.join(",")}" style="background:rgb(${c.join(",")})"></button>`).join("")}
                  </div>
                  <div class="lbl">Özel Renk Seç</div>
                  <input class="cpick" id="cpick" type="color" value="${hex}" />
                `
                : activeTab === "effect"
                ? `
                  ${
                    presets.length
                      ? `<div class="lbl">Presetler</div>
                         <div class="list" style="margin-bottom:10px">
                           ${presets.map((p) => `<button class="lbtn ${presetSt.state === p ? "on" : ""}" data-pre="${p}">${p}</button>`).join("")}
                         </div>`
                      : ""
                  }
                  ${
                    effects.length
                      ? `<div class="lbl">Işık Efektleri</div>
                         <div class="list">
                           ${effects.map((fx) => `<button class="lbtn ${attrs.effect === fx ? "on" : ""}" data-fx="${fx}">${fx}</button>`).join("")}
                         </div>`
                      : ""
                  }
                `
                : `
                  <div class="lbl">Segment Seç (Renk/Parlaklık Seçili Segmente Uygulanır)</div>
                  <div class="list">
                    <button class="lbtn ${targetId === cfg.entity ? "on" : ""}" data-seg="${cfg.entity}">Tümü (Ana Işık)</button>
                    ${segments
                      .map((sid) => {
                        const s = hass.states[sid];
                        const nm = s?.attributes?.friendly_name || sid;
                        return `<button class="lbtn ${targetId === sid ? "on" : ""}" data-seg="${sid}">${nm}</button>`;
                      })
                      .join("")}
                  </div>
                `
            }
          </div>
        </div>
      `;

      shadow.getElementById("ov").onclick = (e) => { if (e.target.id === "ov") close(); };
      shadow.getElementById("xbtn").onclick = close;
      shadow.getElementById("pwr").onclick = () => callLight("toggle");
      shadow.getElementById("bri").onchange = (e) => callLight("turn_on", { brightness_pct: Number(e.target.value) });
      shadow.querySelectorAll("[data-t]").forEach((b) => { b.onclick = () => { activeTab = b.dataset.t; render(); }; });
      shadow.querySelectorAll("[data-k]").forEach((b) => { b.onclick = () => callLight("turn_on", { color_temp_kelvin: Number(b.dataset.k) }); });
      shadow.querySelectorAll("[data-rgb]").forEach((b) => { b.onclick = () => callLight("turn_on", { rgb_color: b.dataset.rgb.split(",").map(Number) }); });
      const cpick = shadow.getElementById("cpick");
      if (cpick) cpick.onchange = (e) => callLight("turn_on", { rgb_color: hexToRgb(e.target.value) });
      shadow.querySelectorAll("[data-fx]").forEach((b) => { b.onclick = () => callLight("turn_on", { effect: b.dataset.fx }); });
      shadow.querySelectorAll("[data-pre]").forEach((b) => {
        b.onclick = () => {
          hass.callService("select", "select_option", { entity_id: presetEntity, option: b.dataset.pre });
          setTimeout(render, 220);
        };
      });
      shadow.querySelectorAll("[data-seg]").forEach((b) => { b.onclick = () => { targetId = b.dataset.seg; activeTab = "color"; render(); }; });
    };

    render();
  }

  window.__FAEWOX_OPEN_LIGHT_POPUP = openLightPopup;

  // =========================================================================
  // Universal Smart Tile Card (`custom:faewox-light-tile-card`) + Visual Editor
  // Supports: light, washer (spinning drum + W), climate (°C + mode), energy (W + ₺), navigate (#popup)
  // =========================================================================
  function relTimeTr(iso) {
    if (!iso) return "";
    const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diff < 60) return "az önce";
    const m = Math.floor(diff / 60);
    if (m < 60) return `${m} dk önce`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} sa önce`;
    return `${Math.floor(h / 24)} gün önce`;
  }

  class FaewoxLightTileCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
      this._holdT = null;
      this._held = false;
      this._onIcons = () => this._render();
    }

    static getConfigElement() {
      return document.createElement("faewox-light-tile-card-editor");
    }

    static getStubConfig(hass) {
      const light = hass ? Object.keys(hass.states).find((e) => e.startsWith("light.")) || "" : "";
      return {
        entity: light,
        name: "",
        icon: "faewox:ceiling-light",
        mode: "auto", // auto | light | washer | climate | energy | navigate
        tap_action: "toggle", // toggle | popup | more-info | navigate
        hold_action: "popup", // popup | toggle | more-info | navigate | none
        navigation_path: "",
        power_entity: "",
        cost_entity: "",
        preset_entity: "",
        segments: [],
      };
    }

    setConfig(config) {
      this._config = Object.assign(
        {
          entity: "",
          name: "",
          icon: "faewox:lightbulb",
          mode: "auto",
          tap_action: "toggle",
          hold_action: "popup",
          navigation_path: "",
          power_entity: "",
          cost_entity: "",
          preset_entity: "",
          segments: [],
        },
        config || {}
      );
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this._render();
    }

    connectedCallback() {
      STORE.listeners.add(this._onIcons);
      loadIcons();
      this._render();
    }

    disconnectedCallback() {
      STORE.listeners.delete(this._onIcons);
    }

    getCardSize() {
      return 2;
    }

    getGridOptions() {
      return {
        columns: 3,
        min_columns: 2,
        rows: 2,
        min_rows: 2,
      };
    }

    _detectMode() {
      const cfg = this._config;
      if (cfg.mode && cfg.mode !== "auto") return cfg.mode;
      const eid = cfg.entity || "";
      if (cfg.tap_action === "navigate" && !eid) return "navigate";
      if (eid.startsWith("climate.")) return "climate";
      if (eid.includes("camasir") || eid.includes("bulasik") || eid.includes("washer") || eid.includes("_durumu")) return "washer";
      if (cfg.cost_entity || eid.includes("ev_gucu") || eid.includes("_power")) return "energy";
      return "light";
    }

    _navigate(path) {
      if (!path) return;
      if (path.startsWith("#")) {
        window.history.pushState(null, "", window.location.pathname + path);
        window.dispatchEvent(new Event("hashchange"));
        window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
      } else {
        window.history.pushState(null, "", path);
        window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
      }
    }

    _runAction(act) {
      const cfg = this._config;
      if (!act || act === "none") return;
      if (act === "navigate" && cfg.navigation_path) {
        this._navigate(cfg.navigation_path);
        return;
      }
      if (!this._hass || !cfg.entity) return;
      if (act === "popup") {
        if (cfg.entity.startsWith("light.")) {
          openLightPopup(this._hass, cfg);
        } else {
          this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: cfg.entity } }));
        }
      } else if (act === "more-info") {
        this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: cfg.entity } }));
      } else {
        const domain = cfg.entity.split(".")[0];
        if (domain === "light" || domain === "switch" || domain === "fan" || domain === "cover") {
          this._hass.callService(domain === "light" ? "light" : "homeassistant", "toggle", { entity_id: cfg.entity });
        } else {
          this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: cfg.entity } }));
        }
      }
    }

    _render() {
      const cfg = this._config || {};
      const mode = this._detectMode();
      const st = this._hass && cfg.entity ? this._hass.states[cfg.entity] : null;
      const attrs = (st && st.attributes) || {};
      const name = cfg.name || attrs.friendly_name || cfg.entity || "Karo";

      let active = false;
      let statusText = "";
      let borderCol = "rgba(255,255,255,0.08)";
      let bgCol = "#18191D";
      let spin = false;
      let badgeHtml = "";

      if (mode === "washer") {
        const state = st ? st.state : "idle";
        const pSt = cfg.power_entity && this._hass ? this._hass.states[cfg.power_entity] : null;
        const watts = pSt && !Number.isNaN(Number(pSt.state)) ? Math.round(Number(pSt.state)) : Math.round(Number(attrs.power_w || 0));
        if (state === "running") {
          active = true;
          spin = true;
          borderCol = "rgba(34,230,245,0.65)";
          bgCol = "rgba(34,230,245,0.10)";
          statusText = `${watts} W${attrs.duration_min ? ` · ${attrs.duration_min} dk` : ""}`;
          badgeHtml = `<span class="bdg run">Çalışıyor</span>`;
        } else if (state === "done") {
          active = true;
          borderCol = "rgba(45,212,167,0.65)";
          bgCol = "rgba(45,212,167,0.11)";
          statusText = "Bitti · Boşalt";
          badgeHtml = `<span class="bdg done">Bitti</span>`;
        } else {
          active = false;
          statusText = `Boş · ${watts} W`;
        }
      } else if (mode === "climate") {
        const hvac = st ? st.state : "off";
        const heating = hvac === "heat" || attrs.hvac_action === "heating";
        const curT = attrs.current_temperature;
        const tgtT = attrs.temperature;
        active = hvac !== "off" && hvac !== "unavailable";
        if (heating) {
          borderCol = "rgba(251,146,60,0.65)";
          bgCol = "rgba(251,146,60,0.11)";
        } else if (active) {
          borderCol = "rgba(34,230,245,0.45)";
          bgCol = "rgba(34,230,245,0.08)";
        }
        const curStr = curT != null ? `${Number(curT).toFixed(1).replace(".", ",")}°` : "—";
        const tgtStr = tgtT != null ? `${Number(tgtT).toFixed(0)}°` : "";
        statusText = `${curStr}${tgtStr ? ` → ${tgtStr}` : ""}`;
        badgeHtml = `<span class="bdg ${heating ? "heat" : ""}">${hvac === "heat" ? "Isıtıyor" : hvac === "off" ? "Kapalı" : hvac}</span>`;
      } else if (mode === "energy") {
        const w = st && !Number.isNaN(Number(st.state)) ? Math.round(Number(st.state)) : 0;
        const cSt = cfg.cost_entity && this._hass ? this._hass.states[cfg.cost_entity] : null;
        const cost = cSt && !Number.isNaN(Number(cSt.state)) ? Number(cSt.state).toFixed(2).replace(".", ",") : null;
        const unit = cSt?.attributes?.unit_of_measurement || "₺";
        active = w > 0;
        borderCol = "rgba(34,230,245,0.45)";
        bgCol = "linear-gradient(145deg, rgba(34,230,245,0.10), rgba(217,70,239,0.08))";
        statusText = `${w} W${cost != null ? ` · ${cost} ${unit}` : ""}`;
      } else if (mode === "navigate") {
        active = true;
        borderCol = "rgba(255,255,255,0.10)";
        bgCol = "#18191D";
        if (Array.isArray(cfg.count_entities) && cfg.count_entities.length && this._hass) {
          const total = cfg.count_entities.length;
          const onCount = cfg.count_entities.filter((eid) => this._hass.states[eid]?.state === "on").length;
          const offCount = total - onCount;
          active = onCount > 0;
          borderCol = onCount > 0 ? "rgba(16,185,129,0.52)" : "rgba(255,255,255,0.10)";
          bgCol = onCount > 0 ? "rgba(16,185,129,0.09)" : "#18191D";
          statusText = `${onCount} Açık · ${offCount} Kapalı`;
          badgeHtml = `<span class="bdg ${onCount > 0 ? "done" : ""}">${onCount}/${total}</span>`;
        } else if (st && st.state !== "unknown" && st.state !== "unavailable") {
          const lowNum = Number(st.state);
          if (!Number.isNaN(lowNum) && cfg.entity.includes("pil")) {
            borderCol = "rgba(45,212,167,0.48)";
            bgCol = "rgba(45,212,167,0.08)";
            statusText = lowNum > 0 ? `${lowNum} Düşük` : "Tümü İyi";
            if (lowNum > 0) {
              badgeHtml = `<span class="bdg warn">⚠ ${lowNum}</span>`;
            }
          } else if (cfg.entity.startsWith("binary_sensor.")) {
            const isOpen = st.state === "on";
            active = isOpen;
            borderCol = isOpen ? "rgba(249,115,22,0.65)" : "rgba(45,212,167,0.32)";
            bgCol = isOpen ? "rgba(249,115,22,0.11)" : "#18191D";
            const rt = relTimeTr(st.last_changed);
            statusText = `${isOpen ? "Açık" : "Kapalı"}${rt ? ` · ${rt}` : ""}`;
            if (cfg.secondary_entity && this._hass?.states[cfg.secondary_entity]) {
              const secOn = this._hass.states[cfg.secondary_entity].state === "on";
              const secIc = cfg.secondary_icon || "mdi:motion-sensor";
              const secOffIc = secIc.endsWith("-off") ? secIc : secIc + "-off";
              badgeHtml = `<span class="bdg-ic ${secOn ? "motion-on" : ""}" title="${secOn ? "Aktif" : "Pasif"}"><ha-icon icon="${secOn ? secIc : secOffIc}" style="--mdc-icon-size:15px"></ha-icon></span>`;
            }
          } else {
            statusText = st.state === "on" ? "Açık" : st.state === "off" ? "Kapalı" : st.state;
          }
        } else {
          statusText = "Aç";
        }
      } else {
        // light / switch / cover
        active = Boolean(st && (st.state === "on" || st.state === "open"));
        const briPct = active && attrs.brightness != null ? Math.round((attrs.brightness / 255) * 100) : null;
        const rgb = active && Array.isArray(attrs.rgb_color) ? attrs.rgb_color : [34, 230, 245];
        borderCol = active ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.52)` : "rgba(255,255,255,0.07)";
        bgCol = active ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.11)` : "#18191D";
        statusText = active ? (briPct != null ? `%${briPct}` : "Açık") : "Kapalı";
      }

      const bMode = cfg.badge_mode || "auto";
      const bCol = cfg.badge_color || "";
      if (bMode === "none") {
        badgeHtml = "";
      } else if (bMode === "presence" || (bMode === "auto" && cfg.secondary_entity && !badgeHtml)) {
        const secSt = cfg.secondary_entity && this._hass ? this._hass.states[cfg.secondary_entity] : null;
        const secOn = secSt ? secSt.state === "on" || secSt.state === "home" || secSt.state === "open" : false;
        const secIc = cfg.secondary_icon || "mdi:motion-sensor";
        const secOffIc = secIc.startsWith("mdi:") && !secIc.endsWith("-off") ? secIc + "-off" : secIc;
        const sty = secOn && bCol ? `style="background:${bCol}33;color:${bCol}"` : "";
        badgeHtml = `<span class="bdg-ic ${secOn ? "motion-on" : ""}" ${sty} title="${secOn ? "Aktif" : "Pasif"}"><ha-icon icon="${secOn ? secIc : secOffIc}" style="--mdc-icon-size:15px"></ha-icon></span>`;
      } else if (bMode === "count" && Array.isArray(cfg.count_entities) && cfg.count_entities.length && this._hass) {
        const total = cfg.count_entities.length;
        const onCount = cfg.count_entities.filter((eid) => {
          const s = this._hass.states[eid]?.state;
          return s === "on" || s === "open" || s === "home";
        }).length;
        const sty = bCol ? `style="background:${bCol}33;color:${bCol}"` : "";
        badgeHtml = `<span class="bdg ${onCount > 0 ? "done" : ""}" ${sty}>${onCount}/${total}</span>`;
      } else if (bMode === "value") {
        const vEid = cfg.badge_entity || cfg.entity;
        const vSt = vEid && this._hass ? this._hass.states[vEid] : null;
        if (vSt && vSt.state !== "unknown" && vSt.state !== "unavailable") {
          const u = vSt.attributes?.unit_of_measurement ? ` ${vSt.attributes.unit_of_measurement}` : "";
          const icHtml = cfg.badge_icon ? `<ha-icon icon="${cfg.badge_icon}" style="--mdc-icon-size:12px;margin-right:2px"></ha-icon>` : "";
          const num = Number(vSt.state);
          const isWarn = !Number.isNaN(num) && num > 0 && String(vEid).includes("pil");
          const sty = bCol ? `style="background:${bCol}33;color:${bCol}"` : "";
          badgeHtml = `<span class="bdg ${isWarn ? "warn" : ""}" ${sty}>${icHtml}${vSt.state}${u}</span>`;
        }
      }

      if (cfg.accent_color && active) {
        borderCol = cfg.accent_color + "99";
        bgCol = cfg.accent_color + "1c";
      }

      const svg = resolveSvg(cfg.icon || "faewox:lightbulb");

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; height: 100%; }
          @keyframes faewox-drum-spin {
            0% { transform: rotate(0deg) scale(1); }
            25% { transform: rotate(90deg) scale(1.04); }
            50% { transform: rotate(180deg) scale(1); }
            75% { transform: rotate(270deg) scale(1.04); }
            100% { transform: rotate(360deg) scale(1); }
          }
          @keyframes faewox-pulse {
            0%, 100% { transform: scale(1); opacity: 1; }
            50% { transform: scale(1.12); opacity: 0.78; }
          }
          @keyframes faewox-glow-breathe {
            0%, 100% { filter: drop-shadow(0 0 4px rgba(255,255,255,0.18)); }
            50% { filter: drop-shadow(0 0 11px rgba(255,255,255,0.45)); }
          }
          .tile {
            position: relative; height: 100%; box-sizing: border-box;
            user-select: none; -webkit-user-select: none; cursor: pointer;
            background: ${bgCol}; border: 1.5px solid ${borderCol}; border-radius: 17px;
            padding: 10px 6px; display: flex; flex-direction: column; align-items: center; justify-content: center;
            gap: 4px; text-align: center; min-height: 82px; transition: transform .12s, border-color .2s, background .2s;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
          }
          .tile:hover { border-color: rgba(255,255,255,0.22); }
          .tile:active { transform: scale(.96); }
          .bdg {
            position: absolute; top: 7px; right: 7px; font-size: 10px; font-weight: 700;
            padding: 2px 6px; border-radius: 99px; background: rgba(255,255,255,.08); color: #B3B7BE;
          }
          .bdg-ic {
            position: absolute; top: 7px; right: 7px; width: 22px; height: 22px; border-radius: 50%;
            display: grid; place-items: center; background: rgba(255,255,255,.06); color: #64748B;
          }
          .bdg-ic.motion-on {
            background: rgba(222,84,30,.22); color: #DE541E; animation: faewox-pulse 1.3s ease-in-out infinite;
          }
          .bdg.run { background: rgba(245,158,11,.22); color: #FBBF24; }
          .bdg.done { background: rgba(45,212,167,.22); color: #2DD4A7; }
          .bdg.heat { background: rgba(222,84,30,.22); color: #DE541E; }
          .bdg.warn { background: rgba(245,158,11,.22); color: #FBBF24; animation: faewox-pulse 1.8s ease-in-out infinite; }
          .ic {
            width: 34px; height: 34px; display: flex; align-items: center; justify-content: center;
            filter: ${active ? "none" : "grayscale(1) opacity(0.55)"}; transition: filter .2s;
            ${spin ? "animation: faewox-drum-spin 1.8s linear infinite;" : active && mode === "light" ? "animation: faewox-glow-breathe 3.2s ease-in-out infinite;" : ""}
          }
          .ic svg { width: 100%; height: 100%; display: block; }
          .nm { font-size: 13px; font-weight: 600; color: ${active ? "#ECEDEE" : "#9AA0A6"}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
          .st { font-size: 11.5px; font-weight: 500; color: ${active ? "rgba(255,255,255,.82)" : "#686E78"}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
        </style>
        <div class="tile" id="tile">
          ${badgeHtml}
          <div class="ic">${svg || `<ha-icon icon="${cfg.icon || "mdi:lightbulb"}" style="--mdc-icon-size:32px"></ha-icon>`}</div>
          <div class="nm">${name}</div>
          <div class="st">${statusText}</div>
        </div>
      `;

      const tile = this.shadowRoot.getElementById("tile");
      tile.onpointerdown = () => {
        this._held = false;
        clearTimeout(this._holdT);
        this._holdT = setTimeout(() => {
          this._held = true;
          this._runAction(cfg.hold_action || "popup");
        }, 420);
      };
      tile.onpointerup = () => {
        clearTimeout(this._holdT);
        if (!this._held) this._runAction(cfg.tap_action || "toggle");
      };
      tile.onpointercancel = tile.onpointerleave = () => clearTimeout(this._holdT);
    }
  }

  class FaewoxLightTileCardEditor extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
    }

    setConfig(config) {
      this._config = Object.assign({}, config || {});
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      if (!this.shadowRoot.innerHTML) this._render();
    }

    _emit(patch) {
      this._config = Object.assign({}, this._config, patch);
      this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: this._config } }));
      this._render();
    }

    _render() {
      const c = this._config || {};
      const allEnts = this._hass ? Object.keys(this._hass.states).sort() : [];
      const mode = c.mode || "auto";
      const tap = c.tap_action || "toggle";
      const hold = c.hold_action || "popup";
      const icPrev = resolveSvg(c.icon || "faewox:lightbulb");

      this.shadowRoot.innerHTML = `
        <style>
          .wrap { display: grid; gap: 14px; padding: 8px 0; font-family: inherit; color: var(--primary-text-color, #ECEDEE); }
          .sec { background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.08); border-radius: 14px; padding: 12px; display: grid; gap: 10px; }
          .sttl { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .07em; color: #DE541E; }
          .g2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
          label.fld { display: grid; gap: 5px; font-size: 12px; font-weight: 600; color: var(--secondary-text-color, #9aa0a6); }
          select, input[type="text"] {
            height: 36px; padding: 0 10px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14);
            background: var(--card-background-color, #18191D); color: var(--primary-text-color, #fff); font-size: 13px; width: 100%; box-sizing: border-box;
          }
          .ic-row { display: flex; align-items: center; gap: 8px; }
          .ic-pv { width: 36px; height: 36px; border-radius: 10px; background: #18191D; border: 1px solid rgba(255,255,255,.12); display: grid; place-items: center; flex: none; }
          .ic-pv svg { width: 22px; height: 22px; display: block; }
          .col-row { display: flex; align-items: center; gap: 8px; }
          input[type="color"] { width: 42px; height: 36px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: #18191D; padding: 3px; cursor: pointer; }
        </style>
        <div class="wrap">
          <div class="sec">
            <div class="sttl">1. Temel Görünüm</div>
            <div class="g2">
              <label class="fld">Varlık (Entity)
                <select id="entity">
                  <option value="">Yok (Sadece Pop-up)</option>
                  ${allEnts.map((e) => `<option value="${e}" ${c.entity === e ? "selected" : ""}>${e}</option>`).join("")}
                </select>
              </label>
              <label class="fld">Kart Modu
                <select id="mode">
                  <option value="auto" ${mode === "auto" ? "selected" : ""}>Otomatik</option>
                  <option value="light" ${mode === "light" ? "selected" : ""}>Işık / Anahtar</option>
                  <option value="washer" ${mode === "washer" ? "selected" : ""}>Çamaşır / Bulaşık (Dönen Tambur)</option>
                  <option value="climate" ${mode === "climate" ? "selected" : ""}>Kombi / Termostat</option>
                  <option value="energy" ${mode === "energy" ? "selected" : ""}>Enerji (W + ₺)</option>
                  <option value="navigate" ${mode === "navigate" ? "selected" : ""}>Pop-up / Kapı / Pil / Priz</option>
                </select>
              </label>
            </div>
            <div class="g2">
              <label class="fld">Başlık Adı<input id="name" type="text" value="${c.name || ""}" placeholder="Otomatik" /></label>
              <label class="fld">Özel Vurgu Rengi (boş = otomatik)
                <div class="col-row">
                  <input id="accent_color_pick" type="color" value="${c.accent_color || "#DE541E"}" />
                  <input id="accent_color" type="text" value="${c.accent_color || ""}" placeholder="Otomatik" />
                </div>
              </label>
            </div>
            <label class="fld">İkon (faewox:... veya mdi:...)
              <div class="ic-row">
                <div class="ic-pv">${icPrev || `<ha-icon icon="${c.icon || "mdi:lightbulb"}" style="--mdc-icon-size:20px"></ha-icon>`}</div>
                <input id="icon" type="text" value="${c.icon || "faewox:lightbulb"}" placeholder="faewox:ceiling-light" />
              </div>
            </label>
          </div>

          <div class="sec">
            <div class="sttl">2. Tıklama &amp; Pop-up Eylemleri</div>
            <div class="g2">
              <label class="fld">Tek Tıklama
                <select id="tap_action">
                  <option value="toggle" ${tap === "toggle" ? "selected" : ""}>Aç / Kapat</option>
                  <option value="popup" ${tap === "popup" ? "selected" : ""}>Işık Penceresi</option>
                  <option value="navigate" ${tap === "navigate" ? "selected" : ""}>Pop-up / Adrese Git (#hash)</option>
                  <option value="more-info" ${tap === "more-info" ? "selected" : ""}>HA Cihaz Penceresi</option>
                </select>
              </label>
              <label class="fld">Basılı Tutma
                <select id="hold_action">
                  <option value="popup" ${hold === "popup" ? "selected" : ""}>Işık Penceresi</option>
                  <option value="more-info" ${hold === "more-info" ? "selected" : ""}>HA Cihaz Penceresi</option>
                  <option value="toggle" ${hold === "toggle" ? "selected" : ""}>Aç / Kapat</option>
                  <option value="navigate" ${hold === "navigate" ? "selected" : ""}>Pop-up / Adrese Git</option>
                  <option value="none" ${hold === "none" ? "selected" : ""}>Yok</option>
                </select>
              </label>
            </div>
            <label class="fld">Pop-up Yolu (#tv-unitesi, #idotmatrix, #prizler, #pilli-cihazlar)
              <input id="navigation_path" type="text" value="${c.navigation_path || ""}" placeholder="#tv-unitesi" />
            </label>
          </div>

          <div class="sec">
            <div class="sttl">3. Sağ Üst Rozet &amp; Ek Sensörler (Global)</div>
            <div class="g2">
              <label class="fld">Sağ Üst Rozet Tipi
                <select id="badge_mode">
                  <option value="auto" ${(c.badge_mode || "auto") === "auto" ? "selected" : ""}>Otomatik (Kart tipine göre)</option>
                  <option value="presence" ${c.badge_mode === "presence" ? "selected" : ""}>Hareket / Presence İkonu</option>
                  <option value="count" ${c.badge_mode === "count" ? "selected" : ""}>Açık / Toplam Sayacı (Priz/Işık)</option>
                  <option value="value" ${c.badge_mode === "value" ? "selected" : ""}>Özel Sensör Değeri / Pil Uyarısı</option>
                  <option value="none" ${c.badge_mode === "none" ? "selected" : ""}>Gizle</option>
                </select>
              </label>
              <label class="fld">Rozet Rengi (boş = otomatik)
                <div class="col-row">
                  <input id="badge_color_pick" type="color" value="${/^#[0-9a-fA-F]{6}$/.test(c.badge_color || "") ? c.badge_color : "#DE541E"}" />
                  <input id="badge_color" type="text" value="${c.badge_color || ""}" placeholder="Otomatik" />
                </div>
              </label>
            </div>
            <div class="g2">
              <label class="fld">Hareket / Presence Sensörü
                <select id="secondary_entity">
                  <option value="">Yok</option>
                  ${allEnts.filter((e) => e.startsWith("binary_sensor.")).map((e) => `<option value="${e}" ${c.secondary_entity === e ? "selected" : ""}>${e}</option>`).join("")}
                </select>
              </label>
              <label class="fld">Presence İkonu
                <input id="secondary_icon" type="text" value="${c.secondary_icon || "mdi:motion-sensor"}" placeholder="mdi:motion-sensor" />
              </label>
            </div>
            <div class="g2">
              <label class="fld">Rozet Değer Sensörü (Değer Modu)
                <select id="badge_entity">
                  <option value="">Ana Varlığı Kullan</option>
                  ${allEnts.map((e) => `<option value="${e}" ${c.badge_entity === e ? "selected" : ""}>${e}</option>`).join("")}
                </select>
              </label>
              <label class="fld">Rozet İkonu (Ör: mdi:alert)
                <input id="badge_icon" type="text" value="${c.badge_icon || ""}" placeholder="Opsiyonel" />
              </label>
            </div>
            <label class="fld">Sayaç Varlıkları (Prizler / Grup — ${Array.isArray(c.count_entities) ? c.count_entities.length : 0} seçili)
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px">
                ${(Array.isArray(c.count_entities) ? c.count_entities : [])
                  .map(
                    (eid) =>
                      `<span style="display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:8px;background:rgba(255,255,255,.07);font-size:11.5px;color:#ECEDEE">${eid}<button type="button" data-rm-cnt="${eid}" style="background:none;border:none;color:#F87171;cursor:pointer;font-weight:700;padding:0">×</button></span>`
                  )
                  .join("")}
              </div>
              <select id="add_count_entity">
                <option value="">+ Sayaç Varlığı Ekle...</option>
                ${allEnts
                  .filter((e) => e.startsWith("switch.") || e.startsWith("light.") || e.startsWith("binary_sensor.") || e.startsWith("cover."))
                  .map((e) => `<option value="${e}">${e}</option>`)
                  .join("")}
              </select>
            </label>
            <div class="g2">
              <label class="fld">Güç Sensörü (Çamaşır / Bulaşık W)
                <input id="power_entity" type="text" value="${c.power_entity || ""}" placeholder="sensor.sonoff_priz_camasir_makinesi_power" />
              </label>
              <label class="fld">Maliyet Sensörü (Enerji ₺)
                <input id="cost_entity" type="text" value="${c.cost_entity || ""}" placeholder="sensor.faewox_gunluk_maliyet" />
              </label>
            </div>
          </div>
        </div>
      `;
      ["entity", "mode", "tap_action", "hold_action", "badge_mode", "secondary_entity", "badge_entity"].forEach((k) => {
        this.shadowRoot.getElementById(k).onchange = (e) => this._emit({ [k]: e.target.value });
      });
      ["name", "icon", "accent_color", "badge_color", "navigation_path", "secondary_icon", "badge_icon", "power_entity", "cost_entity"].forEach((k) => {
        this.shadowRoot.getElementById(k).onchange = (e) => this._emit({ [k]: e.target.value });
      });
      this.shadowRoot.getElementById("accent_color_pick").onchange = (e) => this._emit({ accent_color: e.target.value });
      this.shadowRoot.getElementById("badge_color_pick").onchange = (e) => this._emit({ badge_color: e.target.value });
      ["icon", "secondary_icon", "badge_icon"].forEach((k) => {
        attachIconPicker(this.shadowRoot, this.shadowRoot.getElementById(k), (val) => this._emit({ [k]: val }));
      });
      this.shadowRoot.getElementById("add_count_entity").onchange = (e) => {
        const val = e.target.value;
        if (!val) return;
        const cur = Array.isArray(this._config.count_entities) ? [...this._config.count_entities] : [];
        if (!cur.includes(val)) cur.push(val);
        this._emit({ count_entities: cur });
      };
      this.shadowRoot.querySelectorAll("[data-rm-cnt]").forEach((btn) => {
        btn.onclick = () => {
          const cur = Array.isArray(this._config.count_entities) ? this._config.count_entities.filter((x) => x !== btn.dataset.rmCnt) : [];
          this._emit({ count_entities: cur });
        };
      });
    }
  }

  if (!customElements.get("faewox-light-tile-card")) {
    customElements.define("faewox-light-tile-card", FaewoxLightTileCard);
  }
  if (!customElements.get("faewox-light-tile-card-editor")) {
    customElements.define("faewox-light-tile-card-editor", FaewoxLightTileCardEditor);
  }
  if (!window.customCards.some((c) => c.type === "faewox-light-tile-card")) {
    window.customCards.push({
      type: "faewox-light-tile-card",
      name: "Faewox Akıllı Karo",
      description: "Renkli karo kartı: Işık (Renk/Efekt/Segment penceresi), Çamaşır Makinesi (dönen tambur), Kombi, Enerji ve Pop-up kısayolu",
      preview: true,
    });
  }

  // =========================================================================
  // 1. Nest-Style 270° Circular Thermostat Card (`custom:faewox-thermostat-card`)
  // =========================================================================
  class FaewoxThermostatCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
    }

    static getConfigElement() {
      return document.createElement("faewox-thermostat-card-editor");
    }

    static getStubConfig(hass) {
      const c = hass ? Object.keys(hass.states).find((e) => e.startsWith("climate.")) || "" : "";
      return { entity: c, name: "Kombi", eco_temp: 18, comfort_temp: 22 };
    }

    setConfig(config) {
      this._config = Object.assign({ entity: "", name: "", eco_temp: 18, comfort_temp: 22 }, config || {});
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this._render();
    }

    getCardSize() {
      return 4;
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6 };
    }

    _tempColor(t, on) {
      if (!on) return "#7DD3FC"; // Cool ice-blue when OFF
      if (t < 19) return "#38BDF8";
      if (t < 21.5) return "#F59E0B";
      if (t < 23.5) return "#F97316";
      return "#EF4444";
    }

    _render() {
      const cfg = this._config || {};
      const st = this._hass && cfg.entity ? this._hass.states[cfg.entity] : null;
      const a = (st && st.attributes) || {};
      const name = cfg.name || a.friendly_name || "Kombi";
      const hvac = st ? st.state : "off";
      const on = hvac !== "off" && hvac !== "unavailable";
      const heating = a.hvac_action === "heating" || hvac === "heat";
      const curT = a.current_temperature != null ? Number(a.current_temperature) : null;
      const tgtT = a.temperature != null ? Number(a.temperature) : 22;
      const minT = Number(a.min_temp ?? 15);
      const maxT = Number(a.max_temp ?? 28);
      const step = Number(a.target_temp_step ?? 0.5);
      const pct = Math.max(0, Math.min(1, (tgtT - minT) / Math.max(1, maxT - minT)));
      const col = cfg.accent_color || this._tempColor(tgtT, on);
      const customIc = cfg.icon ? resolveSvg(cfg.icon) : "";

      // 270° circular arc (r=74, circumference=464.96, 270° = 348.72)
      const arcLen = 348.72;
      const dashOff = arcLen * (1 - pct);

      // Generate subtle tick marks around 270° (-225° to +45°)
      let ticks = "";
      for (let i = 0; i <= 24; i++) {
        const deg = -225 + (i / 24) * 270;
        const activeTick = i / 24 <= pct && on;
        ticks += `<line x1="100" y1="14" x2="100" y2="${i % 6 === 0 ? 22 : 19}" stroke="${activeTick ? col : "rgba(255,255,255,0.14)"}" stroke-width="${i % 6 === 0 ? 2 : 1.2}" stroke-linecap="round" transform="rotate(${deg + 90} 100 100)"/>`;
      }

      const ecoT = Number(cfg.eco_temp ?? 18);
      const comfT = Number(cfg.comfort_temp ?? 22);
      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          @keyframes kombi-ice-breathe {
            0%, 100% { border-color: rgba(125,211,252,0.16); box-shadow: inset 0 0 24px rgba(56,189,248,0.04); }
            50% { border-color: rgba(125,211,252,0.34); box-shadow: inset 0 0 36px rgba(56,189,248,0.10); }
          }
          .card {
            background: linear-gradient(155deg, ${on ? col + "22" : "rgba(56,189,248,0.10)"} 0%, #131417 55%);
            border: 1px solid ${on ? col + "66" : "rgba(125,211,252,0.22)"};
            border-radius: 22px; padding: 16px 18px;
            ${!on ? "animation: kombi-ice-breathe 4.5s ease-in-out infinite;" : ""}
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE;
          }
          .hd { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
          .lhd { display: flex; align-items: center; gap: 12px; }
          .icb {
            width: 44px; height: 44px; border-radius: 14px;
            background: ${on ? col + "24" : "rgba(56,189,248,0.14)"};
            border: 1px solid ${on ? col + "55" : "rgba(125,211,252,0.35)"};
            display: grid; place-items: center; color: ${col}; flex: none;
          }
          .lbl { font-size: 11px; text-transform: uppercase; letter-spacing: .07em; color: ${col}; font-weight: 700; }
          .nm { font-size: 15px; font-weight: 800; line-height: 1.15; margin-top: 1px; }
          .pwr {
            height: 30px; padding: 0 13px; border-radius: 99px; border: 1px solid ${col}66;
            background: ${col}20; color: ${col}; font-size: 12px; font-weight: 700; cursor: pointer;
          }
          .dial { position: relative; width: 170px; height: 150px; margin: 2px auto 6px; cursor: pointer; }
          .dial svg { width: 100%; height: 100%; display: block; }
          .center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; padding-top: 8px; }
          .mode-txt { font-size: 10.5px; text-transform: uppercase; letter-spacing: .08em; color: ${col}; font-weight: 700; }
          .tgt { font-size: 35px; font-weight: 800; line-height: 1.05; letter-spacing: -1px; font-variant-numeric: tabular-nums; margin-top: 2px; }
          .cur { font-size: 12px; color: #9AA0A6; margin-top: 2px; }
          .ctrl { display: grid; grid-template-columns: 44px 1fr 1fr 44px; gap: 7px; margin-top: 4px; }
          .btn {
            height: 36px; border-radius: 11px; border: 1px solid rgba(255,255,255,.09);
            background: #1B1D22; color: #ECEDEE; font-size: 17px; font-weight: 600; cursor: pointer;
            display: flex; align-items: center; justify-content: center;
          }
          .btn:hover { background: #262930; }
          .preset { font-size: 12px; font-weight: 600; color: #B3B7BE; }
          .preset.on { border-color: ${col}77; color: ${col}; background: ${col}18; }
        </style>
        <div class="card">
          <div class="hd">
            <div class="lhd">
              <div class="icb">${customIc ? `<span style="width:22px;height:22px;display:block">${customIc}</span>` : `<ha-icon icon="${cfg.icon || (on ? "mdi:fire" : "mdi:snowflake")}" style="--mdc-icon-size:22px"></ha-icon>`}</div>
              <div>
                <div class="lbl">${name}</div>
                <div class="nm">${on ? (heating ? "Isıtıyor" : "Beklemede") : "Kapalı"}</div>
              </div>
            </div>
            <button class="pwr" id="pwr">${on ? "Açık" : "Kapalı"}</button>
          </div>
          <div class="dial" id="dial" title="Termostat detaylarını aç">
            <svg viewBox="0 0 200 185">
              ${ticks}
              <circle cx="100" cy="100" r="74" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="8" stroke-linecap="round"
                stroke-dasharray="${arcLen} 500" transform="rotate(135 100 100)"/>
              <circle cx="100" cy="100" r="74" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round"
                stroke-dasharray="${arcLen} 500" stroke-dashoffset="${dashOff.toFixed(1)}" transform="rotate(135 100 100)" style="transition:stroke-dashoffset .3s ease, stroke .2s"/>
            </svg>
            <div class="center">
              <div class="mode-txt">${!on ? "Kapalı" : heating ? "Isıtıyor" : "Hazır"}</div>
              <div class="tgt">${tgtT.toFixed(1).replace(".", ",")}°</div>
              <div class="cur">Oda ${curT != null ? curT.toFixed(1).replace(".", ",") + "°C" : "—"}</div>
            </div>
          </div>
          <div class="ctrl">
            <button class="btn" id="dec">−</button>
            <button class="btn preset ${on && Math.abs(tgtT - ecoT) < 0.6 ? "on" : ""}" id="eco">Eko ${ecoT}°</button>
            <button class="btn preset ${on && Math.abs(tgtT - comfT) < 0.6 ? "on" : ""}" id="comf">Konfor ${comfT}°</button>
            <button class="btn" id="inc">+</button>
          </div>
        </div>
      `;

      this.shadowRoot.getElementById("dial").onclick = () => {
        if (cfg.entity) this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: cfg.entity } }));
      };
      const setT = (val) => {
        if (!this._hass || !cfg.entity) return;
        this._hass.callService("climate", "set_temperature", { entity_id: cfg.entity, temperature: Math.max(minT, Math.min(maxT, +val.toFixed(1))) });
      };
      this.shadowRoot.getElementById("dec").onclick = () => setT(tgtT - step);
      this.shadowRoot.getElementById("inc").onclick = () => setT(tgtT + step);
      this.shadowRoot.getElementById("eco").onclick = () => {
        if (!this._hass || !cfg.entity) return;
        this._hass.callService("climate", "set_hvac_mode", { entity_id: cfg.entity, hvac_mode: "heat" });
        setT(ecoT);
      };
      this.shadowRoot.getElementById("comf").onclick = () => {
        if (!this._hass || !cfg.entity) return;
        this._hass.callService("climate", "set_hvac_mode", { entity_id: cfg.entity, hvac_mode: "heat" });
        setT(comfT);
      };
      this.shadowRoot.getElementById("pwr").onclick = () => {
        if (!this._hass || !cfg.entity) return;
        this._hass.callService("climate", "set_hvac_mode", { entity_id: cfg.entity, hvac_mode: on ? "off" : "heat" });
      };
    }
  }

  // =========================================================================
  // 2. Golden Amber Energy Telemetry Card (`custom:faewox-energy-gauge-card`)
  //    Distinct horizontal layout (NOT a duplicate of Kombi!)
  // =========================================================================
  class FaewoxEnergyGaugeCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
    }

    static getConfigElement() {
      return document.createElement("faewox-energy-gauge-card-editor");
    }

    static getStubConfig() {
      return {
        power_entity: "sensor.faewox_ev_gucu",
        energy_entity: "sensor.faewox_gunluk_enerji",
        cost_entity: "sensor.faewox_gunluk_maliyet",
        name: "Ev Enerjisi",
        max_w: 2500,
      };
    }

    setConfig(config) {
      this._config = Object.assign(
        { power_entity: "sensor.faewox_ev_gucu", energy_entity: "sensor.faewox_gunluk_enerji", cost_entity: "sensor.faewox_gunluk_maliyet", name: "Ev Enerjisi", max_w: 2500 },
        config || {}
      );
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this._render();
    }

    getCardSize() {
      return 3;
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6 };
    }

    _render() {
      const cfg = this._config || {};
      const col = cfg.accent_color || "#F59E0B";
      const customIc = cfg.icon ? resolveSvg(cfg.icon) : "";
      const pSt = this._hass && cfg.power_entity ? this._hass.states[cfg.power_entity] : null;
      const eSt = this._hass && cfg.energy_entity ? this._hass.states[cfg.energy_entity] : null;
      const cSt = this._hass && cfg.cost_entity ? this._hass.states[cfg.cost_entity] : null;

      const watts = pSt && !Number.isNaN(Number(pSt.state)) ? Math.round(Number(pSt.state)) : 0;
      const kwh = eSt && !Number.isNaN(Number(eSt.state)) ? Number(eSt.state).toFixed(2).replace(".", ",") : "0,00";
      const cost = cSt && !Number.isNaN(Number(cSt.state)) ? Number(cSt.state).toFixed(2).replace(".", ",") : "0,00";
      const cur = cSt?.attributes?.unit_of_measurement || "₺";
      const epdkPct = Number(eSt?.attributes?.annual_pct ?? 0);
      const ytdKwh = Number(eSt?.attributes?.ytd_kwh ?? 0);
      const cats = (pSt && pSt.attributes && pSt.attributes.categories) || {};
      const catEntries = Object.entries(cats).filter(([, v]) => Number(v) >= 0);
      const maxW = Math.max(100, Number(cfg.max_w || 2500));
      const loadPct = Math.max(4, Math.min(100, Math.round((watts / maxW) * 100)));

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          .card {
            background: linear-gradient(155deg, ${col}20 0%, #131417 55%);
            border: 1px solid ${col}55;
            border-radius: 22px; padding: 16px 18px; cursor: pointer;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE;
          }
          .top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
          .l { display: flex; align-items: center; gap: 12px; }
          .bolt {
            width: 44px; height: 44px; border-radius: 14px; background: ${col}2e;
            border: 1px solid ${col}66; display: grid; place-items: center;
            color: ${col}; font-size: 22px; flex: none;
          }
          .bolt svg { width: 22px; height: 22px; display: block; }
          .lbl { font-size: 11px; text-transform: uppercase; letter-spacing: .07em; color: ${col}; font-weight: 700; }
          .w { font-size: 30px; font-weight: 800; line-height: 1.05; font-variant-numeric: tabular-nums; margin-top: 2px; }
          .r { text-align: right; }
          .cost { font-size: 20px; font-weight: 800; color: ${col}; line-height: 1.1; }
          .kwh { font-size: 12px; color: #9AA0A6; margin-top: 3px; }
          .load-bar { height: 8px; border-radius: 99px; background: rgba(255,255,255,.07); overflow: hidden; margin: 14px 0 10px; }
          .load-fill { height: 100%; border-radius: 99px; background: linear-gradient(90deg, ${col}, #FDE047); width: ${loadPct}%; transition: width .35s ease; }
          .cats { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
          .cat { font-size: 11.5px; padding: 3px 9px; border-radius: 8px; background: rgba(255,255,255,.05); color: #D8DCE2; }
          .cat b { color: ${col}; }
          .epdk { display: flex; justify-content: space-between; font-size: 11px; color: #8B919A; border-top: 1px solid rgba(255,255,255,.06); padding-top: 8px; }
        </style>
        <div class="card" id="card">
          <div class="top">
            <div class="l">
              <div class="bolt">${customIc || (cfg.icon ? `<ha-icon icon="${cfg.icon}" style="--mdc-icon-size:22px"></ha-icon>` : "⚡")}</div>
              <div>
                <div class="lbl">${cfg.name || "Ev Enerjisi"}</div>
                <div class="w">${watts} W</div>
              </div>
            </div>
            <div class="r">
              <div class="cost">${cost} ${cur}</div>
              <div class="kwh">${kwh} kWh bugün</div>
            </div>
          </div>
          <div class="load-bar"><div class="load-fill"></div></div>
          ${
            catEntries.length
              ? `<div class="cats">${catEntries.map(([k, v]) => `<span class="cat">${k}: <b>${Math.round(Number(v))} W</b></span>`).join("")}</div>`
              : ""
          }
          <div class="epdk"><span>EPDK Yıllık Sınır</span><span>${ytdKwh} / 3000 kWh (%${epdkPct})</span></div>
        </div>
      `;

      this.shadowRoot.getElementById("card").onclick = () => {
        if (cfg.power_entity) this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: cfg.power_entity } }));
      };
    }
  }

  // =========================================================================
  // 3. Visual Window / Roller Blind Cover Card (`custom:faewox-cover-card`)
  //    Supports invert_position (Reverse) + visual editor!
  // =========================================================================
  class FaewoxCoverCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
    }

    static getConfigElement() {
      return document.createElement("faewox-cover-card-editor");
    }

    static getStubConfig(hass) {
      const c = hass ? Object.keys(hass.states).find((e) => e.startsWith("cover.")) || "" : "";
      return { entity: c, name: "Stor Perde", invert_position: false };
    }

    setConfig(config) {
      this._config = Object.assign(
        { entity: "", name: "", invert_position: false, show_open_pct: true, show_closed_pct: true, show_last_changed: true, accent_color: "#E2E8F0" },
        config || {}
      );
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this._render();
    }

    getCardSize() {
      return 2;
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6 };
    }

    _render() {
      const cfg = this._config || {};
      const st = this._hass && cfg.entity ? this._hass.states[cfg.entity] : null;
      const a = (st && st.attributes) || {};
      const name = cfg.name || a.friendly_name || "Stor Perde";
      const inv = Boolean(cfg.invert_position);
      const rawState = st ? st.state : "closed";
      const rawPos = a.current_position != null ? Number(a.current_position) : rawState === "open" ? 100 : 0;
      const openPct = inv ? Math.max(0, Math.min(100, 100 - rawPos)) : Math.max(0, Math.min(100, rawPos));
      const closedPct = 100 - openPct;
      const shadePct = Math.max(10, Math.min(100, closedPct));
      const parts = [];
      if (rawState === "opening") parts.push(inv ? "Kapanıyor..." : "Açılıyor...");
      else if (rawState === "closing") parts.push(inv ? "Açılıyor..." : "Kapanıyor...");
      else if (openPct <= 2) parts.push("Kapalı");
      else if (openPct >= 98) parts.push("Tam Açık");
      else {
        if (cfg.show_open_pct !== false) parts.push(`%${openPct} Açık`);
        if (cfg.show_closed_pct !== false) parts.push(`%${closedPct} Kapalı`);
      }
      if (cfg.show_last_changed !== false && st?.last_changed) {
        parts.push(relTimeTr(st.last_changed));
      }
      const stateTr = parts.join(" · ") || "—";
      const col = cfg.accent_color || "#E2E8F0";

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          .card {
            background: linear-gradient(155deg, ${col}16 0%, #131417 55%);
            border: 1px solid ${col}44;
            border-radius: 22px; padding: 15px 17px;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE; display: flex; align-items: center; gap: 15px;
          }
          .win {
            width: 62px; height: 74px; border-radius: 12px; border: 2px solid ${col}55;
            background: linear-gradient(180deg, #1b365d 0%, #3d72a4 58%, #e2a76f 100%);
            position: relative; overflow: hidden; flex: none; cursor: pointer;
            box-shadow: inset 0 0 12px rgba(0,0,0,.35);
          }
          .win::after {
            content: ""; position: absolute; inset: 0; pointer-events: none;
            background: linear-gradient(135deg, rgba(255,255,255,.14) 0%, transparent 45%);
          }
          .shade {
            position: absolute; top: 0; left: 0; right: 0; height: ${shadePct}%;
            background: repeating-linear-gradient(180deg, #27292f 0px, #27292f 6px, #1e2026 6px, #1e2026 8px);
            border-bottom: 3px solid ${col}; transition: height .35s ease;
            box-shadow: 0 3px 10px rgba(0,0,0,.45);
          }
          .info { flex: 1; min-width: 0; }
          .hd { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
          .nm { font-size: 14px; font-weight: 700; }
          .rev { font-size: 10px; padding: 2px 7px; border-radius: 99px; background: ${col}1f; color: ${col}; font-weight: 600; }
          .st { font-size: 12px; color: #9AA0A6; margin: 3px 0 11px; }
          .btns { display: grid; grid-template-columns: 1fr 42px 1fr; gap: 7px; }
          .btn {
            height: 34px; border-radius: 10px; border: 1px solid rgba(255,255,255,.1);
            background: #1B1D22; color: #ECEDEE; font-size: 12.5px; font-weight: 600; cursor: pointer;
            display: inline-flex; align-items: center; justify-content: center; gap: 4px;
          }
          .btn:hover { background: #272A2F; border-color: ${col}66; }
        </style>
        <div class="card">
          <div class="win" id="win" title="Perde detayları"><div class="shade"></div></div>
          <div class="info">
            <div class="hd">
              <div class="nm">${name}</div>
              ${inv ? `<span class="rev">Ters</span>` : ""}
            </div>
            <div class="st">${stateTr}</div>
            <div class="btns">
              <button class="btn" id="open">▲ Aç</button>
              <button class="btn" id="stop" title="Durdur">■</button>
              <button class="btn" id="close">▼ Kapat</button>
            </div>
          </div>
        </div>
      `;

      const call = (svc) => {
        if (this._hass && cfg.entity) this._hass.callService("cover", svc, { entity_id: cfg.entity });
      };
      this.shadowRoot.getElementById("win").onclick = () => {
        if (cfg.entity) this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: cfg.entity } }));
      };
      this.shadowRoot.getElementById("open").onclick = () => call(inv ? "close_cover" : "open_cover");
      this.shadowRoot.getElementById("stop").onclick = () => call("stop_cover");
      this.shadowRoot.getElementById("close").onclick = () => call(inv ? "open_cover" : "close_cover");
    }
  }

  class FaewoxCoverCardEditor extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); this._config = {}; this._hass = null; }
    setConfig(c) { this._config = Object.assign({}, c || {}); this._render(); }
    set hass(h) { this._hass = h; if (!this.shadowRoot.innerHTML) this._render(); }
    _emit(p) {
      this._config = Object.assign({}, this._config, p);
      this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: this._config } }));
      this._render();
    }
    _render() {
      const c = this._config || {};
      const covers = this._hass ? Object.keys(this._hass.states).filter((e) => e.startsWith("cover.")).sort() : [];
      this.shadowRoot.innerHTML = `
        <style>
          .w { display: grid; gap: 12px; padding: 12px; border-radius: 14px; background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.08); color: var(--primary-text-color, #fff); font-family: inherit; }
          label.f { display: grid; gap: 5px; font-size: 12px; font-weight: 600; color: var(--secondary-text-color, #9aa0a6); }
          select, input[type="text"] { height: 36px; padding: 0 10px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: #18191D; color: #fff; font-size: 13px; width: 100%; box-sizing: border-box; }
          .row { display: flex; align-items: center; gap: 8px; }
          input[type="color"] { width: 42px; height: 36px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: #18191D; padding: 3px; cursor: pointer; }
          .chk { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; }
        </style>
        <div class="w">
          <label class="f">Perde Varlığı
            <select id="entity">
              <option value="">Seçin</option>
              ${covers.map((e) => `<option value="${e}" ${c.entity === e ? "selected" : ""}>${e}</option>`).join("")}
            </select>
          </label>
          <label class="f">Ad<input id="name" type="text" value="${c.name || ""}" placeholder="Stor Perde" /></label>
          <label class="f">Çerçeve &amp; Vurgu Rengi
            <div class="row">
              <input id="accent_color_pick" type="color" value="${/^#[0-9a-fA-F]{6}$/.test(c.accent_color || "") ? c.accent_color : "#E2E8F0"}" />
              <input id="accent_color" type="text" value="${c.accent_color || "#E2E8F0"}" placeholder="#E2E8F0" />
            </div>
          </label>
          <label class="chk"><input id="invert_position" type="checkbox" ${c.invert_position ? "checked" : ""} /> Yönü Ters Çevir (Reverse)</label>
          <label class="chk"><input id="show_open_pct" type="checkbox" ${c.show_open_pct !== false ? "checked" : ""} /> Açık yüzdesini göster (%20 Açık)</label>
          <label class="chk"><input id="show_closed_pct" type="checkbox" ${c.show_closed_pct !== false ? "checked" : ""} /> Kapalı yüzdesini göster (%80 Kapalı)</label>
          <label class="chk"><input id="show_last_changed" type="checkbox" ${c.show_last_changed !== false ? "checked" : ""} /> Son kullanım zamanını göster</label>
        </div>
      `;
      this.shadowRoot.getElementById("entity").onchange = (e) => this._emit({ entity: e.target.value });
      this.shadowRoot.getElementById("name").onchange = (e) => this._emit({ name: e.target.value });
      this.shadowRoot.getElementById("accent_color").onchange = (e) => this._emit({ accent_color: e.target.value });
      this.shadowRoot.getElementById("accent_color_pick").onchange = (e) => this._emit({ accent_color: e.target.value });
      ["invert_position", "show_open_pct", "show_closed_pct", "show_last_changed"].forEach((k) => {
        this.shadowRoot.getElementById(k).onchange = (e) => this._emit({ [k]: e.target.checked });
      });
    }
  }

  // =========================================================================
  // 4. Unified System Rings + Dynamic Keenetic Router Hub (`custom:faewox-system-hub-card`)
  //    Each ring has its own distinct color (CPU Violet, Temp Orange, RAM Green, SD Blue)
  // =========================================================================
  class FaewoxSystemHubCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
    }

    static getConfigElement() {
      return document.createElement("faewox-system-hub-card-editor");
    }

    static getStubConfig() {
      return {
        title: "Sistem & Ağ",
        router_ip: "sensor.keenetic_gateway_external_ip_2",
        router_online: "binary_sensor.keenetic_hopper_kn_3810_baglanti",
        download_entity: "sensor.keenetic_gateway_download_speed",
        upload_entity: "sensor.keenetic_gateway_upload_speed",
        entities: [
          { entity: "sensor.system_monitor_processor_use", name: "CPU", max: 100, unit: "%", color: "#A855F7" },
          { entity: "sensor.system_monitor_processor_temperature", name: "Isı", max: 85, unit: "°C", color: "#F97316" },
          { entity: "sensor.system_monitor_memory_usage", name: "RAM", max: 100, unit: "%", color: "#10B981" },
          { entity: "sensor.system_monitor_disk_usage", name: "SD", max: 100, unit: "%", color: "#38BDF8" },
        ],
      };
    }

    setConfig(config) {
      this._config = Object.assign(FaewoxSystemHubCard.getStubConfig(), config || {});
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this._render();
    }

    getCardSize() {
      return 3;
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6 };
    }

    _dlColor(v) {
      if (v < 50) return "#38BDF8";
      if (v < 150) return "#A855F7";
      if (v < 350) return "#22E6F5";
      return "#10B981";
    }

    _ulColor(v) {
      if (v < 10) return "#F97316";
      if (v < 30) return "#F59E0B";
      if (v < 60) return "#FACC15";
      return "#EC4899";
    }

    _render() {
      const cfg = this._config || {};
      const list = Array.isArray(cfg.entities) ? cfg.entities : [];
      const circ = 2 * Math.PI * 22;
      const ipSt = this._hass && cfg.router_ip ? this._hass.states[cfg.router_ip] : null;
      const onSt = this._hass && cfg.router_online ? this._hass.states[cfg.router_online] : null;
      const dlSt = this._hass && cfg.download_entity ? this._hass.states[cfg.download_entity] : null;
      const ulSt = this._hass && cfg.upload_entity ? this._hass.states[cfg.upload_entity] : null;

      const online = !onSt || onSt.state === "on";
      const ip = ipSt ? ipSt.state : "—";
      const dlVal = dlSt && !Number.isNaN(Number(dlSt.state)) ? Number(dlSt.state) : 0;
      const ulVal = ulSt && !Number.isNaN(Number(ulSt.state)) ? Number(ulSt.state) : 0;
      const dlUnit = dlSt?.attributes?.unit_of_measurement || "KiB/s";
      const ulUnit = ulSt?.attributes?.unit_of_measurement || "KiB/s";
      const dlCol = this._dlColor(dlVal);
      const ulCol = this._ulColor(ulVal);
      const col = cfg.accent_color || "#A855F7";
      const customIc = cfg.icon ? resolveSvg(cfg.icon) : "";

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          .card {
            background: linear-gradient(155deg, ${col}1e 0%, #131417 55%);
            border: 1px solid ${col}48;
            border-radius: 22px; padding: 16px 18px;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE;
          }
          .hd { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 14px; }
          .lhd { display: flex; align-items: center; gap: 12px; }
          .icb {
            width: 44px; height: 44px; border-radius: 14px; background: ${col}2e;
            border: 1px solid ${col}66; display: grid; place-items: center; color: ${col}; flex: none;
          }
          .icb svg { width: 22px; height: 22px; display: block; }
          .lbl { font-size: 11px; text-transform: uppercase; letter-spacing: .07em; color: ${col}; font-weight: 700; }
          .nm { font-size: 15px; font-weight: 800; line-height: 1.15; margin-top: 1px; }
          .net-pill {
            display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: #D8DCE2; font-weight: 600;
            background: #18191D; border: 1px solid rgba(255,255,255,.08); padding: 5px 10px; border-radius: 99px; cursor: pointer;
          }
          .dot { width: 7px; height: 7px; border-radius: 50%; background: ${online ? "#10B981" : "#EF4444"}; box-shadow: 0 0 8px ${online ? "#10B981" : "#EF4444"}; }
          .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
          .item { display: flex; flex-direction: column; align-items: center; gap: 5px; cursor: pointer; }
          .ring { position: relative; width: 58px; height: 58px; }
          .ring svg { width: 100%; height: 100%; transform: rotate(-90deg); }
          .val { position: absolute; inset: 0; display: grid; place-items: center; font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }
          .nm { font-size: 11px; color: #9AA0A6; font-weight: 600; }
          .router {
            margin-top: 14px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,.07);
            display: grid; grid-template-columns: 1fr 1fr; gap: 8px;
          }
          .spd {
            background: #18191D; border: 1px solid rgba(255,255,255,.08); border-radius: 12px;
            padding: 9px 12px; display: flex; align-items: center; justify-content: space-between; cursor: pointer; gap: 6px;
          }
          .spd .k { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: #B3B7BE; font-weight: 700; }
          .spd .v { font-size: 13px; font-weight: 800; font-variant-numeric: tabular-nums; }
        </style>
        <div class="card">
          <div class="hd">
            <div class="lhd">
              <div class="icb">${customIc || `<ha-icon icon="${cfg.icon || "mdi:server-network"}" style="--mdc-icon-size:22px"></ha-icon>`}</div>
              <div>
                <div class="lbl">${cfg.title || "Sistem & Keenetic Ağ"}</div>
                <div class="nm">${online ? "Çevrimiçi" : "Bağlantı Yok"}</div>
              </div>
            </div>
            <span class="net-pill" id="ip"><span class="dot"></span>${ip}</span>
          </div>
          <div class="grid">
            ${list
              .map((it) => {
                const st = this._hass && it.entity ? this._hass.states[it.entity] : null;
                const raw = st && !Number.isNaN(Number(st.state)) ? Number(st.state) : 0;
                const max = Number(it.max || 100);
                const pct = Math.max(0.02, Math.min(1, raw / max));
                const off = circ * (1 - pct);
                const col = pct > 0.85 ? "#EF4444" : it.color || "#38BDF8";
                const disp = raw >= 10 || Number.isInteger(raw) ? Math.round(raw) : raw.toFixed(1);
                return `
                  <div class="item" data-eid="${it.entity}">
                    <div class="ring">
                      <svg viewBox="0 0 54 54">
                        <circle cx="27" cy="27" r="22" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="5"/>
                        <circle cx="27" cy="27" r="22" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round"
                          stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/>
                      </svg>
                      <div class="val" style="color:${col}">${disp}${it.unit || "%"}</div>
                    </div>
                    <div class="nm">${it.name || ""}</div>
                  </div>
                `;
              })
              .join("")}
          </div>
          <div class="router">
            <div class="spd" data-eid="${cfg.download_entity}" style="border-color:${dlCol}55;background:${dlCol}12">
              <span class="k"><ha-icon icon="mdi:arrow-down-bold-circle" style="--mdc-icon-size:18px;color:${dlCol}"></ha-icon>İndirme</span>
              <span class="v" style="color:${dlCol}">${dlVal.toFixed(1)} ${dlUnit}</span>
            </div>
            <div class="spd" data-eid="${cfg.upload_entity}" style="border-color:${ulCol}55;background:${ulCol}12">
              <span class="k"><ha-icon icon="mdi:arrow-up-bold-circle" style="--mdc-icon-size:18px;color:${ulCol}"></ha-icon>Yükleme</span>
              <span class="v" style="color:${ulCol}">${ulVal.toFixed(1)} ${ulUnit}</span>
            </div>
          </div>
        </div>
      `;

      const openId = (eid) => {
        if (eid) this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: eid } }));
      };
      this.shadowRoot.getElementById("ip").onclick = () => openId(cfg.router_ip);
      this.shadowRoot.querySelectorAll("[data-eid]").forEach((el) => {
        el.onclick = () => openId(el.dataset.eid);
      });
    }
  }

  // =========================================================================
  // 5. Obsidian Person Card (`custom:faewox-person-card` — matches Ev Enerjisi!)
  // =========================================================================
  class FaewoxPersonCard extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); this._config = {}; this._hass = null; }
    static getConfigElement() { return document.createElement("faewox-person-card-editor"); }
    static getStubConfig() { return { entity: "person.alper", battery_entity: "sensor.ozan_alper_iphoneu_battery_level" }; }
    setConfig(c) { this._config = Object.assign({ entity: "", battery_entity: "", name: "" }, c || {}); this._render(); }
    set hass(h) { this._hass = h; this._render(); }
    getCardSize() { return 2; }
    getGridOptions() { return { columns: 12, min_columns: 6 }; }
    _render() {
      const c = this._config || {};
      const st = this._hass && c.entity ? this._hass.states[c.entity] : null;
      const bSt = this._hass && c.battery_entity ? this._hass.states[c.battery_entity] : null;
      const home = st && st.state === "home";
      const name = c.name || st?.attributes?.friendly_name || "Kişi";
      const pic = st?.attributes?.entity_picture;
      const rt = st ? relTimeTr(st.last_changed) : "";
      const bat = bSt && !Number.isNaN(Number(bSt.state)) ? Math.round(Number(bSt.state)) : null;
      const batCol = bat == null ? "#9AA0A6" : bat <= 20 ? "#EF4444" : bat <= 45 ? "#F59E0B" : "#10B981";
      const col = home ? "#10B981" : "#EF4444";

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          .card {
            background: linear-gradient(155deg, ${col}16 0%, #131417 55%);
            border: 1px solid ${col}40; border-radius: 20px; padding: 12px 16px;
            display: flex; align-items: center; justify-content: space-between; gap: 12px; cursor: pointer;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE;
          }
          .l { display: flex; align-items: center; gap: 12px; min-width: 0; }
          .av {
            width: 40px; height: 40px; border-radius: 12px; border: 2px solid ${col};
            background: #1B1D22; overflow: hidden; display: grid; place-items: center; flex: none;
          }
          .av img { width: 100%; height: 100%; object-fit: cover; display: block; }
          .nm { font-size: 14.5px; font-weight: 700; line-height: 1.2; }
          .st { font-size: 12px; color: #9AA0A6; margin-top: 2px; }
          .st b { color: ${col}; }
          .bat {
            display: inline-flex; align-items: center; gap: 5px; padding: 6px 11px; border-radius: 11px;
            background: #18191D; border: 1px solid ${batCol}44; color: ${batCol}; font-size: 12.5px; font-weight: 700; flex: none;
          }
        </style>
        <div class="card" id="card">
          <div class="l">
            <div class="av">${pic ? `<img src="${pic}" alt="${name}"/>` : `<ha-icon icon="mdi:account" style="--mdc-icon-size:22px;color:${col}"></ha-icon>`}</div>
            <div>
              <div class="nm">${name}</div>
              <div class="st"><b>${home ? "Evde" : "Dışarıda"}</b>${rt ? ` · ${rt}` : ""}</div>
            </div>
          </div>
          ${bat != null ? `<div class="bat"><ha-icon icon="${bat <= 20 ? "mdi:battery-alert-variant-outline" : "mdi:battery"}" style="--mdc-icon-size:16px"></ha-icon>%${bat}</div>` : ""}
        </div>
      `;
      this.shadowRoot.getElementById("card").onclick = () => {
        if (c.entity) this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: c.entity } }));
      };
    }
  }

  // =========================================================================
  // 6. Obsidian Custom Select Box Card (`custom:faewox-select-card`)
  //    Styled color-tinted dropdown + live room-light average color detection!
  // =========================================================================
  const MOOD_PALETTE = ["#A855F7", "#14B8A6", "#F59E0B", "#EF4444", "#6366F1", "#10B981", "#38BDF8", "#EC4899", "#DE541E"];

  function sceneMoodColor(opt) {
    const s = String(opt || "").toLowerCase();
    if (s.includes("routin") || s.includes("rutin") || s.includes("purp") || s.includes("mor") || s.includes("cyber")) return "#A855F7";
    if (s.includes("sinema") || s.includes("cinema") || s.includes("film")) return "#6366F1";
    if (s.includes("china") || s.includes("kırm") || s.includes("red") || s.includes("ateş")) return "#EF4444";
    if (s.includes("yemek") || s.includes("warm") || s.includes("sıcak") || s.includes("sun")) return "#F59E0B";
    if (s.includes("cancun") || s.includes("deniz") || s.includes("ocean") || s.includes("mavi") || s.includes("aqua")) return "#14B8A6";
    if (s.includes("yeşil") || s.includes("doğa") || s.includes("forest") || s.includes("green")) return "#10B981";
    if (s.includes("gece") || s.includes("night") || s.includes("uyku") || s.includes("relax")) return "#38BDF8";
    if (s.includes("beyaz") || s.includes("gündüz") || s.includes("day") || s.includes("work") || s.includes("çalış")) return "#E2E8F0";
    if (s.includes("pembe") || s.includes("pink") || s.includes("party") || s.includes("parti")) return "#EC4899";
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return MOOD_PALETTE[h % MOOD_PALETTE.length];
  }

  function rgbToHex(r, g, b) {
    const c = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
    return `#${c(r)}${c(g)}${c(b)}`;
  }

  function loadSceneColorCache() {
    try {
      return JSON.parse(localStorage.getItem("faewox_scene_colors_v1") || "{}") || {};
    } catch (_) {
      return {};
    }
  }

  function saveSceneColorCache(map) {
    try {
      localStorage.setItem("faewox_scene_colors_v1", JSON.stringify(map));
    } catch (_) {}
  }

  class FaewoxSelectCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
      this._lastKey = "";
      this._open = false;
      this._optimistic = null;
      this._onDocClick = (e) => {
        if (this._open && !e.composedPath().includes(this)) {
          this._open = false;
          this._render(true);
        }
      };
    }

    connectedCallback() {
      document.addEventListener("click", this._onDocClick, true);
    }

    disconnectedCallback() {
      document.removeEventListener("click", this._onDocClick, true);
    }

    static getConfigElement() {
      return document.createElement("faewox-select-card-editor");
    }

    static getStubConfig() {
      return { entity: "input_select.cave_sahne_secici", name: "Cave Sahne", icon: "faewox:palette", color_entities: [] };
    }

    setConfig(c) {
      this._config = Object.assign({ entity: "", name: "", icon: "faewox:palette", accent_color: "", color_entities: [], option_colors: {} }, c || {});
      this._lastKey = "";
      this._render(true);
    }

    set hass(h) {
      this._hass = h;
      this._render(false);
    }

    getCardSize() {
      return 2;
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6 };
    }

    _sampleLightsColor() {
      const c = this._config || {};
      const list = Array.isArray(c.color_entities) ? c.color_entities : [];
      if (!this._hass || !list.length) return null;
      const vibrant = [];
      const all = [];
      for (const eid of list) {
        const st = this._hass.states[eid];
        if (!st || st.state !== "on") continue;
        const rgb = st.attributes?.rgb_color;
        if (!Array.isArray(rgb) || rgb.length < 3) continue;
        all.push(rgb);
        const mx = Math.max(rgb[0], rgb[1], rgb[2]);
        const mn = Math.min(rgb[0], rgb[1], rgb[2]);
        if (mx - mn >= 32) vibrant.push(rgb);
      }
      const src = vibrant.length ? vibrant : all;
      if (!src.length) return null;
      const avg = src.reduce((acc, r) => [acc[0] + r[0], acc[1] + r[1], acc[2] + r[2]], [0, 0, 0]).map((v) => v / src.length);
      return rgbToHex(avg[0], avg[1], avg[2]);
    }

    _optionColor(opt, isCurrent, liveHex, cache) {
      const c = this._config || {};
      if (c.option_colors && c.option_colors[opt]) return c.option_colors[opt];
      if (isCurrent && liveHex) return liveHex;
      const ck = `${c.entity}::${opt}`;
      if (cache[ck]) return cache[ck];
      return sceneMoodColor(opt);
    }

    _render(force = false) {
      const c = this._config || {};
      const st = this._hass && c.entity ? this._hass.states[c.entity] : null;
      const opts = (st && Array.isArray(st.attributes?.options) ? st.attributes.options : []).filter((o) => o && o !== "—");
      const haCur = st ? st.state : "";
      if (this._optimistic && haCur === this._optimistic) this._optimistic = null;
      const cur = this._optimistic || haCur;
      const liveHex = !this._optimistic ? this._sampleLightsColor() : null;

      // Remember the room's actual color for this active scene so dropdown shows real colors!
      const cache = loadSceneColorCache();
      if (liveHex && cur && c.entity) {
        const ck = `${c.entity}::${cur}`;
        if (cache[ck] !== liveHex) {
          cache[ck] = liveHex;
          saveSceneColorCache(cache);
        }
      }

      const mood = c.accent_color || this._optionColor(cur, true, liveHex, cache);
      const key = `${cur}|${mood}|${this._open}|${opts.join(",")}|${c.name}|${c.icon}|${c.accent_color}`;
      if (!force && (key === this._lastKey || this._open)) return;
      this._lastKey = key;

      const name = c.name || st?.attributes?.friendly_name || "Seçim";
      const svg = resolveSvg(c.icon || "faewox:palette");

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; position: relative; z-index: ${this._open ? 40 : 1}; }
          .card {
            position: relative;
            background: linear-gradient(155deg, ${mood}28 0%, #131417 58%);
            border: 1px solid ${mood}66; border-radius: 20px; padding: 12px 15px;
            display: flex; align-items: center; gap: 12px; transition: border-color .14s ease, background .14s ease;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE;
          }
          .ic {
            width: 42px; height: 42px; border-radius: 13px; background: ${mood}28;
            border: 1px solid ${mood}66; display: grid; place-items: center; flex: none;
            transition: background .14s ease, border-color .14s ease;
          }
          .ic svg { width: 22px; height: 22px; display: block; }
          .mid { flex: 1; min-width: 0; display: grid; gap: 4px; position: relative; }
          .lbl { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: ${mood}; font-weight: 700; transition: color .14s ease; }
          .trig {
            width: 100%; height: 36px; border-radius: 11px; border: 1px solid ${this._open ? mood : "rgba(255,255,255,.11)"};
            background: #18191D; color: #ECEDEE; font-size: 13.5px; font-weight: 600; padding: 0 11px;
            display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer;
            transition: border-color .14s ease, background .14s ease; text-align: left;
          }
          .trig:hover { border-color: ${mood}99; background: #1D1F24; }
          .trig-l { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
          .trig-txt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          .dot { width: 10px; height: 10px; border-radius: 50%; flex: none; box-shadow: 0 0 8px currentColor; }
          .chev { font-size: 11px; color: #9AA0A6; transition: transform .14s ease; transform: rotate(${this._open ? "180deg" : "0deg"}); flex: none; }
          .menu {
            position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 99;
            background: #141519; border: 1px solid rgba(255,255,255,.14); border-radius: 14px;
            padding: 6px; display: ${this._open ? "grid" : "none"}; gap: 4px;
            max-height: 240px; overflow-y: auto; box-shadow: 0 16px 38px rgba(0,0,0,.65);
          }
          .opt {
            width: 100%; border: 1px solid transparent; border-radius: 10px; padding: 8px 10px;
            display: flex; align-items: center; justify-content: space-between; gap: 8px;
            color: #ECEDEE; font-size: 13px; font-weight: 600; cursor: pointer; text-align: left;
            transition: transform .1s ease, filter .12s ease;
          }
          .opt:hover { filter: brightness(1.18); transform: translateX(2px); }
          .opt-l { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
          .chk { font-size: 12px; font-weight: 800; }
        </style>
        <div class="card">
          <div class="ic">${svg || `<ha-icon icon="mdi:palette" style="--mdc-icon-size:20px;color:${mood}"></ha-icon>`}</div>
          <div class="mid">
            <div class="lbl">${name}</div>
            <button type="button" class="trig" id="trig" aria-expanded="${this._open}">
              <span class="trig-l">
                <span class="dot" style="background:${mood};color:${mood}"></span>
                <span class="trig-txt">${cur || "Seçin"}</span>
              </span>
              <span class="chev">▼</span>
            </button>
            <div class="menu" id="menu">
              ${opts
                .map((o) => {
                  const oc = c.accent_color || this._optionColor(o, o === cur, liveHex, cache);
                  const active = o === cur;
                  return `<button type="button" class="opt" data-opt="${o.replace(/"/g, "&quot;")}" style="background:${active ? oc + "36" : oc + "1a"};border-color:${active ? oc + "88" : oc + "33"}">
                    <span class="opt-l"><span class="dot" style="background:${oc};color:${oc}"></span><span>${o}</span></span>
                    ${active ? `<span class="chk" style="color:${oc}">✓</span>` : ""}
                  </button>`;
                })
                .join("")}
            </div>
          </div>
        </div>
      `;

      this.shadowRoot.getElementById("trig").onclick = (e) => {
        e.stopPropagation();
        this._open = !this._open;
        this._render(true);
      };
      this.shadowRoot.querySelectorAll("[data-opt]").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const chosen = btn.dataset.opt;
          this._optimistic = chosen;
          this._open = false;
          this._render(true);
          if (this._hass && c.entity) {
            const domain = c.entity.split(".")[0];
            this._hass.callService(domain, "select_option", { entity_id: c.entity, option: chosen });
          }
        };
      });
    }
  }

  // =========================================================================
  // Rich Visual Editors for Thermostat, Energy, System Hub, Person & Select
  // =========================================================================
  function makeSimpleEditor(fields, defaults = {}) {
    return class extends HTMLElement {
      constructor() { super(); this.attachShadow({ mode: "open" }); this._config = {}; this._hass = null; }
      setConfig(c) { this._config = Object.assign({}, defaults, c || {}); this._render(); }
      set hass(h) { this._hass = h; if (!this.shadowRoot.innerHTML) this._render(); }
      _emit(p) {
        this._config = Object.assign({}, this._config, p);
        this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: this._config } }));
        this._render();
      }
      _render() {
        const c = Object.assign({}, defaults, this._config || {});
        const all = this._hass ? Object.keys(this._hass.states).sort() : [];
        this.shadowRoot.innerHTML = `
          <style>
            .w { display: grid; gap: 11px; padding: 12px; border-radius: 14px; background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.08); color: var(--primary-text-color, #fff); font-family: inherit; }
            label.f { display: grid; gap: 5px; font-size: 12px; font-weight: 600; color: var(--secondary-text-color, #9aa0a6); }
            select, input[type="text"], input[type="number"] { height: 36px; padding: 0 10px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: #18191D; color: #fff; font-size: 13px; width: 100%; box-sizing: border-box; }
            .row { display: flex; align-items: center; gap: 8px; }
            .pv { width: 36px; height: 36px; border-radius: 10px; background: #18191D; border: 1px solid rgba(255,255,255,.12); display: grid; place-items: center; flex: none; }
            .pv svg { width: 22px; height: 22px; display: block; }
            input[type="color"] { width: 42px; height: 36px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: #18191D; padding: 3px; cursor: pointer; }
          </style>
          <div class="w">
            ${fields
              .map((f) => {
                const val = c[f.key] !== undefined && c[f.key] !== null ? c[f.key] : f.def ?? "";
                if (f.domain) {
                  const list = all.filter((e) => f.domain.some((d) => e.startsWith(d + ".")));
                  return `<label class="f">${f.label}<select data-k="${f.key}"><option value="">Seçin</option>${list.map((e) => `<option value="${e}" ${val === e ? "selected" : ""}>${e}</option>`).join("")}</select></label>`;
                }
                if (f.kind === "icon") {
                  const svg = resolveSvg(val);
                  return `<label class="f">${f.label}<div class="row"><div class="pv">${svg || `<ha-icon icon="${val || f.ph || "mdi:star"}" style="--mdc-icon-size:20px"></ha-icon>`}</div><input type="text" data-k="${f.key}" value="${val}" placeholder="${f.ph || "faewox:... veya mdi:..."}" /></div></label>`;
                }
                if (f.kind === "color") {
                  const pickVal = /^#[0-9a-fA-F]{6}$/.test(val) ? val : f.ph || "#DE541E";
                  return `<label class="f">${f.label}<div class="row"><input type="color" data-cp="${f.key}" value="${pickVal}" /><input type="text" data-k="${f.key}" value="${val}" placeholder="Otomatik" /></div></label>`;
                }
                return `<label class="f">${f.label}<input type="${f.type || "text"}" data-k="${f.key}" value="${val}" /></label>`;
              })
              .join("")}
          </div>
        `;
        this.shadowRoot.querySelectorAll("[data-k]").forEach((inp) => {
          inp.onchange = (e) => {
            const val = inp.type === "number" ? Number(e.target.value) : e.target.value;
            this._emit({ [inp.dataset.k]: val });
          };
        });
        this.shadowRoot.querySelectorAll("[data-cp]").forEach((inp) => {
          inp.onchange = (e) => this._emit({ [inp.dataset.cp]: e.target.value });
        });
        fields
          .filter((f) => f.kind === "icon")
          .forEach((f) => {
            const el = this.shadowRoot.querySelector(`[data-k="${f.key}"]`);
            if (el) attachIconPicker(this.shadowRoot, el, (val) => this._emit({ [f.key]: val }));
          });
      }
    };
  }

  const FaewoxThermostatCardEditor = makeSimpleEditor(
    [
      { key: "entity", label: "Termostat Varlığı", domain: ["climate"] },
      { key: "name", label: "Başlık", def: "Kombi" },
      { key: "eco_temp", label: "Eko Derece (°C)", type: "number", def: 18 },
      { key: "comfort_temp", label: "Konfor Derece (°C)", type: "number", def: 22 },
      { key: "icon", label: "Özel İkon (boş = otomatik)", kind: "icon", ph: "mdi:fire" },
      { key: "accent_color", label: "Özel Renk (boş = sıcaklığa göre)", kind: "color", ph: "#F97316" },
    ],
    { name: "Kombi", eco_temp: 18, comfort_temp: 22 }
  );
  const FaewoxEnergyGaugeCardEditor = makeSimpleEditor(
    [
      { key: "name", label: "Başlık", def: "Ev Enerjisi" },
      { key: "power_entity", label: "Güç Sensörü (W)", domain: ["sensor"] },
      { key: "energy_entity", label: "Günlük Enerji Sensörü (kWh)", domain: ["sensor"] },
      { key: "cost_entity", label: "Günlük Maliyet Sensörü (₺)", domain: ["sensor"] },
      { key: "max_w", label: "Maksimum Güç Ölçeği (W)", type: "number", def: 2500 },
      { key: "icon", label: "İkon (boş = ⚡)", kind: "icon", ph: "faewox:lightning-bolt" },
      { key: "accent_color", label: "Kart Rengi", kind: "color", ph: "#F59E0B" },
    ],
    FaewoxEnergyGaugeCard.getStubConfig()
  );
  const FaewoxSystemHubCardEditor = makeSimpleEditor(
    [
      { key: "title", label: "Başlık", def: "Sistem & Keenetic Ağ" },
      { key: "router_ip", label: "Router IP Sensörü", domain: ["sensor"] },
      { key: "router_online", label: "Router Bağlantı Sensörü", domain: ["binary_sensor"] },
      { key: "download_entity", label: "İndirme Hızı Sensörü", domain: ["sensor"] },
      { key: "upload_entity", label: "Yükleme Hızı Sensörü", domain: ["sensor"] },
      { key: "icon", label: "İkon", kind: "icon", ph: "mdi:server-network" },
      { key: "accent_color", label: "Başlık Rengi", kind: "color", ph: "#A855F7" },
    ],
    FaewoxSystemHubCard.getStubConfig()
  );
  const FaewoxPersonCardEditor = makeSimpleEditor(
    [
      { key: "entity", label: "Kişi Varlığı", domain: ["person"] },
      { key: "battery_entity", label: "Telefon Batarya Sensörü", domain: ["sensor"] },
      { key: "name", label: "Özel Ad (opsiyonel)" },
    ],
    FaewoxPersonCard.getStubConfig()
  );
  class FaewoxSelectCardEditor extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); this._config = {}; this._hass = null; }
    setConfig(c) { this._config = Object.assign(FaewoxSelectCard.getStubConfig(), c || {}); this._render(); }
    set hass(h) { this._hass = h; if (!this.shadowRoot.innerHTML) this._render(); }
    _emit(p) {
      this._config = Object.assign({}, this._config, p);
      this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: this._config } }));
      this._render();
    }
    _render() {
      const c = this._config || {};
      const all = this._hass ? Object.keys(this._hass.states).sort() : [];
      const selects = all.filter((e) => e.startsWith("select.") || e.startsWith("input_select."));
      const lights = all.filter((e) => e.startsWith("light."));
      const curLights = Array.isArray(c.color_entities) ? c.color_entities : [];
      const icSvg = resolveSvg(c.icon || "faewox:palette");
      this.shadowRoot.innerHTML = `
        <style>
          .w { display: grid; gap: 11px; padding: 12px; border-radius: 14px; background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.08); color: var(--primary-text-color, #fff); font-family: inherit; }
          label.f { display: grid; gap: 5px; font-size: 12px; font-weight: 600; color: var(--secondary-text-color, #9aa0a6); }
          select, input[type="text"] { height: 36px; padding: 0 10px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: #18191D; color: #fff; font-size: 13px; width: 100%; box-sizing: border-box; }
          .row { display: flex; align-items: center; gap: 8px; }
          .pv { width: 36px; height: 36px; border-radius: 10px; background: #18191D; border: 1px solid rgba(255,255,255,.12); display: grid; place-items: center; flex: none; }
          .pv svg { width: 22px; height: 22px; display: block; }
          input[type="color"] { width: 42px; height: 36px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: #18191D; padding: 3px; cursor: pointer; }
          .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 4px; }
          .chip { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 8px; background: rgba(255,255,255,.07); font-size: 11.5px; color: #ECEDEE; }
          .chip button { background: none; border: none; color: #F87171; cursor: pointer; font-weight: 700; padding: 0; }
        </style>
        <div class="w">
          <label class="f">Seçim Varlığı (select / input_select)
            <select id="entity">
              <option value="">Seçin</option>
              ${selects.map((e) => `<option value="${e}" ${c.entity === e ? "selected" : ""}>${e}</option>`).join("")}
            </select>
          </label>
          <label class="f">Başlık<input id="name" type="text" value="${c.name || ""}" placeholder="Cave Sahne" /></label>
          <label class="f">İkon
            <div class="row">
              <div class="pv">${icSvg || `<ha-icon icon="${c.icon || "mdi:palette"}" style="--mdc-icon-size:20px"></ha-icon>`}</div>
              <input id="icon" type="text" value="${c.icon || "faewox:palette"}" placeholder="faewox:palette" />
            </div>
          </label>
          <label class="f">Sabit Renk (boş = sahneye &amp; odadaki ışıklara göre otomatik)
            <div class="row">
              <input id="accent_color_pick" type="color" value="${/^#[0-9a-fA-F]{6}$/.test(c.accent_color || "") ? c.accent_color : "#DE541E"}" />
              <input id="accent_color" type="text" value="${c.accent_color || ""}" placeholder="Otomatik" />
            </div>
          </label>
          <label class="f">Canlı Renk Örnekleme Işıkları (Sahnenin ortalama rengini otomatik algılar — ${curLights.length} ışık)
            <div class="chips">
              ${curLights.map((eid) => `<span class="chip">${eid}<button type="button" data-rm="${eid}">×</button></span>`).join("")}
            </div>
            <select id="add_light">
              <option value="">+ Oda Işığı Ekle...</option>
              ${lights.map((e) => `<option value="${e}">${e}</option>`).join("")}
            </select>
          </label>
        </div>
      `;
      ["entity", "name", "icon", "accent_color"].forEach((k) => {
        this.shadowRoot.getElementById(k).onchange = (e) => this._emit({ [k]: e.target.value });
      });
      this.shadowRoot.getElementById("accent_color_pick").onchange = (e) => this._emit({ accent_color: e.target.value });
      attachIconPicker(this.shadowRoot, this.shadowRoot.getElementById("icon"), (val) => this._emit({ icon: val }));
      this.shadowRoot.getElementById("add_light").onchange = (e) => {
        const val = e.target.value;
        if (!val) return;
        const next = curLights.includes(val) ? curLights : [...curLights, val];
        this._emit({ color_entities: next });
      };
      this.shadowRoot.querySelectorAll("[data-rm]").forEach((btn) => {
        btn.onclick = () => this._emit({ color_entities: curLights.filter((x) => x !== btn.dataset.rm) });
      });
    }
  }

  // =========================================================================
  // 7. Mobile App-Style Floating Glass Footer (`custom:faewox-mobile-nav-card`)
  // =========================================================================
  class FaewoxMobileNavCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
      this._onNav = () => this._render();
    }

    connectedCallback() {
      window.addEventListener("hashchange", this._onNav);
      window.addEventListener("popstate", this._onNav);
    }

    disconnectedCallback() {
      window.removeEventListener("hashchange", this._onNav);
      window.removeEventListener("popstate", this._onNav);
    }

    static getConfigElement() {
      return document.createElement("faewox-mobile-nav-card-editor");
    }

    static getStubConfig() {
      return {
        mobile_only: true,
        accent_color: "#DE541E",
        items: [
          { name: "Evim", icon: "faewox:home-automation", path: "/dashboard-evim/0" },
          { name: "Prizler", icon: "faewox:power-strip", path: "#prizler" },
          { name: "Piller", icon: "faewox:battery-charging", path: "#pilli-cihazlar" },
          { name: "TV", icon: "faewox:tv-ambient-sync", path: "#tv-unitesi" },
          { name: "Faewox", icon: "faewox:cog", path: "/faewox-home" },
        ],
      };
    }

    setConfig(c) {
      this._config = Object.assign(FaewoxMobileNavCard.getStubConfig(), c || {});
      this._render();
    }

    set hass(h) {
      this._hass = h;
      if (!this.shadowRoot.innerHTML) this._render();
    }

    getCardSize() {
      return 1;
    }

    getGridOptions() {
      return { columns: 12, min_columns: 12 };
    }

    _go(path) {
      if (!path) return;
      if (path.startsWith("#")) {
        window.location.hash = path;
      } else {
        window.history.pushState(null, "", path);
        window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
      }
      setTimeout(() => this._render(), 60);
    }

    _render() {
      const c = this._config || {};
      const items = Array.isArray(c.items) && c.items.length ? c.items : FaewoxMobileNavCard.getStubConfig().items;
      const col = c.accent_color || "#DE541E";
      const mobOnly = c.mobile_only !== false;
      const curHash = window.location.hash || "";
      const curPath = window.location.pathname || "";

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          .spacer { height: 78px; }
          .dock {
            position: fixed; left: 12px; right: 12px; bottom: calc(10px + env(safe-area-inset-bottom, 0px));
            z-index: 60; display: grid; grid-template-columns: repeat(${items.length}, 1fr); gap: 4px;
            padding: 7px 8px; border-radius: 22px;
            background: rgba(19, 20, 23, 0.88); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
            border: 1px solid rgba(255,255,255,0.12); box-shadow: 0 12px 34px rgba(0,0,0,0.65);
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
          }
          ${mobOnly ? `@media (min-width: 769px) { .dock, .spacer { display: none !important; } }` : ""}
          .tab {
            border: 1px solid transparent; background: transparent; border-radius: 15px;
            padding: 6px 4px; display: flex; flex-direction: column; align-items: center; justify-content: center;
            gap: 3px; color: #9AA0A6; cursor: pointer; transition: background .15s, color .15s, transform .1s;
          }
          .tab:active { transform: scale(.93); }
          .tab.on { background: ${col}24; border-color: ${col}55; color: #ECEDEE; }
          .ic { width: 22px; height: 22px; display: grid; place-items: center; }
          .ic svg { width: 21px; height: 21px; display: block; }
          .lbl { font-size: 10.5px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
        </style>
        <div class="spacer"></div>
        <nav class="dock" aria-label="Mobil Alt Menü">
          ${items
            .map((it, idx) => {
              const active = it.path?.startsWith("#") ? curHash === it.path : !curHash && curPath === it.path;
              const svg = resolveSvg(it.icon || "faewox:home-automation");
              return `<button type="button" class="tab ${active ? "on" : ""}" data-idx="${idx}">
                <span class="ic">${svg || `<ha-icon icon="${it.icon || "mdi:home"}" style="--mdc-icon-size:20px;color:${active ? col : "currentColor"}"></ha-icon>`}</span>
                <span class="lbl">${it.name || ""}</span>
              </button>`;
            })
            .join("")}
        </nav>
      `;
      this.shadowRoot.querySelectorAll("[data-idx]").forEach((btn) => {
        btn.onclick = () => this._go(items[Number(btn.dataset.idx)]?.path);
      });
    }
  }

  class FaewoxMobileNavCardEditor extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); this._config = {}; }
    setConfig(c) { this._config = Object.assign(FaewoxMobileNavCard.getStubConfig(), c || {}); this._render(); }
    _emit(p) {
      this._config = Object.assign({}, this._config, p);
      this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: this._config } }));
      this._render();
    }
    _render() {
      const c = this._config || {};
      this.shadowRoot.innerHTML = `
        <style>
          .w { display: grid; gap: 11px; padding: 12px; border-radius: 14px; background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.08); color: var(--primary-text-color, #fff); font-family: inherit; }
          label.f { display: grid; gap: 5px; font-size: 12px; font-weight: 600; color: var(--secondary-text-color, #9aa0a6); }
          input[type="text"] { height: 36px; padding: 0 10px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: #18191D; color: #fff; font-size: 13px; width: 100%; box-sizing: border-box; }
          .row { display: flex; align-items: center; gap: 8px; }
          input[type="color"] { width: 42px; height: 36px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: #18191D; padding: 3px; cursor: pointer; }
          .chk { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; }
        </style>
        <div class="w">
          <label class="chk"><input id="mobile_only" type="checkbox" ${c.mobile_only !== false ? "checked" : ""} /> Sadece Mobil / Tablet ekranlarda göster (≤768px)</label>
          <label class="f">Aktif Sekme Rengi
            <div class="row">
              <input id="accent_color_pick" type="color" value="${/^#[0-9a-fA-F]{6}$/.test(c.accent_color || "") ? c.accent_color : "#DE541E"}" />
              <input id="accent_color" type="text" value="${c.accent_color || "#DE541E"}" />
            </div>
          </label>
          <div style="font-size:11.5px;color:#8B919A">Sekme listesini (items) YAML editörden özelleştirebilirsin: name, icon, path (#popup veya /sayfa).</div>
        </div>
      `;
      this.shadowRoot.getElementById("mobile_only").onchange = (e) => this._emit({ mobile_only: e.target.checked });
      this.shadowRoot.getElementById("accent_color").onchange = (e) => this._emit({ accent_color: e.target.value });
      this.shadowRoot.getElementById("accent_color_pick").onchange = (e) => this._emit({ accent_color: e.target.value });
    }
  }

  // Register all cards & editors
  if (!customElements.get("faewox-mobile-nav-card")) customElements.define("faewox-mobile-nav-card", FaewoxMobileNavCard);
  if (!customElements.get("faewox-mobile-nav-card-editor")) customElements.define("faewox-mobile-nav-card-editor", FaewoxMobileNavCardEditor);
  if (!customElements.get("faewox-thermostat-card")) customElements.define("faewox-thermostat-card", FaewoxThermostatCard);
  if (!customElements.get("faewox-thermostat-card-editor")) customElements.define("faewox-thermostat-card-editor", FaewoxThermostatCardEditor);
  if (!customElements.get("faewox-energy-gauge-card")) customElements.define("faewox-energy-gauge-card", FaewoxEnergyGaugeCard);
  if (!customElements.get("faewox-energy-gauge-card-editor")) customElements.define("faewox-energy-gauge-card-editor", FaewoxEnergyGaugeCardEditor);
  if (!customElements.get("faewox-cover-card")) customElements.define("faewox-cover-card", FaewoxCoverCard);
  if (!customElements.get("faewox-cover-card-editor")) customElements.define("faewox-cover-card-editor", FaewoxCoverCardEditor);
  if (!customElements.get("faewox-system-hub-card")) customElements.define("faewox-system-hub-card", FaewoxSystemHubCard);
  if (!customElements.get("faewox-system-hub-card-editor")) customElements.define("faewox-system-hub-card-editor", FaewoxSystemHubCardEditor);
  if (!customElements.get("faewox-system-rings-card")) customElements.define("faewox-system-rings-card", class extends FaewoxSystemHubCard {});
  if (!customElements.get("faewox-person-card")) customElements.define("faewox-person-card", FaewoxPersonCard);
  if (!customElements.get("faewox-person-card-editor")) customElements.define("faewox-person-card-editor", FaewoxPersonCardEditor);
  if (!customElements.get("faewox-select-card")) customElements.define("faewox-select-card", FaewoxSelectCard);
  if (!customElements.get("faewox-select-card-editor")) customElements.define("faewox-select-card-editor", FaewoxSelectCardEditor);

  [
    { type: "faewox-thermostat-card", name: "Faewox Nest Kombi Kadranı", description: "270° sıcaklığa göre renk değiştiren kombi kadranı + Eko/Konfor", preview: true },
    { type: "faewox-energy-gauge-card", name: "Faewox Altın Enerji Kartı", description: "Sarı-altın anlık güç, kategori dağılımı, günlük ₺ ve EPDK sınırı", preview: true },
    { type: "faewox-cover-card", name: "Faewox Görsel Perde Kartı", description: "Canlı pencere çizimli, yön tersleme (Reverse) destekli stor perde kartı", preview: true },
    { type: "faewox-system-hub-card", name: "Faewox Sistem & Keenetic Hub", description: "4 farklı renkli sistem halkası + belirgin oklu dinamik Keenetic hız şeridi", preview: true },
    { type: "faewox-person-card", name: "Faewox Kişi Kartı", description: "Obsidian uyumlu kişi + evde/dışarıda + pil kartı", preview: true },
    { type: "faewox-select-card", name: "Faewox Seçim Kutusu", description: "Obsidian uyumlu renkli sahne/seçim kutusu kartı", preview: true },
    { type: "faewox-mobile-nav-card", name: "Faewox Mobil Alt Menü (Footer)", description: "Mobil uygulama görünümlü cam efektli alt gezinme çubuğu", preview: true },
  ].forEach((meta) => {
    if (!window.customCards.some((c) => c.type === meta.type)) window.customCards.push(meta);
  });
})();
