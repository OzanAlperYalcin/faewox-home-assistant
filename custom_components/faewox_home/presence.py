"""Presence (Home/Away + Door-when-away alert) and Auto Low-Battery manager."""

from __future__ import annotations

from datetime import datetime, timedelta
import logging
from typing import Any

from homeassistant.core import CALLBACK_TYPE, Event, HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import (
    async_track_state_change_event,
    async_track_time_interval,
)
from homeassistant.util import dt as dt_util

from .const import SIGNAL_BATTERY_UPDATED

_LOGGER = logging.getLogger(__name__)


class PresenceBatteryManager:
    """Unified Presence, Security Door Alert, and Low-Battery monitor."""

    def __init__(self, hass: HomeAssistant, store: Any) -> None:
        self.hass = hass
        self.store = store
        self._unsubs: list[CALLBACK_TYPE] = []
        self._unsub_tick: CALLBACK_TYPE | None = None
        self._last_battery_day: str = ""
        self._last_briefing_day: str = ""
        self.low_batteries: list[dict[str, Any]] = []

    async def async_start(self) -> None:
        self._setup_listeners()
        self.scan_batteries()
        if not self._unsub_tick:
            self._unsub_tick = async_track_time_interval(
                self.hass, self._async_tick, timedelta(minutes=1)
            )

    def stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        if self._unsub_tick:
            self._unsub_tick()
            self._unsub_tick = None

    def reload(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        self._setup_listeners()
        self.scan_batteries()
        async_dispatcher_send(self.hass, SIGNAL_BATTERY_UPDATED)

    def _setup_listeners(self) -> None:
        pcfg = self.store.data.get("presence", {})
        if not pcfg.get("enabled"):
            return

        persons = [p for p in pcfg.get("persons", []) if p]
        if persons:
            self._unsubs.append(
                async_track_state_change_event(
                    self.hass, persons, self._on_person_change
                )
            )

        doors = [d for d in pcfg.get("door_sensors", []) if d]
        if pcfg.get("door_alert_enabled") and doors:
            self._unsubs.append(
                async_track_state_change_event(
                    self.hass, doors, self._on_door_change
                )
            )

    def _anyone_home(self, persons: list[str]) -> bool:
        for pid in persons:
            st = self.hass.states.get(pid)
            if st and st.state == "home":
                return True
        return False

    def _is_en(self) -> bool:
        lang = str(self.store.data.get("language", "auto")).lower()
        if lang == "en":
            return True
        if lang == "tr":
            return False
        ha_lang = str(getattr(self.hass.config, "language", "tr") or "tr").lower()
        return ha_lang.startswith("en")

    async def _async_notify(
        self,
        services: list[str],
        title: str,
        message: str,
        critical: bool = False,
    ) -> None:
        payload: dict[str, Any] = {"title": title, "message": message}
        if critical:
            payload["data"] = {
                "push": {"sound": {"name": "default", "critical": 1, "volume": 1}}
            }
        for svc in services:
            if not svc:
                continue
            domain, _, name = svc.partition(".")
            if not name:
                domain, name = "notify", svc
            try:
                await self.hass.services.async_call(
                    domain,
                    name,
                    payload,
                    blocking=False,
                )
            except Exception as err:  # noqa: BLE001
                _LOGGER.warning("Faewox notify failed (%s): %s", svc, err)

    @callback
    def _on_person_change(self, event: Event) -> None:
        old_st = event.data.get("old_state")
        new_st = event.data.get("new_state")
        if not old_st or not new_st or old_st.state == new_st.state:
            return
        self.hass.async_create_task(self._handle_person_transition(old_st, new_st))

    async def _handle_person_transition(self, old_st: Any, new_st: Any) -> None:
        pcfg = self.store.data.get("presence", {})
        if not pcfg.get("enabled"):
            return
        persons = [p for p in pcfg.get("persons", []) if p]
        notify_svcs = pcfg.get("notify_services", [])
        who = new_st.attributes.get("friendly_name") or new_st.entity_id

        # Everyone left
        if old_st.state == "home" and new_st.state != "home":
            if not self._anyone_home(persons):
                turn_off = [e for e in pcfg.get("leave_turn_off", []) if e]
                if turn_off:
                    await self.hass.services.async_call(
                        "homeassistant",
                        "turn_off",
                        {"entity_id": turn_off},
                        blocking=False,
                    )
                turn_on = [e for e in pcfg.get("leave_turn_on", []) if e]
                if turn_on:
                    await self.hass.services.async_call(
                        "homeassistant",
                        "turn_on",
                        {"entity_id": turn_on},
                        blocking=False,
                    )
                if pcfg.get("notify_on_leave", True):
                    en = self._is_en()
                    await self._async_notify(
                        notify_svcs,
                        "Left Home" if en else "Evden Çıkıldı",
                        f"{who} left home; selected devices updated."
                        if en
                        else f"{who} evden çıktı; seçili cihazlar güncellendi.",
                    )

        # Someone arrived home
        elif old_st.state != "home" and new_st.state == "home":
            sun_ok = True
            if pcfg.get("arrive_only_after_sunset"):
                sun = self.hass.states.get("sun.sun")
                sun_ok = bool(sun and sun.state == "below_horizon")
            turn_on = [e for e in pcfg.get("arrive_turn_on", []) if e]
            if turn_on and sun_ok:
                await self.hass.services.async_call(
                    "homeassistant",
                    "turn_on",
                    {"entity_id": turn_on},
                    blocking=False,
                )
            turn_off = [e for e in pcfg.get("arrive_turn_off", []) if e]
            if turn_off:
                await self.hass.services.async_call(
                    "homeassistant",
                    "turn_off",
                    {"entity_id": turn_off},
                    blocking=False,
                )
            if pcfg.get("notify_on_arrive", True):
                en = self._is_en()
                await self._async_notify(
                    notify_svcs,
                    "Arrived Home" if en else "Eve Gelindi",
                    f"Welcome home {who}!" if en else f"Hoş geldin {who}!",
                )

    @callback
    def _on_door_change(self, event: Event) -> None:
        new_st = event.data.get("new_state")
        old_st = event.data.get("old_state")
        if not new_st or new_st.state != "on":
            return
        if old_st and old_st.state == "on":
            return
        self.hass.async_create_task(self._handle_door_open(new_st))

    async def _handle_door_open(self, new_st: Any) -> None:
        pcfg = self.store.data.get("presence", {})
        if not pcfg.get("enabled") or not pcfg.get("door_alert_enabled"):
            return
        persons = [p for p in pcfg.get("persons", []) if p]
        if persons and self._anyone_home(persons):
            return
        door_name = new_st.attributes.get("friendly_name") or new_st.entity_id
        en = self._is_en()
        await self._async_notify(
            pcfg.get("notify_services", []),
            "ALARM · Security Alert" if en else "ALARM · Güvenlik Uyarısı",
            f"{door_name} was opened while nobody is home!"
            if en
            else f"Evde kimse yokken {door_name} açıldı!",
            critical=bool(pcfg.get("door_alert_critical", True)),
        )

    def scan_batteries(self) -> list[dict[str, Any]]:
        """Scan all battery sensors in HA and compute those below threshold."""
        bcfg = self.store.data.get("battery", {})
        threshold = float(bcfg.get("threshold", 20))
        excluded = set(bcfg.get("exclude_entities", []))
        all_bats: list[dict[str, Any]] = []
        low: list[dict[str, Any]] = []

        for st in self.hass.states.async_all("sensor"):
            if st.entity_id in excluded:
                continue
            if st.attributes.get("device_class") != "battery":
                continue
            try:
                val = float(st.state)
            except (ValueError, TypeError):
                continue
            item = {
                "entity_id": st.entity_id,
                "name": st.attributes.get("friendly_name") or st.entity_id,
                "level": round(val, 1),
                "low": val <= threshold,
            }
            all_bats.append(item)
            if item["low"]:
                low.append(item)

        all_bats.sort(key=lambda x: x["level"])
        low.sort(key=lambda x: x["level"])
        self.low_batteries = low
        return all_bats

    async def async_check_and_notify_batteries(self, force: bool = False) -> list[dict[str, Any]]:
        """Check batteries and send summary notification if any are low."""
        self.scan_batteries()
        async_dispatcher_send(self.hass, SIGNAL_BATTERY_UPDATED)
        bcfg = self.store.data.get("battery", {})
        if not self.low_batteries:
            return []
        if not force and not bcfg.get("enabled"):
            return self.low_batteries
        lines = [f"• {b['name']}: {b['level']}%" if self._is_en() else f"• {b['name']}: %{b['level']}" for b in self.low_batteries]
        en = self._is_en()
        await self._async_notify(
            bcfg.get("notify_services", []),
            f"Low Battery Alert ({len(self.low_batteries)} devices)"
            if en
            else f"Düşük Pil Uyarısı ({len(self.low_batteries)} cihaz)",
            "\n".join(lines),
        )
        return self.low_batteries

    async def async_send_briefing(self, force: bool = False) -> str:
        """Build and send the Daily Home Briefing notification."""
        br = self.store.data.get("briefing", {})
        if not force and not br.get("enabled"):
            return ""
        en = self._is_en()
        lines: list[str] = []

        if br.get("include_weather", True):
            w_eid = br.get("weather_entity", "")
            w_st = self.hass.states.get(w_eid) if w_eid else None
            if not w_st:
                all_w = self.hass.states.async_all("weather")
                w_st = all_w[0] if all_w else None
            if w_st:
                temp = w_st.attributes.get("temperature")
                cond = w_st.state
                lines.append(
                    f"🌤 {'Weather' if en else 'Hava'}: {temp}°C ({cond})"
                    if temp is not None
                    else f"🌤 {'Weather' if en else 'Hava'}: {cond}"
                )

        if br.get("include_energy", True):
            ctx = self.hass.data.get("faewox_home") or {}
            snap = ctx.get("energy").snapshot if ctx.get("energy") else {}
            kwh = snap.get("total_today_kwh", 0)
            cost = snap.get("today_cost", 0)
            cur = snap.get("currency", "₺")
            pwr = snap.get("total_power", 0)
            lines.append(
                f"⚡ {'Energy' if en else 'Enerji'}: {pwr} W · {kwh} kWh ({cost} {cur})"
            )

        if br.get("include_batteries", True):
            self.scan_batteries()
            if self.low_batteries:
                low_str = ", ".join(f"{b['name']} ({b['level']}%)" for b in self.low_batteries[:4])
                lines.append(
                    f"🔋 {'Low Batteries' if en else 'Düşük Piller'} ({len(self.low_batteries)}): {low_str}"
                )
            else:
                lines.append(
                    f"🔋 {'Batteries: All good' if en else 'Piller: Tümü iyi'}"
                )

        if br.get("include_doors", True):
            doors = self.store.data.get("presence", {}).get("door_sensors", [])
            open_doors = [
                self.hass.states.get(d).attributes.get("friendly_name", d)
                for d in doors
                if self.hass.states.get(d) and self.hass.states.get(d).state == "on"
            ]
            if open_doors:
                lines.append(
                    f"🚪 {'Open Doors' if en else 'Açık Kapılar'}: {', '.join(open_doors)}"
                )
            elif doors:
                lines.append(
                    f"🚪 {'Doors: All closed' if en else 'Kapılar: Tümü kapalı'}"
                )

        msg = "\n".join(lines) or ("Everything looks good!" if en else "Her şey yolunda!")
        svcs = br.get("notify_services") or self.store.data.get("presence", {}).get("notify_services", [])
        await self._async_notify(
            svcs,
            "Daily Home Briefing" if en else "Günlük Ev Özeti",
            msg,
        )
        return msg

    async def _async_tick(self, now: datetime) -> None:
        self.scan_batteries()
        local_now = dt_util.as_local(now)
        today = local_now.strftime("%Y-%m-%d")
        hhmm = local_now.strftime("%H:%M")

        bcfg = self.store.data.get("battery", {})
        if bcfg.get("enabled"):
            check_time = bcfg.get("check_time", "10:00")
            if hhmm == check_time and self._last_battery_day != today:
                self._last_battery_day = today
                await self.async_check_and_notify_batteries(force=False)

        br = self.store.data.get("briefing", {})
        if br.get("enabled"):
            br_time = br.get("time", "08:30")
            if hhmm == br_time and self._last_briefing_day != today:
                self._last_briefing_day = today
                await self.async_send_briefing(force=False)
