#!/bin/bash

echo "🧪 Testing Claude Code telemetry..."
echo "======================================"

# 确保环境变量设置正确
export CLAUDE_CODE_ENABLE_TELEMETRY=1
export OTEL_METRICS_EXPORTER=otlp
export OTEL_LOGS_EXPORTER=otlp
export OTEL_EXPORTER_OTLP_PROTOCOL=grpc
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317
export OTEL_METRIC_EXPORT_INTERVAL=10000
export OTEL_LOGS_EXPORT_INTERVAL=5000

echo "🔧 Environment variables set:"
env | grep -E "(CLAUDE|OTEL)" | sort

echo ""
echo "🎯 Testing with a simple Claude Code command..."
echo "This should generate telemetry data if working correctly."
echo ""

# 启动一个新的Claude Code实例来测试
echo "What is 2+2?" | claude --no-interactive 2>/dev/null || echo "Claude command not found in PATH"

echo ""
echo "✅ Test complete. Check the gRPC receiver logs for any telemetry data."
echo "📋 Run: tail -f grpc-receiver.log"