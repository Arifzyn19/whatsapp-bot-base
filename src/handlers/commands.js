/**
 * Command handler dan loader
 * Memuat semua command dari direktori commands secara otomatis
 */

import { readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { pathToFileURL } from 'url';
import settings from '../config/settings.js';
import logger from '../lib/logger.js';
import func from '../lib/func.js';

class CommandHandler {
  constructor() {
    this.commands = new Map();
    this.categories = new Map();
    this.cooldowns = new Map();
    this.commandsPath = './src/commands';
    
    this.loadCommands();
  }

  /**
   * Load semua command dari direktori commands
   */
  async loadCommands() {
    try {
      const startTime = Date.now();
      const categories = this.getCategories();
      
      for (const category of categories) {
        await this.loadCategoryCommands(category);
      }

      const loadTime = Date.now() - startTime;
      logger.info(`✅ Loaded ${this.commands.size} commands from ${categories.length} categories in ${func.formatDuration(loadTime)}`);
      
      // Log command list
      this.logLoadedCommands();
    } catch (error) {
      logger.error('Failed to load commands:', error.message);
    }
  }

  /**
   * Get semua kategori command
   */
  getCategories() {
    try {
      return readdirSync(this.commandsPath, { withFileTypes: true })
        .filter(dirent => dirent.isDirectory())
        .map(dirent => dirent.name);
    } catch (error) {
      logger.error('Failed to read commands directory:', error.message);
      return [];
    }
  }

  /**
   * Load command dari kategori tertentu
   */
  async loadCategoryCommands(category) {
    try {
      const categoryPath = join(this.commandsPath, category);
      const files = readdirSync(categoryPath)
        .filter(file => file.endsWith('.js'));

      for (const file of files) {
        await this.loadCommand(category, file);
      }

      this.categories.set(category, files.length);
      logger.debug(`Loaded ${files.length} commands from ${category} category`);
    } catch (error) {
      logger.error(`Failed to load commands from ${category}:`, error.message);
    }
  }

  /**
   * Load single command file
   */
  async loadCommand(category, file) {
    try {
      const filePath = join(process.cwd(), this.commandsPath, category, file);
      const fileUrl = pathToFileURL(filePath).href;
      
      // Import command dengan cache busting untuk development
      const commandModule = await import(`${fileUrl}?t=${Date.now()}`);
      const command = commandModule.default;

      // Validasi struktur command
      if (!this.validateCommand(command)) {
        logger.warn(`Invalid command structure in ${category}/${file}`);
        return;
      }

      // Set metadata
      command.category = category;
      command.file = file;
      command.filepath = filePath;

      // Register command
      this.commands.set(command.name, command);

      // Register aliases
      if (command.aliases && Array.isArray(command.aliases)) {
        for (const alias of command.aliases) {
          this.commands.set(alias, command);
        }
      }

      logger.trace(`Loaded command: ${command.name} from ${category}/${file}`);
    } catch (error) {
      logger.error(`Failed to load command ${category}/${file}:`, error.message);
    }
  }

  /**
   * Validasi struktur command
   */
  validateCommand(command) {
    if (!command || typeof command !== 'object') return false;
    if (!command.name || typeof command.name !== 'string') return false;
    if (!command.description || typeof command.description !== 'string') return false;
    if (!command.execute || typeof command.execute !== 'function') return false;
    
    return true;
  }

  /**
   * Execute command
   */
  async executeCommand(commandName, message, sock) {
    try {
      const command = this.commands.get(commandName.toLowerCase());
      if (!command) return false;

      // Check cooldown
      if (this.isOnCooldown(command.name, message.key.remoteJid)) {
        const remaining = this.getCooldownRemaining(command.name, message.key.remoteJid);
        await sock.reply(message.key.remoteJid, `⏱️ Command masih dalam cooldown. Tunggu ${func.formatDuration(remaining)} lagi.`, message);
        return true;
      }

      // Check permissions
      if (!await this.checkPermissions(command, message, sock)) {
        return true;
      }

      // Set cooldown
      this.setCooldown(command.name, message.key.remoteJid);

      // Parse arguments
      const args = this.parseArguments(message.body, commandName);

      // Prepare context
      const context = {
        message,
        sock,
        args,
        command,
        user: message.key.remoteJid,
        isGroup: message.key.remoteJid.includes('@g.us'),
        isOwner: this.isOwner(message.key.remoteJid),
        reply: (text, options = {}) => sock.reply(message.key.remoteJid, text, message, options),
        react: (emoji) => sock.react(message.key.remoteJid, emoji, message.key)
      };

      // Execute command
      const startTime = Date.now();
      await command.execute(context);
      const duration = Date.now() - startTime;

      // Log command execution
      logger.logCommand(command.name, message.key.remoteJid, message.key.remoteJid, true);
      logger.logPerformance(`Command ${command.name}`, duration);

      return true;
    } catch (error) {
    	console.log(error)
      logger.error(`Command execution failed for ${commandName}:`, error);
      logger.logCommand(commandName, message.key.remoteJid, message.key.remoteJid, false);
      
      // Send error message
      try {
        await sock.reply(
          message.key.remoteJid,
          `❌ Terjadi kesalahan saat menjalankan command: ${error.message}`,
          message
        );
      } catch (replyError) {
        logger.error('Failed to send error message:', replyError);
      }

      return true;
    }
  }

  /**
   * Parse arguments dari message
   */
  parseArguments(messageBody, commandName) {
    const parsed = func.parseCommand(messageBody, settings.prefix.multi);
    if (!parsed) return [];
    
    return parsed.args;
  }

  /**
   * Check command permissions
   */
  async checkPermissions(command, message, sock) {
    const userJid = message.key.remoteJid;
    const isGroup = userJid.includes('@g.us');
    const isOwner = this.isOwner(userJid);

    // Owner access
    if (command.ownerOnly && !isOwner) {
      await sock.reply(userJid, '🔒 Command ini hanya bisa digunakan oleh owner bot.', message);
      return false;
    }

    // Group only commands
    if (command.groupOnly && !isGroup) {
      await sock.reply(userJid, '👥 Command ini hanya bisa digunakan di grup.', message);
      return false;
    }

    // Private only commands
    if (command.privateOnly && isGroup) {
      await sock.reply(userJid, '💬 Command ini hanya bisa digunakan di chat pribadi.', message);
      return false;
    }

    // Admin only commands (untuk grup)
    if (command.adminOnly && isGroup) {
      const isAdmin = await sock.isAdmin(userJid, message.key.participant || message.key.remoteJid);
      if (!isAdmin && !isOwner) {
        await sock.reply(userJid, '👨‍💼 Command ini hanya bisa digunakan oleh admin grup.', message);
        return false;
      }
    }

    return true;
  }

  /**
   * Check if user is owner
   */
  isOwner(userJid) {
    const ownerNumber = settings.owner.number;
    return userJid.includes(ownerNumber) || userJid === ownerNumber + '@s.whatsapp.net';
  }

  /**
   * Check cooldown
   */
  isOnCooldown(commandName, userJid) {
    const key = `${commandName}_${userJid}`;
    const cooldownTime = this.cooldowns.get(key);
    
    if (!cooldownTime) return false;
    
    const now = Date.now();
    const cooldownDuration = settings.limits.commandCooldown || 3000;
    
    return now - cooldownTime < cooldownDuration;
  }

  /**
   * Get remaining cooldown time
   */
  getCooldownRemaining(commandName, userJid) {
    const key = `${commandName}_${userJid}`;
    const cooldownTime = this.cooldowns.get(key);
    
    if (!cooldownTime) return 0;
    
    const now = Date.now();
    const cooldownDuration = settings.limits.commandCooldown || 3000;
    const remaining = cooldownDuration - (now - cooldownTime);
    
    return Math.max(0, remaining);
  }

  /**
   * Set cooldown
   */
  setCooldown(commandName, userJid) {
    const key = `${commandName}_${userJid}`;
    this.cooldowns.set(key, Date.now());
    
    // Cleanup old cooldowns
    setTimeout(() => {
      this.cooldowns.delete(key);
    }, settings.limits.commandCooldown || 3000);
  }

  /**
   * Get command by name
   */
  getCommand(name) {
    return this.commands.get(name.toLowerCase());
  }

  /**
   * Get all commands
   */
  getAllCommands() {
    const unique = new Map();
    for (const [name, command] of this.commands) {
      if (!unique.has(command.name)) {
        unique.set(command.name, command);
      }
    }
    return Array.from(unique.values());
  }

  /**
   * Get commands by category
   */
  getCommandsByCategory(category) {
    return this.getAllCommands().filter(cmd => cmd.category === category);
  }

  /**
   * Get command help
   */
  getCommandHelp(commandName) {
    const command = this.getCommand(commandName);
    if (!command) return null;

    return {
      name: command.name,
      description: command.description,
      usage: command.usage || `${settings.prefix.single}${command.name}`,
      example: command.example || null,
      aliases: command.aliases || [],
      category: command.category,
      ownerOnly: command.ownerOnly || false,
      groupOnly: command.groupOnly || false,
      adminOnly: command.adminOnly || false
    };
  }

  /**
   * Generate help menu
   */
  generateHelpMenu() {
    const categories = [...this.categories.keys()];
    let menu = `📚 *DAFTAR COMMAND*\n\n`;
    
    menu += `*Prefix:* ${settings.prefix.multi.join(', ')}\n`;
    menu += `*Total Commands:* ${this.commands.size}\n\n`;

    for (const category of categories) {
      const commands = this.getCommandsByCategory(category);
      if (commands.length === 0) continue;

      menu += `*${func.titleCase(category)}*\n`;
      for (const cmd of commands) {
        menu += `${settings.prefix.single}${cmd.name} - ${cmd.description}\n`;
      }
      menu += `\n`;
    }

    menu += `_Ketik ${settings.prefix.single}help <command> untuk detail command_`;
    
    return menu;
  }

  /**
   * Reload single command
   */
  async reloadCommand(category, fileName) {
    try {
      // Remove from cache
      const filePath = join(process.cwd(), this.commandsPath, category, fileName);
      delete require.cache[filePath];
      
      // Reload command
      await this.loadCommand(category, fileName);
      
      logger.info(`Reloaded command: ${category}/${fileName}`);
      return true;
    } catch (error) {
      logger.error(`Failed to reload command ${category}/${fileName}:`, error.message);
      return false;
    }
  }

  /**
   * Log loaded commands untuk debugging
   */
  logLoadedCommands() {
    const commandsByCategory = {};
    
    for (const command of this.getAllCommands()) {
      if (!commandsByCategory[command.category]) {
        commandsByCategory[command.category] = [];
      }
      commandsByCategory[command.category].push(command.name);
    }

    logger.table(commandsByCategory, 'Loaded Commands by Category');
  }

  /**
   * Get handler statistics
   */
  getStats() {
    return {
      totalCommands: this.commands.size,
      uniqueCommands: this.getAllCommands().length,
      categories: this.categories.size,
      activeCooldowns: this.cooldowns.size,
      commandsByCategory: Object.fromEntries(this.categories)
    };
  }
}

export default new CommandHandler(); 