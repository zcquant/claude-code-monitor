const express = require('express');
const path = require('path');
const fs = require('fs').promises;

class WebDashboard {
  constructor() {
    this.app = express();
    this.port = process.env.WEB_PORT || 3000;
    this.dataFile = path.join(__dirname, 'daily-usage.json');
  }

  async initialize() {
    this.app.use(express.static(path.join(__dirname, 'public')));
    this.setupRoutes();
    
    this.server = this.app.listen(this.port, () => {
      console.log(`🌐 Web Dashboard available at: http://localhost:${this.port}`);
    });
  }

  setupRoutes() {
    this.app.get('/', (req, res) => {
      res.sendFile(path.join(__dirname, 'public', 'index.html'));
    });

    this.app.get('/api/usage/today', async (req, res) => {
      try {
        const data = await this.loadData();
        const today = new Date().toISOString().split('T')[0];
        const todayData = data[today] || {
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheCreationTokens: 0,
          totalTokens: 0,
          sessions: 0,
          modelCosts: {}
        };
        res.json(todayData);
      } catch (error) {
        res.status(500).json({ error: 'Failed to load data' });
      }
    });

    this.app.get('/api/usage/weekly', async (req, res) => {
      try {
        const data = await this.loadData();
        const dates = Object.keys(data).sort().slice(-7);
        const weeklyData = dates.map(date => ({
          date,
          ...data[date]
        }));
        res.json(weeklyData);
      } catch (error) {
        res.status(500).json({ error: 'Failed to load data' });
      }
    });

    this.app.get('/api/usage/monthly', async (req, res) => {
      try {
        const data = await this.loadData();
        const dates = Object.keys(data).sort().slice(-30);
        const monthlyData = dates.map(date => ({
          date,
          ...data[date]
        }));
        res.json(monthlyData);
      } catch (error) {
        res.status(500).json({ error: 'Failed to load data' });
      }
    });

    this.app.get('/api/costs', async (req, res) => {
      try {
        const data = await this.loadData();
        const today = new Date().toISOString().split('T')[0];
        
        // 今日费用
        const todayCosts = data[today]?.modelCosts || {};
        
        // 总费用统计
        let totalCostsByModel = {};
        let dailyCosts = [];
        
        Object.keys(data).sort().forEach(date => {
          const dayData = data[date];
          const costs = dayData.modelCosts || {};
          let dailyTotal = 0;
          
          Object.entries(costs).forEach(([model, cost]) => {
            if (!totalCostsByModel[model]) {
              totalCostsByModel[model] = 0;
            }
            totalCostsByModel[model] += cost;
            dailyTotal += cost;
          });
          
          dailyCosts.push({
            date,
            costs,
            total: dailyTotal
          });
        });
        
        res.json({
          todayCosts,
          totalCostsByModel,
          dailyCosts: dailyCosts.slice(-30), // 最近30天
          todayTotal: Object.values(todayCosts).reduce((sum, cost) => sum + cost, 0)
        });
      } catch (error) {
        res.status(500).json({ error: 'Failed to load cost data' });
      }
    });

    this.app.get('/api/stats', async (req, res) => {
      try {
        const data = await this.loadData();
        const dates = Object.keys(data).sort();
        
        let totalTokens = 0;
        let totalSessions = 0;
        let totalDays = dates.length;
        
        dates.forEach(date => {
          const dayData = data[date];
          totalTokens += dayData.totalTokens;
          totalSessions += dayData.sessions;
        });

        const avgTokensPerDay = totalDays > 0 ? Math.round(totalTokens / totalDays) : 0;
        const avgTokensPerSession = totalSessions > 0 ? Math.round(totalTokens / totalSessions) : 0;

        res.json({
          totalTokens,
          totalSessions,
          totalDays,
          avgTokensPerDay,
          avgTokensPerSession,
          firstDay: dates[0] || null,
          lastDay: dates[dates.length - 1] || null
        });
      } catch (error) {
        res.status(500).json({ error: 'Failed to calculate stats' });
      }
    });
  }

  async loadData() {
    try {
      const data = await fs.readFile(this.dataFile, 'utf8');
      return JSON.parse(data);
    } catch (error) {
      return {};
    }
  }

  async shutdown() {
    if (this.server) {
      this.server.close();
    }
  }
}

if (require.main === module) {
  const dashboard = new WebDashboard();
  
  process.on('SIGINT', async () => {
    console.log('🛑 Shutting down web dashboard...');
    await dashboard.shutdown();
    process.exit(0);
  });

  dashboard.initialize().catch(console.error);
}

module.exports = WebDashboard;