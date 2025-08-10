/**
 * Command: Ping
 * Mengecek response time bot dan informasi sistem
 */

import func from '../../lib/func.js';
import settings from '../../config/settings.js';

export default {
  name: 'ping',
  description: 'Cek response time dan status bot',
  usage: 'ping',
  example: '!ping',
  category: 'tools',
  aliases: ['p', 'speed', 'test'],
  
  async execute({ message, sock, reply, react }) {
    const startTime = Date.now();
    
    // React dengan loading emoji
    await react('⏱️');
    
    try {
      // Send initial response
      const msg = await reply('🏃‍♂️ Mengecek ping...');
      
      const endTime = Date.now();
      const responseTime = endTime - startTime;
      
      // Get system info
      const systemInfo = func.getSystemInfo();
      const uptime = func.formatDuration(process.uptime() * 1000);
      
      // Format response
      let response = '🏓 *PONG!*\n\n';
      response += `⚡ *Response Time:* ${responseTime}ms\n`;
      response += `⏰ *Uptime:* ${uptime}\n`;
      response += `🖥️ *OS:* ${systemInfo.os} ${systemInfo.arch}\n`;
      response += `📟 *Node.js:* ${systemInfo.nodeVersion}\n`;
      response += `💾 *Memory Usage:*\n`;
      response += `   • RSS: ${systemInfo.memory.rss}\n`;
      response += `   • Heap: ${systemInfo.memory.heapUsed}\n`;
      response += `🤖 *Bot:* ${settings.bot.name} v${settings.bot.version}\n`;
      response += `📅 *Time:* ${func.formatTime()}`;
      
      // Determine ping quality
      let quality = '';
      if (responseTime < 100) {
        quality = '🟢 Excellent';
        await react('🟢');
      } else if (responseTime < 300) {
        quality = '🟡 Good';
        await react('🟡');
      } else if (responseTime < 500) {
        quality = '🟠 Fair';
        await react('🟠');
      } else {
        quality = '🔴 Poor';
        await react('🔴');
      }
      
      response += `\n\n📊 *Quality:* ${quality}`;
      
      // Edit the initial message dengan hasil
      await sock.sendMessage(message.key.remoteJid, {
        text: response,
        edit: msg.key
      });
      
    } catch (error) {
      await react('❌');
      await reply(`❌ Error: ${error.message}`);
    }
  }
}; 