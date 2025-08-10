/**
 * Event: Call Handler
 * Handle incoming calls - auto reject dan notify
 */

import logger from '../lib/logger.js';
import func from '../lib/func.js';
import settings from '../config/settings.js';

export default {
  name: 'call',
  description: 'Handle incoming calls',
  category: 'system',
  
  async execute(sock, calls) {
    try {
      for (const call of calls) {
        if (call.status === 'offer') {
          await this.handleIncomingCall(sock, call);
        }
      }
    } catch (error) {
      logger.error('Call event error:', error.message);
    }
  },
  
  async handleIncomingCall(sock, call) {
    try {
      const callerId = call.from;
      const isOwner = callerId.includes(settings.owner.number);
      
      logger.logBaileys('incoming_call', {
        from: func.formatPhone(callerId),
        isOwner,
        timestamp: new Date()
      });
      
  async handleIncomingCall(sock, call) {
    try {
      const callerId = call.from;
      const isOwner = callerId.includes(settings.owner.number);
      
      logger.logBaileys('incoming_call', {
        from: func.formatPhone(callerId),
        isOwner,
        timestamp: new Date()
      });
      
      if (!isOwner) {
        // Auto reject call dari non-owner
        await sock.rejectCall(call.id, call.from);
        
        // Send notification ke caller
        const rejectMsg = '📞 *PANGGILAN DITOLAK*\n\n';
        const notification = rejectMsg +
          '❌ Maaf, bot tidak bisa menerima panggilan\n' +
          '💬 Silakan kirim pesan text saja\n' +
          '🤖 Ketik *!menu* untuk melihat command yang tersedia\n\n' +
          '_Terima kasih atas pengertiannya!_ 🙏';
        
        await sock.sendMessage(callerId, { text: notification });
        
        // Notify owner tentang rejected call
        await this.notifyOwnerCall(sock, call, 'rejected');
        
        logger.info(`📞 Call rejected from ${func.formatPhone(callerId)}`);
        
      } else {
        // Owner call - just notify, don't auto reject
        await this.notifyOwnerCall(sock, call, 'received');
        logger.info(`📞 Call received from owner: ${func.formatPhone(callerId)}`);
      }
      
    } catch (error) {
      logger.error('Handle incoming call error:', error.message);
    }
  },
  
  async notifyOwnerCall(sock, call, action) {
    try {
      const ownerJid = settings.owner.number + '@s.whatsapp.net';
      const callerNumber = func.formatPhone(call.from);
      
      let notification = '📞 *CALL NOTIFICATION*\n\n';
      
      if (action === 'rejected') {
        notification += '❌ *Call Rejected*\n';
        notification += `📱 From: ${callerNumber}\n`;
        notification += `⏰ Time: ${func.formatTime()}\n`;
        notification += `🔧 Action: Auto rejected (non-owner)\n\n`;
        notification += '_Call otomatis ditolak dan user diberi notifikasi._';
      } else if (action === 'received') {
        notification += '📞 *Incoming Call*\n';
        notification += `📱 From: Owner (${callerNumber})\n`;
        notification += `⏰ Time: ${func.formatTime()}\n`;
        notification += `🔧 Action: Not auto-rejected\n\n`;
        notification += '_Owner call detected - tidak ditolak otomatis._';
      }
      
      await sock.sendMessage(ownerJid, { text: notification });
      
    } catch (error) {
      logger.debug('Failed to notify owner about call:', error.message);
    }
  }
}; 