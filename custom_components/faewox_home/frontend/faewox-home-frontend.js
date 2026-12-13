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
          :host { display: block; }
          .card {
            ${bgStyle}
            padding: 16px 20px;
            display: flex;
            flex-direction: ${layout === "stacked" ? "column" : "row"};
            align-items: ${layout === "stacked" ? justify : "center"};
            justify-content: ${justify};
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
})();
