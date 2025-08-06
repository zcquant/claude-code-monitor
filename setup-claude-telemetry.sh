#!/bin/bash

echo "🔧 Setting up Claude Code telemetry configuration..."

# Create or update .bashrc/.zshrc with telemetry settings
SHELL_RC=""
if [ -n "$ZSH_VERSION" ]; then
    SHELL_RC="$HOME/.zshrc"
elif [ -n "$BASH_VERSION" ]; then
    SHELL_RC="$HOME/.bashrc"
else
    SHELL_RC="$HOME/.profile"
fi

echo ""
echo "📝 Adding Claude Code telemetry configuration to $SHELL_RC"

# Backup existing file
if [ -f "$SHELL_RC" ]; then
    cp "$SHELL_RC" "${SHELL_RC}.backup.$(date +%Y%m%d_%H%M%S)"
fi

# Add telemetry configuration
cat >> "$SHELL_RC" << 'EOF'

# Claude Code Telemetry Configuration
export CLAUDE_CODE_ENABLE_TELEMETRY=1
export OTEL_METRICS_EXPORTER=otlp
export OTEL_LOGS_EXPORTER=otlp
export OTEL_EXPORTER_OTLP_PROTOCOL=grpc
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317
export OTEL_METRIC_EXPORT_INTERVAL=10000
export OTEL_LOGS_EXPORT_INTERVAL=5000

EOF

echo "✅ Configuration added to $SHELL_RC"
echo ""
echo "🔄 To apply the changes, run:"
echo "   source $SHELL_RC"
echo ""
echo "🚀 Then start the gRPC receiver:"
echo "   npm run grpc-receiver"
echo ""
echo "🎯 In another terminal, use Claude Code normally, and tokens will be tracked!"
echo ""
echo "📊 View reports with:"
echo "   npm run report"