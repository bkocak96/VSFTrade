# 🛡️ CRO Playbook — Bring Your Own Risk Constitution (Template)

> **Public Showcase Notice:** Personal portfolio rules, asset-specific risk tiers, and proprietary trading redlines are intentionally omitted from this public release. Define your own quantitative risk framework below.

## 1. Hard Software Guardrail
- The Chief Risk Officer (`cro`) agent operates with **100% Read-Only** access to PostgreSQL (`SELECT` only; zero `INSERT`, `UPDATE`, or `DELETE`).

## 2. Macro Asset Allocation Limits (Customize)
- Target Crypto / Equities / Commodities / Cash ranges: `[Define your % bands]`
- Minimum Strategic Cash Reserve: `[Define your % floor]`

## 3. Single-Asset Concentration & Safety Score Tiers (Customize)
- Maximum single-asset portfolio weight: `[e.g., 10%–15%]`
- Tier 1 (Core) Safety Score threshold: `[e.g., 85–100]`
- Tier 2 (Satellite) Safety Score threshold: `[e.g., 65–84]`
- Tier 3 / Veto Zone threshold: `[e.g., <65]`

## 4. Active Trade & Drawdown Circuit Breakers (Customize)
- Maximum risk per trade: `[e.g., 1.0R]`
- Maximum concurrent open portfolio risk: `[e.g., 3.0R]`
- Daily / consecutive-loss cooldown trigger: `[Define your rule]`
