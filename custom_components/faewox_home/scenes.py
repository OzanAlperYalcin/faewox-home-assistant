"""One-click Light & WLED Scene Snapshot manager."""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.dispatcher import async_dispatcher_send

from .const import SIGNAL_SCENES_UPDATED

_LOGGER = logging.getLogger(__name__)


class SceneManager:
    """Captures and activates room light/WLED scenes without manual YAML."""

    def __init__(self, hass: HomeAssistant, store: Any) -> None:
        self.hass = hass
        self.store = store
        self.active_scenes: dict[str, str] = {}

    def reload(self) -> None:
        async_dispatcher_send(self.hass, SIGNAL_SCENES_UPDATED)

    def get_room(self, room_id: str) -> dict[str, Any] | None:
        for room in self.store.data.get("rooms", []):
            if room.get("id") == room_id:
                return room
        return None

    async def async_capture_scene(
        self, room_id: str, scene_name: str
    ) -> dict[str, Any] | None:
        """Snapshot current states of all configured lights/switches/selects in room."""
        room = self.get_room(room_id)
        if not room or not scene_name.strip():
            return None
        scene_name = scene_name.strip()
        entities = [e for e in room.get("entities", []) if e]
        captured: dict[str, dict[str, Any]] = {}

        for eid in entities:
            st = self.hass.states.get(eid)
            if not st or st.state in ("unknown", "unavailable"):
                continue
            domain = eid.split(".", 1)[0]
            if domain == "light":
                entry: dict[str, Any] = {"state": st.state}
                if st.state == "on":
                    for attr in (
                        "brightness",
                        "rgb_color",
                        "color_temp_kelvin",
                        "effect",
                    ):
                        if st.attributes.get(attr) is not None:
                            val = st.attributes[attr]
                            entry[attr] = list(val) if isinstance(val, tuple) else val
                captured[eid] = entry
            elif domain == "select":
                captured[eid] = {"option": st.state}
            elif domain in ("switch", "cover"):
                captured[eid] = {"state": st.state}

        scenes = room.setdefault("scenes", [])
        existing = next((s for s in scenes if s.get("name") == scene_name), None)
        scene_obj = {"name": scene_name, "states": captured}
        if existing:
            existing["states"] = captured
        else:
            scenes.append(scene_obj)

        self.active_scenes[room_id] = scene_name
        await self.store.async_save()
        async_dispatcher_send(self.hass, SIGNAL_SCENES_UPDATED)
        return scene_obj

    async def async_activate_scene(self, room_id: str, scene_name: str) -> bool:
        """Apply a saved scene to its room entities."""
        room = self.get_room(room_id)
        if not room:
            return False
        scene = next(
            (s for s in room.get("scenes", []) if s.get("name") == scene_name), None
        )
        if not scene:
            return False

        for eid, cfg in scene.get("states", {}).items():
            domain = eid.split(".", 1)[0]
            try:
                if domain == "light":
                    if cfg.get("state") == "off":
                        await self.hass.services.async_call(
                            "light", "turn_off", {"entity_id": eid}, blocking=False
                        )
                    else:
                        data: dict[str, Any] = {"entity_id": eid}
                        if cfg.get("brightness") is not None:
                            data["brightness"] = cfg["brightness"]
                        if cfg.get("rgb_color") is not None:
                            data["rgb_color"] = cfg["rgb_color"]
                        elif cfg.get("color_temp_kelvin") is not None:
                            data["color_temp_kelvin"] = cfg["color_temp_kelvin"]
                        if cfg.get("effect"):
                            data["effect"] = cfg["effect"]
                        else:
                            cur_st = self.hass.states.get(eid)
                            fx_list = (cur_st.attributes.get("effect_list") or []) if cur_st else []
                            cur_fx = cur_st.attributes.get("effect") if cur_st else None
                            stop_fx = next(
                                (f for f in fx_list if str(f).strip().lower() in ("solid", "none", "off", "normal")),
                                None,
                            )
                            if stop_fx and cur_fx and cur_fx != stop_fx:
                                data["effect"] = stop_fx
                        await self.hass.services.async_call(
                            "light", "turn_on", data, blocking=False
                        )
                elif domain == "select" and cfg.get("option"):
                    await self.hass.services.async_call(
                        "select",
                        "select_option",
                        {"entity_id": eid, "option": cfg["option"]},
                        blocking=False,
                    )
                elif domain == "switch":
                    svc = "turn_on" if cfg.get("state") == "on" else "turn_off"
                    await self.hass.services.async_call(
                        "switch", svc, {"entity_id": eid}, blocking=False
                    )
                elif domain == "cover":
                    svc = "open_cover" if cfg.get("state") == "open" else "close_cover"
                    await self.hass.services.async_call(
                        "cover", svc, {"entity_id": eid}, blocking=False
                    )
            except Exception as err:  # noqa: BLE001
                _LOGGER.warning("Scene apply failed for %s: %s", eid, err)

        self.active_scenes[room_id] = scene_name
        async_dispatcher_send(self.hass, SIGNAL_SCENES_UPDATED)
        return True
