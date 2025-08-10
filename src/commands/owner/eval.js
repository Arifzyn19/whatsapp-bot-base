/**
 * Command: Eval
 * Execute JavaScript code (Owner only untuk keamanan)
 */

import func from '../../lib/func.js';
import settings from '../../config/settings.js';
import database from '../../config/database.js';
import logger from '../../lib/logger.js';
import util from 'util';

export default {
  name: 'eval',
  description: 'Execute JavaScript code (Owner Only)',
  usage: 'eval <code>',
  example: '!eval console.log("Hello World")\n!eval 1 + 1',
  category: 'owner',
  aliases: ['>', 'exec', 'run'],
  ownerOnly: true,
  
  async execute({ args, message, sock, reply, react, user }) {
    await react('⚡');
    
    try {
      if (args.length === 0) {
        await reply('❌ Masukkan code JavaScript yang ingin dijalankan!');
        return;
      }
      
      const code = args.join(' ');
      
      // Security warning
      logger.warn(`Owner executing eval: ${code.substring(0, 100)}...`);
      
      let result;
      const startTime = Date.now();
      
      try {
        // Create execution context dengan akses ke modules
        const context = {
          // Bot modules
          sock,
          message,
          database,
          settings,
          func,
          logger,
          
          // User data
          user,
          
          // Utility functions
          console: {
            log: (...args) => logger.info('Eval console.log:', ...args),
            error: (...args) => logger.error('Eval console.error:', ...args),
            warn: (...args) => logger.warn('Eval console.warn:', ...args)
          },
          
          // Safe require function (limited)
          require: (module) => {
            const allowedModules = ['util', 'crypto', 'path', 'url'];
            if (allowedModules.includes(module)) {
              return require(module);
            }
            throw new Error(`Module '${module}' tidak diizinkan`);
          }
        };
        
        // Execute code dengan context
        const runEval = new Function(...Object.keys(context), `return (async () => { ${code} })()`);
        result = await runEval(...Object.values(context));
        
      } catch (error) {
        result = error;
      }
      
      const executionTime = Date.now() - startTime;
      
      if (result instanceof Error) {
        response += `❌ *Error:*\n\`\`\`\n${result.stack || result.message}\`\`\``;
        await react('❌');
      } else {
        let output = this.formatOutput(result);
        
        await reply(util.format(result));
        await react('✅');
      }
    } catch (error) {
      await react('💥');
      await reply(`💥 *Fatal Error:*\n\`\`\`\n${error.stack || error.message}\`\`\``);
      logger.error('Eval command error:', error);
    }
  },
  
  formatOutput(result) {
    if (result === null) return 'null';
    if (result === undefined) return 'undefined';
    if (typeof result === 'string') return result;
    if (typeof result === 'number' || typeof result === 'boolean') return String(result);
    
    try {
      if (typeof result === 'object') {
        // Handle special objects
        if (result instanceof Date) {
          return result.toISOString();
        }
        if (result instanceof Error) {
          return result.stack || result.message;
        }
        if (Buffer.isBuffer(result)) {
          return `Buffer(${result.length}) ${result.toString('hex').substring(0, 100)}...`;
        }
        if (result instanceof Promise) {
          return '[Promise Object]';
        }
        if (typeof result.then === 'function') {
          return '[Promise-like Object]';
        }
        
        // Regular object/array
        return JSON.stringify(result, null, 2);
      }
      
      if (typeof result === 'function') {
        return `[Function: ${result.name || 'anonymous'}]`;
      }
      
      return String(result);
    } catch (error) {
      return `[Object: ${result.constructor?.name || 'Unknown'}]`;
    }
  }
}; 