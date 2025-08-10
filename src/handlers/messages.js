/**
 * Message handler untuk memproses semua pesan masuk
 * Handles command detection, spam protection, dan message processing
 */

import settings from '../config/settings.js';
import database from '../config/database.js';
import commandHandler from './commands.js';
import logger from '../lib/logger.js';
import func from '../lib/func.js';

class MessageHandler {
  constructor() {
    this.messageQueue = new Map();
    this.spamTracker = new Map();
    this.messageCount = 0;
    this.processedToday = 0;
    
    // Reset daily stats setiap midnight
    this.resetDailyStats();
  }

  /**
   * Process incoming message
   */
  async processMessage(message, sock) {
    try {
      this.messageCount++;
      this.processedToday++;

      // Basic message validation
      if (!this.isValidMessage(message)) {
        return;
      }

      // Extract message info
      const messageInfo = this.extractMessageInfo(message);
      
      // Log message untuk debugging
      logger.trace('Processing message:', {
        from: func.formatPhone(messageInfo.sender),
        chat: messageInfo.isGroup ? 'Group' : 'Private',
        type: messageInfo.type,
        hasCommand: messageInfo.hasCommand
      });

      // Anti-spam check
      if (settings.features.antiSpam && this.isSpam(messageInfo.sender)) {
        logger.warn(`Spam detected from ${func.formatPhone(messageInfo.sender)}`);
        return;
      }

      // Update user & chat data
      await this.updateUserData(messageInfo);
      
      // Auto read message
      if (settings.features.autoRead) {
        await this.markAsRead(message, sock);
      }

      // Send typing indicator
      if (settings.features.autoTyping && messageInfo.hasCommand) {
        await sock.sendPresenceUpdate('composing', messageInfo.chat);
      }

      // Process command atau regular message
      if (messageInfo.hasCommand) {
        await this.processCommand(messageInfo, message, sock);
      } else {
        await this.processRegularMessage(messageInfo, message, sock);
      }

      // Send presence back to available
      if (settings.features.autoPresence) {
        await sock.sendPresenceUpdate('available', messageInfo.chat);
      }

    } catch (error) {
      logger.error('Message processing failed:', error.message);
    }
  }

  /**
   * Validate message structure
   */
  isValidMessage(message) {
    if (!message || !message.key) return false;
    if (!message.key.remoteJid) return false;
    if (message.key.fromMe) return false; // Skip own messages
    if (!message.message) return false;
    
    return true;
  }

  /**
   * Extract message information
   */
  extractMessageInfo(message) {
    const chat = message.key.remoteJid;
    const sender = message.key.participant || message.key.remoteJid;
    const isGroup = chat.includes('@g.us');
    const messageType = Object.keys(message.message)[0];
    
    let body = '';
    
    // Extract text from different message types
    switch (messageType) {
      case 'conversation':
        body = message.message.conversation;
        break;
      case 'extendedTextMessage':
        body = message.message.extendedTextMessage.text;
        break;
      case 'imageMessage':
        body = message.message.imageMessage.caption || '';
        break;
      case 'videoMessage':
        body = message.message.videoMessage.caption || '';
        break;
      case 'documentMessage':
        body = message.message.documentMessage.caption || '';
        break;
      default:
        body = '';
    }

    // Parse command
    const commandInfo = func.parseCommand(body, settings.prefix.multi);
    
    return {
      chat,
      sender,
      isGroup,
      type: messageType,
      body: body.trim(),
      hasCommand: !!commandInfo,
      command: commandInfo?.command || null,
      args: commandInfo?.args || [],
      prefix: commandInfo?.prefix || null,
      timestamp: new Date(),
      messageId: message.key.id
    };
  }

  /**
   * Check for spam
   */
  isSpam(sender) {
    const now = Date.now();
    const timeWindow = 60000; // 1 minute
    const maxMessages = settings.limits.messagePerMinute || 20;

    if (!this.spamTracker.has(sender)) {
      this.spamTracker.set(sender, []);
    }

    const userMessages = this.spamTracker.get(sender);
    
    // Remove old messages outside time window
    const recentMessages = userMessages.filter(time => now - time < timeWindow);
    this.spamTracker.set(sender, recentMessages);

    // Add current message
    recentMessages.push(now);

    return recentMessages.length > maxMessages;
  }

  /**
   * Update user dan chat data
   */
  async updateUserData(messageInfo) {
    try {
      // Update user data
      const user = await database.getUser(messageInfo.sender);
      await database.updateUser(messageInfo.sender, {
        name: messageInfo.sender.includes('@g.us') ? 'Group Member' : 'User',
        lastActive: messageInfo.timestamp
      });

      // Update chat data jika grup
      if (messageInfo.isGroup) {
        await database.updateChat(messageInfo.chat, {
          lastActive: messageInfo.timestamp
        });
      }
    } catch (error) {
      logger.error('Failed to update user data:', error.message);
    }
  }

  /**
   * Mark message as read
   */
  async markAsRead(message, sock) {
    try {
      await sock.readMessages([message.key]);
    } catch (error) {
      logger.debug('Failed to mark message as read:', error.message);
    }
  }

  /**
   * Process command message
   */
  async processCommand(messageInfo, message, sock) {
    try {
      const success = await commandHandler.executeCommand(
        messageInfo.command, 
        { ...message, body: messageInfo.body }, 
        sock
      );

      if (!success) {
        // Command tidak ditemukan
        await this.handleUnknownCommand(messageInfo, message, sock);
      }
    } catch (error) {
      logger.error(`Command processing failed: ${error.message}`);
    }
  }

  /**
   * Process regular (non-command) message
   */
  async processRegularMessage(messageInfo, message, sock) {
    try {
      // Auto-responses untuk keyword tertentu
      await this.handleAutoResponses(messageInfo, message, sock);
      
      // AI chat response (jika diaktifkan)
      await this.handleAIResponse(messageInfo, message, sock);
      
      // Update experience points
      await this.updateUserExperience(messageInfo.sender);
      
    } catch (error) {
      logger.debug('Regular message processing failed:', error.message);
    }
  }

  /**
   * Handle unknown command
   */
  async handleUnknownCommand(messageInfo, message, sock) {
    try {
      // Cari command yang mirip
      const suggestions = this.findSimilarCommands(messageInfo.command);
      
      let response = `❓ Command *${messageInfo.command}* tidak ditemukan.`;
      
      if (suggestions.length > 0) {
        response += `\n\nMungkin maksud kamu:\n`;
        suggestions.forEach((cmd, index) => {
          response += `${index + 1}. ${settings.prefix.single}${cmd}\n`;
        });
      }
      
      response += `\nKetik *${settings.prefix.single}menu* untuk melihat semua command.`;
      
      await sock.reply(messageInfo.chat, response, message);
    } catch (error) {
      logger.debug('Failed to handle unknown command:', error.message);
    }
  }

  /**
   * Find similar commands using Levenshtein distance
   */
  findSimilarCommands(input, maxSuggestions = 3) {
    const allCommands = commandHandler.getAllCommands();
    const suggestions = [];

    for (const command of allCommands) {
      const distance = this.levenshteinDistance(input.toLowerCase(), command.name.toLowerCase());
      const similarity = 1 - (distance / Math.max(input.length, command.name.length));
      
      if (similarity >= 0.4) { // 40% similarity threshold
        suggestions.push({ name: command.name, similarity });
      }
    }

    return suggestions
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, maxSuggestions)
      .map(s => s.name);
  }

  /**
   * Calculate Levenshtein distance
   */
  levenshteinDistance(str1, str2) {
    const track = Array(str2.length + 1).fill(null).map(() =>
      Array(str1.length + 1).fill(null));
    
    for (let i = 0; i <= str1.length; i += 1) {
      track[0][i] = i;
    }
    
    for (let j = 0; j <= str2.length; j += 1) {
      track[j][0] = j;
    }
    
    for (let j = 1; j <= str2.length; j += 1) {
      for (let i = 1; i <= str1.length; i += 1) {
        const indicator = str1[i - 1] === str2[j - 1] ? 0 : 1;
        track[j][i] = Math.min(
          track[j][i - 1] + 1,
          track[j - 1][i] + 1,
          track[j - 1][i - 1] + indicator,
        );
      }
    }
    
    return track[str2.length][str1.length];
  }

  /**
   * Handle auto responses untuk keyword tertentu
   */
  async handleAutoResponses(messageInfo, message, sock) {
    const body = messageInfo.body.toLowerCase();
    
    // Greeting responses
    const greetings = ['hi', 'hello', 'halo', 'hai', 'hei'];
    if (greetings.some(greeting => body === greeting)) {
      const responses = [
        'Halo! 👋',
        'Hi! Ada yang bisa saya bantu?',
        'Halo! Ketik *!menu* untuk melihat command yang tersedia.',
        'Hi! Selamat datang! 😊'
      ];
      
      const response = func.pickRandom(responses);
      await sock.reply(messageInfo.chat, response, message);
      return true;
    }

    // Thanks responses
    const thanks = ['thanks', 'thank you', 'terima kasih', 'makasih', 'thx'];
    if (thanks.some(thank => body.includes(thank))) {
      const responses = [
        'Sama-sama! 😊',
        'Senang bisa membantu!',
        'You\'re welcome! ✨',
        'Tidak masalah! 👍'
      ];
      
      const response = func.pickRandom(responses);
      await sock.reply(messageInfo.chat, response, message);
      return true;
    }

    return false;
  }

  /**
   * Handle AI response (placeholder untuk integrasi AI)
   */
  async handleAIResponse(messageInfo, message, sock) {
    // Implementasi AI response bisa ditambahkan di sini
    // Misalnya integrasi dengan OpenAI, Gemini, dll.
    return false;
  }

  /**
   * Update user experience points
   */
  async updateUserExperience(userJid) {
    try {
      const user = await database.getUser(userJid);
      const expGain = func.randomNumber(1, 5);
      const newExp = user.exp + expGain;
      
      // Calculate level
      const newLevel = Math.floor(newExp / 100) + 1;
      const levelUp = newLevel > user.level;
      
      await database.updateUser(userJid, {
        exp: newExp,
        level: newLevel
      });

      // Level up notification bisa ditambahkan di sini
      if (levelUp) {
        logger.debug(`User ${func.formatPhone(userJid)} leveled up to ${newLevel}`);
      }
    } catch (error) {
      logger.debug('Failed to update user experience:', error.message);
    }
  }

  /**
   * Reset daily statistics
   */
  resetDailyStats() {
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);
    
    const msUntilMidnight = tomorrow.getTime() - now.getTime();
    
    setTimeout(() => {
      this.processedToday = 0;
      logger.info('Daily message stats reset');
      
      // Set interval untuk reset harian berikutnya
      setInterval(() => {
        this.processedToday = 0;
        logger.info('Daily message stats reset');
      }, 24 * 60 * 60 * 1000);
    }, msUntilMidnight);
  }

  /**
   * Get message statistics
   */
  getStats() {
    return {
      totalProcessed: this.messageCount,
      processedToday: this.processedToday,
      activeSpamTrackers: this.spamTracker.size,
      queueSize: this.messageQueue.size,
      uptime: func.formatDuration(process.uptime() * 1000)
    };
  }

  /**
   * Clean spam tracker (remove old entries)
   */
  cleanSpamTracker() {
    const now = Date.now();
    const timeWindow = 60000; // 1 minute
    
    for (const [sender, messages] of this.spamTracker.entries()) {
      const recentMessages = messages.filter(time => now - time < timeWindow);
      
      if (recentMessages.length === 0) {
        this.spamTracker.delete(sender);
      } else {
        this.spamTracker.set(sender, recentMessages);
      }
    }
  }

  /**
   * Add message to queue (untuk rate limiting jika diperlukan)
   */
  addToQueue(messageId, messageInfo) {
    this.messageQueue.set(messageId, {
      ...messageInfo,
      addedAt: Date.now()
    });
    
    // Auto cleanup queue setelah 5 menit
    setTimeout(() => {
      this.messageQueue.delete(messageId);
    }, 5 * 60 * 1000);
  }

  /**
   * Get queue status
   */
  getQueueStatus() {
    const queueArray = Array.from(this.messageQueue.values());
    return {
      size: queueArray.length,
      oldest: queueArray.length > 0 ? Math.min(...queueArray.map(q => q.addedAt)) : null,
      newest: queueArray.length > 0 ? Math.max(...queueArray.map(q => q.addedAt)) : null
    };
  }

  /**
   * Clear all queues dan caches
   */
  clearCache() {
    this.messageQueue.clear();
    this.spamTracker.clear();
    logger.info('Message handler cache cleared');
  }
}

export default new MessageHandler(); 