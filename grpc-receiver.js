const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const TokenMonitor = require('./monitor');

class GRPCReceiver {
  constructor() {
    this.monitor = null;
    this.server = null;
    this.port = process.env.OTLP_GRPC_PORT || 4317;
  }

  async initialize() {
    this.monitor = new TokenMonitor();
    await this.monitor.initialize();
    
    // Load the OTLP proto files (simplified version)
    const packageDefinition = this.createPackageDefinition();
    const proto = grpc.loadPackageDefinition(packageDefinition);
    
    this.server = new grpc.Server();
    
    // Add the metrics service
    this.server.addService(proto.opentelemetry.proto.collector.metrics.v1.MetricsService.service, {
      Export: this.handleMetricsExport.bind(this)
    });

    // Add the logs service
    this.server.addService(proto.opentelemetry.proto.collector.logs.v1.LogsService.service, {
      Export: this.handleLogsExport.bind(this)
    });

    this.server.bindAsync(
      `0.0.0.0:${this.port}`,
      grpc.ServerCredentials.createInsecure(),
      (err, port) => {
        if (err) {
          console.error('❌ Failed to start gRPC server:', err);
          return;
        }
        console.log(`🎯 gRPC OTLP Receiver listening on port ${port}`);
        console.log(`📊 Configure Claude Code with:`);
        console.log(`   export CLAUDE_CODE_ENABLE_TELEMETRY=1`);
        console.log(`   export OTEL_METRICS_EXPORTER=otlp`);
        console.log(`   export OTEL_EXPORTER_OTLP_PROTOCOL=grpc`);
        console.log(`   export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:${port}`);
        this.server.start();
      }
    );
  }

  createPackageDefinition() {
    // Simplified proto definition for OTLP
    const protoDefinition = `
    syntax = "proto3";
    
    package opentelemetry.proto.collector.metrics.v1;
    
    service MetricsService {
      rpc Export(ExportMetricsServiceRequest) returns (ExportMetricsServiceResponse);
    }
    
    message ExportMetricsServiceRequest {
      repeated ResourceMetrics resource_metrics = 1;
    }
    
    message ExportMetricsServiceResponse {
    }
    
    message ResourceMetrics {
      repeated ScopeMetrics scope_metrics = 2;
    }
    
    message ScopeMetrics {
      repeated Metric metrics = 2;
    }
    
    message Metric {
      string name = 1;
      Sum sum = 5;
    }
    
    message Sum {
      repeated NumberDataPoint data_points = 1;
    }
    
    message NumberDataPoint {
      repeated KeyValue attributes = 7;
      oneof value {
        double as_double = 2;
        int64 as_int = 6;
      }
    }
    
    message KeyValue {
      string key = 1;
      AnyValue value = 2;
    }
    
    message AnyValue {
      oneof value {
        string string_value = 1;
      }
    }
    `;

    const logsProtoDefinition = `
    syntax = "proto3";
    
    package opentelemetry.proto.collector.logs.v1;
    
    service LogsService {
      rpc Export(ExportLogsServiceRequest) returns (ExportLogsServiceResponse);
    }
    
    message ExportLogsServiceRequest {
    }
    
    message ExportLogsServiceResponse {
    }
    `;

    // Create temporary proto files
    const fs = require('fs');
    const path = require('path');
    const tmpDir = '/tmp/otlp-protos';
    
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }
    
    fs.writeFileSync(path.join(tmpDir, 'metrics.proto'), protoDefinition);
    fs.writeFileSync(path.join(tmpDir, 'logs.proto'), logsProtoDefinition);
    
    // Load both proto files
    const metricsPackage = protoLoader.loadSync(path.join(tmpDir, 'metrics.proto'), {
      keepCase: true,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true
    });
    
    const logsPackage = protoLoader.loadSync(path.join(tmpDir, 'logs.proto'), {
      keepCase: true,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true
    });
    
    return { ...metricsPackage, ...logsPackage };
  }

  async handleMetricsExport(call, callback) {
    try {
      console.log('📨 Received gRPC metrics request');
      const request = call.request;
      console.log('Request structure:', JSON.stringify(request, null, 2));
      
      if (request.resource_metrics) {
        for (const resourceMetric of request.resource_metrics) {
          if (resourceMetric.scope_metrics) {
            for (const scopeMetric of resourceMetric.scope_metrics) {
              if (scopeMetric.metrics) {
                for (const metric of scopeMetric.metrics) {
                  console.log(`📋 Received metric: ${metric.name}`);
                  if (metric.name === 'claude_code.token.usage') {
                    await this.processTokenMetric(metric);
                  } else if (metric.name === 'claude_code.session.count') {
                    await this.processSessionMetric(metric);
                  } else if (metric.name === 'claude_code.active_time.total') {
                    await this.processActiveTimeMetric(metric);
                  } else {
                    await this.processGenericMetric(metric);
                  }
                }
              }
            }
          }
        }
      }
      
      callback(null, {});
    } catch (error) {
      console.error('Error processing gRPC metrics:', error);
      callback(error);
    }
  }

  async handleLogsExport(call, callback) {
    console.log('📨 Received gRPC logs request');
    // Just acknowledge logs for now
    callback(null, {});
  }

  async processTokenMetric(metric) {
    if (!metric.sum || !metric.sum.data_points) {
      console.log(`⚠️  Token metric has no data points`);
      return;
    }

    let inputTokens = 0;
    let outputTokens = 0;
    let cacheReadTokens = 0;
    let cacheCreationTokens = 0;

    for (const dataPoint of metric.sum.data_points) {
      const value = parseInt(dataPoint.as_int || dataPoint.as_double || 0);
      
      if (dataPoint.attributes) {
        const tokenTypeAttr = dataPoint.attributes.find(attr => attr.key === 'token_type');
        if (!tokenTypeAttr || !tokenTypeAttr.value) continue;

        const tokenType = tokenTypeAttr.value.string_value;

        switch (tokenType) {
          case 'input':
            inputTokens += value;
            break;
          case 'output':
            outputTokens += value;
            break;
          case 'cache_read':
            cacheReadTokens += value;
            break;
          case 'cache_creation':
            cacheCreationTokens += value;
            break;
        }
      }
    }

    if (inputTokens > 0 || outputTokens > 0 || cacheReadTokens > 0 || cacheCreationTokens > 0) {
      console.log(`📊 Received tokens via gRPC: input=${inputTokens}, output=${outputTokens}, cache_read=${cacheReadTokens}, cache_creation=${cacheCreationTokens}`);
      await this.monitor.addTokenUsage(inputTokens, outputTokens, cacheReadTokens, cacheCreationTokens);
    }
  }

  async processSessionMetric(metric) {
    if (!metric.sum || !metric.sum.data_points) {
      console.log(`⚠️  Session metric has no data points`);
      return;
    }

    for (const dataPoint of metric.sum.data_points) {
      const value = parseInt(dataPoint.as_int || dataPoint.as_double || 0);
      console.log(`📊 Session count: ${value}`);
      // You can store this in your monitor if needed
    }
  }

  async processActiveTimeMetric(metric) {
    if (!metric.sum || !metric.sum.data_points) {
      console.log(`⚠️  Active time metric has no data points`);
      return;
    }

    for (const dataPoint of metric.sum.data_points) {
      const value = parseFloat(dataPoint.as_int || dataPoint.as_double || 0);
      console.log(`📊 Active time: ${value} seconds`);
      // You can store this in your monitor if needed
    }
  }

  async processGenericMetric(metric) {
    console.log(`📊 Generic metric: ${metric.name}`);
    if (!metric.sum || !metric.sum.data_points) {
      console.log(`⚠️  Metric has no data points`);
      return;
    }

    for (const dataPoint of metric.sum.data_points) {
      const value = dataPoint.as_int || dataPoint.as_double || 0;
      console.log(`📊 Value: ${value}`);
      if (dataPoint.attributes) {
        for (const attr of dataPoint.attributes) {
          console.log(`   ${attr.key}: ${attr.value?.string_value}`);
        }
      }
    }
  }

  async shutdown() {
    if (this.server) {
      this.server.forceShutdown();
    }
    if (this.monitor) {
      await this.monitor.shutdown();
    }
  }
}

if (require.main === module) {
  const receiver = new GRPCReceiver();
  
  process.on('SIGINT', async () => {
    console.log('🛑 Shutting down gRPC receiver...');
    await receiver.shutdown();
    process.exit(0);
  });

  receiver.initialize().catch(console.error);
}

module.exports = GRPCReceiver;