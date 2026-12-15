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
      const en = getLang(this._hass) === "en";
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
          .seg button.on { background: #DE541E; color: #fff; font-weight: 700; }
          .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
          .row { display: flex; gap: 14px; flex-wrap: wrap; align-items: center; }
          .chk { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer; }
        </style>
        <div class="wrap">
          <div class="row">
            <label class="chk"><input id="show_clock" type="checkbox" ${c.show_clock !== false ? "checked" : ""} /> ${en ? "Clock" : "Saat"}</label>
            <label class="chk"><input id="show_date" type="checkbox" ${c.show_date !== false ? "checked" : ""} /> ${en ? "Date" : "Tarih"}</label>
            <label class="chk"><input id="show_weather" type="checkbox" ${c.show_weather !== false ? "checked" : ""} /> ${en ? "Weather" : "Hava Durumu"}</label>
            <label class="chk"><input id="transparent" type="checkbox" ${c.transparent ? "checked" : ""} /> ${en ? "Transparent" : "Şeffaf Zemin"}</label>
          </div>

          <label class="fld">
            ${en ? "Weather Entity" : "Hava Durumu Varlığı"}
            <select id="entity">
              <option value="">${en ? "None" : "Seçilmedi"}</option>
              ${weathers.map((w) => `<option value="${w}" ${c.entity === w ? "selected" : ""}>${w}</option>`).join("")}
            </select>
          </label>

          <label class="fld">
            ${en ? "Layout" : "Yerleşim Düzeni"}
            <div class="seg">
              <button type="button" data-lay="stacked" class="${layout === "stacked" ? "on" : ""}">${en ? "Stacked" : "Alt Alta"}</button>
              <button type="button" data-lay="horizontal" class="${layout === "horizontal" ? "on" : ""}">${en ? "Side by Side" : "Yan Yana"}</button>
              <button type="button" data-lay="inline" class="${layout === "inline" ? "on" : ""}">${en ? "Single Line" : "Tek Satır"}</button>
            </div>
          </label>

          <label class="fld">
            ${en ? "Alignment" : "Hizalama"}
            <div class="seg">
              <button type="button" data-al="left" class="${align === "left" ? "on" : ""}">${en ? "Left" : "Sol"}</button>
              <button type="button" data-al="center" class="${align === "center" ? "on" : ""}">${en ? "Center" : "Orta"}</button>
              <button type="button" data-al="right" class="${align === "right" ? "on" : ""}">${en ? "Right" : "Sağ"}</button>
            </div>
          </label>

          <div class="grid3">
            <label class="fld">${en ? "Clock (px)" : "Saat (px)"}<input id="clock_size" type="number" min="20" max="96" value="${c.clock_size || 48}" /></label>
            <label class="fld">${en ? "Text (px)" : "Yazı (px)"}<input id="info_size" type="number" min="11" max="36" value="${c.info_size || 19}" /></label>
            <label class="fld">${en ? "Icon (px)" : "İkon (px)"}<input id="icon_size" type="number" min="16" max="56" value="${c.icon_size || 26}" /></label>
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

  function openIdotMatrixPopup(initialHass, cfg) {
    if (!initialHass || !cfg || !cfg.entity) return;
    const old = document.getElementById("faewox-light-modal-host");
    if (old) old.remove();

    const getHass = () => document.querySelector("home-assistant")?.hass || initialHass;
    const prefix = (() => {
      const m = /^light\.([a-z0-9_]+?)_panel_colour$/i.exec(cfg.entity || "");
      return m ? m[1] : "idm_ba773e";
    })();
    const eLight = cfg.entity;
    const eClockFace = `select.${prefix}_clock_face`;
    const eClockFmt = `select.${prefix}_clock_format`;
    const eShowDate = `switch.${prefix}_clock_show_date`;
    const eDisplayText = `text.${prefix}_display_text`;
    const eDisplayMode = `select.${prefix}_display_mode`;
    const eTextAnim = `select.${prefix}_text_animation`;
    const eTextColorMode = `select.${prefix}_text_color_mode`;
    const eTextFont = `select.${prefix}_text_font`;
    const eTextSpeed = `number.${prefix}_text_speed`;
    const eTextSize = `number.${prefix}_text_font_size`;
    const eSyncTime = `button.${prefix}_sync_time`;
    const eClear = `button.${prefix}_clear_screen`;

    const host = document.createElement("div");
    host.id = "faewox-light-modal-host";
    const shadow = host.attachShadow({ mode: "open" });
    document.body.appendChild(host);

    let activeTab = "clock";
    let isDragging = false;
    let lastSig = "";

    const prevHtmlOv = document.documentElement.style.overflow;
    const prevBodyOv = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    const close = () => {
      clearInterval(pollT);
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = prevHtmlOv;
      document.body.style.overflow = prevBodyOv;
      host.remove();
    };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);

    const sync = () => {
      if (isDragging) return;
      const h = getHass();
      const ids = [eLight, eClockFace, eClockFmt, eShowDate, eTextAnim, eTextColorMode, eTextFont, eTextSpeed, eTextSize];
      const sig = ids.map((id) => `${id}:${h.states[id]?.state}|${h.states[id]?.attributes?.brightness}|${h.states[id]?.attributes?.rgb_color}`).join(";");
      if (sig !== lastSig) {
        lastSig = sig;
        render();
      }
    };
    const pollT = setInterval(sync, 450);

    const render = () => {
      const h = getHass();
      const st = h.states[eLight];
      const on = st?.state === "on";
      const attrs = st?.attributes || {};
      const briPct = on && attrs.brightness != null ? Math.round((attrs.brightness / 255) * 100) : 0;
      const rgb = Array.isArray(attrs.rgb_color) ? attrs.rgb_color : [0, 241, 36];
      const hex = rgbToHex(rgb);
      const cfSt = h.states[eClockFace];
      const cfOpts = Array.isArray(cfSt?.attributes?.options) ? cfSt.attributes.options : [];
      const fmtSt = h.states[eClockFmt];
      const dateOn = h.states[eShowDate]?.state === "on";
      const animSt = h.states[eTextAnim];
      const animOpts = Array.isArray(animSt?.attributes?.options) ? animSt.attributes.options : [];
      const tcmSt = h.states[eTextColorMode];
      const tcmOpts = Array.isArray(tcmSt?.attributes?.options) ? tcmSt.attributes.options : [];
      const fontSt = h.states[eTextFont];
      const fontOpts = Array.isArray(fontSt?.attributes?.options) ? fontSt.attributes.options : [];
      const spdVal = Number(h.states[eTextSpeed]?.state ?? 80);
      const szVal = Number(h.states[eTextSize]?.state ?? 8);
      const txtVal = h.states[eDisplayText]?.state && h.states[eDisplayText].state !== "unknown" ? h.states[eDisplayText].state : "";
      const title = cfg.name || "iDotMatrix";

      shadow.innerHTML = `
        <style>
          .ov {
            position: fixed; inset: 0; background: rgba(0,0,0,.68); backdrop-filter: blur(8px);
            display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 9999;
            overscroll-behavior: none; touch-action: none;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE;
          }
          .box {
            width: min(440px, 100%); max-height: 92dvh; overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y;
            background: #131417; border: 1px solid rgba(255,255,255,.12);
            border-radius: 22px; padding: 20px; box-shadow: 0 24px 64px rgba(0,0,0,.7);
          }
          .hd { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 14px; }
          .hd h2 { margin: 0; font-size: 17px; font-weight: 700; }
          .sub { font-size: 12px; color: #8B919A; }
          .xbtn { width: 34px; height: 34px; border-radius: 10px; border: 1px solid rgba(255,255,255,.1); background: #1F2125; color: #ECEDEE; cursor: pointer; font-size: 15px; }
          .bar-row { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
          .pwr {
            width: 46px; height: 46px; border-radius: 14px; border: 1px solid rgba(255,255,255,.12);
            background: ${on ? hex + "30" : "#1F2125"}; color: ${on ? hex : "#8B919A"};
            cursor: pointer; font-size: 20px; flex: none; display: grid; place-items: center;
          }
          .slider-wrap { flex: 1; display: grid; gap: 5px; }
          .slider-lbl { display: flex; justify-content: space-between; font-size: 12px; color: #B3B7BE; }
          input[type="range"] { width: 100%; height: 8px; accent-color: ${hex}; cursor: pointer; }
          .tabs { display: flex; gap: 4px; background: #18191D; padding: 4px; border-radius: 12px; margin-bottom: 14px; border: 1px solid rgba(255,255,255,.07); }
          .tabs button { flex: 1; height: 32px; border: none; border-radius: 8px; background: none; color: #9AA0A6; font-size: 13px; font-weight: 600; cursor: pointer; }
          .tabs button.on { background: #272A2F; color: #22E6F5; }
          .lbl { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #7C818A; font-weight: 700; margin: 10px 0 7px; }
          .grid2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; }
          .lbtn {
            padding: 9px 10px; border-radius: 10px; border: 1px solid rgba(255,255,255,.08);
            background: #18191D; color: #D8DCE2; font-size: 12.5px; cursor: pointer; text-align: left;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
          }
          .lbtn.on { background: rgba(34,230,245,.15); border-color: rgba(34,230,245,.55); color: #22E6F5; font-weight: 700; }
          .row2 { display: flex; gap: 7px; }
          .inp, select {
            flex: 1; height: 36px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14);
            background: #18191D; color: #ECEDEE; font-size: 13px; padding: 0 10px; width: 100%; box-sizing: border-box;
          }
          .pri {
            height: 36px; padding: 0 14px; border-radius: 10px; border: 1px solid rgba(34,230,245,.55);
            background: rgba(34,230,245,.18); color: #22E6F5; font-weight: 700; font-size: 12.5px; cursor: pointer; flex: none;
          }
          .crow { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 10px; }
          .cbtn { height: 36px; border-radius: 10px; border: 2px solid rgba(255,255,255,.15); cursor: pointer; }
          .cpick { width: 100%; height: 40px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: #18191D; cursor: pointer; padding: 3px; }
        </style>
        <div class="ov" id="ov">
          <div class="box">
            <div class="hd">
              <div>
                <h2>${title}</h2>
                <div class="sub">${on ? `Açık · %${briPct}` : "Kapalı"}${cfSt?.state ? ` · ${cfSt.state}` : ""}</div>
              </div>
              <button class="xbtn" id="xbtn">✕</button>
            </div>
            <div class="bar-row">
              <button class="pwr" id="pwr" title="Aç / Kapat">⏻</button>
              <div class="slider-wrap">
                <div class="slider-lbl"><span>Ekran Parlaklığı</span><strong id="idm-bri-lbl">%${briPct}</strong></div>
                <input id="idm-bri" type="range" min="1" max="100" value="${Math.max(1, briPct)}" />
              </div>
            </div>
            <div class="tabs">
              <button data-t="clock" class="${activeTab === "clock" ? "on" : ""}">Saat</button>
              <button data-t="text" class="${activeTab === "text" ? "on" : ""}">Yazı</button>
              <button data-t="color" class="${activeTab === "color" ? "on" : ""}">Renk</button>
            </div>
            ${
              activeTab === "clock"
                ? `
                  ${cfOpts.length ? `<div class="lbl">Saat Tipi</div><div class="grid2">${cfOpts.map((o) => `<button type="button" class="lbtn ${cfSt.state === o ? "on" : ""}" data-cf="${o}">${o}</button>`).join("")}</div>` : ""}
                  <div class="lbl">Hızlı Ayarlar</div>
                  <div class="grid2">
                    <button type="button" class="lbtn ${dateOn ? "on" : ""}" id="idm-date">${dateOn ? "📅 Tarih: Açık" : "📅 Tarih: Kapalı"}</button>
                    <button type="button" class="lbtn" id="idm-fmt">🕒 Format: ${fmtSt?.state || "24h"}</button>
                    <button type="button" class="lbtn" id="idm-sync">⟳ Saati Senkronla</button>
                    <button type="button" class="lbtn" id="idm-clr">✕ Ekranı Temizle</button>
                  </div>
                `
                : activeTab === "text"
                ? `
                  <div class="lbl">Ekrana Yazı Gönder</div>
                  <div class="row2">
                    <input id="idm-txt" class="inp" type="text" value="${txtVal.replace(/"/g, "&quot;")}" placeholder="Yazı yaz..." />
                    <button type="button" class="pri" id="idm-send">Gönder</button>
                  </div>
                  <div class="grid2" style="margin-top:10px">
                    ${animOpts.length ? `<label><div class="lbl" style="margin-top:0">Animasyon</div><select id="idm-anim">${animOpts.map((o) => `<option value="${o}" ${animSt.state === o ? "selected" : ""}>${o}</option>`).join("")}</select></label>` : ""}
                    ${tcmOpts.length ? `<label><div class="lbl" style="margin-top:0">Renk Modu</div><select id="idm-tcm">${tcmOpts.map((o) => `<option value="${o}" ${tcmSt.state === o ? "selected" : ""}>${o}</option>`).join("")}</select></label>` : ""}
                  </div>
                  ${fontOpts.length ? `<div class="lbl">Yazı Tipi</div><select id="idm-font">${fontOpts.map((o) => `<option value="${o}" ${fontSt.state === o ? "selected" : ""}>${o}</option>`).join("")}</select>` : ""}
                  <div class="grid2" style="margin-top:10px;gap:12px">
                    <div class="slider-wrap"><div class="slider-lbl"><span>Hız</span><strong id="idm-spd-l">${spdVal}</strong></div><input id="idm-spd" type="range" min="1" max="100" value="${spdVal}" /></div>
                    <div class="slider-wrap"><div class="slider-lbl"><span>Boyut</span><strong id="idm-sz-l">${szVal}</strong></div><input id="idm-sz" type="range" min="6" max="64" value="${szVal}" /></div>
                  </div>
                `
                : `
                  <div class="lbl">Hazır Renkler</div>
                  <div class="crow">${COLOR_PRESETS.map((c) => `<button type="button" class="cbtn" data-rgb="${c.join(",")}" style="background:rgb(${c.join(",")})"></button>`).join("")}</div>
                  <div class="lbl">Özel Renk</div>
                  <input class="cpick" id="idm-cpick" type="color" value="${hex}" />
                `
            }
          </div>
        </div>
      `;

      shadow.getElementById("ov").onclick = (e) => { if (e.target.id === "ov") close(); };
      shadow.getElementById("xbtn").onclick = close;
      shadow.getElementById("pwr").onclick = () => { h.callService("light", "toggle", { entity_id: eLight }); lastSig = ""; setTimeout(sync, 200); };
      const briEl = shadow.getElementById("idm-bri");
      const briL = shadow.getElementById("idm-bri-lbl");
      briEl.onpointerdown = () => { isDragging = true; };
      briEl.oninput = (e) => { isDragging = true; if (briL) briL.textContent = `%${e.target.value}`; };
      briEl.onchange = (e) => { isDragging = false; h.callService("light", "turn_on", { entity_id: eLight, brightness_pct: Number(e.target.value) }); };
      briEl.onpointerup = () => { setTimeout(() => { isDragging = false; }, 120); };

      shadow.querySelectorAll("[data-t]").forEach((b) => { b.onclick = () => { activeTab = b.dataset.t; render(); }; });
      shadow.querySelectorAll("[data-cf]").forEach((b) => {
        b.onclick = () => { h.callService("select", "select_option", { entity_id: eClockFace, option: b.dataset.cf }); lastSig = ""; setTimeout(sync, 200); };
      });
      const dBtn = shadow.getElementById("idm-date");
      if (dBtn) dBtn.onclick = () => { h.callService("switch", "toggle", { entity_id: eShowDate }); lastSig = ""; setTimeout(sync, 200); };
      const fBtn = shadow.getElementById("idm-fmt");
      if (fBtn) fBtn.onclick = () => { h.callService("select", "select_option", { entity_id: eClockFmt, option: fmtSt?.state === "24h" ? "12h" : "24h" }); lastSig = ""; setTimeout(sync, 200); };
      const sBtn = shadow.getElementById("idm-sync");
      if (sBtn) sBtn.onclick = () => h.callService("button", "press", { entity_id: eSyncTime });
      const cBtn = shadow.getElementById("idm-clr");
      if (cBtn) cBtn.onclick = () => h.callService("button", "press", { entity_id: eClear });

      const sendBtn = shadow.getElementById("idm-send");
      if (sendBtn) {
        sendBtn.onclick = () => {
          const val = (shadow.getElementById("idm-txt")?.value || "").trim();
          if (h.states[eDisplayMode]) h.callService("select", "select_option", { entity_id: eDisplayMode, option: "Display Text Field" });
          h.callService("text", "set_value", { entity_id: eDisplayText, value: val });
        };
      }
      const animSel = shadow.getElementById("idm-anim");
      if (animSel) animSel.onchange = (e) => h.callService("select", "select_option", { entity_id: eTextAnim, option: e.target.value });
      const tcmSel = shadow.getElementById("idm-tcm");
      if (tcmSel) tcmSel.onchange = (e) => h.callService("select", "select_option", { entity_id: eTextColorMode, option: e.target.value });
      const fontSel = shadow.getElementById("idm-font");
      if (fontSel) fontSel.onchange = (e) => h.callService("select", "select_option", { entity_id: eTextFont, option: e.target.value });
      const spdEl = shadow.getElementById("idm-spd");
      if (spdEl) {
        spdEl.onpointerdown = () => { isDragging = true; };
        spdEl.oninput = (e) => { isDragging = true; const l = shadow.getElementById("idm-spd-l"); if (l) l.textContent = e.target.value; };
        spdEl.onchange = (e) => { isDragging = false; h.callService("number", "set_value", { entity_id: eTextSpeed, value: Number(e.target.value) }); };
        spdEl.onpointerup = () => { setTimeout(() => { isDragging = false; }, 120); };
      }
      const szEl = shadow.getElementById("idm-sz");
      if (szEl) {
        szEl.onpointerdown = () => { isDragging = true; };
        szEl.oninput = (e) => { isDragging = true; const l = shadow.getElementById("idm-sz-l"); if (l) l.textContent = e.target.value; };
        szEl.onchange = (e) => { isDragging = false; h.callService("number", "set_value", { entity_id: eTextSize, value: Number(e.target.value) }); };
        szEl.onpointerup = () => { setTimeout(() => { isDragging = false; }, 120); };
      }
      shadow.querySelectorAll("[data-rgb]").forEach((b) => { b.onclick = () => h.callService("light", "turn_on", { entity_id: eLight, rgb_color: b.dataset.rgb.split(",").map(Number) }); });
      const cp = shadow.getElementById("idm-cpick");
      if (cp) cp.onchange = (e) => h.callService("light", "turn_on", { entity_id: eLight, rgb_color: hexToRgb(e.target.value) });
    };

    render();
  }

  function openLightPopup(initialHass, cfg) {
    if (!initialHass || !cfg || !cfg.entity) return;
    if (/idm_|idotmatrix/i.test(String(cfg.entity))) {
      return openIdotMatrixPopup(initialHass, cfg);
    }
    const old = document.getElementById("faewox-light-modal-host");
    if (old) old.remove();

    const getHass = () => document.querySelector("home-assistant")?.hass || initialHass;

    const host = document.createElement("div");
    host.id = "faewox-light-modal-host";
    const shadow = host.attachShadow({ mode: "open" });
    document.body.appendChild(host);

    let activeTab = "color";
    let targetId = cfg.entity;
    let isDragging = false;
    let lastSig = "";
    const opt = {}; // { [eid]: { on?, briPct?, effect?, preset?, until } }
    const setOpt = (eid, patch, ms = 3000) => {
      opt[eid] = Object.assign({}, opt[eid] || {}, patch, { until: Date.now() + ms });
    };
    const getOpt = (eid) => {
      const o = opt[eid];
      if (!o) return null;
      if (Date.now() > o.until) {
        delete opt[eid];
        return null;
      }
      return o;
    };

    const rawSegs = Array.isArray(cfg.segments) ? cfg.segments.filter(Boolean) : [];
    const segObjs = rawSegs
      .map((s) => (typeof s === "string" ? { entity: s, name: "" } : { entity: s.entity || s.entity_id || "", name: s.name || "" }))
      .filter((s) => s.entity);
    const segIds = segObjs.map((s) => s.entity);
    const segNameOf = (eid) => {
      const h = getHass();
      const found = segObjs.find((s) => s.entity === eid);
      return (found && found.name) || h.states[eid]?.attributes?.friendly_name || eid;
    };
    const presetEntity = cfg.preset_entity || "";

    const prevHtmlOv = document.documentElement.style.overflow;
    const prevBodyOv = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    const syncState = () => {
      if (isDragging) return;
      const h = getHass();
      const watch = [cfg.entity, ...segIds, presetEntity].filter(Boolean);
      const sig = watch
        .map((eid) => {
          const s = h.states[eid];
          const o = getOpt(eid);
          return `${eid}:${s?.state}|${s?.attributes?.brightness}|${s?.attributes?.effect}|${s?.attributes?.rgb_color}|${o?.on}|${o?.briPct}|${o?.effect}|${o?.preset}`;
        })
        .join(";");
      if (sig !== lastSig) {
        lastSig = sig;
        render();
      }
    };
    const pollT = setInterval(syncState, 400);

    const close = () => {
      clearInterval(pollT);
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = prevHtmlOv;
      document.body.style.overflow = prevBodyOv;
      host.remove();
    };
    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);

    const callLight = (svc, data, explicitTarget = null) => {
      const h = getHass();
      const baseId = explicitTarget || targetId;
      const d = Object.assign({}, data || {});
      const isColorOrFx = d.rgb_color != null || d.color_temp_kelvin != null || d.effect != null;
      // WLED master light doesn't accept rgb_color/effect directly when segments exist — fan out to all segments!
      const isMasterWithSegs = baseId === cfg.entity && segIds.length > 0;
      const targets = isMasterWithSegs && svc === "turn_on" && isColorOrFx ? segIds : [baseId];

      if (svc === "toggle") {
        const curOn = (getOpt(baseId)?.on ?? (h.states[baseId]?.state === "on"));
        const nextOn = !curOn;
        setOpt(baseId, { on: nextOn });
        if (isMasterWithSegs) {
          segIds.forEach((sid) => setOpt(sid, { on: nextOn }));
        }
      } else if (svc === "turn_off") {
        setOpt(baseId, { on: false });
        if (isMasterWithSegs) segIds.forEach((sid) => setOpt(sid, { on: false }));
      } else if (svc === "turn_on") {
        const patch = { on: true };
        if (d.brightness_pct != null) patch.briPct = Number(d.brightness_pct);
        if (d.effect != null) patch.effect = d.effect;
        if (isMasterWithSegs && isColorOrFx) {
          setOpt(cfg.entity, patch);
          if (h.states[cfg.entity]?.state !== "on") {
            h.callService("light", "turn_on", { entity_id: cfg.entity });
          }
        }
        targets.forEach((eid) => setOpt(eid, patch));
      }

      targets.forEach((eid) => {
        h.callService("light", svc, Object.assign({ entity_id: eid }, d));
      });
      lastSig = "";
      render();
    };

    const getEffState = (eid) => {
      const h = getHass();
      const s = h.states[eid];
      const o = getOpt(eid);
      const attrs = s?.attributes || {};
      const on = o?.on != null ? o.on : s?.state === "on";
      const haBri = attrs.brightness != null ? Math.round((attrs.brightness / 255) * 100) : on ? 100 : 0;
      const briPct = o?.briPct != null ? o.briPct : on ? haBri : 0;
      const effect = o?.effect != null ? o.effect : attrs.effect || "";
      return { s, attrs, on, briPct, effect };
    };

    const render = () => {
      const h = getHass();
      const { s: st, attrs, on, briPct } = getEffState(targetId);
      if (!st) return close();
      const fxSourceId =
        Array.isArray(attrs.effect_list) && attrs.effect_list.length
          ? targetId
          : segIds.find((sid) => Array.isArray(h.states[sid]?.attributes?.effect_list) && h.states[sid].attributes.effect_list.length) || targetId;
      const fxEff = getEffState(fxSourceId);
      const fxSourceAttrs = fxEff.attrs || attrs;
      const rgb = Array.isArray(attrs.rgb_color)
        ? attrs.rgb_color
        : Array.isArray(fxSourceAttrs.rgb_color)
        ? fxSourceAttrs.rgb_color
        : [34, 230, 245];
      const hex = rgbToHex(rgb);
      const effects = Array.isArray(fxSourceAttrs.effect_list) ? fxSourceAttrs.effect_list : [];
      const activeEffect = fxEff.effect || "";
      const presetSt = presetEntity ? h.states[presetEntity] : null;
      const activePreset = getOpt(presetEntity)?.preset ?? presetSt?.state ?? "";
      const presets = presetSt && Array.isArray(presetSt.attributes?.options) ? presetSt.attributes.options : [];
      const hasEffects = effects.length > 0 || presets.length > 0;
      const hasSegments = segObjs.length > 0;
      const title = cfg.name || attrs.friendly_name || cfg.entity;

      shadow.innerHTML = `
        <style>
          .ov {
            position: fixed; inset: 0; background: rgba(0,0,0,.68); backdrop-filter: blur(8px);
            display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 9999;
            overscroll-behavior: none; touch-action: none;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE;
          }
          .box {
            width: min(440px, 100%); max-height: 92dvh; overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y;
            background: #131417; border: 1px solid rgba(255,255,255,.12);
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
                <div class="sub">${on ? `Açık · %${briPct}` : "Kapalı"}${targetId !== cfg.entity ? ` · ${segNameOf(targetId)}` : hasSegments ? " · Tümü (Ana Işık)" : ""}</div>
              </div>
              <button class="xbtn" id="xbtn">✕</button>
            </div>

            <div class="bar-row">
              <button class="pwr" id="pwr" title="Aç / Kapat">⏻</button>
              <div class="slider-wrap">
                <div class="slider-lbl"><span>Parlaklık</span><strong id="bri-lbl">%${briPct}</strong></div>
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
                           ${presets.map((p) => `<button class="lbtn ${activePreset === p ? "on" : ""}" data-pre="${p}">${p}</button>`).join("")}
                         </div>`
                      : ""
                  }
                  ${
                    effects.length
                      ? `<div class="lbl">Işık Efektleri</div>
                         <div class="list">
                           ${effects.map((fx) => `<button class="lbtn ${activeEffect.toLowerCase() === String(fx).toLowerCase() ? "on" : ""}" data-fx="${fx}">${fx}</button>`).join("")}
                         </div>`
                      : ""
                  }
                `
                : `
                  <div class="lbl">Segmentler (İsme tıkla = Renk · Sürgü = Parlaklık)</div>
                  <div style="display:grid;gap:8px">
                    ${(() => {
                      const mEff = getEffState(cfg.entity);
                      return `<div style="background:#18191D;border:1px solid ${targetId === cfg.entity ? "rgba(34,230,245,.55)" : "rgba(255,255,255,.08)"};border-radius:12px;padding:8px 10px;display:grid;gap:6px">
                        <div style="display:flex;align-items:center;gap:6px">
                          <button type="button" data-seg="${cfg.entity}" style="flex:1;background:none;border:none;color:${targetId === cfg.entity ? "#22E6F5" : "#ECEDEE"};font-size:12.5px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:0;text-align:left">
                            <span>Tümü (Ana Işık)</span>
                            <span data-seglbl="${cfg.entity}" style="font-size:11px;color:#9AA0A6;font-weight:600">${mEff.on ? `%${mEff.briPct}` : "Kapalı"}</span>
                          </button>
                          <button type="button" data-segtog="${cfg.entity}" style="width:30px;height:28px;border-radius:8px;border:1px solid rgba(255,255,255,.10);background:${mEff.on ? "rgba(34,230,245,.18)" : "#1F2125"};color:${mEff.on ? "#22E6F5" : "#8B919A"};cursor:pointer;font-size:14px;flex:none;display:grid;place-items:center" title="Aç / Kapat">⏻</button>
                        </div>
                        <input type="range" min="1" max="100" value="${Math.max(1, mEff.briPct)}" data-segbri="${cfg.entity}" style="width:100%;height:6px;accent-color:#22E6F5;cursor:pointer" />
                      </div>`;
                    })()}
                    ${segObjs
                      .map((so) => {
                        const sEff = getEffState(so.entity);
                        const sRgb = Array.isArray(sEff.attrs?.rgb_color) ? rgbToHex(sEff.attrs.rgb_color) : "#F59E0B";
                        const nm = segNameOf(so.entity);
                        return `<div style="background:#18191D;border:1px solid ${targetId === so.entity ? "rgba(34,230,245,.55)" : "rgba(255,255,255,.08)"};border-radius:12px;padding:8px 10px;display:grid;gap:6px">
                          <div style="display:flex;align-items:center;gap:6px">
                            <button type="button" data-seg="${so.entity}" style="flex:1;background:none;border:none;color:${targetId === so.entity ? "#22E6F5" : "#ECEDEE"};font-size:12.5px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0;text-align:left;min-width:0">
                              <span style="display:inline-flex;align-items:center;gap:7px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                                <span style="width:9px;height:9px;border-radius:50%;flex:none;background:${sEff.on ? sRgb : "#475569"};box-shadow:${sEff.on ? `0 0 7px ${sRgb}` : "none"}"></span>
                                <span style="overflow:hidden;text-overflow:ellipsis">${nm}</span>
                              </span>
                              <span data-seglbl="${so.entity}" style="font-size:11px;color:#9AA0A6;font-weight:600;flex:none">${sEff.on ? `%${sEff.briPct}` : "Kapalı"}</span>
                            </button>
                            <button type="button" data-segtog="${so.entity}" style="width:30px;height:28px;border-radius:8px;border:1px solid rgba(255,255,255,.10);background:${sEff.on ? "rgba(34,230,245,.18)" : "#1F2125"};color:${sEff.on ? "#22E6F5" : "#8B919A"};cursor:pointer;font-size:14px;flex:none;display:grid;place-items:center" title="Aç / Kapat">⏻</button>
                          </div>
                          <input type="range" min="1" max="100" value="${Math.max(1, sEff.briPct)}" data-segbri="${so.entity}" style="width:100%;height:6px;accent-color:${sEff.on ? sRgb : "#64748B"};cursor:pointer" />
                        </div>`;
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
      const briEl = shadow.getElementById("bri");
      const briLbl = shadow.getElementById("bri-lbl");
      briEl.onpointerdown = () => { isDragging = true; };
      briEl.oninput = (e) => {
        isDragging = true;
        if (briLbl) briLbl.textContent = `%${e.target.value}`;
      };
      briEl.onchange = (e) => {
        isDragging = false;
        callLight("turn_on", { brightness_pct: Number(e.target.value) });
      };
      briEl.onpointerup = () => { setTimeout(() => { isDragging = false; }, 120); };
      shadow.querySelectorAll("[data-t]").forEach((b) => { b.onclick = () => { activeTab = b.dataset.t; render(); }; });
      shadow.querySelectorAll("[data-k]").forEach((b) => { b.onclick = () => callLight("turn_on", { color_temp_kelvin: Number(b.dataset.k) }); });
      shadow.querySelectorAll("[data-rgb]").forEach((b) => { b.onclick = () => callLight("turn_on", { rgb_color: b.dataset.rgb.split(",").map(Number) }); });
      const cpick = shadow.getElementById("cpick");
      if (cpick) cpick.onchange = (e) => callLight("turn_on", { rgb_color: hexToRgb(e.target.value) });
      shadow.querySelectorAll("[data-segtog]").forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          callLight("toggle", null, b.dataset.segtog);
        };
      });
      shadow.querySelectorAll("[data-segbri]").forEach((inp) => {
        const eid = inp.dataset.segbri;
        const lbl = shadow.querySelector(`[data-seglbl="${eid}"]`);
        inp.onpointerdown = (e) => { e.stopPropagation(); isDragging = true; };
        inp.oninput = (e) => {
          e.stopPropagation();
          isDragging = true;
          if (lbl) lbl.textContent = `%${e.target.value}`;
        };
        inp.onchange = (e) => {
          e.stopPropagation();
          isDragging = false;
          callLight("turn_on", { brightness_pct: Number(e.target.value) }, eid);
        };
        inp.onpointerup = () => { setTimeout(() => { isDragging = false; }, 120); };
      });
      shadow.querySelectorAll("[data-fx]").forEach((b) => { b.onclick = () => callLight("turn_on", { effect: b.dataset.fx }); });
      shadow.querySelectorAll("[data-pre]").forEach((b) => {
        b.onclick = () => {
          const h = getHass();
          const chosen = b.dataset.pre;
          setOpt(presetEntity, { preset: chosen });
          h.callService("select", "select_option", { entity_id: presetEntity, option: chosen });
          lastSig = "";
          render();
        };
      });
      shadow.querySelectorAll("[data-seg]").forEach((b) => { b.onclick = () => { targetId = b.dataset.seg; activeTab = "color"; render(); }; });
    };

    render();
  }

  window.__FAEWOX_OPEN_LIGHT_POPUP = openLightPopup;

  // =========================================================================
  // Bilingual i18n Engine (TR / EN) + Shared Accordion & Chip Builder Helpers
  // =========================================================================
  function getLang(hass) {
    const serverLang = hass?.states?.["sensor.faewox_ev_gucu"]?.attributes?.language;
    if (serverLang === "tr" || serverLang === "en") return serverLang;
    try {
      const saved = localStorage.getItem("faewox_lang");
      if (saved === "tr" || saved === "en") return saved;
    } catch (_) {}
    if (serverLang === "auto") {
      const hl = String(hass?.language || "").toLowerCase();
      return hl.startsWith("en") ? "en" : "tr";
    }
    return "tr";
  }

  function L(tr, en, hass) {
    return getLang(hass) === "en" ? en : tr;
  }

  window.__FAEWOX_GET_LANG = getLang;
  window.__FAEWOX_SET_LANG = (lang) => {
    try {
      if (lang === "auto") localStorage.removeItem("faewox_lang");
      else localStorage.setItem("faewox_lang", lang);
    } catch (_) {}
    window.dispatchEvent(new CustomEvent("faewox-lang-changed", { detail: { lang } }));
  };

  function relTimeTr(iso, hass) {
    if (!iso) return "";
    const en = getLang(hass) === "en";
    const diff = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diff < 60) return en ? "just now" : "az önce";
    const m = Math.floor(diff / 60);
    if (m < 60) return en ? `${m}m ago` : `${m} dk önce`;
    const h = Math.floor(m / 60);
    if (h < 24) return en ? `${h}h ago` : `${h} sa önce`;
    const d = Math.floor(h / 24);
    return en ? `${d}d ago` : `${d} gün önce`;
  }

  const ACCORDION_CSS = `
    .wrap { display: grid; gap: 10px; padding: 6px 0; font-family: inherit; color: var(--primary-text-color, #ECEDEE); }
    details.acc {
      background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.09);
      border-radius: 14px; overflow: visible;
    }
    details.acc summary {
      list-style: none; cursor: pointer; padding: 11px 13px; display: flex; align-items: center; justify-content: space-between;
      font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: #DE541E; user-select: none;
    }
    details.acc summary::-webkit-details-marker { display: none; }
    details.acc summary::after { content: "▾"; font-size: 13px; color: #8B919A; transition: transform .15s; }
    details.acc[open] summary::after { transform: rotate(180deg); color: #DE541E; }
    .acc-body { padding: 0 13px 13px; display: grid; gap: 10px; border-top: 1px solid rgba(255,255,255,.06); padding-top: 11px; }
    .g2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    label.fld { display: grid; gap: 5px; font-size: 12px; font-weight: 600; color: var(--secondary-text-color, #9aa0a6); }
    select, input[type="text"], input[type="number"] {
      height: 36px; padding: 0 10px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14);
      background: var(--card-background-color, #18191D); color: var(--primary-text-color, #fff); font-size: 13px; width: 100%; box-sizing: border-box;
    }
    .row { display: flex; align-items: center; gap: 8px; }
    .pv { width: 36px; height: 36px; border-radius: 10px; background: #18191D; border: 1px solid rgba(255,255,255,.12); display: grid; place-items: center; flex: none; }
    .pv svg { width: 22px; height: 22px; display: block; }
    input[type="color"] { width: 42px; height: 36px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: #18191D; padding: 3px; cursor: pointer; flex: none; }
    .chk { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; color: var(--primary-text-color, #ECEDEE); }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 4px; }
    .chip {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px; border-radius: 9px;
      background: rgba(222,84,30,.15); border: 1px solid rgba(222,84,30,.38); font-size: 11.5px; font-weight: 600; color: #ECEDEE;
    }
    .chip button { background: none; border: none; color: #F87171; cursor: pointer; font-weight: 800; padding: 0; font-size: 13px; line-height: 1; }
    .sub-box { background: rgba(0,0,0,.22); border: 1px solid rgba(255,255,255,.08); border-radius: 12px; padding: 10px; display: grid; gap: 8px; }
    .sub-hd { display: flex; align-items: center; justify-content: space-between; font-size: 11.5px; font-weight: 700; color: #D8DCE2; }
    .btn-sm {
      height: 30px; padding: 0 11px; border-radius: 9px; border: 1px solid rgba(255,255,255,.14);
      background: #1B1D22; color: #ECEDEE; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .btn-sm.pri { background: rgba(222,84,30,.2); border-color: rgba(222,84,30,.55); color: #DE541E; }
    .btn-sm.del { background: rgba(239,68,68,.14); border-color: rgba(239,68,68,.4); color: #F87171; height: 24px; padding: 0 8px; font-size: 11px; }
    .hint { font-size: 11px; color: #8B919A; line-height: 1.4; }
  `;

  function renderChipSelectorHtml(idPrefix, label, selectedList, optionsMap, addPlaceholder) {
    const sel = Array.isArray(selectedList) ? selectedList : [];
    const available = Object.entries(optionsMap).filter(([k]) => !sel.includes(k));
    return `
      <label class="fld">${label}
        <div class="chips">
          ${
            sel.length
              ? sel
                  .map(
                    (k) =>
                      `<span class="chip">${optionsMap[k] || k}<button type="button" data-rm-${idPrefix}="${k}">×</button></span>`
                  )
                  .join("")
              : `<span class="hint">—</span>`
          }
        </div>
        ${
          available.length
            ? `<select id="add_${idPrefix}">
                <option value="">${addPlaceholder}</option>
                ${available.map(([k, lbl]) => `<option value="${k}">${lbl}</option>`).join("")}
              </select>`
            : ""
        }
      </label>
    `;
  }

  function bindChipSelector(root, idPrefix, getList, onChange) {
    const addEl = root.getElementById(`add_${idPrefix}`);
    if (addEl) {
      addEl.onchange = (e) => {
        const val = e.target.value;
        if (!val) return;
        const cur = Array.isArray(getList()) ? [...getList()] : [];
        if (!cur.includes(val)) cur.push(val);
        onChange(cur);
      };
    }
    root.querySelectorAll(`[data-rm-${idPrefix}]`).forEach((btn) => {
      btn.onclick = () => {
        const rmKey = btn.getAttribute(`data-rm-${idPrefix}`);
        const cur = Array.isArray(getList()) ? getList().filter((x) => x !== rmKey) : [];
        onChange(cur);
      };
    });
  }

  // =========================================================================
  // Universal Smart Tile Card (`custom:faewox-light-tile-card`) + Accordion Editor
  // 3 Clean Modes: light (Işık) | button (Buton: Pop-up/Kapı/Priz/Pil) | appliance (Beyaz Eşya)
  // =========================================================================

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
      return this._config?.compact ? 1 : 2;
    }

    getGridOptions() {
      const cmp = Boolean(this._config?.compact);
      if (cmp) return { columns: 3, min_columns: 2 };
      return {
        columns: 3,
        min_columns: 2,
        rows: 2,
        min_rows: 2,
      };
    }

    _detectMode() {
      const cfg = this._config;
      if (cfg.mode && cfg.mode !== "auto") {
        if (cfg.mode === "washer") return "appliance";
        if (cfg.mode === "navigate") return "button";
        return cfg.mode;
      }
      const eid = cfg.entity || "";
      if (cfg.tap_action === "navigate" && !eid) return "button";
      if (eid.startsWith("climate.")) return "climate";
      if (eid.includes("camasir") || eid.includes("bulasik") || eid.includes("washer") || eid.includes("_durumu")) return "appliance";
      if (cfg.cost_entity || eid.includes("ev_gucu") || eid.includes("_power")) return "energy";
      if (eid.startsWith("binary_sensor.") || eid.includes("pil") || Array.isArray(cfg.count_entities)) return "button";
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
      const en = getLang(this._hass) === "en";
      const st = this._hass && cfg.entity ? this._hass.states[cfg.entity] : null;
      const attrs = (st && st.attributes) || {};
      const name = cfg.name || attrs.friendly_name || cfg.entity || (en ? "Tile" : "Karo");

      let active = false;
      let statusText = "";
      let borderCol = "rgba(255,255,255,0.08)";
      let bgCol = "#18191D";
      let spin = false;
      let badgeHtml = "";
      const hasCustomStates = Array.isArray(cfg.display_states);
      const dispStates = hasCustomStates ? cfg.display_states : null;
      const pSt = cfg.power_entity && this._hass ? this._hass.states[cfg.power_entity] : null;
      const watts = pSt && !Number.isNaN(Number(pSt.state)) ? Math.round(Number(pSt.state)) : Math.round(Number(attrs.power_w || 0));
      const rt = st?.last_changed ? relTimeTr(st.last_changed, this._hass) : "";

      if (mode === "appliance") {
        const state = st ? st.state : "idle";
        const stateLbl =
          state === "running"
            ? en ? "Running" : "Çalışıyor"
            : state === "done"
            ? en ? "Done · Empty" : "Bitti · Boşalt"
            : en ? "Idle" : "Boş";
        if (state === "running") {
          active = true;
          spin = true;
          borderCol = "rgba(34,230,245,0.65)";
          bgCol = "rgba(34,230,245,0.10)";
          badgeHtml = `<span class="bdg run">${en ? "Running" : "Çalışıyor"}</span>`;
        } else if (state === "done") {
          active = true;
          borderCol = "rgba(45,212,167,0.65)";
          bgCol = "rgba(45,212,167,0.11)";
          badgeHtml = `<span class="bdg done">${en ? "Done" : "Bitti"}</span>`;
        } else {
          active = false;
        }
        const list = dispStates || (state === "running" ? ["power", "duration"] : state === "done" ? ["state"] : ["state", "power"]);
        const parts = [];
        for (const k of list) {
          if (k === "state") parts.push(stateLbl);
          else if (k === "power") parts.push(`${watts} W`);
          else if (k === "duration" && attrs.duration_min) parts.push(`${attrs.duration_min} ${en ? "min" : "dk"}`);
          else if (k === "last_changed" && rt) parts.push(rt);
        }
        statusText = parts.join(" · ");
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
        badgeHtml = `<span class="bdg ${heating ? "heat" : ""}">${hvac === "heat" ? (en ? "Heating" : "Isıtıyor") : hvac === "off" ? (en ? "Off" : "Kapalı") : hvac}</span>`;
      } else if (mode === "energy") {
        const w = st && !Number.isNaN(Number(st.state)) ? Math.round(Number(st.state)) : 0;
        const cSt = cfg.cost_entity && this._hass ? this._hass.states[cfg.cost_entity] : null;
        const cost = cSt && !Number.isNaN(Number(cSt.state)) ? Number(cSt.state).toFixed(2).replace(".", ",") : null;
        const unit = cSt?.attributes?.unit_of_measurement || "₺";
        active = w > 0;
        borderCol = "rgba(34,230,245,0.45)";
        bgCol = "linear-gradient(145deg, rgba(34,230,245,0.10), rgba(217,70,239,0.08))";
        statusText = `${w} W${cost != null ? ` · ${cost} ${unit}` : ""}`;
      } else if (mode === "button") {
        active = true;
        borderCol = "rgba(255,255,255,0.10)";
        bgCol = "#18191D";
        const hasCnt = Array.isArray(cfg.count_entities) && cfg.count_entities.length && this._hass;
        const total = hasCnt ? cfg.count_entities.length : 0;
        const onCount = hasCnt
          ? cfg.count_entities.filter((eid) => {
              const s = this._hass.states[eid]?.state;
              return s === "on" || s === "open" || s === "home";
            }).length
          : 0;
        const offCount = total - onCount;
        const isBat = st && !Number.isNaN(Number(st.state)) && String(cfg.entity || "").includes("pil");
        const lowNum = isBat ? Number(st.state) : 0;
        const isBin = Boolean(st && String(cfg.entity || "").startsWith("binary_sensor."));
        const isOpen = st && (st.state === "on" || st.state === "open" || st.state === "home");

        if (hasCnt) {
          active = onCount > 0;
          borderCol = onCount > 0 ? "rgba(16,185,129,0.52)" : "rgba(255,255,255,0.10)";
          bgCol = onCount > 0 ? "rgba(16,185,129,0.09)" : "#18191D";
          badgeHtml = `<span class="bdg ${onCount > 0 ? "done" : ""}">${onCount}/${total}</span>`;
        } else if (isBat) {
          borderCol = "rgba(45,212,167,0.48)";
          bgCol = "rgba(45,212,167,0.08)";
          if (lowNum > 0) badgeHtml = `<span class="bdg warn">⚠ ${lowNum}</span>`;
        } else if (isBin) {
          active = Boolean(isOpen);
          borderCol = isOpen ? "rgba(249,115,22,0.65)" : "rgba(45,212,167,0.32)";
          bgCol = isOpen ? "rgba(249,115,22,0.11)" : "#18191D";
        } else if (st) {
          active = Boolean(isOpen || st.state !== "off");
        }

        const defaultList = hasCnt
          ? ["count"]
          : isBat
          ? ["low_battery"]
          : isBin
          ? ["state", "last_changed"]
          : st
          ? ["state"]
          : [];
        const list = dispStates || defaultList;
        const parts = [];
        for (const k of list) {
          if (k === "count" && hasCnt) {
            parts.push(en ? `${onCount} On · ${offCount} Off` : `${onCount} Açık · ${offCount} Kapalı`);
          } else if (k === "low_battery" && isBat) {
            parts.push(lowNum > 0 ? (en ? `${lowNum} Low` : `${lowNum} Düşük`) : en ? "All Good" : "Tümü İyi");
          } else if (k === "state" && st && st.state !== "unknown" && st.state !== "unavailable") {
            const s = st.state;
            parts.push(
              s === "on" || s === "open"
                ? en ? "Open" : "Açık"
                : s === "off" || s === "closed"
                ? en ? "Closed" : "Kapalı"
                : s
            );
          } else if (k === "last_changed" && rt) {
            parts.push(rt);
          } else if (k === "power") {
            parts.push(`${watts} W`);
          } else if (k === "cost" && cfg.cost_entity && this._hass?.states[cfg.cost_entity]) {
            const cSt = this._hass.states[cfg.cost_entity];
            if (!Number.isNaN(Number(cSt.state))) {
              parts.push(`${Number(cSt.state).toFixed(2).replace(".", ",")} ${cSt.attributes?.unit_of_measurement || "₺"}`);
            }
          }
        }
        statusText = parts.length ? parts.join(" · ") : !hasCustomStates && !st ? (en ? "Open" : "Aç") : "";
      } else {
        // light / switch / cover
        active = Boolean(st && (st.state === "on" || st.state === "open"));
        const briPct = active && attrs.brightness != null ? Math.round((attrs.brightness / 255) * 100) : null;
        const rgb = active && Array.isArray(attrs.rgb_color) ? attrs.rgb_color : [34, 230, 245];
        borderCol = active ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.52)` : "rgba(255,255,255,0.07)";
        bgCol = active ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.11)` : "#18191D";
        const list = dispStates || ["brightness", "state"];
        const parts = [];
        for (const k of list) {
          if (k === "brightness" && active && briPct != null) {
            parts.push(en ? `${briPct}%` : `%${briPct}`);
          } else if (k === "state") {
            if (!(active && list.includes("brightness") && briPct != null && !hasCustomStates)) {
              parts.push(active ? (en ? "On" : "Açık") : en ? "Off" : "Kapalı");
            }
          } else if (k === "color" && active) {
            if (Array.isArray(attrs.rgb_color)) parts.push(rgbToHex(attrs.rgb_color[0], attrs.rgb_color[1], attrs.rgb_color[2]).toUpperCase());
            else if (attrs.color_temp_kelvin) parts.push(`${attrs.color_temp_kelvin}K`);
          } else if (k === "last_changed" && rt) {
            parts.push(rt);
          } else if (k === "power" && cfg.power_entity) {
            parts.push(`${watts} W`);
          }
        }
        statusText = parts.join(" · ");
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
      const cmp = Boolean(cfg.compact);

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; height: 100%; }
          @keyframes faewox-drum-only {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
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
            position: relative; height: ${cmp ? "78px" : "100%"}; box-sizing: border-box;
            user-select: none; -webkit-user-select: none; cursor: pointer;
            background: ${bgCol}; border: 1.5px solid ${borderCol}; border-radius: ${cmp ? "15px" : "17px"};
            padding: ${cmp ? "7px 5px" : "10px 6px"}; display: flex; flex-direction: column; align-items: center; justify-content: center;
            gap: ${cmp ? "3px" : "4px"}; text-align: center; min-height: ${cmp ? "78px" : "82px"}; transition: transform .12s, border-color .2s, background .2s;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
          }
          ${cmp ? `.ic{width:25px!important;height:25px!important;} .nm{font-size:11.5px!important;line-height:1.18;} .st{font-size:10.5px!important;line-height:1.12;}` : ""}
          .tile:hover { border-color: rgba(255,255,255,0.22); }
          .tile:active { transform: scale(.96); }
          .bdg {
            position: absolute; top: 5px; right: 5px; font-size: 9px; font-weight: 700;
            padding: 2px 5px; border-radius: 99px; background: rgba(255,255,255,.08); color: #B3B7BE;
            max-width: calc(100% - 10px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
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
            ${!spin && active && mode === "light" ? "animation: faewox-glow-breathe 3.2s ease-in-out infinite;" : ""}
          }
          .ic svg { width: 100%; height: 100%; display: block; }
          ${
            spin
              ? `.ic svg > path:last-of-type { transform-box: view-box; transform-origin: 24px 28.5px; animation: faewox-drum-only 1.25s linear infinite; }`
              : ""
          }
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
      const en = getLang(this._hass) === "en";
      const allEnts = this._hass ? Object.keys(this._hass.states).sort() : [];
      const rawMode = c.mode || "auto";
      const normMode = rawMode === "washer" ? "appliance" : rawMode === "navigate" ? "button" : rawMode;
      const effMode =
        normMode !== "auto"
          ? normMode
          : String(c.entity || "").includes("camasir") || String(c.entity || "").includes("bulasik") || String(c.entity || "").includes("_durumu")
          ? "appliance"
          : String(c.entity || "").startsWith("binary_sensor.") || String(c.entity || "").includes("pil") || Array.isArray(c.count_entities) || c.tap_action === "navigate"
          ? "button"
          : "light";

      const tap = c.tap_action || "toggle";
      const hold = c.hold_action || "popup";
      const bMode = c.badge_mode || "auto";
      const icPrev = resolveSvg(c.icon || "faewox:lightbulb");

      const stateOptionsByMode = {
        light: {
          brightness: en ? "Brightness (%)" : "Parlaklık (%)",
          state: en ? "State (On / Off)" : "Durum (Açık / Kapalı)",
          color: en ? "Color / Kelvin" : "Renk / Kelvin",
          last_changed: en ? "Last Changed (5m ago)" : "Son Değişim (5 dk önce)",
          power: en ? "Power (W)" : "Güç (W)",
        },
        button: {
          state: en ? "State (Open / Closed / Value)" : "Durum (Açık / Kapalı / Değer)",
          last_changed: en ? "Last Changed (5m ago)" : "Son Değişim (5 dk önce)",
          count: en ? "On / Off Counter (6 On · 0 Off)" : "Açık / Kapalı Sayacı (6 Açık · 0 Kapalı)",
          low_battery: en ? "Low Battery Summary" : "Düşük Pil Özeti (1 Düşük / Tümü İyi)",
          power: en ? "Power (W)" : "Güç (W)",
          cost: en ? "Daily Cost (₺)" : "Günlük Maliyet (₺)",
        },
        appliance: {
          state: en ? "Status (Running / Done / Idle)" : "Durum (Çalışıyor / Bitti / Boş)",
          power: en ? "Power (W)" : "Güç (W)",
          duration: en ? "Elapsed Duration (min)" : "Çalışma Süresi (dk)",
          last_changed: en ? "Last Changed" : "Son Değişim",
        },
      };
      const curStateOpts = stateOptionsByMode[effMode] || stateOptionsByMode.button;
      const defaultStates =
        effMode === "appliance"
          ? ["state", "power", "duration"]
          : effMode === "light"
          ? ["brightness", "state"]
          : Array.isArray(c.count_entities) && c.count_entities.length
          ? ["count"]
          : String(c.entity || "").includes("pil")
          ? ["low_battery"]
          : String(c.entity || "").startsWith("binary_sensor.")
          ? ["state", "last_changed"]
          : ["state"];
      const selStates = Array.isArray(c.display_states) ? c.display_states : defaultStates;

      this.shadowRoot.innerHTML = `
        <style>${ACCORDION_CSS}</style>
        <div class="wrap">
          <details class="acc" open>
            <summary>${en ? "1. Core & Card Type" : "1. Temel & Kart Tipi"}</summary>
            <div class="acc-body">
              <div class="g2">
                <label class="fld">${en ? "Tile Type" : "Karo Tipi"}
                  <select id="mode">
                    <option value="auto" ${normMode === "auto" ? "selected" : ""}>${en ? "Auto" : "Otomatik"}</option>
                    <option value="light" ${normMode === "light" ? "selected" : ""}>${en ? "Light / Switch" : "Işık"}</option>
                    <option value="button" ${normMode === "button" ? "selected" : ""}>${en ? "Button (Pop-up / Door / Plugs / Battery)" : "Buton (Pop-up / Kapı / Priz / Pil)"}</option>
                    <option value="appliance" ${normMode === "appliance" ? "selected" : ""}>${en ? "Appliance (Washer / Dishwasher)" : "Beyaz Eşya (Çamaşır / Bulaşık)"}</option>
                  </select>
                </label>
                <label class="fld">${en ? "Entity" : "Varlık (Entity)"}
                  <select id="entity">
                    <option value="">${en ? "None (Pop-up only)" : "Yok (Sadece Pop-up)"}</option>
                    ${allEnts.map((e) => `<option value="${e}" ${c.entity === e ? "selected" : ""}>${e}</option>`).join("")}
                  </select>
                </label>
              </div>
              <div class="g2">
                <label class="fld">${en ? "Title" : "Başlık Adı"}<input id="name" type="text" value="${c.name || ""}" placeholder="${en ? "Auto" : "Otomatik"}" /></label>
                <label class="fld">${en ? "Accent Color (empty = auto)" : "Özel Vurgu Rengi (boş = otomatik)"}
                  <div class="row">
                    <input id="accent_color_pick" type="color" value="${/^#[0-9a-fA-F]{6}$/.test(c.accent_color || "") ? c.accent_color : "#DE541E"}" />
                    <input id="accent_color" type="text" value="${c.accent_color || ""}" placeholder="${en ? "Auto" : "Otomatik"}" />
                  </div>
                </label>
              </div>
              <label class="fld">${en ? "Icon (type to search 1,751 icons)" : "İkon (yazarak 1.751 ikon arasında ara)"}
                <div class="row">
                  <div class="pv">${icPrev || `<ha-icon icon="${c.icon || "mdi:lightbulb"}" style="--mdc-icon-size:20px"></ha-icon>`}</div>
                  <input id="icon" type="text" value="${c.icon || "faewox:lightbulb"}" placeholder="faewox:ceiling-light" />
                </div>
              </label>
              <label class="chk"><input id="compact" type="checkbox" ${c.compact ? "checked" : ""} /> ${en ? "Compact Mode (Mobile / Kiosk)" : "Kompakt Görünüm (Mobil / Kiosk)"}</label>
            </div>
          </details>

          <details class="acc" open>
            <summary>${en ? "2. Subtitle States & Info" : "2. Alt Durum & Bilgiler"}</summary>
            <div class="acc-body">
              ${renderChipSelectorHtml(
                "dstate",
                en ? "Displayed Subtitle Info (click × to remove)" : "Kart Altında Gösterilecek Bilgiler (çıkarmak için ×)",
                selStates,
                curStateOpts,
                en ? "+ Add Info..." : "+ Bilgi Ekle..."
              )}
              ${
                effMode === "appliance" || selStates.includes("power")
                  ? `<label class="fld">${en ? "Power Sensor (W)" : "Güç Sensörü (W)"}
                      <select id="power_entity">
                        <option value="">${en ? "None" : "Yok"}</option>
                        ${allEnts.filter((e) => e.startsWith("sensor.")).map((e) => `<option value="${e}" ${c.power_entity === e ? "selected" : ""}>${e}</option>`).join("")}
                      </select>
                    </label>`
                  : ""
              }
              ${
                selStates.includes("cost")
                  ? `<label class="fld">${en ? "Cost Sensor" : "Maliyet Sensörü"}
                      <select id="cost_entity">
                        <option value="">${en ? "None" : "Yok"}</option>
                        ${allEnts.filter((e) => e.startsWith("sensor.")).map((e) => `<option value="${e}" ${c.cost_entity === e ? "selected" : ""}>${e}</option>`).join("")}
                      </select>
                    </label>`
                  : ""
              }
            </div>
          </details>

          <details class="acc">
            <summary>${en ? "3. Tap & Hold Actions" : "3. Tıklama & Pop-up Eylemleri"}</summary>
            <div class="acc-body">
              <div class="g2">
                <label class="fld">${en ? "Tap Action" : "Tek Tıklama"}
                  <select id="tap_action">
                    <option value="toggle" ${tap === "toggle" ? "selected" : ""}>${en ? "Toggle" : "Aç / Kapat"}</option>
                    <option value="popup" ${tap === "popup" ? "selected" : ""}>${en ? "Light Studio Popup" : "Işık Penceresi"}</option>
                    <option value="navigate" ${tap === "navigate" ? "selected" : ""}>${en ? "Navigate / Pop-up (#hash)" : "Pop-up / Adrese Git (#hash)"}</option>
                    <option value="more-info" ${tap === "more-info" ? "selected" : ""}>${en ? "HA More-Info" : "HA Cihaz Penceresi"}</option>
                  </select>
                </label>
                <label class="fld">${en ? "Hold Action" : "Basılı Tutma"}
                  <select id="hold_action">
                    <option value="popup" ${hold === "popup" ? "selected" : ""}>${en ? "Light Studio Popup" : "Işık Penceresi"}</option>
                    <option value="more-info" ${hold === "more-info" ? "selected" : ""}>${en ? "HA More-Info" : "HA Cihaz Penceresi"}</option>
                    <option value="toggle" ${hold === "toggle" ? "selected" : ""}>${en ? "Toggle" : "Aç / Kapat"}</option>
                    <option value="navigate" ${hold === "navigate" ? "selected" : ""}>${en ? "Navigate / Pop-up" : "Pop-up / Adrese Git"}</option>
                    <option value="none" ${hold === "none" ? "selected" : ""}>${en ? "None" : "Yok"}</option>
                  </select>
                </label>
              </div>
              ${
                effMode !== "appliance"
                  ? `<label class="fld">${en ? "Pop-up / Navigation Path (#tv-unitesi, #prizler)" : "Pop-up / Adres Yolu (#tv-unitesi, #prizler)"}
                      <input id="navigation_path" type="text" value="${c.navigation_path || ""}" placeholder="#prizler" />
                    </label>`
                  : ""
              }
            </div>
          </details>

          <details class="acc">
            <summary>${en ? "4. Top-Right Badge (Global)" : "4. Sağ Üst Rozet (Global)"}</summary>
            <div class="acc-body">
              <div class="g2">
                <label class="fld">${en ? "Badge Mode" : "Sağ Üst Rozet Tipi"}
                  <select id="badge_mode">
                    <option value="auto" ${bMode === "auto" ? "selected" : ""}>${en ? "Auto" : "Otomatik"}</option>
                    <option value="presence" ${bMode === "presence" ? "selected" : ""}>${en ? "Presence / Motion Icon" : "Hareket / Presence İkonu"}</option>
                    <option value="count" ${bMode === "count" ? "selected" : ""}>${en ? "On / Total Counter" : "Açık / Toplam Sayacı"}</option>
                    <option value="value" ${bMode === "value" ? "selected" : ""}>${en ? "Custom Sensor Value / Alert" : "Özel Sensör Değeri / Uyarı"}</option>
                    <option value="none" ${bMode === "none" ? "selected" : ""}>${en ? "Hidden" : "Gizle"}</option>
                  </select>
                </label>
                <label class="fld">${en ? "Badge Color (empty = auto)" : "Rozet Rengi (boş = otomatik)"}
                  <div class="row">
                    <input id="badge_color_pick" type="color" value="${/^#[0-9a-fA-F]{6}$/.test(c.badge_color || "") ? c.badge_color : "#DE541E"}" />
                    <input id="badge_color" type="text" value="${c.badge_color || ""}" placeholder="${en ? "Auto" : "Otomatik"}" />
                  </div>
                </label>
              </div>
              ${
                bMode === "presence" || (bMode === "auto" && (effMode === "button" || c.secondary_entity))
                  ? `<div class="g2">
                      <label class="fld">${en ? "Presence / Motion Sensor" : "Hareket / Presence Sensörü"}
                        <select id="secondary_entity">
                          <option value="">${en ? "None" : "Yok"}</option>
                          ${allEnts.filter((e) => e.startsWith("binary_sensor.")).map((e) => `<option value="${e}" ${c.secondary_entity === e ? "selected" : ""}>${e}</option>`).join("")}
                        </select>
                      </label>
                      <label class="fld">${en ? "Presence Icon" : "Presence İkonu"}
                        <input id="secondary_icon" type="text" value="${c.secondary_icon || "mdi:motion-sensor"}" placeholder="mdi:motion-sensor" />
                      </label>
                    </div>`
                  : ""
              }
              ${
                bMode === "value" || bMode === "auto"
                  ? `<div class="g2">
                      <label class="fld">${en ? "Badge Value Sensor" : "Rozet Değer Sensörü"}
                        <select id="badge_entity">
                          <option value="">${en ? "Use Main Entity" : "Ana Varlığı Kullan"}</option>
                          ${allEnts.map((e) => `<option value="${e}" ${c.badge_entity === e ? "selected" : ""}>${e}</option>`).join("")}
                        </select>
                      </label>
                      <label class="fld">${en ? "Badge Icon" : "Rozet İkonu"}
                        <input id="badge_icon" type="text" value="${c.badge_icon || ""}" placeholder="mdi:alert" />
                      </label>
                    </div>`
                  : ""
              }
              ${
                bMode === "count" || (bMode === "auto" && Array.isArray(c.count_entities)) || selStates.includes("count")
                  ? `<label class="fld">${en ? "Counter Entities" : "Sayaç Varlıkları"} (${Array.isArray(c.count_entities) ? c.count_entities.length : 0})
                      <div class="chips">
                        ${(Array.isArray(c.count_entities) ? c.count_entities : [])
                          .map((eid) => `<span class="chip">${eid}<button type="button" data-rm-cnt="${eid}">×</button></span>`)
                          .join("")}
                      </div>
                      <select id="add_count_entity">
                        <option value="">${en ? "+ Add Counter Entity..." : "+ Sayaç Varlığı Ekle..."}</option>
                        ${allEnts
                          .filter((e) => e.startsWith("switch.") || e.startsWith("light.") || e.startsWith("binary_sensor.") || e.startsWith("cover."))
                          .map((e) => `<option value="${e}">${e}</option>`)
                          .join("")}
                      </select>
                    </label>`
                  : ""
              }
            </div>
          </details>
        </div>
      `;

      const bindSel = (id) => {
        const el = this.shadowRoot.getElementById(id);
        if (el) el.onchange = (e) => this._emit({ [id]: e.target.value });
      };
      ["entity", "mode", "tap_action", "hold_action", "badge_mode", "secondary_entity", "badge_entity", "power_entity", "cost_entity"].forEach(bindSel);
      ["name", "icon", "accent_color", "badge_color", "navigation_path", "secondary_icon", "badge_icon"].forEach(bindSel);
      const acp = this.shadowRoot.getElementById("accent_color_pick");
      if (acp) acp.onchange = (e) => this._emit({ accent_color: e.target.value });
      const bcp = this.shadowRoot.getElementById("badge_color_pick");
      if (bcp) bcp.onchange = (e) => this._emit({ badge_color: e.target.value });
      const cmpEl = this.shadowRoot.getElementById("compact");
      if (cmpEl) cmpEl.onchange = (e) => this._emit({ compact: e.target.checked });
      ["icon", "secondary_icon", "badge_icon"].forEach((k) => {
        const el = this.shadowRoot.getElementById(k);
        if (el) attachIconPicker(this.shadowRoot, el, (val) => this._emit({ [k]: val }));
      });
      bindChipSelector(this.shadowRoot, "dstate", () => selStates, (next) => this._emit({ display_states: next }));
      const addCnt = this.shadowRoot.getElementById("add_count_entity");
      if (addCnt) {
        addCnt.onchange = (e) => {
          const val = e.target.value;
          if (!val) return;
          const cur = Array.isArray(this._config.count_entities) ? [...this._config.count_entities] : [];
          if (!cur.includes(val)) cur.push(val);
          this._emit({ count_entities: cur });
        };
      }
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
      const hSt = cfg.heater_entity && this._hass ? this._hass.states[cfg.heater_entity] : null;
      const relayKnown = Boolean(hSt && hSt.state !== "unavailable" && hSt.state !== "unknown");
      const heating = relayKnown ? hSt.state === "on" : a.hvac_action ? a.hvac_action === "heating" : hvac === "heat";
      const en = getLang(this._hass) === "en";
      const lastIso = hSt?.last_changed || st?.last_changed || "";
      const lastClock = lastIso
        ? new Date(lastIso).toLocaleTimeString(en ? "en-GB" : "tr-TR", { hour: "2-digit", minute: "2-digit" })
        : "";
      const lastRel = lastIso ? relTimeTr(lastIso, this._hass) : "";
      const lastRunStr =
        cfg.show_last_run !== false && lastIso
          ? heating
            ? `${en ? "Started" : "Başladı"}: ${lastClock} · ${lastRel}`
            : `${en ? "Last" : "Son"}: ${lastClock} · ${lastRel}`
          : "";
      const curT = a.current_temperature != null ? Number(a.current_temperature) : null;
      const tgtT = a.temperature != null ? Number(a.temperature) : 22;
      const minT = Number(a.min_temp ?? 15);
      const maxT = Number(a.max_temp ?? 28);
      const step = Number(a.target_temp_step ?? 0.5);
      const pct = Math.max(0, Math.min(1, (tgtT - minT) / Math.max(1, maxT - minT)));
      // Warm fiery red/orange whenever thermostat is ON (both heating & standby); ice-blue only when OFF
      const col = !on ? "#7DD3FC" : cfg.accent_color || this._tempColor(tgtT, true);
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
      const bgGrad = !on
        ? "linear-gradient(155deg, rgba(56,189,248,0.10) 0%, #131417 55%)"
        : `linear-gradient(155deg, ${col}${heating ? "28" : "20"} 0%, #131417 56%)`;
      const borderCol = !on ? "rgba(125,211,252,0.22)" : `${col}${heating ? "77" : "60"}`;
      const standbyTxt = cfg.standby_label || (en ? "Standby" : "Bekleme Modunda");
      const activeBtnTxt = cfg.active_button_label || (en ? "Heat Active" : "Isıtma Aktif");
      const showDialStatus = cfg.show_dial_status !== false;
      const showPresets = cfg.show_presets !== false;
      const cmp = Boolean(cfg.compact);

      if (cmp) {
        this.shadowRoot.innerHTML = `
          <style>
            :host { display: block; }
            .card {
              background: ${bgGrad}; border: 1px solid ${borderCol}; border-radius: 18px; padding: 11px 13px;
              font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
              color: #ECEDEE; display: flex; flex-direction: column; gap: 8px;
            }
            .top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
            .l { display: flex; align-items: center; gap: 9px; min-width: 0; cursor: pointer; }
            .icb { width: 34px; height: 34px; border-radius: 11px; background: ${on ? col + "24" : "rgba(56,189,248,0.14)"}; border: 1px solid ${on ? col + "55" : "rgba(125,211,252,0.35)"}; display: grid; place-items: center; color: ${col}; flex: none; }
            .lbl { font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: ${col}; font-weight: 700; }
            .nm { font-size: 13px; font-weight: 800; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pwr { height: 26px; padding: 0 10px; border-radius: 99px; border: 1px solid ${col}66; background: ${col}20; color: ${col}; font-size: 11px; font-weight: 700; cursor: pointer; white-space: nowrap; flex: none; }
            .bot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
            .temps { display: flex; align-items: baseline; gap: 7px; cursor: pointer; }
            .tgt { font-size: 24px; font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; }
            .cur { font-size: 11.5px; color: #9AA0A6; }
            .btns { display: flex; gap: 6px; }
            .btn { width: 34px; height: 30px; border-radius: 9px; border: 1px solid rgba(255,255,255,.10); background: #1B1D22; color: #ECEDEE; font-size: 16px; font-weight: 700; cursor: pointer; display: grid; place-items: center; }
          </style>
          <div class="card">
            <div class="top">
              <div class="l" id="dial">
                <div class="icb">${customIc ? `<span style="width:18px;height:18px;display:block">${customIc}</span>` : `<ha-icon icon="${cfg.icon || (on ? "mdi:fire" : "mdi:snowflake")}" style="--mdc-icon-size:18px"></ha-icon>`}</div>
                <div style="min-width:0">
                  <div class="lbl">${name}</div>
                  <div class="nm">${!on ? (en ? "Off" : "Kapalı") : heating ? (en ? "Heating" : "Isıtılıyor") : standbyTxt}</div>
                </div>
              </div>
              <button class="pwr" id="pwr">${on ? activeBtnTxt : en ? "Off" : "Kapalı"}</button>
            </div>
            <div class="bot">
              <div class="temps" id="temps">
                <span class="tgt">${tgtT.toFixed(1).replace(".", ",")}°</span>
                <span class="cur">${en ? "Room" : "Oda"} ${curT != null ? curT.toFixed(1).replace(".", ",") + "°C" : "—"}</span>
              </div>
              <div class="btns">
                <button class="btn" id="dec">−</button>
                <button class="btn" id="inc">+</button>
              </div>
            </div>
          </div>
        `;
        const openDetails = () => {
          if (cfg.entity) this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: cfg.entity } }));
        };
        this.shadowRoot.getElementById("dial").onclick = openDetails;
        this.shadowRoot.getElementById("temps").onclick = openDetails;
        const setT = (val) => {
          if (!this._hass || !cfg.entity) return;
          this._hass.callService("climate", "set_temperature", { entity_id: cfg.entity, temperature: Math.max(minT, Math.min(maxT, +val.toFixed(1))) });
        };
        this.shadowRoot.getElementById("dec").onclick = () => setT(tgtT - step);
        this.shadowRoot.getElementById("inc").onclick = () => setT(tgtT + step);
        this.shadowRoot.getElementById("pwr").onclick = () => {
          if (!this._hass || !cfg.entity) return;
          this._hass.callService("climate", "set_hvac_mode", { entity_id: cfg.entity, hvac_mode: on ? "off" : "heat" });
        };
        return;
      }
      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          @keyframes kombi-ice-breathe {
            0%, 100% { border-color: rgba(125,211,252,0.16); box-shadow: inset 0 0 24px rgba(56,189,248,0.04); }
            50% { border-color: rgba(125,211,252,0.34); box-shadow: inset 0 0 36px rgba(56,189,248,0.10); }
          }
          @keyframes kombi-fire-pulse {
            0%, 100% { box-shadow: 0 0 0 0 ${col}22, inset 0 0 24px ${col}10; }
            50% { box-shadow: 0 0 18px 0 ${col}33, inset 0 0 34px ${col}1c; }
          }
          .card {
            background: ${bgGrad};
            border: 1px solid ${borderCol};
            border-radius: 22px; padding: 16px 18px;
            ${!on ? "animation: kombi-ice-breathe 4.5s ease-in-out infinite;" : heating ? "animation: kombi-fire-pulse 3s ease-in-out infinite;" : ""}
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE;
          }
          .hd { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
          .lhd { display: flex; align-items: center; gap: 12px; min-width: 0; }
          .icb {
            width: 44px; height: 44px; border-radius: 14px;
            background: ${on ? col + "24" : "rgba(56,189,248,0.14)"};
            border: 1px solid ${on ? col + "55" : "rgba(125,211,252,0.35)"};
            display: grid; place-items: center; color: ${col}; flex: none;
          }
          .lbl { font-size: 11px; text-transform: uppercase; letter-spacing: .07em; color: ${col}; font-weight: 700; }
          .nm { font-size: 15px; font-weight: 800; line-height: 1.15; margin-top: 1px; color: #FFFFFF; }
          .sub-run { font-size: 11px; color: #9AA0A6; margin-top: 2px; font-variant-numeric: tabular-nums; }
          .pwr {
            height: 30px; padding: 0 12px; border-radius: 99px; border: 1px solid ${col}66;
            background: ${col}20; color: ${col}; font-size: 11.5px; font-weight: 700; cursor: pointer; white-space: nowrap; flex: none;
          }
          .dial { position: relative; width: 170px; height: 150px; margin: 2px auto 6px; cursor: pointer; }
          .dial svg { width: 100%; height: 100%; display: block; }
          .center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; padding-top: 8px; }
          .mode-txt { font-size: 10.5px; text-transform: uppercase; letter-spacing: .08em; color: ${col}; font-weight: 700; }
          .tgt { font-size: 35px; font-weight: 800; line-height: 1.05; letter-spacing: -1px; font-variant-numeric: tabular-nums; margin-top: 2px; }
          .cur { font-size: 12px; color: #9AA0A6; margin-top: 2px; }
          .ctrl { display: grid; grid-template-columns: ${showPresets ? "44px 1fr 1fr 44px" : "1fr 1fr"}; gap: 7px; margin-top: 4px; }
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
                <div class="nm">${!on ? (en ? "Off" : "Kapalı") : heating ? (en ? "Heating" : "Isıtılıyor") : standbyTxt}</div>
                ${lastRunStr ? `<div class="sub-run">${lastRunStr}</div>` : ""}
              </div>
            </div>
            <button class="pwr" id="pwr">${on ? activeBtnTxt : en ? "Off" : "Kapalı"}</button>
          </div>
          <div class="dial" id="dial" title="${en ? "Open thermostat details" : "Termostat detaylarını aç"}">
            <svg viewBox="0 0 200 185">
              ${ticks}
              <circle cx="100" cy="100" r="74" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="8" stroke-linecap="round"
                stroke-dasharray="${arcLen} 500" transform="rotate(135 100 100)"/>
              <circle cx="100" cy="100" r="74" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round"
                stroke-dasharray="${arcLen} 500" stroke-dashoffset="${dashOff.toFixed(1)}" transform="rotate(135 100 100)" style="transition:stroke-dashoffset .3s ease, stroke .2s"/>
            </svg>
            <div class="center">
              ${showDialStatus ? `<div class="mode-txt">${!on ? (en ? "Off" : "Kapalı") : heating ? (en ? "Heating" : "Isıtılıyor") : en ? "Ready" : "Hazır"}</div>` : ""}
              <div class="tgt">${tgtT.toFixed(1).replace(".", ",")}°</div>
              <div class="cur">${en ? "Room" : "Oda"} ${curT != null ? curT.toFixed(1).replace(".", ",") + "°C" : "—"}</div>
            </div>
          </div>
          <div class="ctrl">
            <button class="btn" id="dec">−</button>
            ${showPresets ? `<button class="btn preset ${on && Math.abs(tgtT - ecoT) < 0.6 ? "on" : ""}" id="eco">${en ? "Eco" : "Eko"} ${ecoT}°</button>` : ""}
            ${showPresets ? `<button class="btn preset ${on && Math.abs(tgtT - comfT) < 0.6 ? "on" : ""}" id="comf">${en ? "Comfort" : "Konfor"} ${comfT}°</button>` : ""}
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
      const ecoBtn = this.shadowRoot.getElementById("eco");
      if (ecoBtn) {
        ecoBtn.onclick = () => {
          if (!this._hass || !cfg.entity) return;
          this._hass.callService("climate", "set_hvac_mode", { entity_id: cfg.entity, hvac_mode: "heat" });
          setT(ecoT);
        };
      }
      const comfBtn = this.shadowRoot.getElementById("comf");
      if (comfBtn) {
        comfBtn.onclick = () => {
          if (!this._hass || !cfg.entity) return;
          this._hass.callService("climate", "set_hvac_mode", { entity_id: cfg.entity, hvac_mode: "heat" });
          setT(comfT);
        };
      }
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
      const showChart = cfg.show_chart === true;
      const hist = Array.isArray(eSt?.attributes?.daily_history) ? eSt.attributes.daily_history : [];
      const en = getLang(this._hass) === "en";
      let chartHtml = "";
      if (showChart && hist.length) {
        const maxKwh = Math.max(0.1, ...hist.map((h) => Number(h.kwh || 0)));
        const dayNames = en ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] : ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
        chartHtml = `<div class="chart">${hist
          .map((h, idx) => {
            const d = new Date(h.date + "T12:00:00");
            const lbl = Number.isNaN(d.getTime()) ? h.date.slice(5) : dayNames[d.getDay()];
            const pctH = Math.max(12, Math.round((Number(h.kwh || 0) / maxKwh) * 100));
            const isLast = idx === hist.length - 1;
            return `<div class="cbar" title="${h.date}: ${h.kwh} kWh · ${h.cost} ${cur}">
              <div class="btrack"><div class="bfill ${isLast ? "now" : ""}" style="height:${pctH}%"></div></div>
              <span class="blbl">${lbl}</span>
            </div>`;
          })
          .join("")}</div>`;
      }

      const cmp = Boolean(cfg.compact);
      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          .card {
            background: linear-gradient(155deg, ${col}20 0%, #131417 55%);
            border: 1px solid ${col}55;
            border-radius: ${cmp ? "18px" : "22px"}; padding: ${cmp ? "11px 13px" : "16px 18px"}; cursor: pointer;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE;
          }
          .top { display: flex; align-items: ${cmp ? "center" : "flex-start"}; justify-content: space-between; gap: 10px; }
          .l { display: flex; align-items: center; gap: ${cmp ? "9px" : "12px"}; }
          .bolt {
            width: ${cmp ? "34px" : "44px"}; height: ${cmp ? "34px" : "44px"}; border-radius: ${cmp ? "11px" : "14px"}; background: ${col}2e;
            border: 1px solid ${col}66; display: grid; place-items: center;
            color: ${col}; font-size: ${cmp ? "18px" : "22px"}; flex: none;
          }
          .bolt svg { width: ${cmp ? "18px" : "22px"}; height: ${cmp ? "18px" : "22px"}; display: block; }
          .lbl { font-size: ${cmp ? "10px" : "11px"}; text-transform: uppercase; letter-spacing: .07em; color: ${col}; font-weight: 700; }
          .w { font-size: ${cmp ? "22px" : "30px"}; font-weight: 800; line-height: 1.05; font-variant-numeric: tabular-nums; margin-top: 2px; }
          .r { text-align: right; }
          .cost { font-size: ${cmp ? "16px" : "20px"}; font-weight: 800; color: ${col}; line-height: 1.1; }
          .kwh { font-size: ${cmp ? "11px" : "12px"}; color: #9AA0A6; margin-top: 2px; }
          .load-bar { height: ${cmp ? "5px" : "8px"}; border-radius: 99px; background: rgba(255,255,255,.07); overflow: hidden; margin: ${cmp ? "9px 0 0" : "14px 0 10px"}; }
          .load-fill { height: 100%; border-radius: 99px; background: linear-gradient(90deg, ${col}, #FDE047); width: ${loadPct}%; transition: width .35s ease; }
          .cats { display: ${cmp ? "none" : "flex"}; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
          .cat { font-size: 11.5px; padding: 3px 9px; border-radius: 8px; background: rgba(255,255,255,.05); color: #D8DCE2; }
          .cat b { color: ${col}; }
          .chart { display: flex; align-items: flex-end; gap: 6px; height: ${cmp ? "40px" : "52px"}; margin: 10px 0 8px; padding: 6px 8px; border-radius: 12px; background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.05); }
          .cbar { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; height: 100%; }
          .btrack { flex: 1; width: 100%; max-width: 24px; display: flex; align-items: flex-end; background: rgba(255,255,255,.05); border-radius: 5px; overflow: hidden; }
          .bfill { width: 100%; border-radius: 5px; background: ${col}77; transition: height .3s ease; }
          .bfill.now { background: linear-gradient(180deg, #FDE047, ${col}); }
          .blbl { font-size: 9.5px; color: #8B919A; font-weight: 600; }
          .epdk { display: ${cmp ? "none" : "flex"}; justify-content: space-between; font-size: 11px; color: #8B919A; border-top: 1px solid rgba(255,255,255,.06); padding-top: 8px; }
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
              <div class="kwh">${kwh} kWh ${getLang(this._hass) === "en" ? "today" : "bugün"}</div>
            </div>
          </div>
          <div class="load-bar"><div class="load-fill"></div></div>
          ${
            catEntries.length
              ? `<div class="cats">${catEntries.map(([k, v]) => `<span class="cat">${k}: <b>${Math.round(Number(v))} W</b></span>`).join("")}</div>`
              : ""
          }
          ${chartHtml}
          <div class="epdk"><span>${getLang(this._hass) === "en" ? "Annual Limit" : "EPDK Yıllık Sınır"}</span><span>${ytdKwh} / 3000 kWh (${getLang(this._hass) === "en" ? `${epdkPct}%` : `%${epdkPct}`})</span></div>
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
      const en = getLang(this._hass) === "en";
      const parts = [];
      const defaultStates = [];
      if (cfg.show_open_pct !== false) defaultStates.push("open_pct");
      if (cfg.show_closed_pct !== false) defaultStates.push("closed_pct");
      if (cfg.show_last_changed !== false) defaultStates.push("last_changed");
      const list = Array.isArray(cfg.display_states) ? cfg.display_states : defaultStates;

      const movingAgeSec = st?.last_updated ? (Date.now() - new Date(st.last_updated).getTime()) / 1000 : 999;
      const isActivelyMoving = (rawState === "opening" || rawState === "closing") && movingAgeSec < 45;

      if (isActivelyMoving) {
        parts.push(
          rawState === "opening"
            ? inv ? (en ? "Closing..." : "Kapanıyor...") : en ? "Opening..." : "Açılıyor..."
            : inv ? (en ? "Opening..." : "Açılıyor...") : en ? "Closing..." : "Kapanıyor..."
        );
        parts.push(en ? `${openPct}% Open` : `%${openPct} Açık`);
      } else {
        for (const k of list) {
          if (k === "state") {
            parts.push(openPct <= 2 ? (en ? "Closed" : "Kapalı") : openPct >= 98 ? (en ? "Fully Open" : "Tam Açık") : en ? "Open" : "Açık");
          } else if (k === "open_pct") {
            if (openPct <= 2 && !list.includes("state")) parts.push(en ? "Closed" : "Kapalı");
            else if (openPct >= 98 && !list.includes("state")) parts.push(en ? "Fully Open" : "Tam Açık");
            else parts.push(en ? `${openPct}% Open` : `%${openPct} Açık`);
          } else if (k === "closed_pct") {
            if (openPct > 2 && openPct < 98) parts.push(en ? `${closedPct}% Closed` : `%${closedPct} Kapalı`);
          } else if (k === "last_changed" && st?.last_changed) {
            parts.push(relTimeTr(st.last_changed, this._hass));
          }
        }
      }
      const stateTr = parts.join(" · ") || "—";
      const col = cfg.accent_color || "#E2E8F0";
      const cmp = Boolean(cfg.compact);

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          .card {
            background: linear-gradient(155deg, ${col}16 0%, #131417 55%);
            border: 1px solid ${col}44;
            border-radius: ${cmp ? "18px" : "22px"}; padding: ${cmp ? "10px 12px" : "15px 17px"};
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE; display: flex; align-items: center; gap: ${cmp ? "11px" : "15px"};
          }
          .win {
            width: ${cmp ? "44px" : "62px"}; height: ${cmp ? "54px" : "74px"}; border-radius: ${cmp ? "9px" : "12px"}; border: 2px solid ${col}55;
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
          .nm { font-size: ${cmp ? "13px" : "14px"}; font-weight: 700; }
          .rev { font-size: 10px; padding: 2px 7px; border-radius: 99px; background: ${col}1f; color: ${col}; font-weight: 600; }
          .st { font-size: ${cmp ? "11px" : "12px"}; color: #9AA0A6; margin: ${cmp ? "2px 0 7px" : "3px 0 11px"}; }
          .btns { display: grid; grid-template-columns: 1fr ${cmp ? "34px" : "42px"} 1fr; gap: ${cmp ? "5px" : "7px"}; }
          .btn {
            height: ${cmp ? "28px" : "34px"}; border-radius: ${cmp ? "8px" : "10px"}; border: 1px solid rgba(255,255,255,.1);
            background: #1B1D22; color: #ECEDEE; font-size: ${cmp ? "11.5px" : "12.5px"}; font-weight: 600; cursor: pointer;
            display: inline-flex; align-items: center; justify-content: center; gap: 4px;
          }
          .btn:hover { background: #272A2F; border-color: ${col}66; }
        </style>
        <div class="card">
          <div class="win" id="win" title="Perde detayları"><div class="shade"></div></div>
          <div class="info">
            <div class="hd">
              <div class="nm">${name}</div>
              ${inv ? `<span class="rev">${en ? "Reverse" : "Ters"}</span>` : ""}
            </div>
            <div class="st">${stateTr}</div>
            <div class="btns">
              <button class="btn" id="open">▲ ${en ? "Open" : "Aç"}</button>
              <button class="btn" id="stop" title="${en ? "Stop" : "Durdur"}">■</button>
              <button class="btn" id="close">▼ ${en ? "Close" : "Kapat"}</button>
            </div>
          </div>
        </div>
      `;

      const hasPos = a.current_position != null;
      const call = (svc, data) => {
        if (this._hass && cfg.entity) this._hass.callService("cover", svc, Object.assign({ entity_id: cfg.entity }, data || {}));
      };
      this.shadowRoot.getElementById("win").onclick = () => {
        if (cfg.entity) this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: cfg.entity } }));
      };
      this.shadowRoot.getElementById("open").onclick = () => {
        if (hasPos) call("set_cover_position", { position: inv ? 0 : 100 });
        else call(inv ? "close_cover" : "open_cover");
      };
      this.shadowRoot.getElementById("stop").onclick = () => {
        call("stop_cover");
        if (hasPos && a.current_position != null) {
          setTimeout(() => {
            const curSt = this._hass?.states?.[cfg.entity];
            if (curSt && (curSt.state === "opening" || curSt.state === "closing") && curSt.attributes?.current_position != null) {
              call("set_cover_position", { position: Number(curSt.attributes.current_position) });
            }
          }, 450);
        }
      };
      this.shadowRoot.getElementById("close").onclick = () => {
        if (hasPos) call("set_cover_position", { position: inv ? 100 : 0 });
        else call(inv ? "open_cover" : "close_cover");
      };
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
      const en = getLang(this._hass) === "en";
      const covers = this._hass ? Object.keys(this._hass.states).filter((e) => e.startsWith("cover.")).sort() : [];
      const defaultStates = [];
      if (c.show_open_pct !== false) defaultStates.push("open_pct");
      if (c.show_closed_pct !== false) defaultStates.push("closed_pct");
      if (c.show_last_changed !== false) defaultStates.push("last_changed");
      const selStates = Array.isArray(c.display_states) ? c.display_states : defaultStates;
      const stateOpts = {
        open_pct: en ? "Open Percentage (%20 Open)" : "Açık Yüzdesi (%20 Açık)",
        closed_pct: en ? "Closed Percentage (%80 Closed)" : "Kapalı Yüzdesi (%80 Kapalı)",
        state: en ? "Status (Open / Closed)" : "Durum (Açık / Kapalı)",
        last_changed: en ? "Last Changed (3m ago)" : "Son Kullanım Zamanı (3 dk önce)",
      };
      this.shadowRoot.innerHTML = `
        <style>${ACCORDION_CSS}</style>
        <div class="wrap">
          <details class="acc" open>
            <summary>${en ? "1. Core & Appearance" : "1. Temel & Görünüm"}</summary>
            <div class="acc-body">
              <div class="g2">
                <label class="fld">${en ? "Cover Entity" : "Perde Varlığı"}
                  <select id="entity">
                    <option value="">${en ? "Select" : "Seçin"}</option>
                    ${covers.map((e) => `<option value="${e}" ${c.entity === e ? "selected" : ""}>${e}</option>`).join("")}
                  </select>
                </label>
                <label class="fld">${en ? "Name" : "Ad"}<input id="name" type="text" value="${c.name || ""}" placeholder="Stor Perde" /></label>
              </div>
              <label class="fld">${en ? "Border & Accent Color" : "Çerçeve & Vurgu Rengi"}
                <div class="row">
                  <input id="accent_color_pick" type="color" value="${/^#[0-9a-fA-F]{6}$/.test(c.accent_color || "") ? c.accent_color : "#E2E8F0"}" />
                  <input id="accent_color" type="text" value="${c.accent_color || "#E2E8F0"}" placeholder="#E2E8F0" />
                </div>
              </label>
              <label class="chk"><input id="invert_position" type="checkbox" ${c.invert_position ? "checked" : ""} /> ${en ? "Invert Position (Reverse)" : "Yönü Ters Çevir (Reverse)"}</label>
              <label class="chk"><input id="compact" type="checkbox" ${c.compact ? "checked" : ""} /> ${en ? "Compact Mode (Mobile / Kiosk)" : "Kompakt Görünüm (Mobil / Kiosk)"}</label>
            </div>
          </details>
          <details class="acc" open>
            <summary>${en ? "2. Subtitle States & Info" : "2. Alt Durum Bilgileri"}</summary>
            <div class="acc-body">
              ${renderChipSelectorHtml(
                "cstate",
                en ? "Displayed Info" : "Gösterilecek Bilgiler",
                selStates,
                stateOpts,
                en ? "+ Add Info..." : "+ Bilgi Ekle..."
              )}
            </div>
          </details>
        </div>
      `;
      this.shadowRoot.getElementById("entity").onchange = (e) => this._emit({ entity: e.target.value });
      this.shadowRoot.getElementById("name").onchange = (e) => this._emit({ name: e.target.value });
      this.shadowRoot.getElementById("accent_color").onchange = (e) => this._emit({ accent_color: e.target.value });
      this.shadowRoot.getElementById("accent_color_pick").onchange = (e) => this._emit({ accent_color: e.target.value });
      const scCmp = this.shadowRoot.getElementById("compact");
      if (scCmp) scCmp.onchange = (e) => this._emit({ compact: e.target.checked });
      this.shadowRoot.getElementById("invert_position").onchange = (e) => this._emit({ invert_position: e.target.checked });
      this.shadowRoot.getElementById("compact").onchange = (e) => this._emit({ compact: e.target.checked });
      bindChipSelector(this.shadowRoot, "cstate", () => selStates, (next) => this._emit({ display_states: next }));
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
      const en = getLang(this._hass) === "en";
      const dlCol = this._dlColor(dlVal);
      const ulCol = this._ulColor(ulVal);
      const col = cfg.accent_color || "#A855F7";
      const customIc = cfg.icon ? resolveSvg(cfg.icon) : "";
      const dlLabel = cfg.download_label || (en ? "Download" : "İndirme");
      const ulLabel = cfg.upload_label || (en ? "Upload" : "Yükleme");
      const dlIcon = cfg.download_icon || "mdi:arrow-down-bold-circle";
      const ulIcon = cfg.upload_icon || "mdi:arrow-up-bold-circle";
      const gridCols = Math.min(4, Math.max(1, list.length || 4));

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
          .sub-run { font-size: 11px; color: #9AA0A6; margin-top: 2px; font-variant-numeric: tabular-nums; }
          .net-pill {
            display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: #D8DCE2; font-weight: 600;
            background: #18191D; border: 1px solid rgba(255,255,255,.08); padding: 5px 10px; border-radius: 99px; cursor: pointer;
          }
          .dot { width: 7px; height: 7px; border-radius: 50%; background: ${online ? "#10B981" : "#EF4444"}; box-shadow: 0 0 8px ${online ? "#10B981" : "#EF4444"}; }
          .grid { display: grid; grid-template-columns: repeat(${gridCols}, 1fr); gap: 8px; }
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
                <div class="lbl">${cfg.title || (en ? "System & Network" : "Sistem & Keenetic Ağ")}</div>
                <div class="nm">${online ? (en ? "Online" : "Çevrimiçi") : en ? "Offline" : "Bağlantı Yok"}</div>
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
              <span class="k"><ha-icon icon="${dlIcon}" style="--mdc-icon-size:18px;color:${dlCol}"></ha-icon>${dlLabel}</span>
              <span class="v" style="color:${dlCol}">${dlVal.toFixed(1)} ${dlUnit}</span>
            </div>
            <div class="spd" data-eid="${cfg.upload_entity}" style="border-color:${ulCol}55;background:${ulCol}12">
              <span class="k"><ha-icon icon="${ulIcon}" style="--mdc-icon-size:18px;color:${ulCol}"></ha-icon>${ulLabel}</span>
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
      const en = getLang(this._hass) === "en";
      const st = this._hass && c.entity ? this._hass.states[c.entity] : null;
      const home = st && st.state === "home";
      const name = c.name || st?.attributes?.friendly_name || (en ? "Person" : "Kişi");
      const pic = st?.attributes?.entity_picture;
      const rt = st ? relTimeTr(st.last_changed, this._hass) : "";
      const col = c.accent_color || (home ? "#10B981" : "#EF4444");

      const dispStates = Array.isArray(c.display_states) ? c.display_states : ["state", "last_changed"];
      const subParts = [];
      for (const k of dispStates) {
        if (k === "state") subParts.push(`<b>${home ? (en ? "Home" : "Evde") : en ? "Away" : "Dışarıda"}</b>`);
        else if (k === "zone" && st && st.state) subParts.push(`<b>${st.state === "home" ? (en ? "Home" : "Evde") : st.state === "not_home" ? (en ? "Away" : "Dışarıda") : st.state}</b>`);
        else if (k === "last_changed" && rt) subParts.push(rt);
      }

      const badges =
        Array.isArray(c.sub_badges) && c.sub_badges.length
          ? c.sub_badges
          : c.battery_entity
          ? [{ entity: c.battery_entity, icon: "", color: "", is_battery: true }]
          : [];

      const renderBadge = (b) => {
        const bSt = this._hass && b.entity ? this._hass.states[b.entity] : null;
        if (!bSt || bSt.state === "unknown" || bSt.state === "unavailable") return "";
        const num = Number(bSt.state);
        const isBat = b.is_battery || bSt.attributes?.device_class === "battery" || String(b.entity).includes("battery");
        const valCol = b.color || (isBat && !Number.isNaN(num) ? (num <= 20 ? "#EF4444" : num <= 45 ? "#F59E0B" : "#10B981") : "#38BDF8");
        const ic = b.icon || (isBat && !Number.isNaN(num) ? (num <= 20 ? "mdi:battery-alert-variant-outline" : "mdi:battery") : "mdi:information-outline");
        const svg = resolveSvg(ic);
        const rawVal = !Number.isNaN(num) && isBat ? (en ? `${Math.round(num)}%` : `%${Math.round(num)}`) : `${b.prefix || ""}${bSt.state}${b.suffix || (bSt.attributes?.unit_of_measurement ? ` ${bSt.attributes.unit_of_measurement}` : "")}`;
        return `<div class="bat" data-beid="${b.entity}" style="border-color:${valCol}44;color:${valCol}">
          ${svg ? `<span style="width:16px;height:16px;display:inline-flex">${svg}</span>` : `<ha-icon icon="${ic}" style="--mdc-icon-size:16px"></ha-icon>`}
          <span>${rawVal}</span>
        </div>`;
      };

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          .card {
            background: linear-gradient(155deg, ${col}16 0%, #131417 55%);
            border: 1px solid ${col}40; border-radius: 20px; padding: 12px 16px;
            display: flex; align-items: center; justify-content: space-between; gap: 10px; cursor: pointer;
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
          .bdgs { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
          .bat {
            display: inline-flex; align-items: center; gap: 5px; padding: 6px 10px; border-radius: 11px;
            background: #18191D; border: 1px solid rgba(255,255,255,.1); font-size: 12px; font-weight: 700; flex: none;
          }
        </style>
        <div class="card" id="card">
          <div class="l">
            <div class="av">${pic ? `<img src="${pic}" alt="${name}"/>` : `<ha-icon icon="mdi:account" style="--mdc-icon-size:22px;color:${col}"></ha-icon>`}</div>
            <div>
              <div class="nm">${name}</div>
              ${subParts.length ? `<div class="st">${subParts.join(" · ")}</div>` : ""}
            </div>
          </div>
          <div class="bdgs">${badges.map(renderBadge).join("")}</div>
        </div>
      `;
      this.shadowRoot.getElementById("card").onclick = () => {
        if (c.entity) this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: c.entity } }));
      };
      this.shadowRoot.querySelectorAll("[data-beid]").forEach((el) => {
        el.onclick = (e) => {
          e.stopPropagation();
          if (el.dataset.beid) this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: el.dataset.beid } }));
        };
      });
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
        if (this._open && !e.composedPath().includes(this) && (!this._portal || !e.composedPath().includes(this._portal))) {
          this._closePortal();
        }
      };
      this._onKey = (e) => {
        if (e.key === "Escape" && this._open) this._closePortal();
      };
    }

    _closePortal() {
      this._open = false;
      if (this._portal) {
        this._portal.remove();
        this._portal = null;
      }
      this._render(true);
    }

    _openPortal(opts, cur, liveHex, cache) {
      if (this._portal) {
        this._portal.remove();
        this._portal = null;
      }
      const c = this._config || {};
      const trig = this.shadowRoot.getElementById("trig");
      if (!trig) return;
      const rect = trig.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
      const maxH = Math.max(120, Math.min(260, openUp ? spaceAbove : spaceBelow));

      const portal = document.createElement("div");
      portal.style.cssText = `
        position: fixed; z-index: 99999; left: ${Math.max(8, rect.left)}px; width: ${Math.min(window.innerWidth - 16, rect.width)}px;
        ${openUp ? `bottom: ${window.innerHeight - rect.top + 6}px;` : `top: ${rect.bottom + 6}px;`}
        max-height: ${maxH}px; overflow-y: auto; box-sizing: border-box;
        background: #141519; border: 1px solid rgba(255,255,255,.16); border-radius: 14px;
        padding: 6px; display: grid; gap: 4px; box-shadow: 0 18px 44px rgba(0,0,0,.78);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      `;
      portal.innerHTML = opts
        .map((o) => {
          const oc = c.accent_color || this._optionColor(o, o === cur, liveHex, cache);
          const active = o === cur;
          return `<button type="button" data-opt="${o.replace(/"/g, "&quot;")}" style="
            width:100%; border:1px solid ${active ? oc + "88" : oc + "33"}; border-radius:10px; padding:8px 10px;
            background:${active ? oc + "36" : oc + "1a"}; color:#ECEDEE; font-size:13px; font-weight:600;
            display:flex; align-items:center; justify-content:space-between; gap:8px; cursor:pointer; text-align:left;
          ">
            <span style="display:inline-flex;align-items:center;gap:8px;min-width:0">
              <span style="width:10px;height:10px;border-radius:50%;flex:none;background:${oc};box-shadow:0 0 8px ${oc}"></span>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${o}</span>
            </span>
            ${active ? `<span style="font-size:12px;font-weight:800;color:${oc}">✓</span>` : ""}
          </button>`;
        })
        .join("");

      portal.querySelectorAll("[data-opt]").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const chosen = btn.dataset.opt;
          this._optimistic = chosen;
          this._closePortal();
          if (this._hass && c.entity) {
            const domain = c.entity.split(".")[0];
            this._hass.callService(domain, "select_option", { entity_id: c.entity, option: chosen });
          }
        };
      });

      document.body.appendChild(portal);
      this._portal = portal;
    }

    connectedCallback() {
      document.addEventListener("click", this._onDocClick, true);
      document.addEventListener("keydown", this._onKey, true);
    }

    disconnectedCallback() {
      document.removeEventListener("click", this._onDocClick, true);
      document.removeEventListener("keydown", this._onKey, true);
      if (this._portal) {
        this._portal.remove();
        this._portal = null;
      }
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
      const key = `${cur}|${mood}|${this._open}|${opts.join(",")}|${c.name}|${c.icon}|${c.accent_color}|${Boolean(c.compact)}`;
      if (!force && (key === this._lastKey || this._open)) return;
      this._lastKey = key;

      const name = c.name || st?.attributes?.friendly_name || "Seçim";
      const svg = resolveSvg(c.icon || "faewox:palette");
      const cmp = Boolean(c.compact);

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; position: relative; z-index: ${this._open ? 40 : 1}; }
          .card {
            position: relative;
            background: linear-gradient(155deg, ${mood}28 0%, #131417 58%);
            border: 1px solid ${mood}66; border-radius: ${cmp ? "16px" : "20px"}; padding: ${cmp ? "8px 11px" : "12px 15px"};
            display: flex; align-items: center; gap: ${cmp ? "9px" : "12px"}; transition: border-color .14s ease, background .14s ease;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE;
          }
          .ic {
            width: ${cmp ? "34px" : "42px"}; height: ${cmp ? "34px" : "42px"}; border-radius: ${cmp ? "10px" : "13px"}; background: ${mood}28;
            border: 1px solid ${mood}66; display: grid; place-items: center; flex: none;
            transition: background .14s ease, border-color .14s ease;
          }
          .ic svg { width: ${cmp ? "18px" : "22px"}; height: ${cmp ? "18px" : "22px"}; display: block; }
          .mid { flex: 1; min-width: 0; display: grid; gap: ${cmp ? "2px" : "4px"}; position: relative; }
          .lbl { font-size: ${cmp ? "9.5px" : "11px"}; text-transform: uppercase; letter-spacing: .06em; color: ${mood}; font-weight: 700; transition: color .14s ease; }
          .trig {
            width: 100%; height: ${cmp ? "30px" : "36px"}; border-radius: ${cmp ? "9px" : "11px"}; border: 1px solid ${this._open ? mood : "rgba(255,255,255,.11)"};
            background: #18191D; color: #ECEDEE; font-size: ${cmp ? "12.5px" : "13.5px"}; font-weight: 600; padding: 0 10px;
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
          </div>
        </div>
      `;

      this.shadowRoot.getElementById("trig").onclick = (e) => {
        e.stopPropagation();
        if (this._open) {
          this._closePortal();
        } else {
          this._open = true;
          this._render(true);
          this._openPortal(opts, cur, liveHex, cache);
        }
      };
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
        const en = getLang(this._hass) === "en";
        const all = this._hass ? Object.keys(this._hass.states).sort() : [];
        this.shadowRoot.innerHTML = `
          <style>${ACCORDION_CSS}</style>
          <div class="wrap">
            <details class="acc" open>
              <summary>${en ? "Card Settings" : "Kart Ayarları"}</summary>
              <div class="acc-body">
                ${fields
                  .map((f) => {
                    const lbl = en && f.label_en ? f.label_en : f.label;
                    const val = c[f.key] !== undefined && c[f.key] !== null ? c[f.key] : f.def ?? "";
                    if (f.domain) {
                      const list = all.filter((e) => f.domain.some((d) => e.startsWith(d + ".")));
                      return `<label class="fld">${lbl}<select data-k="${f.key}"><option value="">${en ? "Select" : "Seçin"}</option>${list.map((e) => `<option value="${e}" ${val === e ? "selected" : ""}>${e}</option>`).join("")}</select></label>`;
                    }
                    if (f.kind === "icon") {
                      const svg = resolveSvg(val);
                      return `<label class="fld">${lbl}<div class="row"><div class="pv">${svg || `<ha-icon icon="${val || f.ph || "mdi:star"}" style="--mdc-icon-size:20px"></ha-icon>`}</div><input type="text" data-k="${f.key}" value="${val}" placeholder="${f.ph || "faewox:... / mdi:..."}" /></div></label>`;
                    }
                    if (f.kind === "color") {
                      const pickVal = /^#[0-9a-fA-F]{6}$/.test(val) ? val : f.ph || "#DE541E";
                      return `<label class="fld">${lbl}<div class="row"><input type="color" data-cp="${f.key}" value="${pickVal}" /><input type="text" data-k="${f.key}" value="${val}" placeholder="${en ? "Auto" : "Otomatik"}" /></div></label>`;
                    }
                    if (f.kind === "select") {
                      return `<label class="fld">${lbl}<select data-k="${f.key}">${(f.options || [])
                        .map((o) => `<option value="${o.value}" ${val === o.value ? "selected" : ""}>${en && o.label_en ? o.label_en : o.label}</option>`)
                        .join("")}</select></label>`;
                    }
                    if (f.kind === "bool") {
                      return `<label class="chk"><input type="checkbox" data-bk="${f.key}" ${Boolean(val) ? "checked" : ""} /> ${lbl}</label>`;
                    }
                    return `<label class="fld">${lbl}<input type="${f.type || "text"}" data-k="${f.key}" value="${val}" /></label>`;
                  })
                  .join("")}
              </div>
            </details>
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
        this.shadowRoot.querySelectorAll("[data-bk]").forEach((inp) => {
          inp.onchange = (e) => this._emit({ [inp.dataset.bk]: e.target.checked });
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
      { key: "entity", label: "Termostat Varlığı", label_en: "Thermostat Entity", domain: ["climate"] },
      { key: "heater_entity", label: "Kuru Kontak Röle / Isıtıcı (Son Çalışma Zamanı)", label_en: "Boiler Relay / Heater (Last Run Time)", domain: ["switch", "binary_sensor"] },
      { key: "name", label: "Başlık", label_en: "Title", def: "Kombi" },
      { key: "eco_temp", label: "Eko Derece (°C)", label_en: "Eco Temp (°C)", type: "number", def: 18 },
      { key: "comfort_temp", label: "Konfor Derece (°C)", label_en: "Comfort Temp (°C)", type: "number", def: 22 },
      { key: "standby_label", label: "Bekleme Durumu Yazısı (boş = Bekleme Modunda)", label_en: "Standby Label (empty = Standby)" },
      { key: "active_button_label", label: "Sağ Üst Buton Yazısı (boş = Isıtma Aktif)", label_en: "Top-Right Button Label (empty = Heat Active)" },
      { key: "show_last_run", label: "Son Aktif Olma Zamanını Göster", label_en: "Show Last Active Time", kind: "bool", def: true },
      { key: "show_dial_status", label: "Kadran İçi Durum Yazısını Göster (Hazır / Isıtılıyor)", label_en: "Show Dial Status Label (Ready / Heating)", kind: "bool", def: true },
      { key: "show_presets", label: "Eko / Konfor Butonlarını Göster", label_en: "Show Eco / Comfort Buttons", kind: "bool", def: true },
      { key: "compact", label: "Kompakt Görünüm (Mobil / Kiosk)", label_en: "Compact Mode (Mobile / Kiosk)", kind: "bool", def: false },
      { key: "icon", label: "Özel İkon (boş = otomatik)", label_en: "Custom Icon (empty = auto)", kind: "icon", ph: "mdi:fire" },
      { key: "accent_color", label: "Özel Renk (boş = sıcaklığa göre)", label_en: "Custom Color (empty = by temp)", kind: "color", ph: "#F97316" },
    ],
    { name: "Kombi", eco_temp: 18, comfort_temp: 22, show_last_run: true, show_dial_status: true, show_presets: true }
  );
  const FaewoxEnergyGaugeCardEditor = makeSimpleEditor(
    [
      { key: "name", label: "Başlık", label_en: "Title", def: "Ev Enerjisi" },
      { key: "power_entity", label: "Güç Sensörü (W)", label_en: "Power Sensor (W)", domain: ["sensor"] },
      { key: "energy_entity", label: "Günlük Enerji Sensörü (kWh)", label_en: "Daily Energy Sensor (kWh)", domain: ["sensor"] },
      { key: "cost_entity", label: "Günlük Maliyet Sensörü (₺)", label_en: "Daily Cost Sensor", domain: ["sensor"] },
      { key: "max_w", label: "Maksimum Güç Ölçeği (W)", label_en: "Max Power Scale (W)", type: "number", def: 2500 },
      { key: "show_chart", label: "7 Günlük Mini Grafiği Göster", label_en: "Show 7-Day Mini Chart", kind: "bool", def: false },
      { key: "compact", label: "Kompakt Görünüm (Mobil / Kiosk)", label_en: "Compact Mode (Mobile / Kiosk)", kind: "bool", def: false },
      { key: "icon", label: "İkon (boş = ⚡)", label_en: "Icon (empty = ⚡)", kind: "icon", ph: "faewox:lightning-bolt" },
      { key: "accent_color", label: "Kart Rengi", label_en: "Card Color", kind: "color", ph: "#F59E0B" },
    ],
    FaewoxEnergyGaugeCard.getStubConfig()
  );
  class FaewoxSystemHubCardEditor extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); this._config = {}; this._hass = null; }
    setConfig(c) { this._config = Object.assign(FaewoxSystemHubCard.getStubConfig(), c || {}); this._render(); }
    set hass(h) { this._hass = h; if (!this.shadowRoot.innerHTML) this._render(); }
    _emit(p) {
      this._config = Object.assign({}, this._config, p);
      this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: this._config } }));
      this._render();
    }
    _render() {
      const c = this._config || {};
      const en = getLang(this._hass) === "en";
      const all = this._hass ? Object.keys(this._hass.states).sort() : [];
      const sensors = all.filter((e) => e.startsWith("sensor."));
      const bins = all.filter((e) => e.startsWith("binary_sensor."));
      const rings = Array.isArray(c.entities) ? c.entities : FaewoxSystemHubCard.getStubConfig().entities;
      const icSvg = resolveSvg(c.icon || "");

      this.shadowRoot.innerHTML = `
        <style>${ACCORDION_CSS}</style>
        <div class="wrap">
          <details class="acc" open>
            <summary>${en ? "1. Header & Router Status" : "1. Başlık & Ağ Durumu"}</summary>
            <div class="acc-body">
              <div class="g2">
                <label class="fld">${en ? "Title" : "Başlık"}<input id="title" type="text" value="${c.title || ""}" /></label>
                <label class="fld">${en ? "Header Color" : "Başlık Rengi"}
                  <div class="row">
                    <input id="accent_color_pick" type="color" value="${/^#[0-9a-fA-F]{6}$/.test(c.accent_color || "") ? c.accent_color : "#A855F7"}" />
                    <input id="accent_color" type="text" value="${c.accent_color || "#A855F7"}" />
                  </div>
                </label>
              </div>
              <label class="fld">${en ? "Icon" : "İkon"}
                <div class="row">
                  <div class="pv">${icSvg || `<ha-icon icon="${c.icon || "mdi:server-network"}" style="--mdc-icon-size:20px"></ha-icon>`}</div>
                  <input id="icon" type="text" value="${c.icon || "mdi:server-network"}" placeholder="mdi:server-network" />
                </div>
              </label>
              <div class="g2">
                <label class="fld">${en ? "Router IP Sensor" : "Router IP Sensörü"}
                  <select id="router_ip"><option value="">${en ? "Select" : "Seçin"}</option>${sensors.map((e) => `<option value="${e}" ${c.router_ip === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                </label>
                <label class="fld">${en ? "Router Online Sensor" : "Router Bağlantı Sensörü"}
                  <select id="router_online"><option value="">${en ? "Select" : "Seçin"}</option>${bins.map((e) => `<option value="${e}" ${c.router_online === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                </label>
              </div>
            </div>
          </details>

          <details class="acc" open>
            <summary>${en ? `2. System Rings (${rings.length})` : `2. Sistem Halkaları (${rings.length})`}</summary>
            <div class="acc-body">
              ${rings
                .map(
                  (r, i) => `
                  <div class="sub-box">
                    <div class="sub-hd"><span>#${i + 1} · ${r.name || "Ring"}</span><button type="button" class="btn-sm del" data-rm-ring="${i}">× ${en ? "Remove" : "Sil"}</button></div>
                    <div class="g2">
                      <label class="fld">${en ? "Label" : "Ad (CPU, Isı, RAM...)"}<input type="text" data-ring="${i}" data-rk="name" value="${r.name || ""}" /></label>
                      <label class="fld">${en ? "Color" : "Renk"}<input type="color" data-ring="${i}" data-rk="color" value="${/^#[0-9a-fA-F]{6}$/.test(r.color || "") ? r.color : "#38BDF8"}" style="width:100%" /></label>
                    </div>
                    <label class="fld">${en ? "Sensor Entity" : "Sensör Varlığı"}
                      <select data-ring="${i}" data-rk="entity"><option value="">${en ? "Select" : "Seçin"}</option>${sensors.map((e) => `<option value="${e}" ${r.entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                    </label>
                    <div class="g2">
                      <label class="fld">${en ? "Unit" : "Birim (%, °C)"}<input type="text" data-ring="${i}" data-rk="unit" value="${r.unit || "%"}" /></label>
                      <label class="fld">${en ? "Max Value" : "Maksimum Değer"}<input type="number" data-ring="${i}" data-rk="max" value="${r.max ?? 100}" /></label>
                    </div>
                  </div>`
                )
                .join("")}
              <button type="button" class="btn-sm pri" id="add_ring">+ ${en ? "Add Metric Ring" : "Yeni Halka Ekle"}</button>
            </div>
          </details>

          <details class="acc">
            <summary>${en ? "3. Download & Upload Boxes" : "3. İndirme & Yükleme Kutuları"}</summary>
            <div class="acc-body">
              <div class="g2">
                <label class="fld">${en ? "Download Label" : "İndirme Başlığı"}<input id="download_label" type="text" value="${c.download_label || ""}" placeholder="${en ? "Download" : "İndirme"}" /></label>
                <label class="fld">${en ? "Download Sensor" : "İndirme Hızı Sensörü"}
                  <select id="download_entity"><option value="">${en ? "Select" : "Seçin"}</option>${sensors.map((e) => `<option value="${e}" ${c.download_entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                </label>
              </div>
              <div class="g2">
                <label class="fld">${en ? "Upload Label" : "Yükleme Başlığı"}<input id="upload_label" type="text" value="${c.upload_label || ""}" placeholder="${en ? "Upload" : "Yükleme"}" /></label>
                <label class="fld">${en ? "Upload Sensor" : "Yükleme Hızı Sensörü"}
                  <select id="upload_entity"><option value="">${en ? "Select" : "Seçin"}</option>${sensors.map((e) => `<option value="${e}" ${c.upload_entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                </label>
              </div>
            </div>
          </details>
        </div>
      `;

      ["title", "accent_color", "icon", "router_ip", "router_online", "download_label", "upload_label", "download_entity", "upload_entity"].forEach((k) => {
        const el = this.shadowRoot.getElementById(k);
        if (el) el.onchange = (e) => this._emit({ [k]: e.target.value });
      });
      this.shadowRoot.getElementById("accent_color_pick").onchange = (e) => this._emit({ accent_color: e.target.value });
      const scCmp = this.shadowRoot.getElementById("compact");
      if (scCmp) scCmp.onchange = (e) => this._emit({ compact: e.target.checked });
      attachIconPicker(this.shadowRoot, this.shadowRoot.getElementById("icon"), (val) => this._emit({ icon: val }));
      this.shadowRoot.querySelectorAll("[data-ring]").forEach((el) => {
        el.onchange = (e) => {
          const idx = Number(el.dataset.ring);
          const rk = el.dataset.rk;
          const next = rings.map((r, i) => (i === idx ? Object.assign({}, r, { [rk]: rk === "max" ? Number(e.target.value) : e.target.value }) : r));
          this._emit({ entities: next });
        };
      });
      this.shadowRoot.querySelectorAll("[data-rm-ring]").forEach((btn) => {
        btn.onclick = () => this._emit({ entities: rings.filter((_, i) => i !== Number(btn.dataset.rmRing)) });
      });
      this.shadowRoot.getElementById("add_ring").onclick = () => {
        this._emit({ entities: [...rings, { entity: "", name: "Yeni", max: 100, unit: "%", color: "#38BDF8" }] });
      };
    }
  }

  class FaewoxPersonCardEditor extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); this._config = {}; this._hass = null; }
    setConfig(c) { this._config = Object.assign(FaewoxPersonCard.getStubConfig(), c || {}); this._render(); }
    set hass(h) { this._hass = h; if (!this.shadowRoot.innerHTML) this._render(); }
    _emit(p) {
      this._config = Object.assign({}, this._config, p);
      this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: this._config } }));
      this._render();
    }
    _render() {
      const c = this._config || {};
      const en = getLang(this._hass) === "en";
      const all = this._hass ? Object.keys(this._hass.states).sort() : [];
      const persons = all.filter((e) => e.startsWith("person."));
      const selStates = Array.isArray(c.display_states) ? c.display_states : ["state", "last_changed"];
      const stateOpts = {
        state: en ? "Home / Away Status" : "Evde / Dışarıda Durumu",
        zone: en ? "Zone Name" : "Bölge Adı",
        last_changed: en ? "Last Changed (3m ago)" : "Son Değişim (3 dk önce)",
      };
      const badges =
        Array.isArray(c.sub_badges) && c.sub_badges.length
          ? c.sub_badges
          : c.battery_entity
          ? [{ entity: c.battery_entity, icon: "mdi:battery", color: "" }]
          : [];

      this.shadowRoot.innerHTML = `
        <style>${ACCORDION_CSS}</style>
        <div class="wrap">
          <details class="acc" open>
            <summary>${en ? "1. Person & Subtitle States" : "1. Kişi & Alt Durumlar"}</summary>
            <div class="acc-body">
              <div class="g2">
                <label class="fld">${en ? "Person Entity" : "Kişi Varlığı"}
                  <select id="entity"><option value="">${en ? "Select" : "Seçin"}</option>${persons.map((e) => `<option value="${e}" ${c.entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                </label>
                <label class="fld">${en ? "Custom Name" : "Özel Ad (opsiyonel)"}<input id="name" type="text" value="${c.name || ""}" placeholder="${en ? "Auto" : "Otomatik"}" /></label>
              </div>
              <label class="fld">${en ? "Accent Color (empty = green/red auto)" : "Özel Renk (boş = evde yeşil / dışarıda kırmızı)"}
                <div class="row">
                  <input id="accent_color_pick" type="color" value="${/^#[0-9a-fA-F]{6}$/.test(c.accent_color || "") ? c.accent_color : "#10B981"}" />
                  <input id="accent_color" type="text" value="${c.accent_color || ""}" placeholder="${en ? "Auto" : "Otomatik"}" />
                </div>
              </label>
              ${renderChipSelectorHtml(
                "pstate",
                en ? "Subtitle Info" : "Alt Bilgi Satırı",
                selStates,
                stateOpts,
                en ? "+ Add Info..." : "+ Bilgi Ekle..."
              )}
            </div>
          </details>

          <details class="acc" open>
            <summary>${en ? `2. Right Sub-Badges (${badges.length})` : `2. Sağ Alt Rozetler (${badges.length})`}</summary>
            <div class="acc-body">
              ${badges
                .map(
                  (b, i) => `
                  <div class="sub-box">
                    <div class="sub-hd"><span>${en ? "Badge" : "Rozet"} #${i + 1}</span><button type="button" class="btn-sm del" data-rm-b="${i}">× ${en ? "Remove" : "Sil"}</button></div>
                    <label class="fld">${en ? "Entity (Battery, Steps, Sensor...)" : "Varlık (Batarya, Adım, Sensör...)"}
                      <select data-b="${i}" data-bk="entity"><option value="">${en ? "Select" : "Seçin"}</option>${all.map((e) => `<option value="${e}" ${b.entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                    </label>
                    <div class="g2">
                      <label class="fld">${en ? "Icon" : "İkon"}<input type="text" data-b="${i}" data-bk="icon" id="bic_${i}" value="${b.icon || ""}" placeholder="mdi:battery" /></label>
                      <label class="fld">${en ? "Color (empty = auto)" : "Renk (boş = otomatik)"}<input type="text" data-b="${i}" data-bk="color" value="${b.color || ""}" placeholder="#10B981" /></label>
                    </div>
                  </div>`
                )
                .join("")}
              <button type="button" class="btn-sm pri" id="add_badge">+ ${en ? "Add Sub-Badge" : "Yeni Alt Rozet Ekle"}</button>
            </div>
          </details>
        </div>
      `;

      ["entity", "name", "accent_color"].forEach((k) => {
        this.shadowRoot.getElementById(k).onchange = (e) => this._emit({ [k]: e.target.value });
      });
      this.shadowRoot.getElementById("accent_color_pick").onchange = (e) => this._emit({ accent_color: e.target.value });
      const scCmp = this.shadowRoot.getElementById("compact");
      if (scCmp) scCmp.onchange = (e) => this._emit({ compact: e.target.checked });
      bindChipSelector(this.shadowRoot, "pstate", () => selStates, (next) => this._emit({ display_states: next }));
      this.shadowRoot.querySelectorAll("[data-b]").forEach((el) => {
        el.onchange = (e) => {
          const idx = Number(el.dataset.b);
          const bk = el.dataset.bk;
          const next = badges.map((b, i) => (i === idx ? Object.assign({}, b, { [bk]: e.target.value }) : b));
          this._emit({ sub_badges: next });
        };
      });
      badges.forEach((_, i) => {
        const icEl = this.shadowRoot.getElementById(`bic_${i}`);
        if (icEl) {
          attachIconPicker(this.shadowRoot, icEl, (val) => {
            const next = badges.map((b, idx) => (idx === i ? Object.assign({}, b, { icon: val }) : b));
            this._emit({ sub_badges: next });
          });
        }
      });
      this.shadowRoot.querySelectorAll("[data-rm-b]").forEach((btn) => {
        btn.onclick = () => this._emit({ sub_badges: badges.filter((_, i) => i !== Number(btn.dataset.rmB)), battery_entity: "" });
      });
      this.shadowRoot.getElementById("add_badge").onclick = () => {
        this._emit({ sub_badges: [...badges, { entity: "", icon: "mdi:battery", color: "" }] });
      };
    }
  }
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
      const en = getLang(this._hass) === "en";
      const all = this._hass ? Object.keys(this._hass.states).sort() : [];
      const selects = all.filter((e) => e.startsWith("select.") || e.startsWith("input_select."));
      const lights = all.filter((e) => e.startsWith("light."));
      const curLights = Array.isArray(c.color_entities) ? c.color_entities : [];
      const icSvg = resolveSvg(c.icon || "faewox:palette");
      this.shadowRoot.innerHTML = `
        <style>${ACCORDION_CSS}</style>
        <div class="wrap">
          <details class="acc" open>
            <summary>${en ? "1. Select Box & Appearance" : "1. Seçim Kutusu & Görünüm"}</summary>
            <div class="acc-body">
              <div class="g2">
                <label class="fld">${en ? "Select Entity" : "Seçim Varlığı (select / input_select)"}
                  <select id="entity">
                    <option value="">${en ? "Select" : "Seçin"}</option>
                    ${selects.map((e) => `<option value="${e}" ${c.entity === e ? "selected" : ""}>${e}</option>`).join("")}
                  </select>
                </label>
                <label class="fld">${en ? "Title" : "Başlık"}<input id="name" type="text" value="${c.name || ""}" placeholder="Cave Sahne" /></label>
              </div>
              <label class="fld">${en ? "Icon" : "İkon"}
                <div class="row">
                  <div class="pv">${icSvg || `<ha-icon icon="${c.icon || "mdi:palette"}" style="--mdc-icon-size:20px"></ha-icon>`}</div>
                  <input id="icon" type="text" value="${c.icon || "faewox:palette"}" placeholder="faewox:palette" />
                </div>
              </label>
              <label class="fld">${en ? "Fixed Color (empty = auto from scene & lights)" : "Sabit Renk (boş = sahneye & ışıklara göre otomatik)"}
                <div class="row">
                  <input id="accent_color_pick" type="color" value="${/^#[0-9a-fA-F]{6}$/.test(c.accent_color || "") ? c.accent_color : "#DE541E"}" />
                  <input id="accent_color" type="text" value="${c.accent_color || ""}" placeholder="${en ? "Auto" : "Otomatik"}" />
                </div>
              </label>
              <label class="chk"><input id="compact" type="checkbox" ${c.compact ? "checked" : ""} /> ${en ? "Compact Mode (Mobile / Kiosk)" : "Kompakt Görünüm (Mobil / Kiosk)"}</label>
            </div>
          </details>
          <details class="acc" open>
            <summary>${en ? `2. Live Room Color Lights (${curLights.length})` : `2. Canlı Renk Örnekleme Işıkları (${curLights.length})`}</summary>
            <div class="acc-body">
              <div class="chips">
                ${curLights.map((eid) => `<span class="chip">${eid}<button type="button" data-rm="${eid}">×</button></span>`).join("")}
              </div>
              <select id="add_light">
                <option value="">${en ? "+ Add Room Light..." : "+ Oda Işığı Ekle..."}</option>
                ${lights.map((e) => `<option value="${e}">${e}</option>`).join("")}
              </select>
            </div>
          </details>
        </div>
      `;
      ["entity", "name", "icon", "accent_color"].forEach((k) => {
        this.shadowRoot.getElementById(k).onchange = (e) => this._emit({ [k]: e.target.value });
      });
      this.shadowRoot.getElementById("accent_color_pick").onchange = (e) => this._emit({ accent_color: e.target.value });
      const scCmp = this.shadowRoot.getElementById("compact");
      if (scCmp) scCmp.onchange = (e) => this._emit({ compact: e.target.checked });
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
      STORE.listeners.add(this._onNav);
      loadIcons();
      window.addEventListener("hashchange", this._onNav);
      window.addEventListener("popstate", this._onNav);
    }

    disconnectedCallback() {
      STORE.listeners.delete(this._onNav);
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
          { name: "Evim", icon: "faewox:home", path: "/dashboard-evim/0" },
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
      const en = getLang(this._hass) === "en";
      const items = Array.isArray(c.items) && c.items.length ? c.items : FaewoxMobileNavCard.getStubConfig().items;
      this.shadowRoot.innerHTML = `
        <style>${ACCORDION_CSS}</style>
        <div class="wrap">
          <details class="acc" open>
            <summary>${en ? "1. Footer Behavior & Color" : "1. Alt Menü Görünümü & Renk"}</summary>
            <div class="acc-body">
              <label class="chk"><input id="mobile_only" type="checkbox" ${c.mobile_only !== false ? "checked" : ""} /> ${en ? "Show only on Mobile / Tablet (≤768px)" : "Sadece Mobil / Tablet ekranlarda göster (≤768px)"}</label>
              <label class="fld">${en ? "Active Tab Color" : "Aktif Sekme Rengi"}
                <div class="row">
                  <input id="accent_color_pick" type="color" value="${/^#[0-9a-fA-F]{6}$/.test(c.accent_color || "") ? c.accent_color : "#DE541E"}" />
                  <input id="accent_color" type="text" value="${c.accent_color || "#DE541E"}" />
                </div>
              </label>
            </div>
          </details>
          <details class="acc" open>
            <summary>${en ? `2. Navigation Tabs (${items.length})` : `2. Alt Menü Sekmeleri (${items.length})`}</summary>
            <div class="acc-body">
              ${items
                .map(
                  (it, i) => `
                  <div class="sub-box">
                    <div class="sub-hd"><span>#${i + 1} · ${it.name || "Tab"}</span><button type="button" class="btn-sm del" data-rm-tab="${i}">× ${en ? "Remove" : "Sil"}</button></div>
                    <div class="g2">
                      <label class="fld">${en ? "Name" : "Ad"}<input type="text" data-tab="${i}" data-tk="name" value="${it.name || ""}" /></label>
                      <label class="fld">${en ? "Path (#popup or /url)" : "Yol (#popup veya /sayfa)"}<input type="text" data-tab="${i}" data-tk="path" value="${it.path || ""}" /></label>
                    </div>
                    <label class="fld">${en ? "Icon" : "İkon"}<input type="text" data-tab="${i}" data-tk="icon" id="tic_${i}" value="${it.icon || ""}" placeholder="mdi:home" /></label>
                  </div>`
                )
                .join("")}
              <button type="button" class="btn-sm pri" id="add_tab">+ ${en ? "Add Tab" : "Yeni Sekme Ekle"}</button>
            </div>
          </details>
        </div>
      `;
      this.shadowRoot.getElementById("mobile_only").onchange = (e) => this._emit({ mobile_only: e.target.checked });
      this.shadowRoot.getElementById("accent_color").onchange = (e) => this._emit({ accent_color: e.target.value });
      this.shadowRoot.getElementById("accent_color_pick").onchange = (e) => this._emit({ accent_color: e.target.value });
      const scCmp = this.shadowRoot.getElementById("compact");
      if (scCmp) scCmp.onchange = (e) => this._emit({ compact: e.target.checked });
      this.shadowRoot.querySelectorAll("[data-tab]").forEach((el) => {
        el.onchange = (e) => {
          const idx = Number(el.dataset.tab);
          const tk = el.dataset.tk;
          const next = items.map((it, i) => (i === idx ? Object.assign({}, it, { [tk]: e.target.value }) : it));
          this._emit({ items: next });
        };
      });
      items.forEach((_, i) => {
        const icEl = this.shadowRoot.getElementById(`tic_${i}`);
        if (icEl) {
          attachIconPicker(this.shadowRoot, icEl, (val) => {
            const next = items.map((it, idx) => (idx === i ? Object.assign({}, it, { icon: val }) : it));
            this._emit({ items: next });
          });
        }
      });
      this.shadowRoot.querySelectorAll("[data-rm-tab]").forEach((btn) => {
        btn.onclick = () => this._emit({ items: items.filter((_, i) => i !== Number(btn.dataset.rmTab)) });
      });
      this.shadowRoot.getElementById("add_tab").onclick = () => {
        this._emit({ items: [...items, { name: "Yeni", icon: "mdi:star", path: "/dashboard-evim/0" }] });
      };
    }
  }

  // =========================================================================
  // 8. Obsidian Smart Camera Player (`custom:faewox-camera-card`)
  //    Zero-latency WebRTC under the hood + Privacy Shield + Snapshot + Light + Alert Border
  // =========================================================================
  class FaewoxCameraCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
      this._muted = true;
      this._manualPrivacy = null; // null = follow auto, true/false = manual override
      this._streamKey = "";
      this._built = false;
      this._clockT = null;
    }

    static getConfigElement() {
      return document.createElement("faewox-camera-card-editor");
    }

    static getStubConfig() {
      return {
        title: "Cave Camera",
        url: "",
        entity: "",
        aspect_ratio: "16/9",
        muted: true,
        accent_color: "#DE541E",
        icon: "mdi:cctv",
        header_mode: "bar", // "bar" | "overlay"
        auto_hide_controls: true,
        show_clock: true,
        click_lightbox: true,
        light_entity: "",
        privacy_entity: "",
        auto_privacy: false,
        alert_entity: "",
      };
    }

    setConfig(c) {
      this._config = Object.assign(FaewoxCameraCard.getStubConfig(), c || {});
      this._muted = this._config.muted !== false;
      this._built = false;
      this._streamKey = "";
      this._buildShell();
      this._syncDynamic();
    }

    set hass(h) {
      this._hass = h;
      if (!this._built) this._buildShell();
      this._syncDynamic();
    }

    connectedCallback() {
      this._clockT = setInterval(() => {
        const el = this.shadowRoot.getElementById("cam-clk");
        if (el) {
          el.textContent = new Date().toLocaleTimeString(getLang(this._hass) === "en" ? "en-GB" : "tr-TR", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          });
        }
      }, 1000);
    }

    disconnectedCallback() {
      clearInterval(this._clockT);
    }

    getCardSize() {
      return 4;
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6 };
    }

    _isPrivacyOn() {
      const c = this._config || {};
      const alertOn = c.alert_entity && this._hass?.states[c.alert_entity]?.state === "on";
      if (alertOn) return false; // Always reveal live video during security alert!
      if (this._manualPrivacy !== null) return this._manualPrivacy;
      if (c.auto_privacy && c.privacy_entity && this._hass?.states[c.privacy_entity]) {
        const s = this._hass.states[c.privacy_entity].state;
        return s === "home" || s === "on";
      }
      return false;
    }

    _findVideoEl() {
      const slot = this.shadowRoot.getElementById("player-slot");
      if (!slot) return null;
      const wc = slot.firstElementChild;
      if (!wc) return null;
      const direct = wc.querySelector?.("video");
      if (direct) return direct;
      if (wc.shadowRoot) {
        const v = wc.shadowRoot.querySelector("video");
        if (v) return v;
        const inner = wc.shadowRoot.querySelector("video-stream, ha-camera-stream");
        if (inner?.shadowRoot) return inner.shadowRoot.querySelector("video");
        if (inner) return inner.querySelector("video");
      }
      return null;
    }

    _mountPlayer(force = false) {
      const slot = this.shadowRoot.getElementById("player-slot");
      if (!slot) return;
      const c = this._config || {};
      const priv = this._isPrivacyOn();
      const targetKey = priv ? "PRIVACY" : `${c.url || ""}|${c.entity || ""}`;
      if (!force && targetKey === this._streamKey) return;
      this._streamKey = targetKey;
      slot.innerHTML = "";
      if (priv) return;

      if (customElements.get("webrtc-camera") && (c.url || c.entity)) {
        const el = document.createElement("webrtc-camera");
        const wcCfg = {
          ui: false,
          muted: this._muted,
          style:
            "video{width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;} video::-webkit-media-controls,video::-webkit-media-controls-enclosure{display:none!important;opacity:0!important;} .mode,.status,.header{display:none!important;}",
        };
        if (c.url) wcCfg.url = c.url;
        if (c.entity) wcCfg.entity = c.entity;
        if (typeof el.setConfig === "function") el.setConfig(wcCfg);
        if (this._hass) el.hass = this._hass;
        el.style.cssText = "display:block;width:100%;height:100%;pointer-events:none;";
        slot.appendChild(el);
        // Strip native HTML5 <video controls> attribute once WebRTC mounts it
        const stripControls = () => {
          const v = this._findVideoEl();
          if (v) {
            v.controls = false;
            v.removeAttribute("controls");
            v.muted = this._muted;
          }
        };
        setTimeout(stripControls, 150);
        setTimeout(stripControls, 600);
        setTimeout(stripControls, 1500);
      } else if (c.entity && this._hass?.states[c.entity]?.attributes?.entity_picture) {
        const img = document.createElement("img");
        img.src = this._hass.states[c.entity].attributes.entity_picture;
        img.style.cssText = "width:100%;height:100%;object-fit:cover;display:block;";
        slot.appendChild(img);
      } else {
        slot.innerHTML = `<div style="height:100%;display:grid;place-items:center;color:#7C818A;font-size:12.5px">${
          getLang(this._hass) === "en" ? "Configure RTSP URL or Camera Entity" : "RTSP adresi veya Kamera varlığı seçin"
        }</div>`;
      }
    }

    _takeSnapshot() {
      const v = this._findVideoEl();
      if (!v || !v.videoWidth) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = v.videoWidth;
        canvas.height = v.videoHeight;
        canvas.getContext("2d").drawImage(v, 0, 0, canvas.width, canvas.height);
        const a = document.createElement("a");
        const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
        a.download = `${(this._config.title || "camera").toLowerCase().replace(/\s+/g, "-")}-${ts}.png`;
        a.href = canvas.toDataURL("image/png");
        a.click();
      } catch (_) {}
    }

    _toggleFullscreen() {
      const stage = this.shadowRoot.getElementById("stage");
      if (!stage) return;
      if (document.fullscreenElement) {
        document.exitFullscreen?.();
      } else if (stage.requestFullscreen) {
        stage.requestFullscreen();
      }
    }

    _openLightbox() {
      const c = this._config || {};
      const en = getLang(this._hass) === "en";
      const ov = document.createElement("div");
      ov.style.cssText =
        "position:fixed;inset:0;z-index:99999;background:rgba(8,9,12,.86);backdrop-filter:blur(16px);display:grid;place-items:center;padding:20px;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;";
      ov.innerHTML = `
        <div style="width:min(960px,96vw);background:#131417;border:1px solid rgba(255,255,255,.14);border-radius:22px;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,.78);color:#ECEDEE">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.08)">
            <span style="display:inline-flex;align-items:center;gap:8px;font-weight:700;font-size:14px"><span style="width:8px;height:8px;border-radius:50%;background:#EF4444;box-shadow:0 0 8px #EF4444"></span>${c.title || "Camera"}</span>
            <button type="button" id="lb-x" style="width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:#1B1D22;color:#ECEDEE;cursor:pointer;font-size:15px">✕</button>
          </div>
          <div id="lb-slot" style="width:100%;aspect-ratio:16/9;background:#0B0C0E;position:relative"></div>
        </div>
      `;
      const close = () => { ov.remove(); this._mountPlayer(true); };
      ov.onclick = (e) => { if (e.target === ov) close(); };
      ov.querySelector("#lb-x").onclick = close;
      document.body.appendChild(ov);
      const lbSlot = ov.querySelector("#lb-slot");
      if (customElements.get("webrtc-camera") && (c.url || c.entity)) {
        const el = document.createElement("webrtc-camera");
        const wcCfg = { ui: true, muted: false, style: "video{width:100%;height:100%;object-fit:contain;display:block;}" };
        if (c.url) wcCfg.url = c.url;
        if (c.entity) wcCfg.entity = c.entity;
        if (typeof el.setConfig === "function") el.setConfig(wcCfg);
        if (this._hass) el.hass = this._hass;
        el.style.cssText = "display:block;width:100%;height:100%;";
        lbSlot.appendChild(el);
      } else {
        lbSlot.innerHTML = `<div style="height:100%;display:grid;place-items:center;color:#9AA0A6">${en ? "No WebRTC stream" : "Yayın bulunamadı"}</div>`;
      }
    }

    _buildShell() {
      this._built = true;
      const c = this._config || {};
      const en = getLang(this._hass) === "en";
      const col = c.accent_color || "#DE541E";
      const ratio = c.aspect_ratio || "16/9";
      const hMode = c.header_mode || "bar";
      const autoHide = c.auto_hide_controls !== false;
      const showClock = c.show_clock !== false;
      const clickLb = c.click_lightbox !== false;
      const svgIc = resolveSvg(c.icon || "");

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          @keyframes fwx-live-dot { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: .45; transform: scale(.82); } }
          @keyframes fwx-alert-ring { 0%,100% { box-shadow: 0 0 0 0 rgba(239,68,68,.55); } 50% { box-shadow: 0 0 0 6px rgba(239,68,68,.0); } }
          .card {
            position: relative; overflow: hidden; border-radius: 22px; background: #131417;
            border: 1px solid rgba(255,255,255,.10); transition: border-color .2s, box-shadow .2s;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE;
          }
          .card.alert { border-color: rgba(239,68,68,.85); animation: fwx-alert-ring 1.5s infinite; }
          .hd-bar {
            display: flex; align-items: center; justify-content: space-between; gap: 8px;
            padding: 9px 14px; background: linear-gradient(155deg, ${col}22 0%, rgba(15,16,20,.74) 65%);
            backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
            border-bottom: 1px solid rgba(255,255,255,.10);
          }
          .hd-bar.in-stage {
            position: absolute; top: 0; left: 0; right: 0; z-index: 4; pointer-events: none;
          }
          .hd-bar.above-stage {
            background: linear-gradient(155deg, ${col}18 0%, #131417 65%);
            border-bottom: 1px solid rgba(255,255,255,.07);
          }
          .hd-l { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; }
          .hd-l svg { width: 16px; height: 16px; display: block; }
          .stage { position: relative; width: 100%; aspect-ratio: ${ratio}; background: #0B0C0E; overflow: hidden; ${clickLb ? "cursor:pointer;" : ""} }
          .slot { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
          .top-bar {
            position: absolute; top: 10px; left: 10px; right: 10px; z-index: 4;
            display: flex; align-items: center; justify-content: space-between; gap: 8px; pointer-events: none;
          }
          .pill {
            pointer-events: auto; display: inline-flex; align-items: center; gap: 6px;
            padding: 5px 10px; border-radius: 99px; font-size: 11.5px; font-weight: 700;
            background: rgba(15,16,20,.72); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            border: 1px solid rgba(255,255,255,.12); color: #ECEDEE;
          }
          .pill svg { width: 15px; height: 15px; display: block; }
          .ldot { width: 7px; height: 7px; border-radius: 50%; background: #EF4444; box-shadow: 0 0 8px #EF4444; animation: fwx-live-dot 1.6s infinite; flex: none; }
          .ldot.off { background: #64748B; box-shadow: none; animation: none; }
          .clk { font-variant-numeric: tabular-nums; font-size: 11px; color: #9AA0A6; font-weight: 600; }
          .privacy-ov {
            position: absolute; inset: 0; z-index: 3; display: none; flex-direction: column;
            align-items: center; justify-content: center; gap: 8px; cursor: pointer;
            background: radial-gradient(circle at 50% 35%, ${col}24 0%, #101115 72%);
            backdrop-filter: blur(16px); text-align: center; padding: 16px;
          }
          .privacy-ov.show { display: flex; }
          .p-ic {
            width: 50px; height: 50px; border-radius: 16px; background: ${col}24; border: 1px solid ${col}55;
            display: grid; place-items: center; color: ${col};
          }
          .p-ttl { font-size: 14px; font-weight: 700; }
          .p-sub { font-size: 11.5px; color: #9AA0A6; }
          .ctrl-bar {
            position: absolute; left: 10px; right: 10px; bottom: 10px; z-index: 4;
            display: flex; align-items: center; justify-content: space-between; gap: 6px;
            opacity: ${autoHide ? "0" : "0.94"}; transform: translateY(${autoHide ? "6px" : "0"});
            transition: opacity .18s ease, transform .18s ease;
          }
          .stage:hover .ctrl-bar, .stage:focus-within .ctrl-bar, .card.priv-on .ctrl-bar { opacity: .96; transform: translateY(0); }
          .ctrl-grp {
            display: inline-flex; align-items: center; gap: 5px; padding: 4px; border-radius: 14px;
            background: rgba(15,16,20,.78); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
            border: 1px solid rgba(255,255,255,.12);
          }
          .cbtn {
            width: 30px; height: 30px; border-radius: 10px; border: 1px solid transparent;
            background: transparent; color: #D8DCE2; display: grid; place-items: center; cursor: pointer;
            transition: background .12s, color .12s, border-color .12s;
          }
          .cbtn:hover { background: rgba(255,255,255,.12); color: #fff; }
          .cbtn.on { background: ${col}33; border-color: ${col}77; color: ${col}; }
          .cbtn.lit { background: rgba(245,158,11,.26); border-color: rgba(245,158,11,.65); color: #FBBF24; }
        </style>
        <div class="card" id="card">
          ${
            hMode === "above"
              ? `<div class="hd-bar above-stage">
                  <span class="hd-l">
                    <span class="ldot" id="ldot"></span>
                    ${svgIc || `<ha-icon icon="${c.icon || "mdi:cctv"}" style="--mdc-icon-size:16px;color:${col}"></ha-icon>`}
                    <span>${c.title || "Camera"}</span>
                  </span>
                  ${showClock ? `<span class="clk" id="cam-clk">${new Date().toLocaleTimeString(en ? "en-GB" : "tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>` : ""}
                </div>`
              : ""
          }
          <div class="stage" id="stage">
            <div class="slot" id="player-slot"></div>
            <div class="privacy-ov" id="priv-ov">
              <div class="p-ic"><ha-icon icon="mdi:shield-lock-outline" style="--mdc-icon-size:26px"></ha-icon></div>
              <div class="p-ttl">${en ? "Privacy Mode Active" : "Gizlilik Modu Aktif"}</div>
              <div class="p-sub">${en ? "Tap to reveal live stream" : "Canlı yayını açmak için tıkla"}</div>
            </div>
            ${
              hMode === "bar"
                ? `<div class="hd-bar in-stage">
                    <span class="hd-l">
                      <span class="ldot" id="ldot"></span>
                      ${svgIc || `<ha-icon icon="${c.icon || "mdi:cctv"}" style="--mdc-icon-size:16px;color:${col}"></ha-icon>`}
                      <span>${c.title || "Camera"}</span>
                    </span>
                    ${showClock ? `<span class="clk" id="cam-clk">${new Date().toLocaleTimeString(en ? "en-GB" : "tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>` : ""}
                  </div>`
                : hMode === "overlay"
                ? `<div class="top-bar">
                    <span class="pill">
                      <span class="ldot" id="ldot"></span>
                      ${svgIc || `<ha-icon icon="${c.icon || "mdi:cctv"}" style="--mdc-icon-size:15px;color:${col}"></ha-icon>`}
                      <span>${c.title || "Camera"}</span>
                    </span>
                    ${showClock ? `<span class="pill clk" id="cam-clk">${new Date().toLocaleTimeString(en ? "en-GB" : "tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>` : ""}
                  </div>`
                : ""
            }
            <div class="ctrl-bar" id="ctrl-bar">
              <div class="ctrl-grp">
                <button type="button" class="cbtn" id="btn-mute" title="${en ? "Mute / Unmute" : "Ses Aç / Kapat"}"><ha-icon id="ic-mute" icon="mdi:volume-off" style="--mdc-icon-size:17px"></ha-icon></button>
                <button type="button" class="cbtn" id="btn-snap" title="${en ? "Save Snapshot" : "Anlık Fotoğraf İndir"}"><ha-icon icon="mdi:camera-outline" style="--mdc-icon-size:17px"></ha-icon></button>
                ${c.light_entity ? `<button type="button" class="cbtn" id="btn-light" title="${en ? "Toggle Room Light" : "Oda Işığını Aç / Kapat"}"><ha-icon icon="mdi:lightbulb-outline" style="--mdc-icon-size:17px"></ha-icon></button>` : ""}
              </div>
              <div class="ctrl-grp">
                <button type="button" class="cbtn" id="btn-priv" title="${en ? "Privacy Shield" : "Gizlilik Perdesi"}"><ha-icon icon="mdi:eye-off-outline" style="--mdc-icon-size:17px"></ha-icon></button>
                <button type="button" class="cbtn" id="btn-reload" title="${en ? "Reload Stream" : "Yayını Yenile"}"><ha-icon icon="mdi:refresh" style="--mdc-icon-size:17px"></ha-icon></button>
                <button type="button" class="cbtn" id="btn-fs" title="${en ? "Enlarge / Fullscreen" : "Büyüt / Tam Ekran"}"><ha-icon icon="mdi:fullscreen" style="--mdc-icon-size:18px"></ha-icon></button>
              </div>
            </div>
          </div>
        </div>
      `;

      const stop = (fn) => (e) => { e.stopPropagation(); fn(e); };
      if (clickLb) {
        this.shadowRoot.getElementById("stage").onclick = () => {
          if (!this._isPrivacyOn()) this._openLightbox();
        };
      }
      this.shadowRoot.getElementById("priv-ov").onclick = stop(() => {
        this._manualPrivacy = false;
        this._syncDynamic();
      });
      this.shadowRoot.getElementById("btn-priv").onclick = stop(() => {
        this._manualPrivacy = !this._isPrivacyOn();
        this._syncDynamic();
      });
      this.shadowRoot.getElementById("btn-mute").onclick = stop(() => {
        this._muted = !this._muted;
        const v = this._findVideoEl();
        if (v) v.muted = this._muted;
        this._syncDynamic();
      });
      this.shadowRoot.getElementById("btn-snap").onclick = stop(() => this._takeSnapshot());
      this.shadowRoot.getElementById("btn-reload").onclick = stop(() => this._mountPlayer(true));
      this.shadowRoot.getElementById("btn-fs").onclick = stop(() => (clickLb ? this._openLightbox() : this._toggleFullscreen()));
      const lBtn = this.shadowRoot.getElementById("btn-light");
      if (lBtn) {
        lBtn.onclick = stop(() => {
          if (this._hass && c.light_entity) {
            const dom = c.light_entity.split(".")[0];
            this._hass.callService(dom === "light" ? "light" : "homeassistant", "toggle", { entity_id: c.light_entity });
          }
        });
      }
    }

    _syncDynamic() {
      const c = this._config || {};
      const card = this.shadowRoot.getElementById("card");
      if (!card) return;
      const priv = this._isPrivacyOn();
      const alertOn = Boolean(c.alert_entity && this._hass?.states[c.alert_entity]?.state === "on");
      card.classList.toggle("alert", alertOn);
      card.classList.toggle("priv-on", priv);
      this.shadowRoot.getElementById("priv-ov")?.classList.toggle("show", priv);
      this.shadowRoot.getElementById("ldot")?.classList.toggle("off", priv);
      this.shadowRoot.getElementById("btn-priv")?.classList.toggle("on", priv);
      const icMute = this.shadowRoot.getElementById("ic-mute");
      if (icMute) icMute.setAttribute("icon", this._muted ? "mdi:volume-off" : "mdi:volume-high");
      this.shadowRoot.getElementById("btn-mute")?.classList.toggle("on", !this._muted);
      const lBtn = this.shadowRoot.getElementById("btn-light");
      if (lBtn && c.light_entity && this._hass) {
        lBtn.classList.toggle("lit", this._hass.states[c.light_entity]?.state === "on");
      }
      this._mountPlayer(false);
    }
  }

  class FaewoxCameraCardEditor extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); this._config = {}; this._hass = null; }
    setConfig(c) { this._config = Object.assign(FaewoxCameraCard.getStubConfig(), c || {}); this._render(); }
    set hass(h) { this._hass = h; if (!this.shadowRoot.innerHTML) this._render(); }
    _emit(p) {
      this._config = Object.assign({}, this._config, p);
      this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: this._config } }));
      this._render();
    }
    _render() {
      const c = this._config || {};
      const en = getLang(this._hass) === "en";
      const all = this._hass ? Object.keys(this._hass.states).sort() : [];
      const cams = all.filter((e) => e.startsWith("camera."));
      const lights = all.filter((e) => e.startsWith("light.") || e.startsWith("switch."));
      const persons = all.filter((e) => e.startsWith("person.") || e.startsWith("binary_sensor.") || e.startsWith("input_boolean."));
      const bins = all.filter((e) => e.startsWith("binary_sensor."));
      const icSvg = resolveSvg(c.icon || "");

      this.shadowRoot.innerHTML = `
        <style>${ACCORDION_CSS}</style>
        <div class="wrap">
          <details class="acc" open>
            <summary>${en ? "1. Camera & Stream" : "1. Kamera & Yayın"}</summary>
            <div class="acc-body">
              <div class="g2">
                <label class="fld">${en ? "Title" : "Başlık"}<input id="title" type="text" value="${c.title || ""}" placeholder="Cave Camera" /></label>
                <label class="fld">${en ? "Aspect Ratio" : "En-Boy Oranı"}
                  <select id="aspect_ratio">
                    <option value="16/9" ${(c.aspect_ratio || "16/9") === "16/9" ? "selected" : ""}>16:9 (Geniş)</option>
                    <option value="4/3" ${c.aspect_ratio === "4/3" ? "selected" : ""}>4:3 (Klasik)</option>
                    <option value="21/9" ${c.aspect_ratio === "21/9" ? "selected" : ""}>21:9 (Kompakt)</option>
                  </select>
                </label>
              </div>
              <label class="fld">${en ? "RTSP / Stream URL (WebRTC)" : "RTSP / Yayın Adresi (WebRTC)"}<input id="url" type="text" value="${c.url || ""}" placeholder="rtsp://user:pass@192.168.1.78:554/..." /></label>
              <label class="fld">${en ? "Or HA Camera Entity (optional)" : "Veya HA Kamera Varlığı (opsiyonel)"}
                <select id="entity"><option value="">${en ? "None" : "Yok"}</option>${cams.map((e) => `<option value="${e}" ${c.entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
              </label>
              <label class="chk"><input id="muted" type="checkbox" ${c.muted !== false ? "checked" : ""} /> ${en ? "Start Muted" : "Başlangıçta Sessiz"}</label>
            </div>
          </details>

          <details class="acc" open>
            <summary>${en ? "2. Design & Quick Controls" : "2. Tasarım & Hızlı Kontroller"}</summary>
            <div class="acc-body">
              <div class="g2">
                <label class="fld">${en ? "Header Style" : "Başlık Konumu"}
                  <select id="header_mode">
                    <option value="bar" ${(c.header_mode || "bar") === "bar" ? "selected" : ""}>${en ? "Glass Bar (Inside Video)" : "Cam Üst Çubuk (Video İçi)"}</option>
                    <option value="overlay" ${c.header_mode === "overlay" ? "selected" : ""}>${en ? "Floating Pills (Inside Video)" : "Yüzen Rozetler (Video İçi)"}</option>
                    <option value="above" ${c.header_mode === "above" ? "selected" : ""}>${en ? "Top Bar (Above Video)" : "Ayrı Üst Çubuk (Video Üstü)"}</option>
                  </select>
                </label>
                <label class="fld">${en ? "Quick Room Light Button" : "Hızlı Oda Işığı Butonu"}
                  <select id="light_entity"><option value="">${en ? "None" : "Yok"}</option>${lights.map((e) => `<option value="${e}" ${c.light_entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                </label>
              </div>
              <div class="g2">
                <label class="fld">${en ? "Accent Color" : "Vurgu Rengi"}
                  <div class="row">
                    <input id="accent_color_pick" type="color" value="${/^#[0-9a-fA-F]{6}$/.test(c.accent_color || "") ? c.accent_color : "#DE541E"}" />
                    <input id="accent_color" type="text" value="${c.accent_color || "#DE541E"}" />
                  </div>
                </label>
                <label class="fld">${en ? "Icon" : "İkon"}
                  <div class="row">
                    <div class="pv">${icSvg || `<ha-icon icon="${c.icon || "mdi:cctv"}" style="--mdc-icon-size:20px"></ha-icon>`}</div>
                    <input id="icon" type="text" value="${c.icon || "mdi:cctv"}" placeholder="mdi:cctv" />
                  </div>
                </label>
              </div>
              <label class="chk"><input id="auto_hide_controls" type="checkbox" ${c.auto_hide_controls !== false ? "checked" : ""} /> ${en ? "Auto-hide controls (show on hover)" : "Kontrolleri otomatik gizle (üzerine gelince aç)"}</label>
              <label class="chk"><input id="show_clock" type="checkbox" ${c.show_clock !== false ? "checked" : ""} /> ${en ? "Show live clock" : "Canlı saati göster"}</label>
              <label class="chk"><input id="click_lightbox" type="checkbox" ${c.click_lightbox !== false ? "checked" : ""} /> ${en ? "Open Obsidian Lightbox Pop-up on click" : "Tıklayınca Obsidian Büyük Pop-up aç"}</label>
            </div>
          </details>

          <details class="acc">
            <summary>${en ? "3. Privacy Shield & Motion Alert" : "3. Gizlilik Perdesi & Hareket Uyarısı"}</summary>
            <div class="acc-body">
              <label class="chk"><input id="auto_privacy" type="checkbox" ${c.auto_privacy ? "checked" : ""} /> ${en ? "Auto-hide stream when Home" : "Evdeyken görüntüyü otomatik gizle"}</label>
              <div class="g2">
                <label class="fld">${en ? "Privacy Entity (Person / Switch)" : "Gizlilik Varlığı (Kişi / Anahtar)"}
                  <select id="privacy_entity"><option value="">${en ? "None" : "Yok"}</option>${persons.map((e) => `<option value="${e}" ${c.privacy_entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                </label>
                <label class="fld">${en ? "Alert Sensor (Door / Motion)" : "Uyarı Sensörü (Kapı / Hareket)"}
                  <select id="alert_entity"><option value="">${en ? "None" : "Yok"}</option>${bins.map((e) => `<option value="${e}" ${c.alert_entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                </label>
              </div>
            </div>
          </details>
        </div>
      `;

      ["title", "aspect_ratio", "url", "entity", "header_mode", "accent_color", "light_entity", "icon", "privacy_entity", "alert_entity"].forEach((k) => {
        this.shadowRoot.getElementById(k).onchange = (e) => this._emit({ [k]: e.target.value });
      });
      this.shadowRoot.getElementById("accent_color_pick").onchange = (e) => this._emit({ accent_color: e.target.value });
      const scCmp = this.shadowRoot.getElementById("compact");
      if (scCmp) scCmp.onchange = (e) => this._emit({ compact: e.target.checked });
      ["muted", "auto_privacy", "auto_hide_controls", "show_clock", "click_lightbox"].forEach((k) => {
        this.shadowRoot.getElementById(k).onchange = (e) => this._emit({ [k]: e.target.checked });
      });
      attachIconPicker(this.shadowRoot, this.shadowRoot.getElementById("icon"), (val) => this._emit({ icon: val }));
    }
  }

  // =========================================================================
  // 9. Obsidian Smart TV & Media Player Card (`custom:faewox-media-card`)
  //    Supports media_player.* + optional companion power/volume/mute/soundbar switches!
  // =========================================================================
  class FaewoxMediaCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
    }

    static getConfigElement() {
      return document.createElement("faewox-media-card-editor");
    }

    static getStubConfig(hass) {
      const mp = hass ? Object.keys(hass.states).find((e) => e.startsWith("media_player.")) || "" : "";
      return {
        entity: mp,
        name: "TV & Medya",
        icon: "faewox:tv-ambient-sync",
        accent_color: "#38BDF8",
        power_entity: "",
        sound_entity: "",
        volume_entity: "",
        mute_entity: "",
      };
    }

    setConfig(c) {
      this._config = Object.assign(FaewoxMediaCard.getStubConfig(), c || {});
      this._render();
    }

    set hass(h) {
      this._hass = h;
      this._render();
    }

    getCardSize() {
      return 3;
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6 };
    }

    _render() {
      const c = this._config || {};
      const en = getLang(this._hass) === "en";
      const st = this._hass && c.entity ? this._hass.states[c.entity] : null;
      const a = (st && st.attributes) || {};
      const pSt = this._hass && c.power_entity ? this._hass.states[c.power_entity] : null;
      const sSt = this._hass && c.sound_entity ? this._hass.states[c.sound_entity] : null;
      const vSt = this._hass && c.volume_entity ? this._hass.states[c.volume_entity] : null;
      const mSt = this._hass && c.mute_entity ? this._hass.states[c.mute_entity] : null;

      const mpOn = st && !["off", "unavailable", "unknown", "standby"].includes(st.state);
      const isOn = pSt ? pSt.state === "on" || Boolean(mpOn) : Boolean(mpOn);
      const playing = st?.state === "playing";
      const col = c.accent_color || (playing ? "#DE541E" : "#38BDF8");
      const name = c.name || a.friendly_name || (en ? "TV & Media" : "TV & Medya");
      const art = a.entity_picture || "";
      const mediaTitle = a.media_title || a.app_name || a.source || (isOn ? (playing ? (en ? "Playing" : "Oynatılıyor") : en ? "On" : "Açık") : en ? "Off" : "Kapalı");
      const mediaSub = a.media_artist || a.media_series_title || (st?.state === "unavailable" ? (en ? "Offline / Standby" : "Çevrimdışı / Beklemede") : a.source || "");
      const volPct =
        a.volume_level != null
          ? Math.round(Number(a.volume_level) * 100)
          : vSt && !Number.isNaN(Number(vSt.state))
          ? Math.round(Number(vSt.state))
          : 30;
      const muted = a.is_volume_muted === true || mSt?.state === "on";
      const sources = Array.isArray(a.source_list) ? a.source_list : [];
      const soundOn = sSt?.state === "on";
      const svgIc = resolveSvg(c.icon || "faewox:tv-ambient-sync");

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          .card {
            background: linear-gradient(155deg, ${isOn ? col + "24" : "rgba(255,255,255,.04)"} 0%, #131417 58%);
            border: 1px solid ${isOn ? col + "55" : "rgba(255,255,255,.09)"};
            border-radius: 22px; padding: 15px 16px; display: grid; gap: 12px;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE;
          }
          .top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
          .l { display: flex; align-items: center; gap: 12px; min-width: 0; }
          .art {
            width: 48px; height: 48px; border-radius: 14px; overflow: hidden; flex: none;
            background: ${isOn ? col + "22" : "#18191D"}; border: 1px solid ${isOn ? col + "55" : "rgba(255,255,255,.09)"};
            display: grid; place-items: center;
          }
          .art img { width: 100%; height: 100%; object-fit: cover; display: block; }
          .art svg { width: 24px; height: 24px; display: block; }
          .meta { min-width: 0; }
          .lbl { font-size: 10.5px; text-transform: uppercase; letter-spacing: .07em; color: ${isOn ? col : "#7C818A"}; font-weight: 700; }
          .ttl { font-size: 14.5px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
          .sub { font-size: 11.5px; color: #9AA0A6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
          .rbtns { display: inline-flex; align-items: center; gap: 6px; flex: none; }
          .ibtn {
            height: 34px; min-width: 34px; padding: 0 9px; border-radius: 11px;
            border: 1px solid rgba(255,255,255,.10); background: #18191D; color: #D8DCE2;
            display: inline-flex; align-items: center; justify-content: center; gap: 5px;
            font-size: 11.5px; font-weight: 700; cursor: pointer;
          }
          .ibtn:hover { background: #22252C; }
          .ibtn.on { background: ${col}24; border-color: ${col}66; color: ${col}; }
          .ibtn.snd { background: rgba(245,158,11,.20); border-color: rgba(245,158,11,.55); color: #FBBF24; }
          .ctrl { display: grid; grid-template-columns: 36px 42px 36px 1fr; gap: 8px; align-items: center; }
          .vol-row { display: flex; align-items: center; gap: 8px; }
          input[type="range"] { flex: 1; accent-color: ${col}; height: 5px; cursor: pointer; }
          select.src {
            width: 100%; height: 34px; border-radius: 10px; border: 1px solid rgba(255,255,255,.10);
            background: #18191D; color: #ECEDEE; font-size: 12.5px; font-weight: 600; padding: 0 10px;
          }
        </style>
        <div class="card">
          <div class="top">
            <div class="l" id="open-info" style="cursor:pointer">
              <div class="art">${art ? `<img src="${art}" alt="${name}"/>` : svgIc || `<ha-icon icon="mdi:television" style="--mdc-icon-size:24px;color:${col}"></ha-icon>`}</div>
              <div class="meta">
                <div class="lbl">${name}</div>
                <div class="ttl">${mediaTitle}</div>
                ${mediaSub ? `<div class="sub">${mediaSub}</div>` : ""}
              </div>
            </div>
            <div class="rbtns">
              ${c.sound_entity ? `<button type="button" class="ibtn ${soundOn ? "snd" : ""}" id="btn-snd" title="${en ? "Sound System" : "Ses Sistemi"}"><ha-icon icon="mdi:speaker" style="--mdc-icon-size:17px"></ha-icon></button>` : ""}
              <button type="button" class="ibtn ${isOn ? "on" : ""}" id="btn-pwr" title="${en ? "Power" : "Aç / Kapat"}"><ha-icon icon="mdi:power" style="--mdc-icon-size:18px"></ha-icon></button>
            </div>
          </div>

          <div class="ctrl">
            <button type="button" class="ibtn" id="btn-prev"><ha-icon icon="mdi:skip-previous" style="--mdc-icon-size:18px"></ha-icon></button>
            <button type="button" class="ibtn ${playing ? "on" : ""}" id="btn-play"><ha-icon icon="${playing ? "mdi:pause" : "mdi:play"}" style="--mdc-icon-size:20px"></ha-icon></button>
            <button type="button" class="ibtn" id="btn-next"><ha-icon icon="mdi:skip-next" style="--mdc-icon-size:18px"></ha-icon></button>
            <div class="vol-row">
              <button type="button" class="ibtn ${muted ? "on" : ""}" id="btn-mute" style="min-width:32px;height:32px;padding:0"><ha-icon icon="${muted ? "mdi:volume-off" : "mdi:volume-high"}" style="--mdc-icon-size:16px"></ha-icon></button>
              <input type="range" id="vol" min="0" max="100" value="${volPct}" />
            </div>
          </div>

          ${
            sources.length
              ? `<select class="src" id="src">${sources.map((s) => `<option value="${s}" ${a.source === s ? "selected" : ""}>${s}</option>`).join("")}</select>`
              : ""
          }
        </div>
      `;

      const callMp = (svc, data = {}) => {
        if (this._hass && c.entity) this._hass.callService("media_player", svc, Object.assign({ entity_id: c.entity }, data));
      };
      this.shadowRoot.getElementById("open-info").onclick = () => {
        const target = c.entity || c.power_entity;
        if (target) this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: target } }));
      };
      this.shadowRoot.getElementById("btn-pwr").onclick = () => {
        if (!this._hass) return;
        if (c.power_entity) this._hass.callService("homeassistant", "toggle", { entity_id: c.power_entity });
        else if (c.entity) callMp("toggle");
      };
      const sndBtn = this.shadowRoot.getElementById("btn-snd");
      if (sndBtn) {
        sndBtn.onclick = () => {
          if (this._hass && c.sound_entity) this._hass.callService("homeassistant", "toggle", { entity_id: c.sound_entity });
        };
      }
      this.shadowRoot.getElementById("btn-prev").onclick = () => callMp("media_previous_track");
      this.shadowRoot.getElementById("btn-play").onclick = () => callMp("media_play_pause");
      this.shadowRoot.getElementById("btn-next").onclick = () => callMp("media_next_track");
      this.shadowRoot.getElementById("btn-mute").onclick = () => {
        if (c.mute_entity && this._hass) this._hass.callService("homeassistant", "toggle", { entity_id: c.mute_entity });
        else callMp("volume_mute", { is_volume_muted: !muted });
      };
      this.shadowRoot.getElementById("vol").onchange = (e) => {
        const val = Number(e.target.value);
        if (c.volume_entity && this._hass) this._hass.callService("number", "set_value", { entity_id: c.volume_entity, value: val });
        else callMp("volume_set", { volume_level: val / 100 });
      };
      const srcEl = this.shadowRoot.getElementById("src");
      if (srcEl) srcEl.onchange = (e) => callMp("select_source", { source: e.target.value });
    }
  }

  class FaewoxMediaCardEditor extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); this._config = {}; this._hass = null; }
    setConfig(c) { this._config = Object.assign(FaewoxMediaCard.getStubConfig(), c || {}); this._render(); }
    set hass(h) { this._hass = h; if (!this.shadowRoot.innerHTML) this._render(); }
    _emit(p) {
      this._config = Object.assign({}, this._config, p);
      this.dispatchEvent(new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config: this._config } }));
      this._render();
    }
    _render() {
      const c = this._config || {};
      const en = getLang(this._hass) === "en";
      const all = this._hass ? Object.keys(this._hass.states).sort() : [];
      const mps = all.filter((e) => e.startsWith("media_player."));
      const sws = all.filter((e) => e.startsWith("switch."));
      const nums = all.filter((e) => e.startsWith("number."));
      const icSvg = resolveSvg(c.icon || "faewox:tv-ambient-sync");
      this.shadowRoot.innerHTML = `
        <style>${ACCORDION_CSS}</style>
        <div class="wrap">
          <details class="acc" open>
            <summary>${en ? "1. TV / Media Player" : "1. TV / Medya Oynatıcı"}</summary>
            <div class="acc-body">
              <div class="g2">
                <label class="fld">${en ? "Media Player Entity" : "Medya Varlığı (media_player)"}
                  <select id="entity"><option value="">${en ? "None" : "Yok"}</option>${mps.map((e) => `<option value="${e}" ${c.entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                </label>
                <label class="fld">${en ? "Title" : "Başlık"}<input id="name" type="text" value="${c.name || ""}" placeholder="Philips TV" /></label>
              </div>
              <div class="g2">
                <label class="fld">${en ? "Accent Color" : "Vurgu Rengi"}
                  <div class="row">
                    <input id="accent_color_pick" type="color" value="${/^#[0-9a-fA-F]{6}$/.test(c.accent_color || "") ? c.accent_color : "#38BDF8"}" />
                    <input id="accent_color" type="text" value="${c.accent_color || "#38BDF8"}" />
                  </div>
                </label>
                <label class="fld">${en ? "Icon" : "İkon"}
                  <div class="row">
                    <div class="pv">${icSvg || `<ha-icon icon="${c.icon || "mdi:television"}" style="--mdc-icon-size:20px"></ha-icon>`}</div>
                    <input id="icon" type="text" value="${c.icon || "faewox:tv-ambient-sync"}" />
                  </div>
                </label>
              </div>
            </div>
          </details>
          <details class="acc">
            <summary>${en ? "2. Companion Switches (Soundbar / Matter TV)" : "2. Yardımcı Kontroller (Ses Sistemi / Matter TV)"}</summary>
            <div class="acc-body">
              <div class="g2">
                <label class="fld">${en ? "Sound System Switch" : "TV Ses Sistemi Prizi"}
                  <select id="sound_entity"><option value="">${en ? "None" : "Yok"}</option>${sws.map((e) => `<option value="${e}" ${c.sound_entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                </label>
                <label class="fld">${en ? "TV Power Switch (optional)" : "TV Güç Anahtarı (opsiyonel)"}
                  <select id="power_entity"><option value="">${en ? "Use Media Player" : "Medya Varlığını Kullan"}</option>${sws.map((e) => `<option value="${e}" ${c.power_entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                </label>
              </div>
              <div class="g2">
                <label class="fld">${en ? "Volume Number Entity (optional)" : "Ses Seviyesi (number, opsiyonel)"}
                  <select id="volume_entity"><option value="">${en ? "Use Media Player" : "Medya Varlığını Kullan"}</option>${nums.map((e) => `<option value="${e}" ${c.volume_entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                </label>
                <label class="fld">${en ? "Mute Switch (optional)" : "Sessize Alma Anahtarı (opsiyonel)"}
                  <select id="mute_entity"><option value="">${en ? "Use Media Player" : "Medya Varlığını Kullan"}</option>${sws.map((e) => `<option value="${e}" ${c.mute_entity === e ? "selected" : ""}>${e}</option>`).join("")}</select>
                </label>
              </div>
            </div>
          </details>
        </div>
      `;
      ["entity", "name", "accent_color", "icon", "sound_entity", "power_entity", "volume_entity", "mute_entity"].forEach((k) => {
        this.shadowRoot.getElementById(k).onchange = (e) => this._emit({ [k]: e.target.value });
      });
      this.shadowRoot.getElementById("accent_color_pick").onchange = (e) => this._emit({ accent_color: e.target.value });
      const scCmp = this.shadowRoot.getElementById("compact");
      if (scCmp) scCmp.onchange = (e) => this._emit({ compact: e.target.checked });
      attachIconPicker(this.shadowRoot, this.shadowRoot.getElementById("icon"), (val) => this._emit({ icon: val }));
    }
  }

  // =========================================================================
  // 10. Landscape Phone Kiosk Deck + Built-in Header/Sidebar Hider (`custom:faewox-kiosk-card`)
  // =========================================================================
  function applyFaewoxKioskChrome(hideHeader, hideSidebar, tightPadding = false, verticalAlign = "top") {
    try {
      const sp = new URLSearchParams(window.location.search);
      const isEdit = sp.get("edit") === "1" || sp.get("kiosk") === "0";
      const ha = document.querySelector("home-assistant");
      const main = ha?.shadowRoot?.querySelector("home-assistant-main");
      const drawer = main?.shadowRoot?.querySelector("ha-drawer");
      const panel = drawer?.querySelector("partial-panel-resolver")?.querySelector("ha-panel-lovelace");
      const huiRoot = panel?.shadowRoot?.querySelector("hui-root");
      const huiView = huiRoot?.shadowRoot?.querySelector("hui-view");
      const secView = huiView?.querySelector("hui-sections-view") || huiView?.shadowRoot?.querySelector("hui-sections-view");
      const vAlign = verticalAlign === true ? "center" : verticalAlign === "center" || verticalAlign === "bottom" ? verticalAlign : "top";

      const setStyle = (root, id, css) => {
        if (!root) return;
        let st = root.querySelector(`#${id}`);
        if (!css) {
          if (st) st.remove();
          return;
        }
        if (!st) {
          st = document.createElement("style");
          st.id = id;
          root.appendChild(st);
        }
        if (st.textContent !== css) st.textContent = css;
      };

      if (isEdit || (!hideHeader && !hideSidebar && !tightPadding && vAlign === "top")) {
        setStyle(huiRoot?.shadowRoot, "faewox-kiosk-hdr", "");
        setStyle(drawer?.shadowRoot, "faewox-kiosk-sbr", "");
        setStyle(secView?.shadowRoot, "faewox-kiosk-sec", "");
        return;
      }

      const hdrCss = [
        hideHeader
          ? `.header { display: none !important; height: 0 !important; }
             #view { min-height: 100dvh !important; padding-top: 0 !important; margin-top: 0 !important; }
             :host { --header-height: 0px !important; }`
          : "",
        tightPadding
          ? `#view { padding: 6px !important; }
             hui-sections-view { --ha-view-sections-column-gap: 10px !important; --ha-view-sections-row-gap: 10px !important; }`
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      setStyle(huiRoot?.shadowRoot, "faewox-kiosk-hdr", hdrCss);

      setStyle(
        drawer?.shadowRoot,
        "faewox-kiosk-sbr",
        hideSidebar
          ? `.mdc-drawer { display: none !important; width: 0 !important; }
             .mdc-drawer-app-content { margin-left: 0 !important; padding-left: 0 !important; }`
          : ""
      );

      const cssAlign = vAlign === "center" ? "center" : vAlign === "bottom" ? "end" : "";
      const secCss = [
        cssAlign
          ? `.container { align-items: ${cssAlign} !important; align-content: ${cssAlign} !important; min-height: calc(100dvh - 12px) !important; }
             .section { align-self: ${cssAlign} !important; }`
          : "",
        tightPadding
          ? `.container { padding: 4px !important; gap: 10px !important; }`
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      setStyle(secView?.shadowRoot, "faewox-kiosk-sec", secCss);
    } catch (_) {}
  }

  // =========================================================================
  // 10b. Invisible Drop-In Kiosk Header/Sidebar Hider (`custom:faewox-kiosk-mode`)
  //      Drop into ANY sections view to hide HA header/sidebar only on that view!
  // =========================================================================
  class FaewoxKioskModeCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
    }

    static getConfigElement() {
      return document.createElement("faewox-kiosk-mode-editor");
    }

    static getStubConfig() {
      return { hide_header: true, hide_sidebar: true, vertical_align: "center", mobile_only: false, tight_padding: true };
    }

    setConfig(c) {
      this._config = Object.assign(FaewoxKioskModeCard.getStubConfig(), c || {});
      this._apply();
      this._render();
    }

    set hass(h) {
      this._hass = h;
      this._apply();
      this._render();
    }

    connectedCallback() {
      this._apply();
      this._t = setInterval(() => {
        this._apply();
        this._render();
      }, 1000);
    }

    disconnectedCallback() {
      clearInterval(this._t);
      applyFaewoxKioskChrome(false, false, false, "top");
    }

    getCardSize() {
      return 0;
    }

    getGridOptions() {
      return { columns: 12, rows: 0 };
    }

    _isEdit() {
      return new URLSearchParams(window.location.search).get("edit") === "1";
    }

    _vAlign() {
      const c = this._config || {};
      if (c.vertical_align) return c.vertical_align;
      return c.center_vertically ? "center" : "top";
    }

    _apply() {
      const c = this._config || {};
      if (c.mobile_only && window.innerWidth > 960) {
        applyFaewoxKioskChrome(false, false, false, "top");
        return;
      }
      applyFaewoxKioskChrome(c.hide_header !== false, c.hide_sidebar !== false, c.tight_padding !== false, this._vAlign());
    }

    _render() {
      const edit = this._isEdit();
      const en = getLang(this._hass) === "en";
      if (!edit) {
        this.style.display = "none";
        this.shadowRoot.innerHTML = "";
        return;
      }
      this.style.display = "block";
      const c = this._config || {};
      const va = this._vAlign();
      const vaLabel = va === "center" ? (en ? "Align: Center" : "Hiza: Orta") : va === "bottom" ? (en ? "Align: Bottom" : "Hiza: Aşağı") : en ? "Align: Top" : "Hiza: Yukarı";
      const flags = [
        c.hide_header !== false ? (en ? "Header Hidden" : "Üst Bar Gizli") : null,
        c.hide_sidebar !== false ? (en ? "Sidebar Hidden" : "Sol Menü Gizli") : null,
        vaLabel,
        c.mobile_only ? (en ? "Mobile Only" : "Sadece Mobil") : null,
      ]
        .filter(Boolean)
        .join(" · ");
      this.shadowRoot.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;border-radius:14px;background:rgba(222,84,30,.12);border:1px dashed rgba(222,84,30,.55);color:#ECEDEE;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12px">
          <span style="display:inline-flex;align-items:center;gap:7px;font-weight:700"><ha-icon icon="mdi:fullscreen" style="--mdc-icon-size:16px;color:#DE541E"></ha-icon>${en ? "Faewox Kiosk Mode" : "Faewox Kiosk Modu"}</span>
          <span style="color:#9AA0A6;font-size:11px">${flags || (en ? "Inactive" : "Pasif")}</span>
        </div>
      `;
    }
  }

  const FaewoxKioskModeEditor = makeSimpleEditor(
    [
      {
        key: "vertical_align",
        label: "Bölümlerin Dikey Hizalaması",
        label_en: "Vertical Section Alignment",
        kind: "select",
        def: "center",
        options: [
          { value: "top", label: "Yukarı (Varsayılan)", label_en: "Top (Default)" },
          { value: "center", label: "Orta", label_en: "Center" },
          { value: "bottom", label: "Aşağı", label_en: "Bottom" },
        ],
      },
      { key: "hide_header", label: "HA Üst Başlığı ('Evim') Gizle", label_en: "Hide HA Top Header", kind: "bool", def: true },
      { key: "hide_sidebar", label: "HA Sol Menüyü Gizle", label_en: "Hide HA Sidebar", kind: "bool", def: true },
      { key: "tight_padding", label: "Kenar Boşluklarını Daralt (Kiosk Ekran Dolumu)", label_en: "Tighten View Margins (More Screen Space)", kind: "bool", def: true },
      { key: "mobile_only", label: "Sadece Mobil / Küçük Ekranda Uygula (<= 960px)", label_en: "Mobile / Small Screen Only (<= 960px)", kind: "bool", def: false },
    ],
    FaewoxKioskModeCard.getStubConfig()
  );

  class FaewoxKioskCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._config = {};
      this._hass = null;
      this._built = false;
      this._camMounted = false;
      this._chromeUnlocked = false;
    }

    static getConfigElement() {
      return document.createElement("faewox-kiosk-card-editor");
    }

    static getStubConfig() {
      return {
        hide_header: true,
        hide_sidebar: true,
        weather_entity: "weather.forecast_evim",
        temp_entity: "sensor.atc_1161_temperature",
        humidity_entity: "sensor.atc_1161_humidity",
        climate_entity: "climate.sonoff_kurukontak_kombi_kombi",
        heater_entity: "switch.0x6ce4a4fffe6d065d",
        power_entity: "sensor.faewox_ev_gucu",
        cost_entity: "sensor.faewox_gunluk_maliyet",
        door_entity: "binary_sensor.0xa4c138110e8fc7ba_contact",
        washer_entity: "sensor.camasir_makinesi_durumu",
        cover_entity: "cover.sonoff_100240015e",
        cover_invert: true,
        scene_entity: "input_select.cave_sahne_secici",
        camera_url: "",
        camera_entity: "",
        camera_title: "Cave Camera",
        home_path: "/dashboard-evim/0",
        lights: [],
      };
    }

    setConfig(c) {
      this._config = Object.assign(FaewoxKioskCard.getStubConfig(), c || {});
      this._built = false;
      this._camMounted = false;
      this._applyChrome();
      this._buildShell();
      this._sync();
    }

    set hass(h) {
      this._hass = h;
      if (!this._built) this._buildShell();
      this._applyChrome();
      this._sync();
    }

    connectedCallback() {
      this._applyChrome();
      this._chromeT = setInterval(() => this._applyChrome(), 1200);
      this._clkT = setInterval(() => this._syncClock(), 1000);
    }

    disconnectedCallback() {
      clearInterval(this._chromeT);
      clearInterval(this._clkT);
      applyFaewoxKioskChrome(false, false);
    }

    getCardSize() {
      return 6;
    }

    _applyChrome() {
      const c = this._config || {};
      if (this._chromeUnlocked) {
        applyFaewoxKioskChrome(false, false);
      } else {
        applyFaewoxKioskChrome(c.hide_header !== false, c.hide_sidebar !== false);
      }
    }

    _openMoreInfo(eid) {
      if (eid) this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: eid } }));
    }

    _openCameraLightbox() {
      const c = this._config || {};
      if (!c.camera_url && !c.camera_entity) return;
      const ov = document.createElement("div");
      ov.style.cssText =
        "position:fixed;inset:0;z-index:99999;background:rgba(8,9,12,.90);backdrop-filter:blur(16px);display:grid;place-items:center;padding:12px;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;";
      ov.innerHTML = `
        <div style="width:min(920px,96vw);max-height:94dvh;background:#131417;border:1px solid rgba(255,255,255,.14);border-radius:20px;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,.82);color:#ECEDEE;display:flex;flex-direction:column">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 14px;border-bottom:1px solid rgba(255,255,255,.08);flex:none">
            <span style="display:inline-flex;align-items:center;gap:8px;font-weight:700;font-size:13px"><span style="width:8px;height:8px;border-radius:50%;background:#EF4444;box-shadow:0 0 8px #EF4444"></span>${c.camera_title || "Camera"}</span>
            <button type="button" id="klb-x" style="width:30px;height:30px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:#1B1D22;color:#ECEDEE;cursor:pointer;font-size:14px">✕</button>
          </div>
          <div id="klb-slot" style="width:100%;aspect-ratio:16/9;max-height:calc(94dvh - 48px);background:#0B0C0E"></div>
        </div>
      `;
      const close = () => { ov.remove(); this._mountCam(true); };
      ov.onclick = (e) => { if (e.target === ov) close(); };
      ov.querySelector("#klb-x").onclick = close;
      document.body.appendChild(ov);
      const slot = ov.querySelector("#klb-slot");
      if (customElements.get("webrtc-camera")) {
        const el = document.createElement("webrtc-camera");
        const cfg = { ui: true, muted: false, style: "video{width:100%;height:100%;object-fit:contain;display:block;}" };
        if (c.camera_url) cfg.url = c.camera_url;
        if (c.camera_entity) cfg.entity = c.camera_entity;
        if (typeof el.setConfig === "function") el.setConfig(cfg);
        if (this._hass) el.hass = this._hass;
        el.style.cssText = "display:block;width:100%;height:100%;";
        slot.appendChild(el);
      }
    }

    _mountCam(force = false) {
      const slot = this.shadowRoot.getElementById("k-cam-slot");
      if (!slot) return;
      if (this._camMounted && !force) return;
      const c = this._config || {};
      slot.innerHTML = "";
      if (customElements.get("webrtc-camera") && (c.camera_url || c.camera_entity)) {
        this._camMounted = true;
        const el = document.createElement("webrtc-camera");
        const wcCfg = {
          ui: false,
          muted: true,
          style:
            "video{width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;} video::-webkit-media-controls,video::-webkit-media-controls-enclosure{display:none!important;} .mode,.status,.header{display:none!important;}",
        };
        if (c.camera_url) wcCfg.url = c.camera_url;
        if (c.camera_entity) wcCfg.entity = c.camera_entity;
        if (typeof el.setConfig === "function") el.setConfig(wcCfg);
        if (this._hass) el.hass = this._hass;
        el.style.cssText = "display:block;width:100%;height:100%;pointer-events:none;";
        slot.appendChild(el);
      } else if (c.camera_entity && this._hass?.states?.[c.camera_entity]?.attributes?.entity_picture) {
        this._camMounted = true;
        const img = document.createElement("img");
        img.src = this._hass.states[c.camera_entity].attributes.entity_picture;
        img.style.cssText = "width:100%;height:100%;object-fit:cover;display:block;";
        slot.appendChild(img);
      }
    }

    _syncClock() {
      const en = getLang(this._hass) === "en";
      const now = new Date();
      const tEl = this.shadowRoot.getElementById("k-time");
      const dEl = this.shadowRoot.getElementById("k-date");
      if (tEl) tEl.textContent = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      if (dEl) {
        dEl.textContent = en
          ? now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
          : `${DAYS_TR[now.getDay()]}, ${now.getDate()} ${MONTHS_TR[now.getMonth()]}`;
      }
    }

    _buildShell() {
      this._built = true;
      const en = getLang(this._hass) === "en";
      const c = this._config || {};
      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; width: 100%; height: 100dvh; box-sizing: border-box; background: #0B0C0E; }
          * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
          .deck {
            width: 100%; height: 100dvh; padding: 8px; display: grid;
            grid-template-columns: 1.02fr 1.62fr 1.02fr; gap: 8px; overflow: hidden;
            font-family: var(--ha-font-family-body, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            color: #ECEDEE; background: #0B0C0E;
          }
          @media (max-width: 620px) and (orientation: portrait) {
            :host, .deck { height: auto; min-height: 100dvh; overflow: auto; }
            .deck { grid-template-columns: 1fr; }
          }
          .col { display: flex; flex-direction: column; gap: 8px; min-height: 0; min-width: 0; }
          .box {
            background: #131417; border: 1px solid rgba(255,255,255,.09); border-radius: 18px;
            padding: 10px 12px; min-width: 0; overflow: hidden;
          }
          /* Clock & Weather */
          .clk-box { flex: 1.1; display: flex; flex-direction: column; justify-content: center; background: linear-gradient(155deg, rgba(222,84,30,.12) 0%, #131417 65%); }
          .clk-top { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; }
          .time { font-size: clamp(28px, 5.2vw, 46px); font-weight: 800; line-height: .98; letter-spacing: -1.5px; font-variant-numeric: tabular-nums; }
          .date { font-size: 11.5px; color: #9AA0A6; font-weight: 600; margin-top: 3px; }
          .w-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 6px; font-size: 12px; font-weight: 700; }
          .w-l { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }
          .w-l svg { width: 18px; height: 18px; flex: none; }
          .env-pill { font-size: 10.5px; color: #D8DCE2; background: #1B1D22; border: 1px solid rgba(255,255,255,.08); padding: 2px 7px; border-radius: 99px; white-space: nowrap; }

          /* Kombi compact */
          .kmb-box { flex: 1; display: flex; flex-direction: column; justify-content: space-between; transition: border-color .2s, background .2s; }
          .kmb-hd { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
          .kmb-t { font-size: 10.5px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }
          .kmb-val { display: flex; align-items: baseline; gap: 7px; margin: 2px 0; cursor: pointer; }
          .kmb-tgt { font-size: clamp(20px, 3vw, 26px); font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; }
          .kmb-cur { font-size: 11px; color: #9AA0A6; }
          .kmb-ctrl { display: grid; grid-template-columns: 36px 1fr 36px; gap: 5px; }
          .kbtn {
            height: 30px; border-radius: 10px; border: 1px solid rgba(255,255,255,.10);
            background: #1B1D22; color: #ECEDEE; font-size: 14px; font-weight: 700; cursor: pointer;
            display: grid; place-items: center;
          }
          .kbtn:active { transform: scale(.95); }
          .kbtn.st { font-size: 11px; }

          /* Telemetry strip */
          .tel-box { flex: .72; display: grid; grid-template-columns: 1.2fr 1fr; gap: 6px; padding: 7px 9px; align-items: center; }
          .tel-item { display: flex; flex-direction: column; justify-content: center; background: #18191E; border: 1px solid rgba(255,255,255,.07); border-radius: 12px; padding: 5px 8px; height: 100%; cursor: pointer; min-width: 0; }
          .tel-k { font-size: 9.5px; color: #9AA0A6; text-transform: uppercase; letter-spacing: .05em; font-weight: 700; }
          .tel-v { font-size: 13px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; margin-top: 1px; }

          /* Center Lights Grid (4x2) */
          .lgrid { flex: 1; display: grid; grid-template-columns: repeat(4, 1fr); grid-template-rows: repeat(2, 1fr); gap: 7px; min-height: 0; }
          .ltile {
            border-radius: 16px; border: 1px solid rgba(255,255,255,.09); background: #141519;
            display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
            padding: 6px 4px; cursor: pointer; text-align: center; transition: transform .1s, border-color .2s, background .2s;
            min-width: 0; min-height: 0; user-select: none;
          }
          .ltile:active { transform: scale(.95); }
          .ltile .lic { width: 26px; height: 26px; display: grid; place-items: center; }
          .ltile .lic svg { width: 26px; height: 26px; display: block; }
          .ltile .lnm { font-size: 11px; font-weight: 700; color: #ECEDEE; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
          .ltile .lst { font-size: 10px; color: #8B919A; font-weight: 600; }

          /* Scene bar */
          .sc-bar {
            flex: none; display: flex; align-items: center; gap: 5px; padding: 6px 8px;
            overflow-x: auto; scrollbar-width: none;
          }
          .sc-bar::-webkit-scrollbar { display: none; }
          .schip {
            flex: none; height: 30px; padding: 0 10px; border-radius: 99px;
            border: 1px solid rgba(255,255,255,.10); background: #1B1D22; color: #D8DCE2;
            font-size: 11px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;
          }
          .schip.on { color: #FFFFFF; }
          .sdot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
          .all-off {
            flex: none; margin-left: auto; height: 30px; padding: 0 10px; border-radius: 99px;
            border: 1px solid rgba(239,68,68,.42); background: rgba(239,68,68,.16); color: #FCA5A5;
            font-size: 11px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;
          }

          /* Right: Cover + Camera */
          .cov-box { flex: none; display: flex; flex-direction: column; gap: 7px; }
          .cov-hd { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
          .cov-nm { font-size: 12px; font-weight: 800; }
          .cov-st { font-size: 10.5px; color: #9AA0A6; font-weight: 600; }
          .cov-btns { display: grid; grid-template-columns: 1fr 38px 1fr; gap: 5px; }

          .cam-box {
            flex: 1; padding: 0; position: relative; min-height: 100px; cursor: pointer;
            background: #0B0C0E; border: 1px solid rgba(255,255,255,.10); border-radius: 18px; overflow: hidden;
          }
          .cam-slot { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
          .cam-hd {
            position: absolute; top: 0; left: 0; right: 0; z-index: 3; pointer-events: none;
            display: flex; align-items: center; justify-content: space-between; padding: 6px 10px;
            background: linear-gradient(155deg, rgba(222,84,30,.22) 0%, rgba(15,16,20,.72) 65%);
            backdrop-filter: blur(10px); font-size: 11px; font-weight: 700;
          }
          .ldot { width: 6px; height: 6px; border-radius: 50%; background: #EF4444; box-shadow: 0 0 6px #EF4444; display: inline-block; margin-right: 5px; }
          .k-tools { position: absolute; right: 6px; bottom: 6px; z-index: 4; display: flex; gap: 4px; }
          .k-mini {
            width: 26px; height: 26px; border-radius: 8px; border: 1px solid rgba(255,255,255,.16);
            background: rgba(15,16,20,.78); backdrop-filter: blur(8px); color: #D8DCE2;
            display: grid; place-items: center; cursor: pointer;
          }
        </style>
        <div class="deck">
          <div class="col">
            <div class="box clk-box" id="k-clk-box">
              <div class="clk-top">
                <div class="time" id="k-time">--:--</div>
                <span class="env-pill" id="k-env">--°</span>
              </div>
              <div class="date" id="k-date">--</div>
              <div class="w-row">
                <span class="w-l" id="k-weather"></span>
              </div>
            </div>

            <div class="box kmb-box" id="k-kmb-box">
              <div class="kmb-hd">
                <span class="kmb-t" id="k-kmb-lbl">${en ? "BOILER" : "KOMBİ"}</span>
                <span class="kmb-cur" id="k-kmb-sub">--</span>
              </div>
              <div class="kmb-val" id="k-kmb-open">
                <span class="kmb-tgt" id="k-kmb-tgt">--°</span>
                <span class="kmb-cur" id="k-kmb-cur">--</span>
              </div>
              <div class="kmb-ctrl">
                <button type="button" class="kbtn" id="k-kmb-dec">−</button>
                <button type="button" class="kbtn st" id="k-kmb-pwr">--</button>
                <button type="button" class="kbtn" id="k-kmb-inc">+</button>
              </div>
            </div>

            <div class="box tel-box">
              <div class="tel-item" id="k-en-item">
                <span class="tel-k">${en ? "ENERGY" : "ENERJİ"}</span>
                <span class="tel-v" id="k-en-val" style="color:#FBBF24">-- W</span>
              </div>
              <div class="tel-item" id="k-door-item">
                <span class="tel-k">${en ? "DOOR" : "DIŞ KAPI"}</span>
                <span class="tel-v" id="k-door-val">--</span>
              </div>
            </div>
          </div>

          <div class="col">
            <div class="lgrid" id="k-lights"></div>
            <div class="box sc-bar" id="k-scenes"></div>
          </div>

          <div class="col">
            <div class="box cov-box">
              <div class="cov-hd" id="k-cov-open" style="cursor:pointer">
                <span class="cov-nm">${en ? "Blinds" : "Stor Perde"}</span>
                <span class="cov-st" id="k-cov-st">--</span>
              </div>
              <div class="cov-btns">
                <button type="button" class="kbtn" id="k-cov-up" style="font-size:11.5px">▲ ${en ? "Open" : "Aç"}</button>
                <button type="button" class="kbtn" id="k-cov-stop" style="font-size:12px">■</button>
                <button type="button" class="kbtn" id="k-cov-dn" style="font-size:11.5px">▼ ${en ? "Close" : "Kapat"}</button>
              </div>
            </div>

            <div class="cam-box" id="k-cam-box">
              <div class="cam-slot" id="k-cam-slot"></div>
              <div class="cam-hd">
                <span><span class="ldot"></span>${c.camera_title || "Cave Camera"}</span>
                <ha-icon icon="mdi:arrow-expand" style="--mdc-icon-size:14px;color:#9AA0A6"></ha-icon>
              </div>
              <div class="k-tools">
                <button type="button" class="k-mini" id="k-hdr-tgl" title="${en ? "Show/Hide HA Header" : "Üst Barı Göster/Gizle"}"><ha-icon icon="mdi:dock-top" style="--mdc-icon-size:15px"></ha-icon></button>
                <button type="button" class="k-mini" id="k-home-btn" title="${en ? "Main Dashboard" : "Ana Ekran"}"><ha-icon icon="mdi:home-outline" style="--mdc-icon-size:15px"></ha-icon></button>
              </div>
            </div>
          </div>
        </div>
      `;

      this.shadowRoot.getElementById("k-kmb-open").onclick = () => this._openMoreInfo(c.climate_entity);
      this.shadowRoot.getElementById("k-en-item").onclick = () => this._openMoreInfo(c.power_entity);
      this.shadowRoot.getElementById("k-door-item").onclick = () => this._openMoreInfo(c.door_entity);
      this.shadowRoot.getElementById("k-cov-open").onclick = () => this._openMoreInfo(c.cover_entity);
      this.shadowRoot.getElementById("k-cam-box").onclick = () => this._openCameraLightbox();
      this.shadowRoot.getElementById("k-hdr-tgl").onclick = (e) => {
        e.stopPropagation();
        this._chromeUnlocked = !this._chromeUnlocked;
        this._applyChrome();
      };
      this.shadowRoot.getElementById("k-home-btn").onclick = (e) => {
        e.stopPropagation();
        const dest = c.home_path || "/dashboard-evim/0";
        window.history.pushState(null, "", dest);
        window.dispatchEvent(new Event("location-changed"));
      };

      const stepClimate = (delta) => {
        const st = this._hass?.states?.[c.climate_entity];
        if (!st) return;
        const a = st.attributes || {};
        const cur = Number(a.temperature ?? 22);
        const min = Number(a.min_temp ?? 15);
        const max = Number(a.max_temp ?? 28);
        const step = Number(a.target_temp_step ?? 0.5);
        this._hass.callService("climate", "set_temperature", {
          entity_id: c.climate_entity,
          temperature: Math.max(min, Math.min(max, +(cur + delta * step).toFixed(1))),
        });
      };
      this.shadowRoot.getElementById("k-kmb-dec").onclick = () => stepClimate(-1);
      this.shadowRoot.getElementById("k-kmb-inc").onclick = () => stepClimate(1);
      this.shadowRoot.getElementById("k-kmb-pwr").onclick = () => {
        const st = this._hass?.states?.[c.climate_entity];
        if (!st) return;
        const isOn = st.state !== "off" && st.state !== "unavailable";
        this._hass.callService("climate", "set_hvac_mode", { entity_id: c.climate_entity, hvac_mode: isOn ? "off" : "heat" });
      };

      const callCov = (dir) => {
        const st = this._hass?.states?.[c.cover_entity];
        if (!st) return;
        const inv = Boolean(c.cover_invert);
        const hasPos = st.attributes?.current_position != null;
        if (dir === "stop") {
          this._hass.callService("cover", "stop_cover", { entity_id: c.cover_entity });
          if (hasPos) {
            setTimeout(() => {
              const ns = this._hass?.states?.[c.cover_entity];
              if (ns && (ns.state === "opening" || ns.state === "closing") && ns.attributes?.current_position != null) {
                this._hass.callService("cover", "set_cover_position", { entity_id: c.cover_entity, position: Number(ns.attributes.current_position) });
              }
            }, 450);
          }
        } else if (dir === "open") {
          if (hasPos) this._hass.callService("cover", "set_cover_position", { entity_id: c.cover_entity, position: inv ? 0 : 100 });
          else this._hass.callService("cover", inv ? "close_cover" : "open_cover", { entity_id: c.cover_entity });
        } else {
          if (hasPos) this._hass.callService("cover", "set_cover_position", { entity_id: c.cover_entity, position: inv ? 100 : 0 });
          else this._hass.callService("cover", inv ? "open_cover" : "close_cover", { entity_id: c.cover_entity });
        }
      };
      this.shadowRoot.getElementById("k-cov-up").onclick = () => callCov("open");
      this.shadowRoot.getElementById("k-cov-stop").onclick = () => callCov("stop");
      this.shadowRoot.getElementById("k-cov-dn").onclick = () => callCov("close");

      this._syncClock();
    }

    _sync() {
      if (!this._hass) return;
      const c = this._config || {};
      const en = getLang(this._hass) === "en";
      this._syncClock();

      // Weather & Room Env
      const wSt = c.weather_entity ? this._hass.states[c.weather_entity] : null;
      const wEl = this.shadowRoot.getElementById("k-weather");
      if (wEl && wSt) {
        const wIc = resolveSvg(`faewox:weather-${wSt.state}`) || `<ha-icon icon="${WEATHER_ICON_MAP[wSt.state] || "mdi:weather-partly-cloudy"}" style="--mdc-icon-size:17px;color:#FBBF24"></ha-icon>`;
        const temp = wSt.attributes?.temperature != null ? `${String(wSt.attributes.temperature).replace(".", ",")}°` : "";
        const txt = en ? wSt.state : WEATHER_TR[wSt.state] || wSt.state;
        wEl.innerHTML = `${wIc}<span>${temp}</span><span style="color:#9AA0A6;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${txt}</span>`;
      }
      const tSt = c.temp_entity ? this._hass.states[c.temp_entity] : null;
      const hSt = c.humidity_entity ? this._hass.states[c.humidity_entity] : null;
      const envEl = this.shadowRoot.getElementById("k-env");
      if (envEl) {
        const t = tSt && !Number.isNaN(Number(tSt.state)) ? `${Number(tSt.state).toFixed(1).replace(".", ",")}°` : "";
        const h = hSt && !Number.isNaN(Number(hSt.state)) ? `${Math.round(Number(hSt.state))}%` : "";
        envEl.textContent = [t, h].filter(Boolean).join(" · ") || "—";
      }

      // Kombi
      const kSt = c.climate_entity ? this._hass.states[c.climate_entity] : null;
      const kBox = this.shadowRoot.getElementById("k-kmb-box");
      if (kSt && kBox) {
        const a = kSt.attributes || {};
        const isOn = kSt.state !== "off" && kSt.state !== "unavailable";
        const col = isOn ? "#F97316" : "#7DD3FC";
        kBox.style.borderColor = isOn ? "rgba(249,115,22,.48)" : "rgba(125,211,252,.24)";
        kBox.style.background = isOn ? "linear-gradient(155deg, rgba(249,115,22,.16) 0%, #131417 65%)" : "linear-gradient(155deg, rgba(56,189,248,.10) 0%, #131417 65%)";
        this.shadowRoot.getElementById("k-kmb-lbl").style.color = col;
        this.shadowRoot.getElementById("k-kmb-tgt").textContent = a.temperature != null ? `${Number(a.temperature).toFixed(1).replace(".", ",")}°` : "--°";
        this.shadowRoot.getElementById("k-kmb-cur").textContent = a.current_temperature != null ? `${en ? "Room" : "Oda"} ${Number(a.current_temperature).toFixed(1).replace(".", ",")}°C` : "";
        const heating = a.hvac_action === "heating";
        this.shadowRoot.getElementById("k-kmb-sub").textContent = !isOn ? (en ? "Off" : "Kapalı") : heating ? (en ? "Heating" : "Isıtılıyor") : en ? "Standby" : "Bekleme";
        const pBtn = this.shadowRoot.getElementById("k-kmb-pwr");
        pBtn.textContent = isOn ? (en ? "Active" : "Aktif") : en ? "Off" : "Kapalı";
        pBtn.style.color = col;
        pBtn.style.borderColor = `${col}66`;
        pBtn.style.background = `${col}1e`;
      }

      // Energy & Door
      const pSt = c.power_entity ? this._hass.states[c.power_entity] : null;
      const cSt = c.cost_entity ? this._hass.states[c.cost_entity] : null;
      const enVal = this.shadowRoot.getElementById("k-en-val");
      if (enVal) {
        const w = pSt && !Number.isNaN(Number(pSt.state)) ? `${Math.round(Number(pSt.state))} W` : "—";
        const tl = cSt && !Number.isNaN(Number(cSt.state)) ? ` · ${Number(cSt.state).toFixed(2).replace(".", ",")} ₺` : "";
        enVal.textContent = `${w}${tl}`;
      }
      const dSt = c.door_entity ? this._hass.states[c.door_entity] : null;
      const dEl = this.shadowRoot.getElementById("k-door-val");
      if (dEl && dSt) {
        const open = dSt.state === "on";
        dEl.textContent = open ? (en ? "Open" : "Açık") : en ? "Closed" : "Kapalı";
        dEl.style.color = open ? "#EF4444" : "#10B981";
      }

      // Cover
      const cvSt = c.cover_entity ? this._hass.states[c.cover_entity] : null;
      const cvEl = this.shadowRoot.getElementById("k-cov-st");
      if (cvEl && cvSt) {
        const inv = Boolean(c.cover_invert);
        const raw = cvSt.attributes?.current_position != null ? Number(cvSt.attributes.current_position) : cvSt.state === "open" ? 100 : 0;
        const pct = inv ? Math.max(0, Math.min(100, 100 - raw)) : Math.max(0, Math.min(100, raw));
        cvEl.textContent = pct <= 2 ? (en ? "Closed" : "Kapalı") : pct >= 98 ? (en ? "Open" : "Tam Açık") : en ? `${pct}% Open` : `%${pct} Açık`;
      }

      // Lights 4x2 grid
      const lGrid = this.shadowRoot.getElementById("k-lights");
      const lights = Array.isArray(c.lights) && c.lights.length ? c.lights : [];
      if (lGrid) {
        lGrid.innerHTML = lights
          .slice(0, 8)
          .map((it, idx) => {
            const eid = typeof it === "string" ? it : it.entity;
            const st = this._hass.states[eid];
            const isOn = st && st.state === "on";
            const rgb = st?.attributes?.rgb_color;
            const col = isOn ? (rgb ? rgbToHex(rgb[0], rgb[1], rgb[2]) : it.color || "#F59E0B") : "#64748B";
            const bri = isOn && st.attributes?.brightness != null ? (en ? `${Math.round((st.attributes.brightness / 255) * 100)}%` : `%${Math.round((st.attributes.brightness / 255) * 100)}`) : isOn ? (en ? "On" : "Açık") : en ? "Off" : "Kapalı";
            const nm = (typeof it === "object" && it.name) || st?.attributes?.friendly_name || eid;
            const ic = (typeof it === "object" && it.icon) || "faewox:lightbulb";
            const svg = resolveSvg(ic);
            return `<div class="ltile" data-lidx="${idx}" style="${isOn ? `border-color:${col}77;background:linear-gradient(155deg,${col}26 0%,#141519 72%)` : ""}">
              <div class="lic">${svg || `<ha-icon icon="${ic}" style="--mdc-icon-size:24px;color:${col}"></ha-icon>`}</div>
              <div class="lnm">${nm}</div>
              <div class="lst" style="color:${isOn ? "#E2E8F0" : "#7C818A"}">${bri}</div>
            </div>`;
          })
          .join("");

        lGrid.querySelectorAll("[data-lidx]").forEach((tile) => {
          const it = lights[Number(tile.dataset.lidx)];
          const eid = typeof it === "string" ? it : it.entity;
          let holdT = null;
          let held = false;
          tile.onpointerdown = () => {
            held = false;
            holdT = setTimeout(() => {
              held = true;
              if (typeof it === "object" && it.navigation_path) {
                window.history.pushState(null, "", it.navigation_path);
                window.dispatchEvent(new Event("location-changed"));
              } else if (window.__FAEWOX_OPEN_LIGHT_POPUP && eid.startsWith("light.")) {
                window.__FAEWOX_OPEN_LIGHT_POPUP(this._hass, { entity: eid, name: it.name || "", icon: it.icon || "" });
              } else {
                this._openMoreInfo(eid);
              }
            }, 420);
          };
          tile.onpointerup = () => {
            clearTimeout(holdT);
            if (!held && eid) {
              const dom = eid.split(".")[0];
              this._hass.callService(dom, "toggle", { entity_id: eid });
            }
          };
          tile.onpointercancel = () => clearTimeout(holdT);
          tile.onpointerleave = () => clearTimeout(holdT);
        });
      }

      // Scene chips + All Off
      const scBar = this.shadowRoot.getElementById("k-scenes");
      const scSt = c.scene_entity ? this._hass.states[c.scene_entity] : null;
      if (scBar) {
        const opts = Array.isArray(scSt?.attributes?.options) ? scSt.attributes.options : [];
        const cur = scSt?.state || "";
        const cache = loadSceneColorCache();
        const anyOn = lights.some((it) => {
          const eid = typeof it === "string" ? it : it.entity;
          return this._hass.states[eid]?.state === "on";
        });
        scBar.innerHTML =
          opts
            .map((o) => {
              const oc = cache[`${c.scene_entity}::${o}`] || sceneMoodColor(o);
              const act = o === cur;
              return `<button type="button" class="schip ${act ? "on" : ""}" data-sc="${o.replace(/"/g, "&quot;")}" style="${act ? `border-color:${oc}88;background:${oc}30` : ""}">
                <span class="sdot" style="background:${oc}"></span>${o}
              </button>`;
            })
            .join("") +
          (anyOn
            ? `<button type="button" class="all-off" id="k-all-off"><ha-icon icon="mdi:lightbulb-group-off" style="--mdc-icon-size:14px"></ha-icon>${en ? "All Off" : "Kapat"}</button>`
            : "");

        scBar.querySelectorAll("[data-sc]").forEach((b) => {
          b.onclick = () => {
            if (!c.scene_entity) return;
            const dom = c.scene_entity.split(".")[0];
            this._hass.callService(dom, "select_option", { entity_id: c.scene_entity, option: b.dataset.sc });
          };
        });
        const offBtn = scBar.querySelector("#k-all-off");
        if (offBtn) {
          offBtn.onclick = () => {
            const onIds = lights
              .map((it) => (typeof it === "string" ? it : it.entity))
              .filter((eid) => eid && this._hass.states[eid]?.state === "on");
            if (onIds.length) this._hass.callService("homeassistant", "turn_off", { entity_id: onIds });
          };
        }
      }

      this._mountCam(false);
    }
  }

  const FaewoxKioskCardEditor = makeSimpleEditor(
    [
      { key: "hide_header", label: "HA Üst Başlığı ('Evim') Gizle", label_en: "Hide HA Top Header", kind: "bool", def: true },
      { key: "hide_sidebar", label: "HA Sol Menüyü Gizle", label_en: "Hide HA Sidebar", kind: "bool", def: true },
      { key: "weather_entity", label: "Hava Durumu Varlığı", label_en: "Weather Entity", domain: ["weather"] },
      { key: "temp_entity", label: "Oda Sıcaklık Sensörü", label_en: "Room Temperature Sensor", domain: ["sensor"] },
      { key: "humidity_entity", label: "Oda Nem Sensörü", label_en: "Room Humidity Sensor", domain: ["sensor"] },
      { key: "climate_entity", label: "Kombi / Termostat Varlığı", label_en: "Boiler / Climate Entity", domain: ["climate"] },
      { key: "power_entity", label: "Anlık Güç Sensörü (W)", label_en: "Live Power Sensor (W)", domain: ["sensor"] },
      { key: "cost_entity", label: "Günlük Maliyet Sensörü (₺)", label_en: "Daily Cost Sensor", domain: ["sensor"] },
      { key: "door_entity", label: "Dış Kapı Sensörü", label_en: "Door Contact Sensor", domain: ["binary_sensor"] },
      { key: "cover_entity", label: "Stor Perde Varlığı", label_en: "Cover / Blinds Entity", domain: ["cover"] },
      { key: "cover_invert", label: "Perde Yönünü Ters Çevir (Reverse)", label_en: "Invert Cover Position", kind: "bool", def: true },
      { key: "scene_entity", label: "Sahne Seçici Varlığı", label_en: "Scene Select Entity", domain: ["input_select", "select"] },
      { key: "camera_title", label: "Kamera Başlığı", label_en: "Camera Title", def: "Cave Camera" },
      { key: "camera_url", label: "Kamera RTSP / WebRTC URL", label_en: "Camera RTSP / WebRTC URL" },
      { key: "camera_entity", label: "Veya Kamera Varlığı", label_en: "Or Camera Entity", domain: ["camera"] },
      { key: "home_path", label: "Ana Ekran Yolu", label_en: "Main Dashboard Path", def: "/dashboard-evim/0" },
    ],
    { hide_header: true, hide_sidebar: true, cover_invert: true, camera_title: "Cave Camera", home_path: "/dashboard-evim/0" }
  );

  // Global background scroll-lock while any Bubble Card #hash pop-up is open (prevents background page scrolling on mobile/touch)
  (function initFaewoxPopupScrollLock() {
    if (window.__FAEWOX_SCROLL_LOCK_INIT) return;
    window.__FAEWOX_SCROLL_LOCK_INIT = true;
    const syncLock = () => {
      try {
        const hasHash = Boolean(window.location.hash && window.location.hash.length > 1);
        const ha = document.querySelector("home-assistant");
        const main = ha?.shadowRoot?.querySelector("home-assistant-main");
        const drawer = main?.shadowRoot?.querySelector("ha-drawer");
        const panel = drawer?.querySelector("partial-panel-resolver")?.querySelector("ha-panel-lovelace");
        const huiRoot = panel?.shadowRoot?.querySelector("hui-root");

        const setCss = (root, id, css) => {
          if (!root) return;
          let st = root.querySelector(`#${id}`);
          if (!css) {
            if (st) st.remove();
            return;
          }
          if (!st) {
            st = document.createElement("style");
            st.id = id;
            root.appendChild(st);
          }
          if (st.textContent !== css) st.textContent = css;
        };

        setCss(
          document.head,
          "faewox-pop-lock-doc",
          hasHash ? "html, body { overflow: hidden !important; overscroll-behavior: none !important; }" : ""
        );
        setCss(
          huiRoot?.shadowRoot,
          "faewox-pop-lock-view",
          hasHash ? "#view { overflow: hidden !important; overscroll-behavior: none !important; }" : ""
        );
      } catch (_) {}
    };
    window.addEventListener("hashchange", syncLock);
    window.addEventListener("popstate", syncLock);
    window.addEventListener("location-changed", syncLock);
    setInterval(syncLock, 800);
  })();

  // Register all cards & editors
  if (!customElements.get("faewox-kiosk-mode")) customElements.define("faewox-kiosk-mode", FaewoxKioskModeCard);
  if (!customElements.get("faewox-kiosk-mode-editor")) customElements.define("faewox-kiosk-mode-editor", FaewoxKioskModeEditor);
  if (!customElements.get("faewox-kiosk-card")) customElements.define("faewox-kiosk-card", FaewoxKioskCard);
  if (!customElements.get("faewox-kiosk-card-editor")) customElements.define("faewox-kiosk-card-editor", FaewoxKioskCardEditor);
  if (!customElements.get("faewox-media-card")) customElements.define("faewox-media-card", FaewoxMediaCard);
  if (!customElements.get("faewox-media-card-editor")) customElements.define("faewox-media-card-editor", FaewoxMediaCardEditor);
  if (!customElements.get("faewox-camera-card")) customElements.define("faewox-camera-card", FaewoxCameraCard);
  if (!customElements.get("faewox-camera-card-editor")) customElements.define("faewox-camera-card-editor", FaewoxCameraCardEditor);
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
    { type: "faewox-camera-card", name: "Faewox Akıllı Kamera Kartı", description: "Obsidian WebRTC kamera: Üst Çubuk/Video Üstü, Lightbox, Gizlilik, Snapshot ve Hızlı Işık", preview: true },
    { type: "faewox-media-card", name: "Faewox Akıllı TV & Medya Kartı", description: "Obsidian TV, Ses Sistemi & Medya oynatıcı kartı (kapak görseli, ses, kaynak seçici)", preview: true },
    { type: "faewox-kiosk-mode", name: "Faewox Kiosk Modu (Üst Bar & Menü Gizleyici)", description: "Görünmez kart: koyduğun sekmede HA üst barını ve sol menüyü gizler (düzenleme modunda otomatik açılır)", preview: true },
    { type: "faewox-kiosk-card", name: "Faewox Yatay Telefon Kiosk Ekranı", description: "Üst barı gizleyen, kaydırmasız tek ekran yatay telefon/masaüstü kiosk paneli", preview: true },
  ].forEach((meta) => {
    if (!window.customCards.some((c) => c.type === meta.type)) window.customCards.push(meta);
  });
})();
