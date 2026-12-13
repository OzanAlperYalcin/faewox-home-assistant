"""Persistent configuration store for Faewox Home."""

from __future__ import annotations

import copy
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.storage import Store

from .const import DEFAULT_CONFIG, SIGNAL_CONFIG_UPDATED, STORAGE_KEY, STORAGE_VERSION


def _deep_merge(defaults: dict[str, Any], data: dict[str, Any]) -> dict[str, Any]:
    """Recursively fill missing keys from defaults."""
    out = copy.deepcopy(defaults)
    for key, val in data.items():
        if isinstance(val, dict) and isinstance(out.get(key), dict):
            out[key] = _deep_merge(out[key], val)
        else:
            out[key] = copy.deepcopy(val)
    return out


class FaewoxStore:
    """Manage persistent Faewox Home configuration."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(
            hass, STORAGE_VERSION, STORAGE_KEY
        )
        self.data: dict[str, Any] = copy.deepcopy(DEFAULT_CONFIG)

    async def async_load(self) -> dict[str, Any]:
        """Load stored config or initialize defaults."""
        raw = await self._store.async_load()
        if isinstance(raw, dict):
            self.data = _deep_merge(DEFAULT_CONFIG, raw)
        else:
            self.data = copy.deepcopy(DEFAULT_CONFIG)
        return self.data

    async def async_save(self, new_data: dict[str, Any] | None = None) -> dict[str, Any]:
        """Save config and notify listeners."""
        if new_data is not None:
            self.data = _deep_merge(DEFAULT_CONFIG, new_data)
        await self._store.async_save(self.data)
        async_dispatcher_send(self.hass, SIGNAL_CONFIG_UPDATED)
        return self.data
