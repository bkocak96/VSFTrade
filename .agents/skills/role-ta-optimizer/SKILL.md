---
name: role-ta-optimizer
description: TA & Backtest Strategy Optimizer role template. Add your own quantitative forensics and parameter calibration rules here.
---

# TA Optimizer — Bring Your Own Methodology Template

> **Note:** Proprietary backtest optimization heuristics and private loss-forensics thresholds are intentionally omitted from this public showcase release.

## Setup Instructions
1. Define your own backtest evaluation metrics (Win Rate, Profit Factor, MAE/MFE, Drawdown caps) in this file or under `references/`.
2. Connect optimization reviews to `BacktestRun`, `BacktestTrade`, and `LivetestTrade` records in PostgreSQL.
