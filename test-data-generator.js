const TokenMonitor = require('./monitor');

class TestDataGenerator {
  constructor() {
    this.monitor = new TokenMonitor();
  }

  async initialize() {
    await this.monitor.initialize();
    console.log('🧪 Test data generator initialized');
  }

  async generateTestSession() {
    // 模拟一次Claude Code会话的token使用
    const inputTokens = Math.floor(Math.random() * 1000) + 100;
    const outputTokens = Math.floor(Math.random() * 500) + 50;
    const cacheReadTokens = Math.floor(Math.random() * 200);
    const cacheCreationTokens = Math.floor(Math.random() * 100);

    console.log(`📊 Generating test session: input=${inputTokens}, output=${outputTokens}, cache_read=${cacheReadTokens}, cache_creation=${cacheCreationTokens}`);
    
    await this.monitor.addTokenUsage(inputTokens, outputTokens, cacheReadTokens, cacheCreationTokens);
    
    return {
      inputTokens,
      outputTokens,
      cacheReadTokens,
      cacheCreationTokens,
      totalTokens: inputTokens + outputTokens + cacheReadTokens + cacheCreationTokens
    };
  }

  async generateDayOfData(date = null) {
    const targetDate = date || new Date().toISOString().split('T')[0];
    console.log(`📅 Generating test data for ${targetDate}...`);
    
    // 模拟一天中的多次会话（3-8次）
    const sessionCount = Math.floor(Math.random() * 6) + 3;
    let totalTokens = 0;
    
    for (let i = 0; i < sessionCount; i++) {
      const session = await this.generateTestSession();
      totalTokens += session.totalTokens;
      
      // 随机间隔
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    console.log(`✅ Generated ${sessionCount} test sessions for ${targetDate}, total: ${totalTokens.toLocaleString()} tokens`);
  }

  async generateHistoricalData(days = 7) {
    console.log(`📊 Generating ${days} days of historical test data...`);
    
    const today = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      
      await this.generateDayOfData(dateStr);
    }
    
    console.log('🎉 Historical test data generation complete!');
  }

  async shutdown() {
    await this.monitor.shutdown();
  }
}

async function main() {
  const generator = new TestDataGenerator();
  await generator.initialize();
  
  const args = process.argv.slice(2);
  
  if (args[0] === 'session') {
    // 生成单次会话数据
    await generator.generateTestSession();
  } else if (args[0] === 'day') {
    // 生成一天的数据
    await generator.generateDayOfData(args[1]);
  } else if (args[0] === 'history') {
    // 生成历史数据
    const days = parseInt(args[1]) || 7;
    await generator.generateHistoricalData(days);
  } else {
    // 默认生成今日数据
    await generator.generateDayOfData();
  }
  
  await generator.shutdown();
  console.log('✅ Test data generation complete. Check with: npm run report');
}

if (require.main === module) {
  main().catch(console.error);
}

module.exports = TestDataGenerator;