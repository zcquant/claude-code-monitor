const TokenMonitor = require('./monitor');
const fs = require('fs').promises;
const path = require('path');

class UsageReporter {
  constructor() {
    this.dataFile = path.join(__dirname, 'daily-usage.json');
  }

  async loadData() {
    try {
      const data = await fs.readFile(this.dataFile, 'utf8');
      return JSON.parse(data);
    } catch (error) {
      return {};
    }
  }

  formatTokens(tokens) {
    return tokens.toLocaleString();
  }

  async generateDailyReport(date = null) {
    const targetDate = date || new Date().toISOString().split('T')[0];
    const data = await this.loadData();
    const dayData = data[targetDate];

    if (!dayData) {
      console.log(`No data found for ${targetDate}`);
      return;
    }

    console.log(`\n📊 Claude Code Token Usage Report - ${targetDate}`);
    console.log('═'.repeat(50));
    console.log(`📥 Input Tokens:        ${this.formatTokens(dayData.inputTokens)}`);
    console.log(`📤 Output Tokens:       ${this.formatTokens(dayData.outputTokens)}`);
    console.log(`💾 Cache Read Tokens:   ${this.formatTokens(dayData.cacheReadTokens)}`);
    console.log(`🔄 Cache Creation:      ${this.formatTokens(dayData.cacheCreationTokens)}`);
    console.log('─'.repeat(50));
    console.log(`🔢 Total Tokens:        ${this.formatTokens(dayData.totalTokens)}`);
    console.log(`🎯 Sessions:            ${dayData.sessions}`);
    
    if (dayData.sessions > 0) {
      const avgTokensPerSession = Math.round(dayData.totalTokens / dayData.sessions);
      console.log(`📈 Avg Tokens/Session:  ${this.formatTokens(avgTokensPerSession)}`);
    }
    console.log('═'.repeat(50));
  }

  async generateWeeklyReport() {
    const data = await this.loadData();
    const dates = Object.keys(data).sort().slice(-7);
    
    if (dates.length === 0) {
      console.log('No data available for weekly report');
      return;
    }

    let totalTokens = 0;
    let totalSessions = 0;

    console.log(`\n📅 Weekly Report (Last 7 days)`);
    console.log('═'.repeat(70));
    
    dates.forEach(date => {
      const dayData = data[date];
      totalTokens += dayData.totalTokens;
      totalSessions += dayData.sessions;
      
      console.log(`${date}: ${this.formatTokens(dayData.totalTokens).padStart(10)} tokens (${dayData.sessions} sessions)`);
    });

    console.log('─'.repeat(70));
    console.log(`Total: ${this.formatTokens(totalTokens).padStart(15)} tokens (${totalSessions} sessions)`);
    console.log(`Daily Average: ${this.formatTokens(Math.round(totalTokens / dates.length)).padStart(8)} tokens`);
    console.log('═'.repeat(70));
  }

  async generateUsageTrend() {
    const data = await this.loadData();
    const dates = Object.keys(data).sort().slice(-30);
    
    if (dates.length < 2) {
      console.log('Insufficient data for trend analysis');
      return;
    }

    console.log(`\n📈 Usage Trend (Last ${dates.length} days)`);
    console.log('═'.repeat(50));

    const dailyUsage = dates.map(date => data[date].totalTokens);
    const recentAvg = dailyUsage.slice(-7).reduce((a, b) => a + b, 0) / Math.min(7, dailyUsage.length);
    const overallAvg = dailyUsage.reduce((a, b) => a + b, 0) / dailyUsage.length;
    
    const trend = recentAvg > overallAvg ? '📈 Increasing' : 
                  recentAvg < overallAvg ? '📉 Decreasing' : '➡️ Stable';

    console.log(`Recent 7-day average: ${this.formatTokens(Math.round(recentAvg))}`);
    console.log(`Overall average:      ${this.formatTokens(Math.round(overallAvg))}`);
    console.log(`Trend:                ${trend}`);
    console.log('═'.repeat(50));
  }
}

async function main() {
  const reporter = new UsageReporter();
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    await reporter.generateDailyReport();
    await reporter.generateWeeklyReport();
    await reporter.generateUsageTrend();
  } else if (args[0] === 'daily') {
    await reporter.generateDailyReport(args[1]);
  } else if (args[0] === 'weekly') {
    await reporter.generateWeeklyReport();
  } else if (args[0] === 'trend') {
    await reporter.generateUsageTrend();
  } else {
    console.log('Usage: node report.js [daily|weekly|trend] [date]');
  }
}

if (require.main === module) {
  main().catch(console.error);
}

module.exports = UsageReporter;