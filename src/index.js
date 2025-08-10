/**
 * WhatsApp Bot Main Entry Point
 * Template Bot WhatsApp menggunakan Baileys & Bun
 */

import { existsSync } from 'fs';
import settings from './config/settings.js';
import database from './config/database.js';
import BaileysClient from './lib/baileys.js';
import logger from './lib/logger.js';
import func from './lib/func.js';
import commandHandler from './handlers/commands.js';
import eventHandler from './handlers/events.js';
import messageHandler from './handlers/messages.js';

class WhatsAppBot {
  constructor() {
    this.sock = null;
    this.baileys = null;
    this.isRunning = false;
    
    // Bind process events
    this.setupProcessEvents();
  }

  /**
   * Start the bot
   */
  async start() {
    try {
      logger.logStartup();
      
      // Wait for database to be ready
      await this.waitForDatabase();
      
      // Initialize Baileys client
      this.baileys = new BaileysClient();
      this.sock = await this.baileys.connect();
      
      // Setup message handling
      this.setupMessageHandler();
      
      // Setup event handlers
      eventHandler.setupEventListeners(this.sock);
      
      this.isRunning = true;
      
      logger.info('🚀 WhatsApp Bot started successfully!');
      logger.logSystem('bot_started', {
        version: settings.bot.version,
        commands: commandHandler.getStats().totalCommands,
        events: eventHandler.getStats().totalEvents
      });
      
      // Log statistics
      setInterval(() => {
        this.logStatistics();
      }, 300000); // Every 5 minutes
      
    } catch (error) {
      logger.fatal('Failed to start bot:', error.message);
      process.exit(1);
    }
  }

  /**
   * Wait for database to be ready
   */
  async waitForDatabase() {
    let attempts = 0;
    const maxAttempts = 10;
    
    while (!database.isReady && attempts < maxAttempts) {
      logger.info(`⏳ Waiting for database... (${attempts + 1}/${maxAttempts})`);
      await func.sleep(1000);
      attempts++;
    }
    
    if (!database.isReady) {
      throw new Error('Database initialization timeout');
    }
    
    logger.info(`✅ Database ready (${database.type})`);
  }

  /**
   * Setup message handler
   */
  setupMessageHandler() {
    // Handle new messages
    this.sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      
      for (const message of messages) {
        if (!message.key.fromMe) { 
          await messageHandler.processMessage(message, this.baileys);
        }
      }
    });

    // Handle message reactions
    this.sock.ev.on('messages.reaction', async ({ key, reaction }) => {
      logger.trace('Message reaction received:', { key, reaction });
    });

    // Handle message updates (edited messages)
    this.sock.ev.on('messages.update', async (updates) => {
      for (const update of updates) {
        if (update.update.message) {
          logger.trace('Message updated:', update.key.id);
        }
      }
    });
  }

  /**
   * Setup process event handlers
   */
  setupProcessEvents() {
    // Graceful shutdown
    process.on('SIGINT', () => this.shutdown('SIGINT'));
    process.on('SIGTERM', () => this.shutdown('SIGTERM'));
    
    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.fatal('Uncaught Exception:', error);
      this.shutdown('UNCAUGHT_EXCEPTION');
    });
    
    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
    });
    
    // Handle warnings
    process.on('warning', (warning) => {
      logger.warn('Process warning:', warning.message);
    });
  }

  /**
   * Shutdown bot gracefully
   */
  async shutdown(signal) {
    if (!this.isRunning) return;
    
    logger.info(`🛑 Received ${signal}, shutting down gracefully...`);
    this.isRunning = false;
    
    try {
      // Close WhatsApp connection
      if (this.baileys) {
        await this.baileys.close();
        logger.info('✅ WhatsApp connection closed');
      }
      
      // Close database connection
      await database.close();
      logger.info('✅ Database connection closed');
      
      // Cleanup handlers
      messageHandler.clearCache();
      logger.info('✅ Message handler cleaned up');
      
      // Log shutdown
      logger.logShutdown();
      
      // Cleanup log files
      await logger.cleanup(7); // Keep logs for 7 days
      
      logger.info('👋 Bot shutdown completed');
      
    } catch (error) {
      logger.error('Error during shutdown:', error.message);
    }
    
    process.exit(0);
  }

  /**
   * Log bot statistics
   */
  logStatistics() {
    try {
      const stats = {
        bot: {
          uptime: func.formatDuration(process.uptime() * 1000),
          version: settings.bot.version,
          isConnected: this.baileys?.isConnected || false
        },
        database: database.getStats(),
        commands: commandHandler.getStats(),
        events: eventHandler.getStats(),
        messages: messageHandler.getStats(),
        system: func.getSystemInfo()
      };
      
      logger.logSystem('bot_statistics', stats);
      
      // Log to console jika development mode
      if (process.env.NODE_ENV === 'development') {
        console.log('\n' + func.colorText('📊 BOT STATISTICS', 'cyan'));
        logger.table(stats);
      }
      
    } catch (error) {
      logger.error('Failed to log statistics:', error.message);
    }
  }

  /**
   * Restart bot (untuk development)
   */
  async restart() {
    logger.info('🔄 Restarting bot...');
    
    await this.shutdown('RESTART');
    
    // Restart process
    setTimeout(() => {
      process.exit(0);
    }, 2000);
  }

  /**
   * Get bot status
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      connection: this.baileys?.getConnectionState() || { connected: false },
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      version: settings.bot.version
    };
  }
}

// Start bot jika file dijalankan langsung
if (import.meta.url === `file://${process.argv[1]}`) {
  const bot = new WhatsAppBot();
  
  // Start bot
  bot.start().catch((error) => {
    console.error('Failed to start bot:', error);
    process.exit(1);
  });
  
  // Expose bot instance untuk debugging
  global.bot = bot;
}

export default WhatsAppBot; 