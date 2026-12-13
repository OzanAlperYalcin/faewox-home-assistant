/* Faewox Home Management Panel (Sidebar Admin UI) */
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
    return String(s || "item")
      .toLowerCase()
      .replace(/[ç]/g, "c")
      .replace(/[ğ]/g, "g")
      .replace(/[ıİ]/g, "i")
      .replace(/[ö]/g, "o")
      .replace(/[ş]/g, "s")
      .replace(/[ü]/g, "u")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "item";
  }

  class FaewoxHomePanel extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._hass = null;
      this._tab = "appliances";
      this._data = null;
      this._toast = "";
      this._iconQuery = "";
      this._loaded = false;
    }

    set hass(hass) {
      const first = !this._hass;
      this._hass = hass;
      if (first) this._load();
    }

    async _load() {
      if (!this._hass) return;
      try {
        this._data = await this._hass.callWS({ type: "faewox_home/get_state" });
        this._loaded = true;
        this._render();
      } catch (e) {
        this.shadowRoot.innerHTML = `<div style="padding:24px;color:#f87171;font-family:sans-serif">Faewox Home yüklenemedi: ${esc(e.message || e)}</div>`;
      }
    }

    _notifyToast(msg) {
      this._toast = msg;
      const el = this.shadowRoot.querySelector(".toast");
      if (el) {
        el.textContent = msg;
        el.classList.add("show");
        setTimeout(() => el.classList.remove("show"), 2600);
      }
    }

    async _save() {
      if (!this._hass || !this._data) return;
      await this._hass.callWS({
        type: "faewox_home/save_config",
        config: this._data.config,
      });
      this._notifyToast("Kaydedildi");
      await this._load();
    }

    _entities(domains) {
      if (!this._hass) return [];
      const set = new Set(domains);
      return Object.values(this._hass.states)
        .filter((s) => set.has(s.entity_id.split(".")[0]))
        .sort((a, b) => a.entity_id.localeCompare(b.entity_id));
    }

    _powerEntities() {
      if (!this._hass) return [];
      return Object.values(this._hass.states)
        .filter(
          (s) =>
            s.entity_id.startsWith("sensor.") &&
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
            (s.attributes.device_class === "energy" ||
              s.attributes.unit_of_measurement === "kWh" ||
              s.entity_id.includes("energy"))
        )
        .sort((a, b) => a.entity_id.localeCompare(b.entity_id));
    }

    _render() {
      if (!this._loaded || !this._data) return;
      const cfg = this._data.config;
      const tabs = [
        ["appliances", "Makineler"],
        ["combi", "Kombi"],
        ["presence", "Kişiler & Piller"],
        ["scenes", "Sahneler"],
        ["cards", "Kartlar & İkonlar"],
      ];

      this.shadowRoot.innerHTML = `
        <style>
          :host {
            display: block;
            min-height: 100vh;
            background: var(--primary-background-color, #0f1117);
            color: var(--primary-text-color, #f1f5f9);
            font-family: var(--paper-font-body1_-_font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
            box-sizing: border-box;
          }
          * { box-sizing: border-box; }
          .shell { max-width: 1120px; margin: 0 auto; padding: 24px 20px 64px; }
          .topbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 20px; }
          .brand { display: flex; align-items: center; gap: 10px; }
          .brand h1 { margin: 0; font-size: 22px; font-weight: 700; }
          .ver { font-size: 12px; padding: 2px 8px; border-radius: 99px; background: rgba(99,102,241,.2); color: #a5b4fc; }
          .tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 22px; border-bottom: 1px solid rgba(255,255,255,.08); padding-bottom: 12px; }
          .tab {
            border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.04);
            color: var(--primary-text-color, #e2e8f0); padding: 8px 16px; border-radius: 10px;
            cursor: pointer; font-size: 14px; font-weight: 500;
          }
          .tab.active { background: #4f46e5; border-color: #6366f1; color: #fff; }
          .card {
            background: var(--card-background-color, #181b23);
            border: 1px solid rgba(255,255,255,.08);
            border-radius: 14px; padding: 18px; margin-bottom: 16px;
          }
          .card h2 { margin: 0 0 12px; font-size: 16px; font-weight: 600; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
          .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
          .grid3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
          label.fld { display: grid; gap: 5px; font-size: 12px; color: var(--secondary-text-color, #94a3b8); }
          input[type="text"], input[type="number"], input[type="time"], select, textarea {
            width: 100%; padding: 8px 10px; border-radius: 8px;
            border: 1px solid rgba(255,255,255,.14); background: rgba(0,0,0,.28);
            color: var(--primary-text-color, #fff); font-size: 13px; font-family: inherit;
          }
          select[multiple] { min-height: 110px; }
          .btn {
            border: none; border-radius: 8px; padding: 8px 14px; font-size: 13px; font-weight: 600;
            cursor: pointer; background: #4f46e5; color: #fff; display: inline-flex; align-items: center; gap: 6px;
          }
          .btn.sec { background: rgba(255,255,255,.1); color: var(--primary-text-color, #fff); }
          .btn.ok { background: #059669; }
          .btn.danger { background: rgba(239,68,68,.2); color: #fca5a5; }
          .row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
          .pill { font-size: 12px; padding: 3px 10px; border-radius: 99px; font-weight: 600; }
          .pill.idle { background: rgba(148,163,184,.2); color: #cbd5e1; }
          .pill.running { background: rgba(59,130,246,.22); color: #93c5fd; }
          .pill.done { background: rgba(16,185,129,.22); color: #6ee7b7; }
          .pill.low { background: rgba(239,68,68,.22); color: #fca5a5; }
          .chk { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; }
          .muted { font-size: 12px; color: var(--secondary-text-color, #94a3b8); }
          .code {
            background: rgba(0,0,0,.35); padding: 12px; border-radius: 10px;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px;
            white-space: pre-wrap; overflow-x: auto; border: 1px solid rgba(255,255,255,.08);
          }
          .ic-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(135px, 1fr)); gap: 10px; margin-top: 12px; max-height: 460px; overflow-y: auto; }
          .ic-tile {
            background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.08);
            border-radius: 10px; padding: 10px; display: flex; flex-direction: column; align-items: center; gap: 6px;
            cursor: pointer; text-align: center;
          }
          .ic-tile:hover { border-color: #6366f1; background: rgba(99,102,241,.12); }
          .ic-tile .svg { width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; }
          .ic-tile .svg svg { width: 100%; height: 100%; }
          .ic-tile .nm { font-size: 11px; color: #cbd5e1; word-break: break-all; }
          .toast {
            position: fixed; bottom: 24px; right: 24px; background: #10b981; color: #052e16;
            padding: 10px 18px; border-radius: 10px; font-weight: 700; font-size: 13px;
            opacity: 0; pointer-events: none; transition: opacity .2s; z-index: 999;
          }
          .toast.show { opacity: 1; }
          .day-row { display: grid; grid-template-columns: 110px 1fr 1fr auto; gap: 8px; align-items: center; margin-bottom: 8px; }
        </style>
        <div class="shell">
          <div class="topbar">
            <div class="brand">
              <ha-icon icon="mdi:home-lightning-bolt" style="color:#818cf8;--mdc-icon-size:28px"></ha-icon>
              <h1>Faewox Home</h1>
              <span class="ver">v${esc(this._data.version)}</span>
            </div>
            <div class="row">
              <button class="btn sec" id="btn-reload">Yenile</button>
              <button class="btn ok" id="btn-save">Değişiklikleri Kaydet</button>
            </div>
          </div>
          <div class="tabs">
            ${tabs
              .map(
                ([k, label]) =>
                  `<button class="tab ${this._tab === k ? "active" : ""}" data-tab="${k}">${label}</button>`
              )
              .join("")}
          </div>
          <div id="content"></div>
        </div>
        <div class="toast"></div>
      `;

      this.shadowRoot.querySelectorAll(".tab").forEach((b) => {
        b.onclick = () => {
          this._tab = b.dataset.tab;
          this._render();
        };
      });
      this.shadowRoot.getElementById("btn-reload").onclick = () => this._load();
      this.shadowRoot.getElementById("btn-save").onclick = () => this._save();

      const content = this.shadowRoot.getElementById("content");
      if (this._tab === "appliances") this._renderAppliances(content, cfg);
      else if (this._tab === "combi") this._renderCombi(content, cfg);
      else if (this._tab === "presence") this._renderPresence(content, cfg);
      else if (this._tab === "scenes") this._renderScenes(content, cfg);
      else if (this._tab === "cards") this._renderCards(content);
    }

    _renderAppliances(el, cfg) {
      const apps = cfg.appliances || [];
      const presets = this._data.presets || {};
      const runtimes = this._data.appliances_runtime || {};
      const powers = this._powerEntities();
      const energies = this._energyEntities();
      const notifies = this._data.notify_services || [];

      el.innerHTML = `
        <div class="card">
          <h2>
            <span>Akıllı Makine Takibi (Çamaşır / Bulaşık / Kurutma)</span>
            <button class="btn" id="add-app">+ Makine Ekle</button>
          </h2>
          <p class="muted" style="margin-top:0">
            Akıllı prizin anlık gücünden makinenin başladığını ve bittiğini takip eder. Her makine için HA'da otomatik olarak <code>sensor.&lt;ad&gt;_durumu</code> ve <code>button.&lt;ad&gt;_bosaltildi</code> oluşur.
          </p>
        </div>
        ${apps
          .map((a, idx) => {
            const rt = runtimes[a.id] || { state: "idle", power: 0, duration_min: 0, cycle_kwh: 0 };
            return `
              <div class="card" data-app="${idx}">
                <h2>
                  <span class="row">
                    <span>${esc(a.name || "Yeni Makine")}</span>
                    <span class="pill ${rt.state}">${STATE_TR[rt.state] || rt.state}</span>
                    <span class="muted">${rt.power} W${rt.state === "running" ? ` · ${rt.duration_min} dk` : ""}${rt.cycle_kwh ? ` · ${rt.cycle_kwh} kWh` : ""}</span>
                  </span>
                  <span class="row">
                    ${rt.state === "done" ? `<button class="btn ok" data-emptied="${esc(a.id)}">Boşaltıldı</button>` : ""}
                    <button class="btn danger" data-del-app="${idx}">Sil</button>
                  </span>
                </h2>
                <div class="grid3">
                  <label class="fld">Ad <input type="text" data-k="name" value="${esc(a.name)}" /></label>
                  <label class="fld">Tür
                    <select data-k="kind">
                      ${Object.entries(presets)
                        .map(
                          ([k, p]) =>
                            `<option value="${k}" ${a.kind === k ? "selected" : ""}>${esc(p.label)}</option>`
                        )
                        .join("")}
                    </select>
                  </label>
                  <label class="fld">Güç Sensörü (W)
                    <select data-k="power_entity">
                      <option value="">Seçin</option>
                      ${powers
                        .map(
                          (p) =>
                            `<option value="${p.entity_id}" ${a.power_entity === p.entity_id ? "selected" : ""}>${esc(p.entity_id)}</option>`
                        )
                        .join("")}
                    </select>
                  </label>
                  <label class="fld">Enerji Sensörü (kWh, opsiyonel)
                    <select data-k="energy_entity">
                      <option value="">Yok</option>
                      ${energies
                        .map(
                          (p) =>
                            `<option value="${p.entity_id}" ${a.energy_entity === p.entity_id ? "selected" : ""}>${esc(p.entity_id)}</option>`
                        )
                        .join("")}
                    </select>
                  </label>
                  <label class="fld">Başlama (W üstü) <input type="number" step="1" data-k="start_w" value="${a.start_w ?? 50}" /></label>
                  <label class="fld">Başlama Süresi (dk) <input type="number" step="0.5" data-k="start_min" value="${a.start_min ?? 2}" /></label>
                  <label class="fld">Bitiş (W altı) <input type="number" step="1" data-k="end_w" value="${a.end_w ?? 12}" /></label>
                  <label class="fld">Bitiş Bekleme (dk) <input type="number" step="1" data-k="end_min" value="${a.end_min ?? 10}" /></label>
                  <label class="fld">Hatırlatma (saat, 0=kapalı) <input type="number" step="0.5" data-k="remind_hours" value="${a.remind_hours ?? 1}" /></label>
                </div>
                <div class="grid2" style="margin-top:12px">
                  <label class="fld">Bildirim Servisi (Ctrl/Cmd ile çoklu)
                    <select multiple data-k="notify_services">
                      ${notifies
                        .map(
                          (n) =>
                            `<option value="${n}" ${(a.notify_services || []).includes(n) ? "selected" : ""}>${esc(n)}</option>`
                        )
                        .join("")}
                    </select>
                  </label>
                  <div style="display:flex;flex-direction:column;gap:10px;justify-content:center">
                    <label class="chk"><input type="checkbox" data-k="enabled" ${a.enabled !== false ? "checked" : ""} /> Takip aktif</label>
                    <label class="chk"><input type="checkbox" data-k="notify_enabled" ${a.notify_enabled !== false ? "checked" : ""} /> Bitince bildirim gönder</label>
                    <button class="btn sec" style="align-self:flex-start" data-test-app="${idx}">Deneme Bildirimi Gönder</button>
                  </div>
                </div>
              </div>
            `;
          })
          .join("")}
      `;

      el.querySelector("#add-app").onclick = () => {
        const id = "makine_" + (Date.now() % 100000);
        cfg.appliances.push({
          id,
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
          notify_services: notifies.filter((n) => n.includes("mobile_app")),
        });
        this._render();
      };

      el.querySelectorAll("[data-del-app]").forEach((btn) => {
        btn.onclick = () => {
          cfg.appliances.splice(Number(btn.dataset.delApp), 1);
          this._render();
        };
      });

      el.querySelectorAll("[data-emptied]").forEach((btn) => {
        btn.onclick = async () => {
          await this._hass.callWS({
            type: "faewox_home/mark_emptied",
            id: btn.dataset.emptied,
          });
          this._notifyToast("Boşaltıldı olarak işaretlendi");
          await this._load();
        };
      });

      el.querySelectorAll("[data-test-app]").forEach((btn) => {
        btn.onclick = async () => {
          const a = cfg.appliances[Number(btn.dataset.testApp)];
          const svc = (a.notify_services || [])[0];
          if (!svc) return this._notifyToast("Önce bir bildirim servisi seçin");
          await this._hass.callWS({ type: "faewox_home/test_notify", service: svc });
          this._notifyToast("Test bildirimi gönderildi");
        };
      });

      el.querySelectorAll("[data-app]").forEach((card) => {
        const idx = Number(card.dataset.app);
        const app = cfg.appliances[idx];
        card.querySelectorAll("[data-k]").forEach((inp) => {
          inp.onchange = () => {
            const k = inp.dataset.k;
            if (inp.type === "checkbox") app[k] = inp.checked;
            else if (inp.multiple)
              app[k] = Array.from(inp.selectedOptions).map((o) => o.value);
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
          };
        });
      });
    }

    _renderCombi(el, cfg) {
      const c = cfg.combi;
      const climates = this._entities(["climate"]);

      el.innerHTML = `
        <div class="card">
          <h2>Kombi Termostat & Haftalık Zamanlama</h2>
          <p class="muted" style="margin-top:0">
            Saat aralıkları sadece geçiş anlarında (açılış/kapanış) müdahale eder; çalışma saatleri içinde termostattan elinle değiştirdiğin dereceye saygı duyar.
          </p>
          <div class="grid3" style="margin-bottom:14px">
            <label class="fld">Termostat Varlığı
              <select id="c-ent">
                <option value="">Seçin</option>
                ${climates
                  .map(
                    (x) =>
                      `<option value="${x.entity_id}" ${c.climate_entity === x.entity_id ? "selected" : ""}>${esc(x.attributes.friendly_name || x.entity_id)} (${esc(x.entity_id)})</option>`
                  )
                  .join("")}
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
          <div class="row" style="margin-bottom:16px">
            <label class="chk"><input id="c-en" type="checkbox" ${c.enabled ? "checked" : ""} /> Kombi zamanlaması aktif</label>
            <label class="chk"><input id="c-pres" type="checkbox" ${c.use_presence ? "checked" : ""} /> Evde kimse yoksa Eko/Kapalı moda al (Kişiler sekmesindeki kişileri kullanır)</label>
          </div>
          <h2 style="margin-top:10px">Haftalık Çalışma Saatleri</h2>
          ${DAYS.map(([dk, label]) => {
            const blk = (c.schedule[dk] && c.schedule[dk][0]) || { start: "07:00", end: "23:30" };
            const on = Boolean(c.schedule[dk] && c.schedule[dk].length);
            return `
              <div class="day-row">
                <label class="chk"><input type="checkbox" data-day-on="${dk}" ${on ? "checked" : ""} /> ${label}</label>
                <input type="time" data-day-start="${dk}" value="${esc(blk.start)}" ${on ? "" : "disabled"} />
                <input type="time" data-day-end="${dk}" value="${esc(blk.end)}" ${on ? "" : "disabled"} />
                <span class="muted">${on ? "Açık" : "Kapalı"}</span>
              </div>
            `;
          }).join("")}
        </div>
      `;

      el.querySelector("#c-ent").onchange = (e) => (c.climate_entity = e.target.value);
      el.querySelector("#c-away").onchange = (e) => (c.away_mode = e.target.value);
      el.querySelector("#c-eco").onchange = (e) => (c.eco_temp = Number(e.target.value));
      el.querySelector("#c-comf").onchange = (e) => (c.comfort_temp = Number(e.target.value));
      el.querySelector("#c-en").onchange = (e) => (c.enabled = e.target.checked);
      el.querySelector("#c-pres").onchange = (e) => (c.use_presence = e.target.checked);

      DAYS.forEach(([dk]) => {
        const chk = el.querySelector(`[data-day-on="${dk}"]`);
        const st = el.querySelector(`[data-day-start="${dk}"]`);
        const en = el.querySelector(`[data-day-end="${dk}"]`);
        const sync = () => {
          if (!chk.checked) c.schedule[dk] = [];
          else c.schedule[dk] = [{ start: st.value || "07:00", end: en.value || "23:30" }];
        };
        chk.onchange = () => {
          sync();
          this._render();
        };
        st.onchange = sync;
        en.onchange = sync;
      });
    }

    _renderPresence(el, cfg) {
      const p = cfg.presence;
      const b = cfg.battery;
      const persons = this._entities(["person"]);
      const controllable = this._entities(["light", "switch", "media_player", "climate"]);
      const doors = this._entities(["binary_sensor"]);
      const notifies = this._data.notify_services || [];
      const bats = this._data.batteries || [];

      el.innerHTML = `
        <div class="card">
          <h2>Kişiler & Evde/Dışarıda Senaryoları</h2>
          <div class="row" style="margin-bottom:12px">
            <label class="chk"><input id="p-en" type="checkbox" ${p.enabled ? "checked" : ""} /> Kişi otomasyonları aktif</label>
            <label class="chk"><input id="p-nl" type="checkbox" ${p.notify_on_leave ? "checked" : ""} /> Evden çıkınca bildir</label>
            <label class="chk"><input id="p-na" type="checkbox" ${p.notify_on_arrive ? "checked" : ""} /> Eve gelince bildir</label>
            <label class="chk"><input id="p-sun" type="checkbox" ${p.arrive_only_after_sunset ? "checked" : ""} /> Eve gelince ışıkları sadece gün batımından sonra aç</label>
          </div>
          <div class="grid2">
            <label class="fld">Takip Edilecek Kişiler
              <select multiple id="p-persons">
                ${persons
                  .map(
                    (x) =>
                      `<option value="${x.entity_id}" ${(p.persons || []).includes(x.entity_id) ? "selected" : ""}>${esc(x.attributes.friendly_name || x.entity_id)}</option>`
                  )
                  .join("")}
              </select>
            </label>
            <label class="fld">Bildirim Servisleri
              <select multiple id="p-notify">
                ${notifies
                  .map(
                    (n) =>
                      `<option value="${n}" ${(p.notify_services || []).includes(n) ? "selected" : ""}>${esc(n)}</option>`
                  )
                  .join("")}
              </select>
            </label>
            <label class="fld">Herkes Evden Çıkınca Kapatılacaklar
              <select multiple id="p-off">
                ${controllable
                  .map(
                    (x) =>
                      `<option value="${x.entity_id}" ${(p.leave_turn_off || []).includes(x.entity_id) ? "selected" : ""}>${esc(x.attributes.friendly_name || x.entity_id)} (${esc(x.entity_id)})</option>`
                  )
                  .join("")}
              </select>
            </label>
            <label class="fld">Eve Gelince Açılacaklar
              <select multiple id="p-on">
                ${controllable
                  .map(
                    (x) =>
                      `<option value="${x.entity_id}" ${(p.arrive_turn_on || []).includes(x.entity_id) ? "selected" : ""}>${esc(x.attributes.friendly_name || x.entity_id)} (${esc(x.entity_id)})</option>`
                  )
                  .join("")}
              </select>
            </label>
          </div>
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08)">
            <label class="chk" style="margin-bottom:8px"><input id="p-door-en" type="checkbox" ${p.door_alert_enabled ? "checked" : ""} /> Evde kimse yokken kapı açılırsa acil bildirim gönder</label>
            <label class="fld">Kapı Sensörleri
              <select multiple id="p-doors">
                ${doors
                  .map(
                    (x) =>
                      `<option value="${x.entity_id}" ${(p.door_sensors || []).includes(x.entity_id) ? "selected" : ""}>${esc(x.attributes.friendly_name || x.entity_id)} (${esc(x.entity_id)})</option>`
                  )
                  .join("")}
              </select>
            </label>
          </div>
        </div>

        <div class="card">
          <h2>
            <span>Otomatik Pil Takibi (${bats.length} sensör)</span>
            <button class="btn sec" id="b-check">Şimdi Kontrol Et & Bildir</button>
          </h2>
          <div class="grid3" style="margin-bottom:12px">
            <label class="fld">Düşük Pil Eşiği (%) <input id="b-thr" type="number" min="5" max="80" value="${b.threshold ?? 20}" /></label>
            <label class="fld">Günlük Kontrol Saati <input id="b-time" type="time" value="${esc(b.check_time || "10:00")}" /></label>
            <div style="display:flex;align-items:flex-end">
              <label class="chk"><input id="b-en" type="checkbox" ${b.enabled ? "checked" : ""} /> Günlük düşük pil bildirimi aktif</label>
            </div>
          </div>
          <label class="fld" style="margin-bottom:12px">Pil Bildirim Servisleri
            <select multiple id="b-notify">
              ${notifies
                .map(
                  (n) =>
                    `<option value="${n}" ${(b.notify_services || []).includes(n) ? "selected" : ""}>${esc(n)}</option>`
                )
                .join("")}
            </select>
          </label>
          <div class="row">
            ${bats
              .map(
                (x) =>
                  `<span class="pill ${x.low ? "low" : "idle"}">${esc(x.name)}: %${x.level}</span>`
              )
              .join("")}
          </div>
        </div>
      `;

      const multi = (sel) => Array.from(sel.selectedOptions).map((o) => o.value);
      el.querySelector("#p-en").onchange = (e) => (p.enabled = e.target.checked);
      el.querySelector("#p-nl").onchange = (e) => (p.notify_on_leave = e.target.checked);
      el.querySelector("#p-na").onchange = (e) => (p.notify_on_arrive = e.target.checked);
      el.querySelector("#p-sun").onchange = (e) => (p.arrive_only_after_sunset = e.target.checked);
      el.querySelector("#p-persons").onchange = (e) => (p.persons = multi(e.target));
      el.querySelector("#p-notify").onchange = (e) => (p.notify_services = multi(e.target));
      el.querySelector("#p-off").onchange = (e) => (p.leave_turn_off = multi(e.target));
      el.querySelector("#p-on").onchange = (e) => (p.arrive_turn_on = multi(e.target));
      el.querySelector("#p-door-en").onchange = (e) => (p.door_alert_enabled = e.target.checked);
      el.querySelector("#p-doors").onchange = (e) => (p.door_sensors = multi(e.target));

      el.querySelector("#b-en").onchange = (e) => (b.enabled = e.target.checked);
      el.querySelector("#b-thr").onchange = (e) => (b.threshold = Number(e.target.value) || 20);
      el.querySelector("#b-time").onchange = (e) => (b.check_time = e.target.value);
      el.querySelector("#b-notify").onchange = (e) => (b.notify_services = multi(e.target));
      el.querySelector("#b-check").onclick = async () => {
        const res = await this._hass.callWS({ type: "faewox_home/check_batteries" });
        this._notifyToast(
          res.low && res.low.length
            ? `${res.low.length} düşük pil bulundu ve bildirildi`
            : "Tüm piller eşiğin üstünde"
        );
        await this._load();
      };
    }

    _renderScenes(el, cfg) {
      const rooms = cfg.rooms || [];
      const ents = this._entities(["light", "select", "switch", "cover"]);

      el.innerHTML = `
        <div class="card">
          <h2>
            <span>Tek Tıkla Işık & WLED Sahne Yönetimi</span>
            <button class="btn" id="add-room">+ Oda / Grup Ekle</button>
          </h2>
          <p class="muted" style="margin-top:0">
            Işıkları ve WLED presetlerini istediğin hale getirip <strong>Anlık Durumu Kaydet</strong>'e bas; hiç YAML yazmadan sahne oluşur ve HA'da <code>select.&lt;oda&gt;_sahne</code> olarak hazır gelir.
          </p>
        </div>
        ${rooms
          .map(
            (r, idx) => `
          <div class="card" data-room="${idx}">
            <h2>
              <span>${esc(r.name || "Oda")} <span class="muted">(${(r.scenes || []).length} sahne)</span></span>
              <button class="btn danger" data-del-room="${idx}">Sil</button>
            </h2>
            <div class="grid2">
              <label class="fld">Oda / Grup Adı <input type="text" data-rk="name" value="${esc(r.name)}" /></label>
              <label class="fld">Dahil Edilecek Işıklar / WLED Preset / Prizler
                <select multiple data-rk="entities">
                  ${ents
                    .map(
                      (x) =>
                        `<option value="${x.entity_id}" ${(r.entities || []).includes(x.entity_id) ? "selected" : ""}>${esc(x.attributes.friendly_name || x.entity_id)} (${esc(x.entity_id)})</option>`
                    )
                    .join("")}
                </select>
              </label>
            </div>
            <div class="row" style="margin-top:12px">
              <input type="text" placeholder="Yeni sahne adı (ör. Sinema, Chinatown...)" data-sc-name="${idx}" style="max-width:280px" />
              <button class="btn ok" data-capture="${idx}">Anlık Durumu Kaydet</button>
            </div>
            <div class="row" style="margin-top:12px">
              ${(r.scenes || [])
                .map(
                  (s, sidx) => `
                <span class="pill idle" style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px">
                  <a href="#" data-act-room="${esc(r.id)}" data-act-scene="${esc(s.name)}" style="color:#fff;text-decoration:none">▶ ${esc(s.name)}</a>
                  <a href="#" data-del-sc-room="${idx}" data-del-sc-idx="${sidx}" style="color:#fca5a5;text-decoration:none;margin-left:4px">✕</a>
                </span>
              `
                )
                .join("")}
            </div>
          </div>
        `
          )
          .join("")}
      `;

      el.querySelector("#add-room").onclick = () => {
        const name = "Cave";
        cfg.rooms.push({
          id: slugify(name) + "_" + (Date.now() % 10000),
          name,
          entities: [],
          scenes: [],
        });
        this._render();
      };

      el.querySelectorAll("[data-del-room]").forEach((btn) => {
        btn.onclick = () => {
          cfg.rooms.splice(Number(btn.dataset.delRoom), 1);
          this._render();
        };
      });

      el.querySelectorAll("[data-room]").forEach((card) => {
        const idx = Number(card.dataset.room);
        const room = cfg.rooms[idx];
        card.querySelector('[data-rk="name"]').onchange = (e) => (room.name = e.target.value);
        card.querySelector('[data-rk="entities"]').onchange = (e) => {
          room.entities = Array.from(e.target.selectedOptions).map((o) => o.value);
        };
      });

      el.querySelectorAll("[data-capture]").forEach((btn) => {
        btn.onclick = async () => {
          const idx = Number(btn.dataset.capture);
          const room = cfg.rooms[idx];
          const nameInp = el.querySelector(`[data-sc-name="${idx}"]`);
          const sceneName = (nameInp.value || "").trim();
          if (!sceneName) return this._notifyToast("Önce bir sahne adı yazın");
          await this._save();
          await this._hass.callWS({
            type: "faewox_home/capture_scene",
            room_id: room.id,
            scene_name: sceneName,
          });
          this._notifyToast(`"${sceneName}" sahnesi kaydedildi`);
          await this._load();
        };
      });

      el.querySelectorAll("[data-act-scene]").forEach((a) => {
        a.onclick = async (e) => {
          e.preventDefault();
          await this._hass.callWS({
            type: "faewox_home/activate_scene",
            room_id: a.dataset.actRoom,
            scene_name: a.dataset.actScene,
          });
          this._notifyToast(`"${a.dataset.actScene}" sahnesi uygulandı`);
        };
      });

      el.querySelectorAll("[data-del-sc-idx]").forEach((a) => {
        a.onclick = (e) => {
          e.preventDefault();
          const rIdx = Number(a.dataset.delScRoom);
          const sIdx = Number(a.dataset.delScIdx);
          cfg.rooms[rIdx].scenes.splice(sIdx, 1);
          this._render();
        };
      });
    }

    _renderCards(el) {
      const weatherEnt =
        this._entities(["weather"]).map((x) => x.entity_id)[0] || "weather.forecast_evim";
      const cardYaml = `type: custom:faewox-clock-weather-card\nentity: ${weatherEnt}\nshow_date: true\nshow_weather: true\ntransparent: false\nalign: center\nclock_size: 48`;

      el.innerHTML = `
        <div class="card">
          <h2>Saat + Tarih + Renkli Hava Durumu Kartı</h2>
          <p class="muted" style="margin-top:0">
            <code>Evim</code> panonda "+ Kart Ekle" menüsünden <strong>Faewox Saat &amp; Hava Durumu</strong> olarak seçebilir veya aşağıdaki YAML'ı yapıştırabilirsin:
          </p>
          <div class="code">${esc(cardYaml)}</div>
          <button class="btn sec" id="copy-yaml" style="margin-top:10px">YAML Kopyala</button>
        </div>

        <div class="card">
          <h2>Renkli İkon Tarayıcı (<code>faewox:</code> — 1.751 ikon)</h2>
          <p class="muted" style="margin-top:0">
            Bubble Card dahil tüm Home Assistant kartlarında <code>icon: faewox:...</code> şeklinde kullanabilirsin. Kopyalamak için herhangi bir ikona tıkla.
          </p>
          <input type="text" id="ic-search" placeholder="İkon ara (ör. washing, weather, lamp, tv, battery, sofa...)" value="${esc(this._iconQuery)}" />
          <div class="ic-grid" id="ic-grid"><span class="muted">İkonlar yükleniyor...</span></div>
        </div>
      `;

      el.querySelector("#copy-yaml").onclick = () => {
        navigator.clipboard?.writeText(cardYaml);
        this._notifyToast("YAML kopyalandı");
      };

      const renderIcons = () => {
        const grid = el.querySelector("#ic-grid");
        const store = window.__FAEWOX_ICONS;
        if (!store || !store.map || !store.list) return;
        const q = (this._iconQuery || "").toLowerCase().trim();
        const matches = store.list
          .filter((i) => !q || i.name.includes(q))
          .slice(0, 120);
        grid.innerHTML = matches
          .map((i) => {
            const full = "faewox:" + i.name;
            const svg = window.__FAEWOX_RESOLVE_SVG(full) || "";
            return `<div class="ic-tile" data-copy-ic="${esc(full)}"><span class="svg">${svg}</span><span class="nm">${esc(full)}</span></div>`;
          })
          .join("");
        grid.querySelectorAll("[data-copy-ic]").forEach((tile) => {
          tile.onclick = () => {
            navigator.clipboard?.writeText(tile.dataset.copyIc);
            this._notifyToast(`Kopyalandı: ${tile.dataset.copyIc}`);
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
