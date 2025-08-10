/**
 * HTTP Server untuk web panel dan webhook (opsional)
 * Simple server menggunakan Bun built-in server
 */

import settings from './config/settings.js';
import database from './config/database.js';
import commandHandler from './handlers/commands.js';
import eventHandler from './handlers/events.js';
import messageHandler from './handlers/messages.js';
import logger from './lib/logger.js';
import func from './lib/func.js';

class WebServer {
  constructor(bot = null) {
    this.bot = bot;
    this.server = null;
    this.port = settings.server.port;
    this.host = settings.server.host;
  }

  /**
   * Start HTTP server
   */
  async start() {
    try {
      this.server = Bun.serve({
        port: this.port,
        hostname: this.host,
        fetch: this.handleRequest.bind(this),
        error: this.handleError.bind(this)
      });

      logger.info(`🌐 Web server started at http://${this.host}:${this.port}`);
      
      // Log available endpoints
      this.logEndpoints();
      
    } catch (error) {
      logger.error('Failed to start web server:', error.message);
      throw error;
    }
  }

  /**
   * Handle incoming HTTP requests
   */
  async handleRequest(req) {
    const url = new URL(req.url);
    const path = url.pathname;
    const method = req.method;

    try {
      // CORS headers
      const corsHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      };

      // Handle CORS preflight
      if (method === 'OPTIONS') {
        return new Response(null, { status: 200, headers: corsHeaders });
      }

      // Route requests
      let response;
      
      switch (true) {
        case path === '/':
          response = await this.handleHome();
          break;
          
        case path === '/status':
          response = await this.handleStatus();
          break;
          
        case path === '/stats':
          response = await this.handleStats();
          break;
          
        case path.startsWith('/api/'):
          response = await this.handleAPI(path, method, req);
          break;
          
        case path === '/webhook' && method === 'POST':
          response = await this.handleWebhook(req);
          break;
          
        default:
          response = this.handle404();
      }

      // Add CORS headers to response
      const headers = { ...corsHeaders, ...response.headers };
      return new Response(response.body, {
        status: response.status,
        headers
      });

    } catch (error) {
      logger.error('Request handling error:', error.message);
      return this.handleError(error);
    }
  }

  /**
   * Handle home page
   */
  async handleHome() {
    const html = `
    <!DOCTYPE html>
    <html lang="id">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${settings.bot.name} - Control Panel</title>
        <style>
            body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; margin: 0; padding: 20px; background: #f5f5f5; }
            .container { max-width: 800px; margin: 0 auto; background: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
            .header { text-align: center; margin-bottom: 30px; }
            .status { display: flex; justify-content: space-between; margin-bottom: 20px; }
            .stat-card { background: #f8f9fa; padding: 15px; border-radius: 8px; text-align: center; flex: 1; margin: 0 5px; }
            .stat-number { font-size: 24px; font-weight: bold; color: #007bff; }
            .stat-label { font-size: 14px; color: #666; margin-top: 5px; }
            .endpoints { margin-top: 30px; }
            .endpoint { background: #f8f9fa; padding: 10px; margin: 5px 0; border-radius: 5px; font-family: monospace; }
            .online { color: #28a745; }
            .offline { color: #dc3545; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🤖 ${settings.bot.name}</h1>
                <p>WhatsApp Bot Control Panel</p>
                <p class="${this.bot?.getStatus().isRunning ? 'online' : 'offline'}">
                    ${this.bot?.getStatus().isRunning ? '🟢 Online' : '🔴 Offline'}
                </p>
            </div>
            
            <div class="status">
                <div class="stat-card">
                    <div class="stat-number">${commandHandler.getStats().totalCommands}</div>
                    <div class="stat-label">Commands</div>
                </div>
                <div class="stat-card">
                    <div class="stat-number">${eventHandler.getStats().totalEvents}</div>
                    <div class="stat-label">Events</div>
                </div>
                <div class="stat-card">
                    <div class="stat-number">${func.formatDuration(process.uptime() * 1000)}</div>
                    <div class="stat-label">Uptime</div>
                </div>
                <div class="stat-card">
                    <div class="stat-number">${func.formatBytes(process.memoryUsage().heapUsed)}</div>
                    <div class="stat-label">Memory</div>
                </div>
            </div>
            
            <div class="endpoints">
                <h3>📡 Available Endpoints</h3>
                <div class="endpoint">GET /status - Bot status</div>
                <div class="endpoint">GET /stats - Detailed statistics</div>
                <div class="endpoint">GET /api/commands - List commands</div>
                <div class="endpoint">GET /api/database - Database stats</div>
                <div class="endpoint">POST /webhook - Webhook endpoint</div>
            </div>
            
            <div style="margin-top: 30px; text-align: center; color: #666; font-size: 14px;">
                <p>Bot Version: ${settings.bot.version} | Node.js: ${process.version} | Bun Runtime</p>
            </div>
        </div>
        
        <script>
            // Auto refresh setiap 30 detik
            setTimeout(() => location.reload(), 30000);
        </script>
    </body>
    </html>`;

    return {
      body: html,
      status: 200,
      headers: { 'Content-Type': 'text/html' }
    };
  }

  /**
   * Handle status endpoint
   */
  async handleStatus() {
    const status = {
      bot: {
        name: settings.bot.name,
        version: settings.bot.version,
        uptime: func.formatDuration(process.uptime() * 1000),
        isRunning: this.bot?.getStatus().isRunning || false,
        connection: this.bot?.getStatus().connection || { connected: false }
      },
      system: {
        platform: process.platform,
        arch: process.arch,
        nodeVersion: process.version,
        memory: {
          used: func.formatBytes(process.memoryUsage().heapUsed),
          total: func.formatBytes(process.memoryUsage().heapTotal)
        }
      },
      database: {
        type: database.type,
        ready: database.isReady
      },
      timestamp: new Date().toISOString()
    };

    return {
      body: JSON.stringify(status, null, 2),
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    };
  }

  /**
   * Handle stats endpoint
   */
  async handleStats() {
    const stats = {
      commands: commandHandler.getStats(),
      events: eventHandler.getStats(),
      messages: messageHandler.getStats(),
      database: await database.getStats(),
      system: func.getSystemInfo(),
      timestamp: new Date().toISOString()
    };

    return {
      body: JSON.stringify(stats, null, 2),
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    };
  }

  /**
   * Handle API endpoints
   */
  async handleAPI(path, method, req) {
    const apiPath = path.replace('/api', '');

    switch (apiPath) {
      case '/commands':
        const commands = commandHandler.getAllCommands().map(cmd => ({
          name: cmd.name,
          description: cmd.description,
          category: cmd.category,
          usage: cmd.usage,
          aliases: cmd.aliases || []
        }));
        
        return {
          body: JSON.stringify({ success: true, data: commands }),
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        };

      case '/database':
        const dbStats = await database.getStats();
        return {
          body: JSON.stringify({ success: true, data: dbStats }),
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        };

      default:
        return {
          body: JSON.stringify({ success: false, message: 'API endpoint not found' }),
          status: 404,
          headers: { 'Content-Type': 'application/json' }
        };
    }
  }

  /**
   * Handle webhook
   */
  async handleWebhook(req) {
    try {
      const body = await req.text();
      logger.info('Webhook received:', body);

      // Process webhook data di sini
      // Contoh: integrasi dengan service external

      return {
        body: JSON.stringify({ success: true, message: 'Webhook received' }),
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      };
    } catch (error) {
      return {
        body: JSON.stringify({ success: false, message: error.message }),
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      };
    }
  }

  /**
   * Handle 404 errors
   */
  handle404() {
    return {
      body: JSON.stringify({ success: false, message: 'Endpoint not found' }),
      status: 404,
      headers: { 'Content-Type': 'application/json' }
    };
  }

  /**
   * Handle errors
   */
  handleError(error) {
    logger.error('Server error:', error.message);
    
    return new Response(JSON.stringify({
      success: false,
      message: 'Internal server error',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  /**
   * Log available endpoints
   */
  logEndpoints() {
    const endpoints = [
      { method: 'GET', path: '/', description: 'Control panel' },
      { method: 'GET', path: '/status', description: 'Bot status' },
      { method: 'GET', path: '/stats', description: 'Statistics' },
      { method: 'GET', path: '/api/commands', description: 'List commands' },
      { method: 'GET', path: '/api/database', description: 'Database stats' },
      { method: 'POST', path: '/webhook', description: 'Webhook endpoint' }
    ];

    console.log(func.colorText('\n🌐 Available Endpoints:', 'cyan'));
    endpoints.forEach(endpoint => {
      console.log(`   ${endpoint.method.padEnd(4)} http://${this.host}:${this.port}${endpoint.path.padEnd(15)} - ${endpoint.description}`);
    });
    console.log('');
  }

  /**
   * Stop server
   */
  async stop() {
    if (this.server) {
      this.server.stop();
      logger.info('🌐 Web server stopped');
    }
  }
}

// Start server jika file dijalankan langsung
if (import.meta.url === `file://${process.argv[1]}`) {
  const server = new WebServer();
  server.start().catch(console.error);
}

export default WebServer; 