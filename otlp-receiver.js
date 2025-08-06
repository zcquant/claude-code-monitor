const express = require('express');
const TokenMonitor = require('./monitor');

class OTLPReceiver {
  constructor() {
    this.app = express();
    this.monitor = null;
    this.port = process.env.OTLP_RECEIVER_PORT || 4318;
  }

  async initialize() {
    this.monitor = new TokenMonitor();
    await this.monitor.initialize();
    
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.raw({ type: 'application/x-protobuf', limit: '10mb' }));
    
    this.setupRoutes();
    
    this.server = this.app.listen(this.port, () => {
      console.log(`🎯 OTLP Receiver listening on port ${this.port}`);
      console.log(`📊 Configure Claude Code with: export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:${this.port}`);
    });
  }

  setupRoutes() {
    this.app.post('/v1/metrics', async (req, res) => {
      console.log('📨 Received metrics request');
      console.log('📦 Content-Type:', req.headers['content-type']);
      console.log('📦 Body size:', req.body.length || JSON.stringify(req.body).length, 'bytes');
      
      try {
        let data;
        if (req.headers['content-type'] === 'application/x-protobuf') {
          console.log('🔄 Processing protobuf data...');
          // For now, acknowledge protobuf but don't process
          // We need proper protobuf decoding library
          console.log('⚠️  Protobuf processing not yet implemented');
          res.status(200).json({ status: 'success' });
          return;
        } else {
          data = req.body;
        }
        
        await this.handleMetrics(data);
        res.status(200).json({ status: 'success' });
      } catch (error) {
        console.error('Error processing metrics:', error);
        res.status(500).json({ error: 'Internal server error' });
      }
    });

    this.app.post('/v1/traces', (req, res) => {
      res.status(200).json({ status: 'accepted' });
    });

    this.app.post('/v1/logs', (req, res) => {
      res.status(200).json({ status: 'accepted' });
    });

    this.app.get('/health', (req, res) => {
      res.json({ status: 'healthy', receiver: 'otlp' });
    });
  }

  async handleMetrics(data) {
    if (!data || !data.resourceMetrics) {
      return;
    }

    for (const resourceMetric of data.resourceMetrics) {
      if (!resourceMetric.scopeMetrics) continue;

      for (const scopeMetric of resourceMetric.scopeMetrics) {
        if (!scopeMetric.metrics) continue;

        for (const metric of scopeMetric.metrics) {
          console.log(`📋 Received metric: ${metric.name}`);
          if (metric.name === 'claude_code.token.usage') {
            await this.processTokenMetric(metric);
          } else if (metric.name === 'claude_code.cost.usage') {
            await this.processCostMetric(metric);
          } else {
            // Display values for all other metrics
            this.displayMetricValues(metric);
          }
        }
      }
    }
  }

  displayMetricValues(metric) {
    if (metric.sum && metric.sum.dataPoints) {
      for (const dataPoint of metric.sum.dataPoints) {
        const value = dataPoint.asInt || dataPoint.asDouble || 0;
        const attributes = this.formatAttributes(dataPoint.attributes || []);
        console.log(`   📊 Value: ${value}${attributes ? `, Attributes: ${attributes}` : ''}`);
      }
    }
    
    if (metric.gauge && metric.gauge.dataPoints) {
      for (const dataPoint of metric.gauge.dataPoints) {
        const value = dataPoint.asInt || dataPoint.asDouble || 0;
        const attributes = this.formatAttributes(dataPoint.attributes || []);
        console.log(`   📊 Value: ${value}${attributes ? `, Attributes: ${attributes}` : ''}`);
      }
    }
    
    if (metric.histogram && metric.histogram.dataPoints) {
      for (const dataPoint of metric.histogram.dataPoints) {
        const count = dataPoint.count || 0;
        const sum = dataPoint.sum || 0;
        const attributes = this.formatAttributes(dataPoint.attributes || []);
        console.log(`   📊 Count: ${count}, Sum: ${sum}${attributes ? `, Attributes: ${attributes}` : ''}`);
        if (dataPoint.bucketCounts && dataPoint.explicitBounds) {
          console.log(`   📊 Histogram buckets: ${dataPoint.bucketCounts.join(',')}`);
          console.log(`   📊 Bucket bounds: ${dataPoint.explicitBounds.join(',')}`);
        }
      }
    }
  }
  
  formatAttributes(attributes) {
    if (!attributes || attributes.length === 0) return '';
    
    return attributes.map(attr => {
      const value = attr.value.stringValue || attr.value.intValue || attr.value.doubleValue || attr.value.boolValue;
      return `${attr.key}=${value}`;
    }).join(', ');
  }

  async processCostMetric(metric) {
    console.log(`💰 Processing cost metric...`);
    
    if (!metric.sum || !metric.sum.dataPoints) {
      console.log(`⚠️  No sum or dataPoints found in cost metric`);
      this.displayMetricValues(metric);
      return;
    }

    console.log(`💰 Found ${metric.sum.dataPoints.length} cost data points`);
    
    for (const dataPoint of metric.sum.dataPoints) {
      const cost = parseFloat(dataPoint.asDouble || dataPoint.asInt || 0);
      const attributes = dataPoint.attributes || [];
      
      const modelAttr = attributes.find(attr => attr.key === 'model');
      if (!modelAttr) {
        console.log(`⚠️  No model attribute found in cost data`);
        continue;
      }
      
      const model = modelAttr.value.stringValue;
      
      if (cost > 0) {
        console.log(`💰 Cost: $${cost.toFixed(6)} for model: ${model}`);
        await this.monitor.addCostUsage(model, cost);
      }
    }
  }

  async processTokenMetric(metric) {
    console.log(`🔍 Processing token metric...`);
    
    if (!metric.sum || !metric.sum.dataPoints) {
      console.log(`⚠️  No sum or dataPoints found in token metric`);
      // Still show the raw metric structure
      this.displayMetricValues(metric);
      return;
    }

    console.log(`🔍 Found ${metric.sum.dataPoints.length} data points`);
    
    let inputTokens = 0;
    let outputTokens = 0;
    let cacheReadTokens = 0;
    let cacheCreationTokens = 0;

    for (const dataPoint of metric.sum.dataPoints) {
      const value = parseInt(dataPoint.asInt || dataPoint.asDouble || 0);
      const attributes = dataPoint.attributes || [];
      
      console.log(`🔍 DataPoint value: ${value}, attributes count: ${attributes.length}`);

      const tokenTypeAttr = attributes.find(attr => attr.key === 'type');
      if (!tokenTypeAttr) {
        console.log(`⚠️  No token_type attribute found`);
        // Show all attributes for debugging
        const allAttrs = this.formatAttributes(attributes);
        console.log(`   📊 All attributes: ${allAttrs}`);
        console.log(`   📊 Value: ${value}`);
        continue;
      }

      const tokenType = tokenTypeAttr.value.stringValue;
      console.log(`🔍 Token type: ${tokenType}, value: ${value}`);

      switch (tokenType) {
        case 'input':
          inputTokens += value;
          break;
        case 'output':
          outputTokens += value;
          break;
        case 'cacheRead':
          cacheReadTokens += value;
          break;
        case 'cacheCreation':
          cacheCreationTokens += value;
          break;
      }
    }

    console.log(`📊 Total tokens: input=${inputTokens}, output=${outputTokens}, cache_read=${cacheReadTokens}, cache_creation=${cacheCreationTokens}`);
    
    if (inputTokens > 0 || outputTokens > 0 || cacheReadTokens > 0 || cacheCreationTokens > 0) {
      await this.monitor.addTokenUsage(inputTokens, outputTokens, cacheReadTokens, cacheCreationTokens);
    }
  }

  async shutdown() {
    if (this.server) {
      this.server.close();
    }
    if (this.monitor) {
      await this.monitor.shutdown();
    }
  }
}

if (require.main === module) {
  const receiver = new OTLPReceiver();
  
  process.on('SIGINT', async () => {
    console.log('🛑 Shutting down OTLP receiver...');
    await receiver.shutdown();
    process.exit(0);
  });

  receiver.initialize().catch(console.error);
}

module.exports = OTLPReceiver;