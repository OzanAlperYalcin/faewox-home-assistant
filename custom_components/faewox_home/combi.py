"""Combi boiler weekly schedule and presence-aware climate manager."""

from __future__ import annotations

from datetime import datetime, timedelta
import logging
from typing import Any

from homeassistant.core import CALLBACK_TYPE, HomeAssistant
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.util import dt as dt_util

_LOGGER = logging.getLogger(__name__)

DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


def _parse_hhmm(val: str) -> int | None:
    try:
        h, m = val.strip().split(":")
        return int(h) * 60 + int(m)
    except (ValueError, AttributeError):
        return None


class CombiManager:
    """Manages combi thermostat schedule while respecting manual temp changes."""

    def __init__(self, hass: HomeAssistant, store: Any) -> None:
        self.hass = hass
        self.store = store
        self._unsub_tick: CALLBACK_TYPE | None = None
        self._last_in_window: bool | None = None
        self._last_home: bool | None = None

    async def async_start(self) -> None:
        if not self._unsub_tick:
            self._unsub_tick = async_track_time_interval(
                self.hass, self._async_tick, timedelta(minutes=1)
            )

    def stop(self) -> None:
        if self._unsub_tick:
            self._unsub_tick()
            self._unsub_tick = None

    def reload(self) -> None:
        self._last_in_window = None
        self._last_home = None

    def _is_in_schedule(
        self, now: datetime, schedule: dict[str, list[dict[str, str]]]
    ) -> bool:
        day_key = DAY_KEYS[now.weekday()]
        now_min = now.hour * 60 + now.minute
        for block in schedule.get(day_key, []):
            start = _parse_hhmm(block.get("start", ""))
            end = _parse_hhmm(block.get("end", ""))
            if start is None or end is None:
                continue
            # Treat 00:00 as end of day (24:00 = 1440)
            if end == 0:
                end = 1440
            if start < end:
                if start <= now_min < end:
                    return True
            elif start > end:
                # Overnight window (e.g., 21:00 -> 02:00)
                if now_min >= start or now_min < end:
                    return True
            else:
                # Same start and end -> full day
                return True
        return False

    def _anyone_home(self) -> bool:
        persons = self.store.data.get("presence", {}).get("persons", [])
        if not persons:
            return True
        for pid in persons:
            st = self.hass.states.get(pid)
            if st and st.state == "home":
                return True
        return False

    async def _async_tick(self, now: datetime) -> None:
        cfg = self.store.data.get("combi", {})
        if not cfg.get("enabled"):
            return
        entity_id = cfg.get("climate_entity", "")
        if not entity_id or not self.hass.states.get(entity_id):
            return

        local_now = dt_util.as_local(now)
        in_window = self._is_in_schedule(local_now, cfg.get("schedule", {}))
        use_presence = bool(cfg.get("use_presence", False))
        home = self._anyone_home() if use_presence else True

        # Only act on transitions so manual overrides during a window stay respected!
        if self._last_in_window is None:
            self._last_in_window = in_window
            self._last_home = home
            return

        window_changed = in_window != self._last_in_window
        home_changed = use_presence and (home != self._last_home)
        self._last_in_window = in_window
        self._last_home = home

        if not window_changed and not home_changed:
            return

        away_mode = cfg.get("away_mode", "off")  # "off" | "eco"
        eco_temp = float(cfg.get("eco_temp", 18.0))
        comfort_temp = float(cfg.get("comfort_temp", 22.0))

        if in_window and home:
            await self.hass.services.async_call(
                "climate",
                "set_hvac_mode",
                {"entity_id": entity_id, "hvac_mode": "heat"},
                blocking=False,
            )
            if away_mode == "eco":
                await self.hass.services.async_call(
                    "climate",
                    "set_temperature",
                    {"entity_id": entity_id, "temperature": comfort_temp},
                    blocking=False,
                )
        else:
            if away_mode == "eco":
                await self.hass.services.async_call(
                    "climate",
                    "set_hvac_mode",
                    {"entity_id": entity_id, "hvac_mode": "heat"},
                    blocking=False,
                )
                await self.hass.services.async_call(
                    "climate",
                    "set_temperature",
                    {"entity_id": entity_id, "temperature": eco_temp},
                    blocking=False,
                )
            else:
                await self.hass.services.async_call(
                    "climate",
                    "set_hvac_mode",
                    {"entity_id": entity_id, "hvac_mode": "off"},
                    blocking=False,
                )
