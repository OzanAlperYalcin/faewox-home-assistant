"""Faewox Home integration setup, WebSocket API, and Frontend registration."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv

from .appliances import ApplianceManager
from .combi import CombiManager
from .const import (
    APPLIANCE_PRESETS,
    DOMAIN,
    PANEL_ICON,
    PANEL_TITLE,
    PANEL_URL_PATH,
    PLATFORMS,
    URL_BASE,
    VERSION,
)
from .energy import EnergyManager
from .presence import PresenceBatteryManager
from .scenes import SceneManager
from .store import FaewoxStore

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: dict[str, Any]) -> bool:
    """Register static frontend files and WebSocket commands."""
    frontend_dir = Path(__file__).parent / "frontend"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(URL_BASE, str(frontend_dir), cache_headers=False)]
    )

    # Auto-load colored icons (faewox:) and Clock/Weather card on every HA page
    frontend.add_extra_js_url(
        hass, f"{URL_BASE}/faewox-home-frontend.js?v={VERSION}"
    )

    _register_ws(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up Faewox Home from a config entry."""
    store = FaewoxStore(hass)
    await store.async_load()

    appliances = ApplianceManager(hass, store)
    combi = CombiManager(hass, store)
    presence = PresenceBatteryManager(hass, store)
    scenes = SceneManager(hass, store)
    energy = EnergyManager(hass, store)

    hass.data[DOMAIN] = {
        "store": store,
        "appliances": appliances,
        "combi": combi,
        "presence": presence,
        "scenes": scenes,
        "energy": energy,
    }

    await appliances.async_start()
    await combi.async_start()
    await presence.async_start()
    await energy.async_start()

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    await panel_custom.async_register_panel(
        hass,
        webcomponent_name="faewox-home-panel",
        frontend_url_path=PANEL_URL_PATH,
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        module_url=f"{URL_BASE}/faewox-home-panel.js?v={VERSION}",
        require_admin=True,
    )

    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload Faewox Home config entry."""
    ctx = hass.data.get(DOMAIN)
    if ctx:
        ctx["appliances"].stop()
        ctx["combi"].stop()
        ctx["presence"].stop()
        ctx["energy"].stop()

    frontend.async_remove_panel(hass, PANEL_URL_PATH)
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        hass.data.pop(DOMAIN, None)
    return unloaded


def _register_ws(hass: HomeAssistant) -> None:
    """Register WebSocket commands for the Faewox Home admin panel."""

    @websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/get_state"})
    @websocket_api.require_admin
    @websocket_api.async_response
    async def ws_get_state(
        hass: HomeAssistant,
        connection: websocket_api.ActiveConnection,
        msg: dict[str, Any],
    ) -> None:
        ctx = hass.data.get(DOMAIN)
        if not ctx:
            connection.send_error(msg["id"], "not_loaded", "Faewox Home not loaded")
            return
        notify_services = sorted(
            f"notify.{svc}" for svc in hass.services.async_services().get("notify", {})
        )
        batteries = ctx["presence"].scan_batteries()
        energy_snap = ctx["energy"].recompute()
        connection.send_result(
            msg["id"],
            {
                "version": VERSION,
                "config": ctx["store"].data,
                "presets": APPLIANCE_PRESETS,
                "appliances_runtime": ctx["appliances"].get_snapshot(),
                "batteries": batteries,
                "energy_snapshot": energy_snap,
                "notify_services": notify_services,
                "active_scenes": ctx["scenes"].active_scenes,
            },
        )

    @websocket_api.websocket_command(
        {
            vol.Required("type"): f"{DOMAIN}/save_config",
            vol.Required("config"): dict,
        }
    )
    @websocket_api.require_admin
    @websocket_api.async_response
    async def ws_save_config(
        hass: HomeAssistant,
        connection: websocket_api.ActiveConnection,
        msg: dict[str, Any],
    ) -> None:
        ctx = hass.data.get(DOMAIN)
        if not ctx:
            connection.send_error(msg["id"], "not_loaded", "Faewox Home not loaded")
            return
        saved = await ctx["store"].async_save(msg["config"])
        ctx["appliances"].reload()
        ctx["combi"].reload()
        ctx["presence"].reload()
        ctx["scenes"].reload()
        ctx["energy"].reload()
        connection.send_result(msg["id"], {"ok": True, "config": saved})

    @websocket_api.websocket_command(
        {
            vol.Required("type"): f"{DOMAIN}/mark_emptied",
            vol.Required("id"): str,
        }
    )
    @websocket_api.require_admin
    @websocket_api.async_response
    async def ws_mark_emptied(
        hass: HomeAssistant,
        connection: websocket_api.ActiveConnection,
        msg: dict[str, Any],
    ) -> None:
        ctx = hass.data.get(DOMAIN)
        ok = bool(ctx and await ctx["appliances"].async_mark_emptied(msg["id"]))
        connection.send_result(msg["id"], {"ok": ok})

    @websocket_api.websocket_command(
        {
            vol.Required("type"): f"{DOMAIN}/capture_scene",
            vol.Required("room_id"): str,
            vol.Required("scene_name"): str,
        }
    )
    @websocket_api.require_admin
    @websocket_api.async_response
    async def ws_capture_scene(
        hass: HomeAssistant,
        connection: websocket_api.ActiveConnection,
        msg: dict[str, Any],
    ) -> None:
        ctx = hass.data.get(DOMAIN)
        scene = (
            await ctx["scenes"].async_capture_scene(msg["room_id"], msg["scene_name"])
            if ctx
            else None
        )
        connection.send_result(msg["id"], {"ok": bool(scene), "scene": scene})

    @websocket_api.websocket_command(
        {
            vol.Required("type"): f"{DOMAIN}/activate_scene",
            vol.Required("room_id"): str,
            vol.Required("scene_name"): str,
        }
    )
    @websocket_api.require_admin
    @websocket_api.async_response
    async def ws_activate_scene(
        hass: HomeAssistant,
        connection: websocket_api.ActiveConnection,
        msg: dict[str, Any],
    ) -> None:
        ctx = hass.data.get(DOMAIN)
        ok = bool(
            ctx
            and await ctx["scenes"].async_activate_scene(
                msg["room_id"], msg["scene_name"]
            )
        )
        connection.send_result(msg["id"], {"ok": ok})

    @websocket_api.websocket_command(
        {vol.Required("type"): f"{DOMAIN}/check_batteries"}
    )
    @websocket_api.require_admin
    @websocket_api.async_response
    async def ws_check_batteries(
        hass: HomeAssistant,
        connection: websocket_api.ActiveConnection,
        msg: dict[str, Any],
    ) -> None:
        ctx = hass.data.get(DOMAIN)
        low = (
            await ctx["presence"].async_check_and_notify_batteries(force=True)
            if ctx
            else []
        )
        connection.send_result(msg["id"], {"low": low})

    @websocket_api.websocket_command(
        {
            vol.Required("type"): f"{DOMAIN}/test_notify",
            vol.Required("service"): str,
        }
    )
    @websocket_api.require_admin
    @websocket_api.async_response
    async def ws_test_notify(
        hass: HomeAssistant,
        connection: websocket_api.ActiveConnection,
        msg: dict[str, Any],
    ) -> None:
        svc = msg["service"]
        domain, _, name = svc.partition(".")
        if not name:
            domain, name = "notify", svc
        await hass.services.async_call(
            domain,
            name,
            {"title": "Faewox Home", "message": "Test bildirimi başarıyla ulaştı!"},
            blocking=False,
        )
        connection.send_result(msg["id"], {"ok": True})

    @websocket_api.websocket_command(
        {vol.Required("type"): f"{DOMAIN}/send_briefing"}
    )
    @websocket_api.require_admin
    @websocket_api.async_response
    async def ws_send_briefing(
        hass: HomeAssistant,
        connection: websocket_api.ActiveConnection,
        msg: dict[str, Any],
    ) -> None:
        ctx = hass.data.get(DOMAIN)
        text = (
            await ctx["presence"].async_send_briefing(force=True)
            if ctx
            else ""
        )
        connection.send_result(msg["id"], {"ok": bool(text), "message": text})

    websocket_api.async_register_command(hass, ws_get_state)
    websocket_api.async_register_command(hass, ws_save_config)
    websocket_api.async_register_command(hass, ws_mark_emptied)
    websocket_api.async_register_command(hass, ws_capture_scene)
    websocket_api.async_register_command(hass, ws_activate_scene)
    websocket_api.async_register_command(hass, ws_check_batteries)
    websocket_api.async_register_command(hass, ws_test_notify)
    websocket_api.async_register_command(hass, ws_send_briefing)
