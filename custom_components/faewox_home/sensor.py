"""Sensor entities for Faewox Home (Appliance Cycles & Low Battery Count)."""

from __future__ import annotations

from typing import Any

from homeassistant.components.sensor import SensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import (
    DOMAIN,
    SIGNAL_APPLIANCES_UPDATED,
    SIGNAL_BATTERY_UPDATED,
    SIGNAL_CONFIG_UPDATED,
)

STATE_LABELS_TR = {
    "idle": "Boş",
    "running": "Çalışıyor",
    "done": "Bitti",
}


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Faewox Home sensors."""
    ctx = hass.data[DOMAIN]
    known_ids: set[str] = set()

    entities: list[SensorEntity] = [FaewoxLowBatterySensor(ctx)]

    def _build_missing() -> list[SensorEntity]:
        added: list[SensorEntity] = []
        for app in ctx["store"].data.get("appliances", []):
            aid = app.get("id")
            if aid and aid not in known_ids:
                known_ids.add(aid)
                added.append(FaewoxApplianceCycleSensor(ctx, aid))
        return added

    entities.extend(_build_missing())
    async_add_entities(entities)

    @callback
    def _on_config_update() -> None:
        new_ents = _build_missing()
        if new_ents:
            async_add_entities(new_ents)

    entry.async_on_unload(
        async_dispatcher_connect(hass, SIGNAL_CONFIG_UPDATED, _on_config_update)
    )


class FaewoxApplianceCycleSensor(SensorEntity):
    """Represents the cycle state (idle/running/done) of a smart appliance."""

    _attr_has_entity_name = False

    def __init__(self, ctx: dict[str, Any], aid: str) -> None:
        self._ctx = ctx
        self._aid = aid
        self._attr_unique_id = f"{DOMAIN}_appliance_{aid}_cycle"

    @property
    def _cfg(self) -> dict[str, Any]:
        return self._ctx["appliances"].get_appliance_cfg(self._aid) or {}

    @property
    def name(self) -> str:
        return f"{self._cfg.get('name', self._aid)} Durumu"

    @property
    def icon(self) -> str:
        kind = self._cfg.get("kind", "washer")
        return {
            "washer": "mdi:washing-machine",
            "dishwasher": "mdi:dishwasher",
            "dryer": "mdi:tumble-dryer",
            "washer_dryer": "mdi:washing-machine",
        }.get(kind, "mdi:power-plug")

    @property
    def native_value(self) -> str:
        rt = self._ctx["appliances"].runtimes.get(self._aid)
        return rt.state if rt else "idle"

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        rt = self._ctx["appliances"].runtimes.get(self._aid)
        if not rt:
            return {}
        return {
            "label_tr": STATE_LABELS_TR.get(rt.state, rt.state),
            "power_w": round(rt.last_power, 1),
            "duration_min": rt.duration_min,
            "cycle_kwh": rt.cycle_kwh,
            "started_at": rt.started_at.isoformat() if rt.started_at else None,
            "finished_at": rt.finished_at.isoformat() if rt.finished_at else None,
            "kind": self._cfg.get("kind", "washer"),
        }

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass, SIGNAL_APPLIANCES_UPDATED, self.async_write_ha_state
            )
        )
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass, SIGNAL_CONFIG_UPDATED, self.async_write_ha_state
            )
        )


class FaewoxLowBatterySensor(SensorEntity):
    """Number of battery sensors currently below the configured threshold."""

    _attr_unique_id = f"{DOMAIN}_low_battery_count"
    _attr_name = "Faewox Düşük Pil Sayısı"
    _attr_icon = "mdi:battery-alert"

    def __init__(self, ctx: dict[str, Any]) -> None:
        self._ctx = ctx

    @property
    def native_value(self) -> int:
        return len(self._ctx["presence"].low_batteries)

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        low = self._ctx["presence"].low_batteries
        return {
            "threshold": self._ctx["store"].data.get("battery", {}).get("threshold", 20),
            "devices": [f"{b['name']} (%{b['level']})" for b in low],
            "entities": [b["entity_id"] for b in low],
        }

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass, SIGNAL_BATTERY_UPDATED, self.async_write_ha_state
            )
        )
