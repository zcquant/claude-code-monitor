# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

CCMonitor is an OpenTelemetry-based monitoring system specifically designed to capture, store, and visualize Claude Code token usage and cost data. The system receives real-time telemetry data from Claude Code sessions via OTLP (OpenTelemetry Protocol) and provides comprehensive analytics through multiple interfaces.

## Core Architecture

### Data Flow
1. **Claude Code** → sends telemetry via OTLP → **OTLP Receiver** → processes metrics → **Monitor** → stores in JSON + exports to Prometheus
2. **Web Dashboard** reads stored JSON data to provide real-time visualization
3. **Report Generator** analyzes historical data for insights

### Key Components

- **otlp-receiver.js**: OTLP HTTP endpoint (port 4318) that receives Claude Code metrics
- **monitor.js**: Core monitoring engine that processes token/cost data and maintains daily-usage.json
- **web-dashboard.js**: Express server (port 3000) serving interactive charts and statistics
- **otel-config.js**: OpenTelemetry configuration for Prometheus export (port 9464)
- **report.js**: CLI reporting tool for usage analysis

### Data Storage
- **daily-usage.json**: Primary data store with incremental daily aggregation
- **Prometheus metrics**: Real-time metrics export for external monitoring systems

## Development Commands

### Core Operations
- `npm run receiver` - Start OTLP receiver to capture Claude Code telemetry
- `npm run web` - Start web dashboard at http://localhost:3000
- `npm run monitor` - Start standalone monitoring with Prometheus export
- `npm run report [daily|weekly]` - Generate usage reports

### Testing & Development
- `npm run test-data` - Generate sample test data
- `npm run test-session` - Simulate single session data
- `npm run test-history` - Generate historical test data

## Key Implementation Details

### Metric Processing
The OTLP receiver handles three main metric types:
- `claude_code.token.usage`: Token counts by type (input, output, cacheRead, cacheCreation)
- `claude_code.cost.usage`: Cost data by model
- `claude_code.active_time.total`: Session timing data

### Data Persistence
- Data is incrementally accumulated in `daily-usage.json`
- Each metric reception triggers immediate save to prevent data loss
- Session counts and token totals are continuously updated

### Web Dashboard Features
- Real-time token distribution charts
- Per-model cost breakdown
- 30-day historical trends
- Auto-refresh every 30 seconds

## Environment Setup

Claude Code must be configured with these environment variables:
```bash
export CLAUDE_CODE_ENABLE_TELEMETRY=1
export OTEL_METRICS_EXPORTER=otlp
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
export OTEL_EXPORTER_OTLP_PROTOCOL=http/json
```

## Important Technical Notes

- The receiver expects JSON-formatted OTLP data, not protobuf
- Token types in metrics use camelCase: `cacheRead`, `cacheCreation` (not snake_case)
- Cost data is tracked per model with full model names as keys
- All monetary values are stored in USD with high precision (6 decimal places)
- The system is designed for single-machine deployment with file-based storage

## Troubleshooting Common Issues

- If no data appears: Verify Claude Code environment variables are set and receiver is running on port 4318
- If web dashboard shows no costs: Ensure cost data is being received (check receiver console output)
- If data resets: Check file permissions on daily-usage.json and ensure proper shutdown procedures