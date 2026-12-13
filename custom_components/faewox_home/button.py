"""Button entities for Faewox Home (Mark appliance emptied)."""

from __future__ import annotations

from typing import Any

from homeassistant.components.button import ButtonEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN, SIGNAL_CONFIG_UPDATED


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Faewox Home button entities."""
    ctx = hass.data[DOMAIN]
    known_ids: set[str] = set()

    def _build_missing() -> list[ButtonEntity]:
        added: list[ButtonEntity] = []
        for app in ctx["store"].data.get("appliances", []):
            aid = app.get("id")
            if aid and aid not in known_ids:
                known_ids.add(aid)
                added.append(FaewoxApplianceEmptiedButton(ctx, aid))
        return added

    async_add_entities(_build_missing())

    @callback
    def _on_config_update() -> None:
        new_ents = _build_missing()
        if new_ents:
            async_add_entities(new_ents)

    entry.async_on_unload(
        async_dispatcher_connect(hass, SIGNAL_CONFIG_UPDATED, _on_config_update)
    )


class FaewoxApplianceEmptiedButton(ButtonEntity):
    """Marks a finished appliance cycle as emptied (back to idle)."""

    _attr_has_entity_name = False
    _attr_icon = "mdi:check-circle-outline"

    def __init__(self, ctx: dict[str, Any], aid: str) -> None:
        self._ctx = ctx
        self._aid = aid
        self._attr_unique_id = f"{DOMAIN}_appliance_{aid}_emptied"

    @property
    def name(self) -> str:
        cfg = self._ctx["appliances"].get_appliance_cfg(self._aid) or {}
        return f"{cfg.get('name', self._aid)} Boşaltıldı"

    async def async_press(self) -> None:
        await self._ctx["appliances"].async_mark_emptied(self._aid)
