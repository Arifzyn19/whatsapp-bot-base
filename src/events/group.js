/**
 * Event: Group Participants Update
 * Handle member join, leave, promote, demote di grup
 */

import logger from '../lib/logger.js';
import func from '../lib/func.js';
import database from '../config/database.js';
import settings from '../config/settings.js';

export default {
  name: 'group-participants.update',
  description: 'Handle group member changes',
  category: 'group',
  
  async execute(sock, { id, participants, action }) {
    try {
      // Get chat settings
      const chatData = await database.getChat(id);
      
      logger.logBaileys('group-participants.update', {
        group: id,
        participants: participants.length,
        action
      });
      
      switch (action) {
        case 'add':
          await this.handleMemberJoin(sock, id, participants, chatData);
          break;
          
        case 'remove':
          await this.handleMemberLeave(sock, id, participants, chatData);
          break;
          
        case 'promote':
          await this.handleMemberPromote(sock, id, participants, chatData);
          break;
          
        case 'demote':
          await this.handleMemberDemote(sock, id, participants, chatData);
          break;
      }
      
    } catch (error) {
      logger.error('Group participants update error:', error.message);
    }
  },
  
  async handleMemberJoin(sock, groupId, participants, chatData) {
    try {
      // Skip jika welcome message dinonaktifkan
      if (!chatData.welcome || !settings.features.welcomeMessage) {
        return;
      }
      
      const groupMetadata = await sock.getGroupMetadata(groupId);
      
      for (const participant of participants) {
        // Update user data
        await database.updateUser(participant, {
          lastActive: new Date()
        });
        
        // Create welcome message
        let welcomeMsg = '👋 *SELAMAT DATANG!*\n\n';
        welcomeMsg += `🎉 Halo @${participant.split('@')[0]}!\n`;
        welcomeMsg += `📱 Selamat bergabung di grup *${groupMetadata.subject}*\n\n`;
        welcomeMsg += `👥 Kamu adalah member ke-${groupMetadata.participants.length}\n`;
        welcomeMsg += `📋 Silakan baca deskripsi grup\n`;
        welcomeMsg += `🤖 Ketik *${settings.prefix.single}menu* untuk melihat command bot\n\n`;
        welcomeMsg += `_Enjoy your stay!_ ✨`;
        
        await sock.sendMessage(groupId, {
          text: welcomeMsg,
          mentions: [participant]
        });
        
        // Welcome image (optional)
        await this.sendWelcomeImage(sock, groupId, participant, groupMetadata);
      }
      
    } catch (error) {
      logger.error('Handle member join error:', error.message);
    }
  },
  
  async handleMemberLeave(sock, groupId, participants, chatData) {
    try {
      // Skip jika welcome message dinonaktifkan
      if (!chatData.welcome || !settings.features.welcomeMessage) {
        return;
      }
      
      const groupMetadata = await sock.getGroupMetadata(groupId);
      
      for (const participant of participants) {
        let leaveMsg = '👋 *SAMPAI JUMPA!*\n\n';
        leaveMsg += `😢 @${participant.split('@')[0]} telah meninggalkan grup\n`;
        leaveMsg += `📱 Grup: *${groupMetadata.subject}*\n`;
        leaveMsg += `👥 Sisa member: ${groupMetadata.participants.length}\n\n`;
        leaveMsg += `_Semoga kita bisa bertemu lagi!_ 🌟`;
        
        await sock.sendMessage(groupId, {
          text: leaveMsg,
          mentions: [participant]
        });
      }
      
    } catch (error) {
      logger.error('Handle member leave error:', error.message);
    }
  },
  
  async handleMemberPromote(sock, groupId, participants, chatData) {
    try {
      const groupMetadata = await sock.getGroupMetadata(groupId);
      
      for (const participant of participants) {
        let promoteMsg = '👑 *PROMOTE NOTIFICATION*\n\n';
        promoteMsg += `🎉 Selamat @${participant.split('@')[0]}!\n`;
        promoteMsg += `⬆️ Kamu dipromosikan menjadi admin grup\n`;
        promoteMsg += `📱 Grup: *${groupMetadata.subject}*\n\n`;
        promoteMsg += `💪 Semoga bisa membantu mengelola grup dengan baik!`;
        
        await sock.sendMessage(groupId, {
          text: promoteMsg,
          mentions: [participant]
        });
      }
      
    } catch (error) {
      logger.error('Handle member promote error:', error.message);
    }
  },
  
  async handleMemberDemote(sock, groupId, participants, chatData) {
    try {
      const groupMetadata = await sock.getGroupMetadata(groupId);
      
      for (const participant of participants) {
        let demoteMsg = '📉 *DEMOTE NOTIFICATION*\n\n';
        demoteMsg += `@${participant.split('@')[0]} tidak lagi admin grup\n`;
        demoteMsg += `⬇️ Status admin telah dicabut\n`;
        demoteMsg += `📱 Grup: *${groupMetadata.subject}*\n\n`;
        demoteMsg += `👥 Tetap semangat sebagai member!`;
        
        await sock.sendMessage(groupId, {
          text: demoteMsg,
          mentions: [participant]
        });
      }
      
    } catch (error) {
      logger.error('Handle member demote error:', error.message);
    }
  },
  
  async sendWelcomeImage(sock, groupId, participant, groupMetadata) {
    try {
      // Optional: Generate welcome image atau gunakan gambar welcome default
      // Ini placeholder untuk implementasi welcome image
      
      const welcomeImages = [
        'https://i.imgur.com/welcome1.jpg',
        'https://i.imgur.com/welcome2.jpg',
        'https://i.imgur.com/welcome3.jpg'
      ];
      
      const randomImage = func.pickRandom(welcomeImages);
      
      // Uncomment jika ingin mengirim welcome image
      /*
      const imageBuffer = await func.fetchBuffer(randomImage);
      
      await sock.sendMessage(groupId, {
        image: imageBuffer,
        caption: `Welcome to ${groupMetadata.subject}! 🎉`,
        mentions: [participant]
      });
      */
      
    } catch (error) {
      logger.debug('Send welcome image error:', error.message);
    }
  }
}; 