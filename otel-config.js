const { MeterProvider, PeriodicExportingMetricReader } = require('@opentelemetry/sdk-metrics');
const { Resource } = require('@opentelemetry/resources');
const { SemanticResourceAttributes } = require('@opentelemetry/semantic-conventions');
const { PrometheusExporter } = require('@opentelemetry/exporter-prometheus');

class OTelConfig {
  constructor() {
    this.meterProvider = null;
    this.meter = null;
  }

  initialize() {
    const resource = new Resource({
      [SemanticResourceAttributes.SERVICE_NAME]: 'ccmonitor',
      [SemanticResourceAttributes.SERVICE_VERSION]: '1.0.0',
    });

    const prometheusExporter = new PrometheusExporter({
      port: process.env.OTEL_EXPORTER_PROMETHEUS_PORT || 9464,
    });

    const readers = [prometheusExporter];

    this.meterProvider = new MeterProvider({
      resource,
      readers,
    });

    this.meter = this.meterProvider.getMeter('ccmonitor', '1.0.0');
    
    console.log('OpenTelemetry configured for Claude Code monitoring');
    return this.meter;
  }

  shutdown() {
    if (this.meterProvider) {
      return this.meterProvider.shutdown();
    }
  }
}

module.exports = OTelConfig;