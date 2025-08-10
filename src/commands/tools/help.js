/**
 * Command: Help
 * Menampilkan detail informasi command tertentu
 */

import commandHandler from '../../handlers/commands.js';
import settings from '../../config/settings.js';
import func from '../../lib/func.js';

export default {
  name: 'help',
  description: 'Tampilkan informasi detail command',
  usage: 'help <command>',
  example: '!help ping\n!help menu',
  category: 'tools',
  aliases: ['info', 'detail'],
  
  async execute({ args, reply, react }) {
    await react('ℹ️');
    
    try {
      if (args.length === 0) {
        await reply(`❓ Masukkan nama command yang ingin dicari informasinya.\n\nContoh: *${settings.prefix.single}help ping*`);
        return;
      }
      
      const commandName = args[0].toLowerCase();
      const commandInfo = commandHandler.getCommandHelp(commandName);
      
      if (!commandInfo) {
        // Cari command yang mirip
        const allCommands = commandHandler.getAllCommands();
        const suggestions = this.findSimilarCommands(commandName, allCommands);
        
        let response = `❌ Command *${commandName}* tidak ditemukan.`;
        
        if (suggestions.length > 0) {
          response += `\n\n🔍 *Mungkin maksud kamu:*\n`;
          suggestions.forEach((cmd, index) => {
            response += `${index + 1}. ${settings.prefix.single}${cmd}\n`;
          });
        }
        
        response += `\n💡 Ketik *${settings.prefix.single}menu* untuk melihat semua command.`;
        await reply(response);
        return;
      }
      
      await this.showCommandHelp(commandInfo, reply);
      
    } catch (error) {
      await react('❌');
      await reply(`❌ Error: ${error.message}`);
    }
  },
  
  async showCommandHelp(commandInfo, reply) {
    let help = `ℹ️ *INFORMASI COMMAND*\n\n`;
    
    // Basic info
    help += `📌 *Nama:* ${commandInfo.name}\n`;
    help += `📝 *Deskripsi:* ${commandInfo.description}\n`;
    help += `📂 *Kategori:* ${func.titleCase(commandInfo.category)}\n`;
    
    // Usage
    help += `\n💠 *Penggunaan:*\n`;
    help += `\`\`\`${commandInfo.usage}\`\`\`\n`;
    
    // Example
    if (commandInfo.example) {
      help += `📋 *Contoh:*\n`;
      const examples = commandInfo.example.split('\n');
      examples.forEach(example => {
        help += `\`${example.trim()}\`\n`;
      });
      help += '\n';
    }
    
    // Aliases
    if (commandInfo.aliases && commandInfo.aliases.length > 0) {
      help += `🔄 *Alias:* ${commandInfo.aliases.join(', ')}\n`;
    }
    
    // Permissions & Restrictions
    const restrictions = [];
    if (commandInfo.ownerOnly) restrictions.push('👑 Owner Only');
    if (commandInfo.adminOnly) restrictions.push('👨‍💼 Admin Only');
    if (commandInfo.groupOnly) restrictions.push('👥 Group Only');
    if (commandInfo.privateOnly) restrictions.push('💬 Private Only');
    
    if (restrictions.length > 0) {
      help += `\n🔒 *Pembatasan:*\n`;
      restrictions.forEach(restriction => {
        help += `• ${restriction}\n`;
      });
    }
    
    // Additional info
    help += `\n📊 *Info Tambahan:*\n`;
    help += `• Prefix yang bisa digunakan: ${settings.prefix.multi.join(', ')}\n`;
    help += `• Cooldown: ${func.formatDuration(settings.limits.commandCooldown)}\n`;
    
    await reply(help);
  },
  
  findSimilarCommands(input, allCommands, maxSuggestions = 3) {
    const suggestions = [];
    
    for (const command of allCommands) {
      // Check exact match in aliases
      if (command.aliases && command.aliases.includes(input)) {
        suggestions.unshift(command.name); // Add to beginning
        continue;
      }
      
      // Check name similarity
      const distance = this.levenshteinDistance(input, command.name);
      const similarity = 1 - (distance / Math.max(input.length, command.name.length));
      
      if (similarity >= 0.4) {
        suggestions.push(command.name);
      }
    }
    
    // Remove duplicates and limit results
    return [...new Set(suggestions)].slice(0, maxSuggestions);
  },
  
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
}; 