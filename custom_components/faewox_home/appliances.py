"""Smart appliance cycle tracking (washer, dishwasher, dryer, etc.)."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta
import logging
from typing import Any

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.util import dt as dt_util

from .const import APPLIANCE_PRESETS, SIGNAL_APPLIANCES_UPDATED

_LOGGER = logging.getLogger(__name__)


def _float_state(hass: HomeAssistant, entity_id: str) -> float | None:
    if not entity_id:
        return None
    st = hass.states.get(entity_id)
    if not st or st.state in ("unknown", "unavailable", ""):
        return None
    try:
        return float(st.state)
    except (ValueError, TypeError):
        return None


@dataclass
class ApplianceRuntime:
    """In-memory runtime state for a tracked appliance."""

    state: str = "idle"  # idle | running | done
    above_since: datetime | None = None
    below_since: datetime | None = None
    started_at: datetime | None = None
    finished_at: datetime | None = None
    start_kwh: float | None = None
    cycle_kwh: float = 0.0
    duration_min: int = 0
    reminded_at: datetime | None = None
    last_power: float = 0.0
    extra: dict[str, Any] = field(default_factory=dict)


class ApplianceManager:
    """Tracks smart-plug power draw to detect appliance cycles."""

    def __init__(self, hass: HomeAssistant, store: Any) -> None:
        self.hass = hass
        self.store = store
        self.runtimes: dict[str, ApplianceRuntime] = {}
        self._unsub_tick: CALLBACK_TYPE | None = None

    async def async_start(self) -> None:
        self._sync_runtimes()
        if not self._unsub_tick:
            self._unsub_tick = async_track_time_interval(
                self.hass, self._async_tick, timedelta(seconds=15)
            )

    def stop(self) -> None:
        if self._unsub_tick:
            self._unsub_tick()
            self._unsub_tick = None

    def reload(self) -> None:
        self._sync_runtimes()
        async_dispatcher_send(self.hass, SIGNAL_APPLIANCES_UPDATED)

    def _sync_runtimes(self) -> None:
        valid_ids: set[str] = set()
        for app in self.store.data.get("appliances", []):
            aid = app.get("id")
            if not aid:
                continue
            valid_ids.add(aid)
            if aid not in self.runtimes:
                self.runtimes[aid] = ApplianceRuntime()
        for dead in list(self.runtimes.keys()):
            if dead not in valid_ids:
                del self.runtimes[dead]

    def get_appliance_cfg(self, aid: str) -> dict[str, Any] | None:
        for app in self.store.data.get("appliances", []):
            if app.get("id") == aid:
                return app
        return None

    async def async_mark_emptied(self, aid: str) -> bool:
        rt = self.runtimes.get(aid)
        if not rt:
            return False
        rt.state = "idle"
        rt.above_since = None
        rt.below_since = None
        rt.reminded_at = None
        async_dispatcher_send(self.hass, SIGNAL_APPLIANCES_UPDATED)
        return True

    async def _async_notify(
        self, services: list[str], title: str, message: str
    ) -> None:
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
                    {"title": title, "message": message},
                    blocking=False,
                )
            except Exception as err:  # noqa: BLE001
                _LOGGER.warning("Faewox notify failed (%s): %s", svc, err)

    async def _async_tick(self, now: datetime) -> None:
        changed = False
        for app in self.store.data.get("appliances", []):
            aid = app.get("id")
            if not aid or not app.get("enabled", True):
                continue
            rt = self.runtimes.setdefault(aid, ApplianceRuntime())
            preset = APPLIANCE_PRESETS.get(
                app.get("kind", "washer"), APPLIANCE_PRESETS["washer"]
            )
            start_w = float(app.get("start_w") or preset["start_w"])
            start_min = float(app.get("start_min") or preset["start_min"])
            end_w = float(app.get("end_w") or preset["end_w"])
            end_min = float(app.get("end_min") or preset["end_min"])
            min_kwh = float(app.get("min_kwh", preset["min_kwh"]))
            remind_h = float(app.get("remind_hours", preset["remind_hours"]))

            power = _float_state(self.hass, app.get("power_entity", ""))
            energy = _float_state(self.hass, app.get("energy_entity", ""))
            if power is not None:
                rt.last_power = power

            if rt.state == "idle":
                if power is not None and power >= start_w:
                    if rt.above_since is None:
                        rt.above_since = now
                    elif (now - rt.above_since).total_seconds() >= start_min * 60:
                        rt.state = "running"
                        rt.started_at = rt.above_since
                        rt.finished_at = None
                        rt.below_since = None
                        rt.reminded_at = None
                        rt.start_kwh = energy
                        rt.cycle_kwh = 0.0
                        rt.duration_min = int(
                            (now - rt.started_at).total_seconds() // 60
                        )
                        changed = True
                else:
                    rt.above_since = None

            elif rt.state == "running":
                if rt.started_at:
                    new_dur = max(1, int((now - rt.started_at).total_seconds() // 60))
                    if new_dur != rt.duration_min:
                        rt.duration_min = new_dur
                        changed = True
                if energy is not None and rt.start_kwh is not None:
                    rt.cycle_kwh = max(0.0, round(energy - rt.start_kwh, 3))

                if power is not None and power <= end_w:
                    if rt.below_since is None:
                        rt.below_since = now
                    elif (now - rt.below_since).total_seconds() >= end_min * 60:
                        # Confirm real cycle: treat as valid if it ran for >= 5 min OR drew >= min_kwh
                        valid_cycle = True
                        if (
                            energy is not None
                            and rt.start_kwh is not None
                            and rt.cycle_kwh < min_kwh
                            and rt.duration_min < 5
                        ):
                            valid_cycle = False

                        if valid_cycle:
                            rt.state = "done"
                            rt.finished_at = now
                            rt.reminded_at = None
                            changed = True
                            if app.get("notify_enabled", True):
                                name = app.get("name", "Makine")
                                dur_txt = f"{rt.duration_min} dk"
                                kwh_txt = (
                                    f" · {rt.cycle_kwh:.2f} kWh"
                                    if rt.cycle_kwh > 0
                                    else ""
                                )
                                msg = app.get("notify_message") or (
                                    f"{name} bitti ({dur_txt}{kwh_txt}). Boşaltabilirsiniz."
                                )
                                await self._async_notify(
                                    app.get("notify_services", []),
                                    f"{name} Bitti",
                                    msg,
                                )
                        else:
                            rt.state = "idle"
                            rt.above_since = None
                            rt.below_since = None
                            changed = True
                else:
                    rt.below_since = None

            elif rt.state == "done":
                # Auto-restart if a new cycle begins without pressing Emptied
                if power is not None and power >= start_w:
                    if rt.above_since is None:
                        rt.above_since = now
                    elif (now - rt.above_since).total_seconds() >= start_min * 60:
                        rt.state = "running"
                        rt.started_at = rt.above_since
                        rt.finished_at = None
                        rt.below_since = None
                        rt.reminded_at = None
                        rt.start_kwh = energy
                        rt.cycle_kwh = 0.0
                        changed = True
                else:
                    rt.above_since = None

                # Reminder notification if not emptied
                if (
                    remind_h > 0
                    and app.get("notify_enabled", True)
                    and rt.finished_at is not None
                ):
                    ref_time = rt.reminded_at or rt.finished_at
                    if (now - ref_time).total_seconds() >= remind_h * 3600:
                        rt.reminded_at = now
                        name = app.get("name", "Makine")
                        await self._async_notify(
                            app.get("notify_services", []),
                            f"{name} Hatırlatma",
                            f"{name} hâlâ boşaltılmadı.",
                        )

        if changed:
            async_dispatcher_send(self.hass, SIGNAL_APPLIANCES_UPDATED)

    def get_snapshot(self) -> dict[str, dict[str, Any]]:
        """Serialize current appliance runtime states for the panel."""
        out: dict[str, dict[str, Any]] = {}
        for aid, rt in self.runtimes.items():
            out[aid] = {
                "state": rt.state,
                "power": round(rt.last_power, 1),
                "duration_min": rt.duration_min,
                "cycle_kwh": rt.cycle_kwh,
                "started_at": rt.started_at.isoformat() if rt.started_at else None,
                "finished_at": rt.finished_at.isoformat() if rt.finished_at else None,
            }
        return out
