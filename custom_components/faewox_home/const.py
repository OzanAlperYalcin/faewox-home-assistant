"""Constants for Faewox Home."""

from __future__ import annotations

DOMAIN = "faewox_home"
VERSION = "2.3.0"

STORAGE_KEY = f"{DOMAIN}.config"
STORAGE_VERSION = 1

URL_BASE = f"/{DOMAIN}"
PANEL_URL_PATH = "faewox-home"
PANEL_TITLE = "Faewox Home"
PANEL_ICON = "mdi:home-lightning-bolt"

SIGNAL_CONFIG_UPDATED = f"{DOMAIN}_config_updated"
SIGNAL_APPLIANCES_UPDATED = f"{DOMAIN}_appliances_updated"
SIGNAL_SCENES_UPDATED = f"{DOMAIN}_scenes_updated"
SIGNAL_BATTERY_UPDATED = f"{DOMAIN}_battery_updated"
SIGNAL_ENERGY_UPDATED = f"{DOMAIN}_energy_updated"

PLATFORMS = ["sensor", "button", "select"]

# Appliance cycle presets (Watts / minutes)
APPLIANCE_PRESETS: dict[str, dict[str, float | str]] = {
    "washer": {
        "label": "Çamaşır Makinesi",
        "start_w": 50.0,
        "start_min": 2.0,
        "end_w": 12.0,
        "end_min": 10.0,
        "min_kwh": 0.05,
        "remind_hours": 1.0,
    },
    "dishwasher": {
        "label": "Bulaşık Makinesi",
        "start_w": 80.0,
        "start_min": 2.0,
        "end_w": 20.0,
        "end_min": 8.0,
        "min_kwh": 0.15,
        "remind_hours": 1.0,
    },
    "dryer": {
        "label": "Kurutma Makinesi",
        "start_w": 80.0,
        "start_min": 2.0,
        "end_w": 30.0,
        "end_min": 5.0,
        "min_kwh": 0.20,
        "remind_hours": 1.0,
    },
    "washer_dryer": {
        "label": "Kurutmalı Çamaşır",
        "start_w": 50.0,
        "start_min": 2.0,
        "end_w": 25.0,
        "end_min": 15.0,
        "min_kwh": 0.10,
        "remind_hours": 1.0,
    },
    "other": {
        "label": "Diğer Makine",
        "start_w": 30.0,
        "start_min": 1.0,
        "end_w": 10.0,
        "end_min": 10.0,
        "min_kwh": 0.02,
        "remind_hours": 0.0,
    },
}

DEFAULT_CONFIG: dict = {
    "language": "auto",
    "briefing": {
        "enabled": False,
        "time": "08:30",
        "weather_entity": "",
        "notify_services": [],
        "include_weather": True,
        "include_energy": True,
        "include_batteries": True,
        "include_doors": True,
    },
    "appliances": [],
    "combi": {
        "enabled": False,
        "climate_entity": "",
        "away_mode": "off",
        "eco_temp": 18.0,
        "comfort_temp": 22.0,
        "use_presence": False,
        "schedule": {
            "mon": [{"start": "07:00", "end": "23:30"}],
            "tue": [{"start": "07:00", "end": "23:30"}],
            "wed": [{"start": "07:00", "end": "23:30"}],
            "thu": [{"start": "07:00", "end": "23:30"}],
            "fri": [{"start": "07:00", "end": "23:30"}],
            "sat": [{"start": "08:00", "end": "23:59"}],
            "sun": [{"start": "08:00", "end": "23:30"}],
        },
    },
    "presence": {
        "enabled": False,
        "persons": [],
        "notify_services": [],
        "leave_turn_off": [],
        "leave_turn_on": [],
        "arrive_turn_on": [],
        "arrive_turn_off": [],
        "arrive_only_after_sunset": False,
        "notify_on_leave": True,
        "notify_on_arrive": True,
        "door_alert_critical": True,
        "door_alert_enabled": False,
        "door_sensors": [],
    },
    "battery": {
        "enabled": False,
        "threshold": 20,
        "check_time": "10:00",
        "notify_services": [],
        "exclude_entities": [],
    },
    "rooms": [],
    "energy": {
        "devices": [],
        "categories": [
            {"id": "cave", "name": "Cave / Oyun Odası", "color": "#818cf8"},
            {"id": "beyaz_esya", "name": "Beyaz Eşya", "color": "#34d399"},
            {"id": "genel", "name": "Genel", "color": "#fbbf24"},
        ],
        "tariff": {
            "mode": "tiered",  # single | tiered | tou
            "currency": "₺",
            "single_price": 3.24,
            "tier1_price": 3.24,
            "tier2_price": 4.88,
            "daily_limit_kwh": 8.0,
            "tou_day_price": 3.90,
            "tou_peak_price": 5.80,
            "tou_night_price": 2.40,
            "annual_limit_kwh": 3000.0,
            "ytd_base_kwh": 0.0,
        },
        "invoices": [],
    },
}
