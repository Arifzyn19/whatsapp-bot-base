/**
 * Command: Menu
 * Menampilkan daftar semua command yang tersedia
 */

import commandHandler from '../../handlers/commands.js';
import settings from '../../config/settings.js';
import func from '../../lib/func.js';
import database from '../../config/database.js';

export default {
  name: 'menu',
  description: 'Tampilkan daftar command',
  usage: 'menu [kategori]',
  example: '!menu\n!menu fun',
  category: 'tools',
  aliases: ['help', 'commands', 'cmd'],
  
  async execute({ message, sock, args, reply, react, user, isGroup }) {
    await react('📚');
    
    try {
      // Get user data untuk personalisasi
      const userData = await database.getUser(user);
      const specificCategory = args[0]?.toLowerCase();
      
      if (specificCategory) {
        // Show specific category
        await this.showCategoryMenu(specificCategory, message, sock, reply);
      } else {
        // Show full menu
        await this.showFullMenu(userData, message, sock, reply, isGroup);
      }
      
    } catch (error) {
      await react('❌');
      await reply(`❌ Error: ${error.message}`);
    }
  },
  
  async showFullMenu(userData, message, sock, reply, isGroup) {
    const allCommands = commandHandler.getAllCommands();
    const categories = [...new Set(allCommands.map(cmd => cmd.category))].sort();
    
    let menu = '📚 *MENU COMMAND BOT*\n\n';
    
    // Bot info
    menu += `🤖 *Bot:* ${settings.bot.name}\n`;
    menu += `👤 *User:* ${userData.name || 'Anonymous'}\n`;
    menu += `📊 *Level:* ${userData.level} (${userData.exp} XP)\n`;
    menu += `📱 *Chat:* ${isGroup ? 'Group' : 'Private'}\n`;
    menu += `⏰ *Time:* ${func.formatTime()}\n\n`;
    
    // Prefix info
    menu += `*Prefix:* ${settings.prefix.multi.join(', ')}\n`;
    menu += `*Total Commands:* ${allCommands.length}\n\n`;
    
    // Categories
    menu += '📂 *KATEGORI COMMAND*\n\n';
    
    for (const category of categories) {
      const categoryCommands = commandHandler.getCommandsByCategory(category);
      const emoji = this.getCategoryEmoji(category);
      
      menu += `${emoji} *${func.titleCase(category)}* (${categoryCommands.length})\n`;
      
      // Show first few commands
      const preview = categoryCommands.slice(0, 3).map(cmd => cmd.name).join(', ');
      menu += `   ${preview}${categoryCommands.length > 3 ? '...' : ''}\n\n`;
    }
    
    menu += `💡 *Tips:*\n`;
    menu += `• Ketik *${settings.prefix.single}menu <kategori>* untuk melihat command spesifik\n`;
    menu += `• Ketik *${settings.prefix.single}help <command>* untuk detail command\n`;
    menu += `• Contoh: *${settings.prefix.single}menu fun*\n\n`;
    
    menu += `📞 *Support:* wa.me/${settings.owner.number}`;
    
    await reply(menu);
  },
  
  async showCategoryMenu(category, message, sock, reply) {
    const categoryCommands = commandHandler.getCommandsByCategory(category);
    
    if (categoryCommands.length === 0) {
      const availableCategories = [...new Set(
        commandHandler.getAllCommands().map(cmd => cmd.category)
      )].sort();
      
      let response = `❌ Kategori *${category}* tidak ditemukan.\n\n`;
      response += `📂 *Kategori yang tersedia:*\n`;
      response += availableCategories.map(cat => `• ${func.titleCase(cat)}`).join('\n');
      
      await reply(response);
      return;
    }
    
    const emoji = this.getCategoryEmoji(category);
    let menu = `${emoji} *${func.titleCase(category).toUpperCase()} COMMANDS*\n\n`;
    
    menu += `📊 *Total:* ${categoryCommands.length} commands\n`;
    menu += `🔧 *Prefix:* ${settings.prefix.multi.join(', ')}\n\n`;
    
    // Group commands by type if needed
    for (const cmd of categoryCommands) {
      const usage = cmd.usage || `${settings.prefix.single}${cmd.name}`;
      const status = this.getCommandStatus(cmd);
      
      menu += `${status} *${cmd.name}*\n`;
      menu += `   📝 ${cmd.description}\n`;
      menu += `   💠 ${usage}\n`;
      
      if (cmd.aliases && cmd.aliases.length > 0) {
        menu += `   🔄 Alias: ${cmd.aliases.join(', ')}\n`;
      }
      
      menu += '\n';
    }
    
    menu += `💡 Ketik *${settings.prefix.single}help <command>* untuk detail lengkap`;
    
    await reply(menu);
  },
  
  getCategoryEmoji(category) {
    const emojis = {
      'fun': '🎉',
      'tools': '🛠️',
      'owner': '👑',
      'admin': '👨‍💼',
      'anime': '🎌',
      'downloader': '📥',
      'ai': '🤖',
      'game': '🎮',
      'image': '🖼️',
      'sticker': '😄',
      'group': '👥',
      'info': 'ℹ️',
      'misc': '📂'
    };
    
    return emojis[category] || '📂';
  },
  
  getCommandStatus(cmd) {
    if (cmd.ownerOnly) return '👑';
    if (cmd.adminOnly) return '👨‍💼';
    if (cmd.groupOnly) return '👥';
    if (cmd.privateOnly) return '💬';
    return '📌';
  }
}; 