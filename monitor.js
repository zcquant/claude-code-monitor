const OTelConfig = require('./otel-config');
const cron = require('node-cron');
const fs = require('fs').promises;
const path = require('path');

class TokenMonitor {
  constructor() {
    this.otelConfig = new OTelConfig();
    this.meter = null;
    this.tokenCounter = null;
    this.dailyData = new Map();
    this.dataFile = path.join(__dirname, 'daily-usage.json');
  }

  async initialize() {
    this.meter = this.otelConfig.initialize();
    
    this.tokenCounter = this.meter.createCounter('claude_code_token_usage', {
      description: 'Token usage from Claude Code sessions',
    });

    await this.loadDailyData();
    this.setupMetricsCollection();
    this.setupDailyReset();
    
    console.log('Token monitoring started');
  }

  async loadDailyData() {
    try {
      const data = await fs.readFile(this.dataFile, 'utf8');
      const parsed = JSON.parse(data);
      this.dailyData = new Map(Object.entries(parsed));
    } catch (error) {
      this.dailyData = new Map();
    }
  }

  async saveDailyData() {
    const dataObj = Object.fromEntries(this.dailyData);
    await fs.writeFile(this.dataFile, JSON.stringify(dataObj, null, 2));
  }

  setupMetricsCollection() {
    setInterval(() => {
      this.collectTokenMetrics();
    }, 10000);
  }

  collectTokenMetrics() {
    const today = new Date().toISOString().split('T')[0];
    
    if (!this.dailyData.has(today)) {
      this.dailyData.set(today, {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheCreationTokens: 0,
        totalTokens: 0,
        sessions: 0
      });
    }

    const todayData = this.dailyData.get(today);
    
    this.tokenCounter.add(todayData.inputTokens, {
      token_type: 'input',
      date: today
    });
    
    this.tokenCounter.add(todayData.outputTokens, {
      token_type: 'output',
      date: today
    });
    
    this.tokenCounter.add(todayData.cacheReadTokens, {
      token_type: 'cache_read',
      date: today
    });
    
    this.tokenCounter.add(todayData.cacheCreationTokens, {
      token_type: 'cache_creation',
      date: today
    });
  }

  setupDailyReset() {
    cron.schedule('0 0 * * *', async () => {
      console.log('Daily reset - saving data');
      await this.saveDailyData();
    });
  }

  async addTokenUsage(inputTokens, outputTokens, cacheReadTokens = 0, cacheCreationTokens = 0) {
    const today = new Date().toISOString().split('T')[0];
    
    if (!this.dailyData.has(today)) {
      this.dailyData.set(today, {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheCreationTokens: 0,
        totalTokens: 0,
        sessions: 0,
        modelCosts: {}
      });
    }

    const todayData = this.dailyData.get(today);
    todayData.inputTokens += inputTokens;
    todayData.outputTokens += outputTokens;
    todayData.cacheReadTokens += cacheReadTokens;
    todayData.cacheCreationTokens += cacheCreationTokens;
    todayData.totalTokens = todayData.inputTokens + todayData.outputTokens + 
                           todayData.cacheReadTokens + todayData.cacheCreationTokens;
    todayData.sessions += 1;

    await this.saveDailyData();
  }

  async addCostUsage(model, cost) {
    const today = new Date().toISOString().split('T')[0];
    
    if (!this.dailyData.has(today)) {
      this.dailyData.set(today, {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheCreationTokens: 0,
        totalTokens: 0,
        sessions: 0,
        modelCosts: {}
      });
    }

    const todayData = this.dailyData.get(today);
    if (!todayData.modelCosts) {
      todayData.modelCosts = {};
    }
    
    if (!todayData.modelCosts[model]) {
      todayData.modelCosts[model] = 0;
    }
    
    todayData.modelCosts[model] += cost;
    console.log(`💰 Added cost for ${model}: $${cost.toFixed(6)} (Total: $${todayData.modelCosts[model].toFixed(6)})`);

    await this.saveDailyData();
  }

  getDailyUsage(date = null) {
    const targetDate = date || new Date().toISOString().split('T')[0];
    return this.dailyData.get(targetDate) || {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
      totalTokens: 0,
      sessions: 0,
      modelCosts: {}
    };
  }

  async shutdown() {
    await this.saveDailyData();
    await this.otelConfig.shutdown();
  }
}

if (require.main === module) {
  const monitor = new TokenMonitor();
  
  process.on('SIGINT', async () => {
    console.log('Shutting down monitor...');
    await monitor.shutdown();
    process.exit(0);
  });

  monitor.initialize().catch(console.error);
}

module.exports = TokenMonitor;