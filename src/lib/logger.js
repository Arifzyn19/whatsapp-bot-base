/**
 * Logger system menggunakan Pino
 * Mendukung file logging dan console output dengan format yang rapi
 */

import pino from 'pino';
import { existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import settings from '../config/settings.js';
import func from './func.js';

class Logger {
  constructor() {
    this.setupLogDirectory();
    this.createLogger();
  }

  /**
   * Setup direktori log
   */
  setupLogDirectory() {
    const logDir = './logs';
    if (!existsSync(logDir)) {
      mkdirSync(logDir, { recursive: true });
    }
  }

  /**
   * Create logger instance
   */
  createLogger() {
    const logLevel = settings.logging.level || 'info';
    const enableFile = settings.logging.file !== false;
    const enableConsole = settings.logging.console !== false;

    // Konfigurasi transport
    const transports = [];

    // Console transport
    if (enableConsole) {
      transports.push({
        target: 'pino-pretty',
        level: logLevel,
        options: {
          colorize: true,
          translateTime: 'SYS:yyyy-mm-dd HH:MM:ss',
          ignore: 'pid,hostname',
          messageFormat: '{msg}',
          customPrettifiers: {
            level: (level) => {
              const levels = {
                10: func.colorText('TRACE', 'gray'),
                20: func.colorText('DEBUG', 'blue'),
                30: func.colorText('INFO', 'green'),
                40: func.colorText('WARN', 'yellow'),
                50: func.colorText('ERROR', 'red'),
                60: func.colorText('FATAL', 'magenta')
              };
              return levels[level] || level;
            }
          }
        }
      });
    }

    // File transport
    if (enableFile) {
      transports.push({
        target: 'pino/file',
        level: logLevel,
        options: {
          destination: join('./logs', `app-${new Date().toISOString().split('T')[0]}.log`),
          mkdir: true
        }
      });

      // Error log file
      transports.push({
        target: 'pino/file',
        level: 'error',
        options: {
          destination: join('./logs', `error-${new Date().toISOString().split('T')[0]}.log`),
          mkdir: true
        }
      });
    }

    // Create main logger
    this.logger = pino({
      level: logLevel,
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: {
        level: (label) => ({ level: label }),
        bindings: () => ({})
      }
    }, pino.transport({
    	target: 'pino-pretty',
    	options: { colorize: true }
    }));

    // Create child loggers untuk berbagai modul
    this.createChildLoggers();
  }

  /**
   * Create child loggers untuk berbagai modul
   */
  createChildLoggers() {
    this.baileys = this.logger.child({ module: 'baileys' });
    this.database = this.logger.child({ module: 'database' });
    this.commands = this.logger.child({ module: 'commands' });
    this.events = this.logger.child({ module: 'events' });
    this.api = this.logger.child({ module: 'api' });
    this.system = this.logger.child({ module: 'system' });
  }

  /**
   * Log trace level
   */
  trace(message, ...args) {
    this.logger.trace(message, ...args);
  }

  /**
   * Log debug level
   */
  debug(message, ...args) {
    this.logger.debug(message, ...args);
  }

  /**
   * Log info level
   */
  info(message, ...args) {
    this.logger.info(message, ...args);
  }

  /**
   * Log warning level
   */
  warn(message, ...args) {
    this.logger.warn(message, ...args);
  }

  /**
   * Log error level
   */
  error(message, ...args) {
    this.logger.error(message, ...args);
  }

  /**
   * Log fatal level
   */
  fatal(message, ...args) {
    this.logger.fatal(message, ...args);
  }

  /**
   * Log command execution
   */
  logCommand(commandName, user, chat, success = true) {
    const logData = {
      command: commandName,
      user: func.formatPhone(user),
      chat: chat.includes('@g.us') ? 'Group' : 'Private',
      success,
      timestamp: new Date().toISOString()
    };

    if (success) {
      this.commands.info(`Command executed: ${commandName}`, logData);
    } else {
      this.commands.error(`Command failed: ${commandName}`, logData);
    }
  }

  /**
   * Log API request
   */
  logApiRequest(url, method = 'GET', status = null, duration = null) {
    const logData = {
      url,
      method,
      status,
      duration: duration ? `${duration}ms` : null,
      timestamp: new Date().toISOString()
    };

    if (status >= 200 && status < 300) {
      this.api.info(`API Request: ${method} ${url}`, logData);
    } else if (status >= 400) {
      this.api.error(`API Request Failed: ${method} ${url}`, logData);
    } else {
      this.api.debug(`API Request: ${method} ${url}`, logData);
    }
  }

  /**
   * Log system events
   */
  logSystem(event, data = {}) {
    this.system.info(`System Event: ${event}`, {
      event,
      ...data,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Log performance metrics
   */
  logPerformance(operation, duration, metadata = {}) {
    const level = duration > 5000 ? 'warn' : duration > 1000 ? 'info' : 'debug';
    
    this.logger[level](`Performance: ${operation} took ${func.formatDuration(duration)}`, {
      operation,
      duration,
      ...metadata,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Log database operations
   */
  logDatabase(operation, collection, success = true, error = null) {
    const logData = {
      operation,
      collection,
      success,
      error: error?.message,
      timestamp: new Date().toISOString()
    };

    if (success) {
      this.database.debug(`DB Operation: ${operation} on ${collection}`, logData);
    } else {
      this.database.error(`DB Operation Failed: ${operation} on ${collection}`, logData);
    }
  }

  /**
   * Log WhatsApp events
   */
  logBaileys(event, data = {}) {
    this.baileys.debug(`Baileys Event: ${event}`, {
      event,
      ...data,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Log startup info
   */
  logStartup() {
    const systemInfo = func.getSystemInfo();
    
    this.system.info('🚀 WhatsApp Bot Starting...', {
      botName: settings.bot.name,
      version: settings.bot.version,
      ...systemInfo
    });

    // ASCII Art untuk startup
    const asciiArt = `
╔══════════════════════════════════════════════════════╗
║                 WhatsApp Bot Template                ║
║                  Powered by Baileys                  ║
╚══════════════════════════════════════════════════════╝
    `;

    console.log(func.colorText(asciiArt, 'cyan'));
  }

  /**
   * Log shutdown info
   */
  logShutdown() {
    this.system.info('🛑 WhatsApp Bot Shutting Down...', {
      timestamp: new Date().toISOString(),
      uptime: func.formatDuration(process.uptime() * 1000)
    });
  }

  /**
   * Create custom logger untuk modul tertentu
   */
  createModuleLogger(moduleName) {
    return this.logger.child({ module: moduleName });
  }

  /**
   * Log dengan custom format
   */
  custom(level, message, data = {}) {
    this.logger[level](message, {
      ...data,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Log table data (untuk debugging)
   */
  table(data, title = null) {
    if (title) {
      console.log(func.colorText(`\n📊 ${title}`, 'bold'));
    }
    console.table(data);
  }

  /**
   * Log dengan indentasi (untuk nested logs)
   */
  indent(level, message, depth = 1) {
    const indent = '  '.repeat(depth);
    this.logger[level](`${indent}${message}`);
  }

  /**
   * Log progress untuk operasi panjang
   */
  progress(message, current, total) {
    const progressBar = func.progressBar(current, total);
    console.log(`\r${message} ${progressBar}`);
  }

  /**
   * Get log stats
   */
  getStats() {
    return {
      level: this.logger.level,
      uptime: func.formatDuration(process.uptime() * 1000),
      memory: func.getSystemInfo().memory,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Clear old log files (cleanup utility)
   */
  async cleanup(daysToKeep = 7) {
    try {
      const { readdir, stat, unlink } = await import('fs/promises');
      const files = await readdir('./logs');
      const now = Date.now();
      const maxAge = daysToKeep * 24 * 60 * 60 * 1000;

      for (const file of files) {
        if (file.endsWith('.log')) {
          const filePath = join('./logs', file);
          const stats = await stat(filePath);
          
          if (now - stats.mtime.getTime() > maxAge) {
            await unlink(filePath);
            this.info(`Cleaned up old log file: ${file}`);
          }
        }
      }
    } catch (error) {
      this.error('Failed to cleanup log files:', error.message);
    }
  }
}

export default new Logger(); 