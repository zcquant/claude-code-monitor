const TokenMonitor = require('./monitor');

async function main() {
  console.log('🚀 Starting Claude Code Token Monitor');
  console.log('=====================================');
  
  const monitor = new TokenMonitor();
  
  try {
    await monitor.initialize();
    
    console.log('\n✅ Monitor initialized successfully');
    console.log('📊 Prometheus metrics available at: http://localhost:9464/metrics');
    console.log('💾 Daily usage data saved to: daily-usage.json');
    console.log('\nTo view reports, run:');
    console.log('  npm run report        - Full report');
    console.log('  npm run report daily  - Today\'s usage');
    console.log('  npm run report weekly - Weekly summary');
    console.log('\nPress Ctrl+C to stop monitoring');
    
    process.on('SIGINT', async () => {
      console.log('\n🛑 Shutting down monitor...');
      await monitor.shutdown();
      console.log('✅ Monitor stopped successfully');
      process.exit(0);
    });
    
    setInterval(() => {
      const usage = monitor.getDailyUsage();
      if (usage.totalTokens > 0) {
        console.log(`📈 Today's usage: ${usage.totalTokens.toLocaleString()} tokens (${usage.sessions} sessions)`);
      }
    }, 60000);
    
  } catch (error) {
    console.error('❌ Failed to initialize monitor:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}