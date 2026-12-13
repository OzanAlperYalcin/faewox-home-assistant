"""Select entities for Faewox Home (One-click Room Scene Selectors)."""

from __future__ import annotations

from typing import Any

from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN, SIGNAL_CONFIG_UPDATED, SIGNAL_SCENES_UPDATED


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up Faewox Home scene select entities."""
    ctx = hass.data[DOMAIN]
    known_ids: set[str] = set()

    def _build_missing() -> list[SelectEntity]:
        added: list[SelectEntity] = []
        for room in ctx["store"].data.get("rooms", []):
            rid = room.get("id")
            if rid and rid not in known_ids:
                known_ids.add(rid)
                added.append(FaewoxRoomSceneSelect(ctx, rid))
        return added

    async_add_entities(_build_missing())

    @callback
    def _on_update() -> None:
        new_ents = _build_missing()
        if new_ents:
            async_add_entities(new_ents)

    entry.async_on_unload(
        async_dispatcher_connect(hass, SIGNAL_CONFIG_UPDATED, _on_update)
    )
    entry.async_on_unload(
        async_dispatcher_connect(hass, SIGNAL_SCENES_UPDATED, _on_update)
    )


class FaewoxRoomSceneSelect(SelectEntity):
    """Select entity to activate saved room light/WLED scenes."""

    _attr_has_entity_name = False
    _attr_icon = "mdi:palette"

    def __init__(self, ctx: dict[str, Any], room_id: str) -> None:
        self._ctx = ctx
        self._room_id = room_id
        self._attr_unique_id = f"{DOMAIN}_room_{room_id}_scene"

    @property
    def _room(self) -> dict[str, Any]:
        return self._ctx["scenes"].get_room(self._room_id) or {}

    @property
    def name(self) -> str:
        return f"{self._room.get('name', self._room_id)} Sahne"

    @property
    def options(self) -> list[str]:
        opts = [s.get("name", "") for s in self._room.get("scenes", []) if s.get("name")]
        return opts or ["—"]

    @property
    def current_option(self) -> str | None:
        active = self._ctx["scenes"].active_scenes.get(self._room_id)
        if active and active in self.options:
            return active
        return self.options[0] if self.options else None

    async def async_select_option(self, option: str) -> None:
        if option == "—":
            return
        await self._ctx["scenes"].async_activate_scene(self._room_id, option)

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass, SIGNAL_SCENES_UPDATED, self.async_write_ha_state
            )
        )
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass, SIGNAL_CONFIG_UPDATED, self.async_write_ha_state
            )
        )
