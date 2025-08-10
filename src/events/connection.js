/**
 * Event: Connection Updates
 * Handle koneksi WhatsApp dan reconnection logic
 */

import logger from '../lib/logger.js';
import func from '../lib/func.js';
import settings from '../config/settings.js';

export default {
  name: 'connection.update',
  description: 'Handle WhatsApp connection updates',
  category: 'system',
  
  async execute(sock, update) {
    const { connection, lastDisconnect, qr } = update;
    
    try {
      if (qr) {
        logger.info('📱 QR Code received - please scan with WhatsApp');
        console.log('\n' + func.colorText('📱 Scan QR Code dengan WhatsApp Anda!', 'cyan'));
      }

      if (connection === 'connecting') {
        logger.info('🔄 Connecting to WhatsApp...');
        console.log(func.colorText('🔄 Menghubungkan ke WhatsApp...', 'yellow'));
      }

      if (connection === 'open') {
        logger.info('✅ WhatsApp connection established');
        console.log(func.colorText('✅ Terhubung ke WhatsApp!', 'green'));
        
        // Send connection notification to owner
        await this.notifyOwnerConnection(sock, true);
        
        // Log system info
        const systemInfo = func.getSystemInfo();
        logger.logSystem('connection_established', {
          timestamp: new Date(),
          memory: systemInfo.memory,
          uptime: systemInfo.uptime
        });
      }

      if (connection === 'close') {
        const reason = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = reason !== 401; // 401 = logged out
        
        logger.warn(`🔌 Connection closed - Reason: ${reason}`);
        console.log(func.colorText(`🔌 Koneksi terputus - Alasan: ${reason}`, 'red'));
        
        if (shouldReconnect) {
          logger.info('🔄 Attempting to reconnect...');
          console.log(func.colorText('🔄 Mencoba menghubungkan kembali...', 'yellow'));
        } else {
          logger.error('❌ Bot logged out - please restart and scan QR again');
          console.log(func.colorText('❌ Bot logout - restart dan scan QR lagi', 'red'));
          
          // Notify owner about logout
          await this.notifyOwnerConnection(sock, false, 'Bot logged out');
        }
        
        // Log disconnect event
        logger.logSystem('connection_closed', {
          reason,
          shouldReconnect,
          timestamp: new Date()
        });
      }

    } catch (error) {
      logger.error('Connection event error:', error.message);
    }
  },
  
  async notifyOwnerConnection(sock, connected, message = null) {
    try {
      const ownerJid = settings.owner.number + '@s.whatsapp.net';
      
      let notification;
      if (connected) {
        notification = '🟢 *BOT ONLINE*\n\n';
        notification += `✅ Bot berhasil terhubung ke WhatsApp\n`;
        notification += `📅 Waktu: ${func.formatTime()}\n`;
        notification += `🤖 Bot: ${settings.bot.name} v${settings.bot.version}\n`;
        notification += `💾 Memory: ${func.getSystemInfo().memory.heapUsed}\n`;
        notification += `\n_Bot siap digunakan!_ 🚀`;
      } else {
        notification = '🔴 *BOT OFFLINE*\n\n';
        notification += `❌ Bot terputus dari WhatsApp\n`;
        notification += `📅 Waktu: ${func.formatTime()}\n`;
        if (message) {
          notification += `💬 Pesan: ${message}\n`;
        }
        notification += `\n_Silakan restart bot jika diperlukan._`;
      }
      
      await sock.sendMessage(ownerJid, { text: notification });
    } catch (error) {
      logger.debug('Failed to notify owner:', error.message);
    }
  }
}; 