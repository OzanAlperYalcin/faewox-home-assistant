"""Energy, Category, Shared-Breaker, Turkish Tariff & Invoice manager."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from homeassistant.core import CALLBACK_TYPE, HomeAssistant
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.util import dt as dt_util

from .const import SIGNAL_ENERGY_UPDATED


def _fval(hass: HomeAssistant, entity_id: str) -> float | None:
    if not entity_id:
        return None
    st = hass.states.get(entity_id)
    if not st or st.state in ("unknown", "unavailable", ""):
        return None
    try:
        return float(st.state)
    except (ValueError, TypeError):
        return None


class EnergyManager:
    """Computes live power, category totals, shared-breaker nets, tariffs & EPDK limits."""

    def __init__(self, hass: HomeAssistant, store: Any) -> None:
        self.hass = hass
        self.store = store
        self._unsub_tick: CALLBACK_TYPE | None = None
        self.snapshot: dict[str, Any] = {}

    async def async_start(self) -> None:
        self.recompute()
        if not self._unsub_tick:
            self._unsub_tick = async_track_time_interval(
                self.hass, self._async_tick, timedelta(seconds=15)
            )

    def stop(self) -> None:
        if self._unsub_tick:
            self._unsub_tick()
            self._unsub_tick = None

    def reload(self) -> None:
        self.recompute()
        async_dispatcher_send(self.hass, SIGNAL_ENERGY_UPDATED)

    async def _async_tick(self, now: datetime) -> None:
        self.recompute()
        async_dispatcher_send(self.hass, SIGNAL_ENERGY_UPDATED)

    def discover_untracked(self) -> list[dict[str, Any]]:
        """Find HA power sensors not yet tracked in Faewox Energy."""
        cfg = self.store.data.get("energy", {})
        tracked = {d.get("power_entity") for d in cfg.get("devices", [])}
        found: list[dict[str, Any]] = []
        for st in self.hass.states.async_all("sensor"):
            eid = st.entity_id
            if eid in tracked or eid.startswith("sensor.faewox_") or eid.startswith("sensor.lhd_"):
                continue
            dc = st.attributes.get("device_class")
            unit = st.attributes.get("unit_of_measurement")
            if dc == "power" or unit == "W":
                # Try to find a sibling energy_today or energy sensor
                prefix = eid.rsplit("_power", 1)[0]
                energy_today = ""
                for cand in (
                    f"{prefix}_energy_today",
                    f"{prefix}_total_energy",
                    f"{prefix}_energy",
                ):
                    if self.hass.states.get(cand):
                        energy_today = cand
                        break
                found.append(
                    {
                        "power_entity": eid,
                        "energy_entity": energy_today,
                        "name": st.attributes.get("friendly_name") or eid,
                        "power": _fval(self.hass, eid) or 0.0,
                    }
                )
        found.sort(key=lambda x: (-x["power"], x["name"]))
        return found

    def _current_unit_price(self, today_kwh: float) -> float:
        t = self.store.data.get("energy", {}).get("tariff", {})
        mode = t.get("mode", "tiered")
        if mode == "single":
            return float(t.get("single_price", 3.24))
        if mode == "tou":
            h = dt_util.now().hour
            if 6 <= h < 17:
                return float(t.get("tou_day_price", 3.90))
            if 17 <= h < 22:
                return float(t.get("tou_peak_price", 5.80))
            return float(t.get("tou_night_price", 2.40))
        # tiered
        limit = float(t.get("daily_limit_kwh", 8.0))
        return (
            float(t.get("tier2_price", 4.88))
            if today_kwh > limit
            else float(t.get("tier1_price", 3.24))
        )

    def _calc_daily_cost(self, kwh: float) -> float:
        t = self.store.data.get("energy", {}).get("tariff", {})
        mode = t.get("mode", "tiered")
        if mode == "single":
            return round(kwh * float(t.get("single_price", 3.24)), 2)
        if mode == "tou":
            return round(kwh * self._current_unit_price(kwh), 2)
        limit = float(t.get("daily_limit_kwh", 8.0))
        p1 = float(t.get("tier1_price", 3.24))
        p2 = float(t.get("tier2_price", 4.88))
        if kwh <= limit:
            return round(kwh * p1, 2)
        return round(limit * p1 + (kwh - limit) * p2, 2)

    def recompute(self) -> dict[str, Any]:
        """Compute live power, net shared-breaker power, categories, costs & EPDK limit."""
        cfg = self.store.data.get("energy", {})
        devices = cfg.get("devices", [])
        categories = cfg.get("categories", [])
        tariff = cfg.get("tariff", {})
        invoices = cfg.get("invoices", [])

        # Read raw values
        raw_power: dict[str, float] = {}
        raw_today: dict[str, float] = {}
        for d in devices:
            did = d.get("id")
            if not did:
                continue
            raw_power[did] = max(0.0, _fval(self.hass, d.get("power_entity", "")) or 0.0)
            raw_today[did] = max(0.0, _fval(self.hass, d.get("energy_entity", "")) or 0.0)

        # Shared breaker subtraction: subtract child devices from parent breaker
        child_power_sum: dict[str, float] = {}
        child_today_sum: dict[str, float] = {}
        for d in devices:
            pid = d.get("parent_id")
            did = d.get("id")
            if pid and did and pid in raw_power:
                child_power_sum[pid] = child_power_sum.get(pid, 0.0) + raw_power[did]
                child_today_sum[pid] = child_today_sum.get(pid, 0.0) + raw_today[did]

        device_rows: list[dict[str, Any]] = []
        cat_totals: dict[str, dict[str, Any]] = {
            c["id"]: {
                "id": c["id"],
                "name": c["name"],
                "color": c.get("color", "#818cf8"),
                "power": 0.0,
                "today_kwh": 0.0,
            }
            for c in categories
            if c.get("id")
        }

        total_power = 0.0
        total_today_kwh = 0.0

        for d in devices:
            did = d.get("id")
            if not did:
                continue
            net_p = max(0.0, raw_power[did] - child_power_sum.get(did, 0.0))
            net_k = max(0.0, raw_today[did] - child_today_sum.get(did, 0.0))
            total_power += net_p
            total_today_kwh += net_k

            cid = d.get("category_id") or "genel"
            if cid not in cat_totals:
                cat_totals[cid] = {
                    "id": cid,
                    "name": cid,
                    "color": "#94a3b8",
                    "power": 0.0,
                    "today_kwh": 0.0,
                }
            cat_totals[cid]["power"] = round(cat_totals[cid]["power"] + net_p, 1)
            cat_totals[cid]["today_kwh"] = round(cat_totals[cid]["today_kwh"] + net_k, 3)

            device_rows.append(
                {
                    "id": did,
                    "name": d.get("name", did),
                    "category_id": cid,
                    "raw_power": round(raw_power[did], 1),
                    "net_power": round(net_p, 1),
                    "today_kwh": round(net_k, 3),
                    "has_children": did in child_power_sum,
                }
            )

        device_rows.sort(key=lambda x: -x["net_power"])

        # Invoices & EPDK 3000 kWh annual limit
        inv_kwh = sum(float(i.get("kwh", 0) or 0) for i in invoices)
        inv_cost = sum(float(i.get("amount", 0) or 0) for i in invoices)
        ytd_kwh = round(float(tariff.get("ytd_base_kwh", 0) or 0) + inv_kwh + total_today_kwh, 1)
        annual_limit = float(tariff.get("annual_limit_kwh", 3000.0) or 3000.0)
        day_of_year = max(1, dt_util.now().timetuple().tm_yday)
        projected_year_kwh = round((ytd_kwh / day_of_year) * 365, 0) if ytd_kwh > 0 else 0

        # Rolling 7-day daily history persisted in store
        today_str = dt_util.now().strftime("%Y-%m-%d")
        today_cost = self._calc_daily_cost(total_today_kwh)
        hist = list(cfg.get("daily_history") or [])
        hist = [h for h in hist if isinstance(h, dict) and h.get("date") != today_str]
        hist.append({"date": today_str, "kwh": round(total_today_kwh, 2), "cost": today_cost})
        hist.sort(key=lambda x: x["date"])
        hist = hist[-7:]
        cfg["daily_history"] = hist

        self.snapshot = {
            "total_power": round(total_power, 1),
            "total_today_kwh": round(total_today_kwh, 3),
            "today_cost": today_cost,
            "daily_history": hist,
            "unit_price": round(self._current_unit_price(total_today_kwh), 2),
            "currency": tariff.get("currency", "₺"),
            "devices": device_rows,
            "categories": list(cat_totals.values()),
            "ytd_kwh": ytd_kwh,
            "annual_limit_kwh": annual_limit,
            "annual_pct": round(min(100.0, (ytd_kwh / annual_limit) * 100), 1)
            if annual_limit > 0
            else 0.0,
            "projected_year_kwh": projected_year_kwh,
            "avg_invoice_unit_price": round(inv_cost / inv_kwh, 2) if inv_kwh > 0 else None,
            "untracked": self.discover_untracked(),
        }
        return self.snapshot
