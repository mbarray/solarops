# PV Hardware Configuration Model

> **App wiring:** This document is the source of truth for SolarOps plant hardware.
> Runtime catalogs: `src/lib/solar/pv-hardware-config.ts`  
> Types: `src/types/plant-hardware.ts`  
> Twin builder: `src/lib/solar/plant-hardware.ts`  
> Live twin (measurements / health / alarms): `src/lib/solar/twin-live.ts`  
> UI: `src/components/stations/PlantHardwareTree.tsx`  
> API: `GET /api/stations?id={id}&view=twin` · `view=inverters` · `view=alarms` · `view=hardware-config`

## Overview

This document defines the hardware hierarchy of a photovoltaic (PV) power plant. It is intended to be used as the reference architecture for:

* SCADA Systems
* PV Maintenance Platform (PVPM)
* Digital Twin
* Asset Management
* Predictive Maintenance
* AI-based Monitoring

---

# System Hierarchy

```text
Company
└── Customer
    └── Plant
        ├── Weather Station
        ├── Grid Connection
        ├── Transformer
        ├── AC Distribution Board
        ├── Energy Meter
        ├── Inverter
        │   ├── MPPT
        │   │   ├── String
        │   │   │   ├── PV Module
        │   │   │   ├── PV Module
        │   │   │   └── PV Module
        │   │   └── String
        │   └── Sensors
        ├── Battery Storage (Optional)
        ├── EV Chargers (Optional)
        └── Reports
```

---

# Hardware Components

## Plant

Represents a complete photovoltaic installation.

### Properties

| Property            | Type   |
| ------------------- | ------ |
| plant_id            | UUID   |
| name                | String |
| location            | String |
| latitude            | Float  |
| longitude           | Float  |
| altitude            | Float  |
| installed_power_kwp | Float  |
| commissioning_date  | Date   |
| timezone            | String |
| status              | Enum   |

---

## Inverter

Converts DC power into AC power.

### Properties

| Property          | Type    |
| ----------------- | ------- |
| inverter_id       | UUID    |
| plant_id          | UUID    |
| manufacturer      | String  |
| model             | String  |
| serial_number     | String  |
| rated_ac_power_kw | Float   |
| max_dc_power_kw   | Float   |
| mppt_count        | Integer |
| dc_inputs         | Integer |
| firmware          | String  |
| protocol          | Enum    |
| ip_address        | String  |
| modbus_address    | Integer |
| status            | Enum    |

---

## MPPT

Maximum Power Point Tracker.

Each inverter contains one or more MPPTs.

### Properties

| Property    | Type   |
| ----------- | ------ |
| mppt_id     | UUID   |
| inverter_id | UUID   |
| name        | String |
| voltage_min | Float  |
| voltage_max | Float  |
| current_max | Float  |
| rated_power | Float  |

---

## String

A series connection of PV modules.

### Properties

| Property     | Type    |
| ------------ | ------- |
| string_id    | UUID    |
| mppt_id      | UUID    |
| module_count | Integer |
| power_kwp    | Float   |
| voc          | Float   |
| vmpp         | Float   |
| isc          | Float   |
| impp         | Float   |
| cable_length | Float   |
| tilt         | Float   |
| azimuth      | Float   |
| status       | Enum    |

---

## PV Module

### Properties

| Property                | Type   |
| ----------------------- | ------ |
| module_id               | UUID   |
| string_id               | UUID   |
| manufacturer            | String |
| model                   | String |
| technology              | String |
| rated_power             | Float  |
| voc                     | Float  |
| vmpp                    | Float  |
| isc                     | Float  |
| efficiency              | Float  |
| temperature_coefficient | Float  |

---

## Weather Station

### Sensors

* GHI
* DNI
* DHI
* POA
* Ambient Temperature
* Module Temperature
* Wind Speed
* Wind Direction
* Humidity
* Pressure
* Rainfall

---

# Measurements

Measurements are time-series data.

## Inverter Measurements

* DC Voltage
* DC Current
* DC Power
* AC Voltage
* AC Current
* AC Power
* Frequency
* Power Factor
* Daily Energy
* Total Energy
* Efficiency

---

## MPPT Measurements

* Voltage
* Current
* Power

---

## String Measurements

* Current
* Voltage
* Power
* Temperature

---

## Weather Measurements

* GHI
* DNI
* DHI
* POA
* Ambient Temperature
* Module Temperature
* Wind Speed
* Wind Direction
* Humidity

---

# Alarm Model

Every hardware component can generate alarms.

## Alarm Properties

| Property     | Type     |
| ------------ | -------- |
| alarm_id     | UUID     |
| asset_id     | UUID     |
| asset_type   | Enum     |
| severity     | Enum     |
| code         | String   |
| message      | String   |
| timestamp    | DateTime |
| acknowledged | Boolean  |
| resolved     | Boolean  |

## Typical Alarms

* High Temperature
* Communication Failure
* Arc Fault
* Ground Fault
* Isolation Fault
* MPPT Failure
* String Failure
* Grid Over Voltage
* Grid Under Voltage
* Grid Frequency Error
* Inverter Offline

---

# Communication

| Device          | Protocol   |
| --------------- | ---------- |
| Inverter        | Modbus TCP |
| Smart Meter     | Modbus RTU |
| Weather Station | Modbus TCP |
| PLC             | OPC UA     |
| Gateway         | MQTT       |
| Cloud           | HTTPS REST |

---

# Database Relationships

```text
Customer
    │
    ▼
Plant
    │
    ├── WeatherStation
    ├── Meter
    ├── Transformer
    ├── Inverter
    │      │
    │      ├── MPPT
    │      │      │
    │      │      ├── String
    │      │      │      │
    │      │      │      └── Module
    │      │      │
    │      │      └── Measurements
    │      │
    │      └── Alarms
    │
    ├── Reports
    └── Maintenance
```

---

# Recommended REST Resources

```text
/api/v1/customers
/api/v1/plants
/api/v1/weather-stations
/api/v1/inverters
/api/v1/mppts
/api/v1/strings
/api/v1/modules
/api/v1/meters
/api/v1/measurements
/api/v1/alarms
/api/v1/events
/api/v1/maintenance
/api/v1/reports
```

---

# Digital Twin Principles

Every physical asset should expose:

* Static Configuration
* Live Measurements
* Operational Status
* Health Score
* Maintenance History
* Alarm History
* Performance Indicators
* Parent-Child Relationships

This hierarchy provides a scalable model for residential, commercial, and utility-scale PV systems and serves as the foundation for monitoring, diagnostics, predictive maintenance, and AI-powered analytics.

This structure is suitable for Cursor indexing and can later be used to generate database schemas, SQLAlchemy models, FastAPI CRUD endpoints, Pydantic models, OpenAPI documentation, and React/Next.js interfaces from a single source of truth.
