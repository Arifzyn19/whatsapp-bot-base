/**
 * Konfigurasi dan setup Baileys WhatsApp client
 * Multi-device support dengan session management
 */

import {
  default as makeWASocket,
  DisconnectReason,
  useMultiFileAuthState,
  jidNormalizedUser,
  proto,
  getContentType,
  downloadMediaMessage,
  fetchLatestBaileysVersion
} from 'baileys';
import { makeInMemoryStore } from '@rodrigogs/baileys-store';
import { Boom } from '@hapi/boom';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import { existsSync, mkdirSync } from 'fs';
import settings from '../config/settings.js';
import logger from './logger.js';

class BaileysClient {
  constructor() {
    this.sock = null;
    this.store = null;
    this.qrCode = null;
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    
    this.setupDirectories();
    this.setupStore();
  }

  /**
   * Setup direktori yang diperlukan
   */
  setupDirectories() {
    const dirs = [settings.session.path, './logs/', './temp/'];
    dirs.forEach(dir => {
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
    });
  }

  /**
   * Setup store untuk menyimpan data session
   */
  setupStore() {
    this.store = makeInMemoryStore({
      logger: pino().child({ level: 'silent', stream: 'store' })
    });

    this.store?.readFromFile('./sessions/baileys_store.json');
    
    // Save store setiap 10 detik
    setInterval(() => {
      this.store?.writeToFile('./sessions/baileys_store.json');
    }, 10_000);
  }

  /**
   * Inisialisasi koneksi WhatsApp
   */
  async connect() {
    try {
      const { state, saveCreds } = await useMultiFileAuthState(settings.session.path);
      const { version, isLatest } = await fetchLatestBaileysVersion();
      
      logger.info(`Using WA v${version.join('.')}, isLatest: ${isLatest}`);

      this.sock = makeWASocket({
        version,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        auth: state,
        browser: ['WhatsApp Bot', 'Chrome', '1.0.0'],
        markOnlineOnConnect: true,
        generateHighQualityLinkPreview: true,
        getMessage: async (key) => {
          if (this.store) {
            const msg = await this.store.loadMessage(key.remoteJid, key.id);
            return msg?.message || undefined;
          }
          return proto.Message.fromObject({});
        },
        // Konfigurasi multi-device
        options: {
          keepAliveIntervalMs: 30000,
          defaultQueryTimeoutMs: 60000,
          connectTimeoutMs: 60000
        }
      });

      // Bind store ke socket
      this.store?.bind(this.sock.ev);

      // Setup event handlers
      this.setupEventHandlers(saveCreds);
      
      return this.sock;
    } catch (error) {
      logger.error('Failed to connect:', error);
      throw error;
    }
  }

  /**
   * Setup event handlers untuk Baileys
   */
  setupEventHandlers(saveCreds) {
    // Connection update handler
    this.sock.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;
      
      if (qr) {
        this.qrCode = qr;
        qrcode.generate(qr, { small: true });
        logger.info('QR Code generated! Scan with WhatsApp.');
      }

      if (connection === 'close') {
        /** @type {import('@hapi/boom').Boom | undefined} */
        const error = lastDisconnect?.error;
        const shouldReconnect = error?.output?.statusCode !== DisconnectReason.loggedOut;

        logger.warn(`Connection closed due to ${lastDisconnect?.error}`);
        
        if (shouldReconnect && this.reconnectAttempts < this.maxReconnectAttempts) {
          this.reconnectAttempts++;
          logger.info(`Reconnecting... Attempt ${this.reconnectAttempts}`);
          setTimeout(() => this.connect(), 3000);
        } else {
          logger.error('Max reconnection attempts reached or logged out');
          this.isConnected = false;
        }
      } else if (connection === 'open') {
        logger.info('WhatsApp connection opened successfully');
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.qrCode = null;
      }
    });

    // Credentials update handler
    this.sock.ev.on('creds.update', saveCreds);

    // Messages upsert handler
    this.sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      
      for (const msg of messages) {
        if (msg.key.fromMe) continue;
        
        // Emit ke message handler
        this.sock.ev.emit('message.new', msg);
      }
    });

    // Presence update handler
    this.sock.ev.on('presence.update', ({ id, presences }) => {
      logger.debug(`Presence update for ${id}:`, presences);
    });

    // Group participants update handler
    this.sock.ev.on('group-participants.update', ({ id, participants, action }) => {
      logger.info(`Group ${id}: ${action} - ${participants.join(', ')}`);
      this.sock.ev.emit('group.participants.update', { id, participants, action });
    });

    // Call handler
    this.sock.ev.on('call', async (calls) => {
      for (const call of calls) {
        if (call.status === 'offer') {
          // Emit ke call handler
          this.sock.ev.emit('call.offer', call);
        }
      }
    });
  }

  /**
   * Send message dengan berbagai format
   */
  async sendMessage(jid, content, options = {}) {
    if (!this.isConnected) {
      throw new Error('WhatsApp not connected');
    }

    try {
      if (typeof content === 'string') {
        return await this.sock.sendMessage(jid, { text: content }, options);
      } else {
        return await this.sock.sendMessage(jid, content, options);
      }
    } catch (error) {
      logger.error(`Failed to send message to ${jid}:`, error);
      throw error;
    }
  }

  /**
   * Send text message
   */
  async sendText(jid, text, options = {}) {
    return await this.sendMessage(jid, { text }, options);
  }

  /**
   * Send image message
   */
  async sendImage(jid, image, caption = '', options = {}) {
    return await this.sendMessage(jid, { 
      image, 
      caption 
    }, options);
  }

  /**
   * Send video message
   */
  async sendVideo(jid, video, caption = '', options = {}) {
    return await this.sendMessage(jid, { 
      video, 
      caption 
    }, options);
  }

  /**
   * Send audio message
   */
  async sendAudio(jid, audio, options = {}) {
    return await this.sendMessage(jid, { 
      audio, 
      mimetype: 'audio/mp4' 
    }, options);
  }

  /**
   * Send document message
   */
  async sendDocument(jid, document, filename, mimetype, options = {}) {
    return await this.sendMessage(jid, { 
      document, 
      fileName: filename, 
      mimetype 
    }, options);
  }

  /**
   * Send sticker message
   */
  async sendSticker(jid, sticker, options = {}) {
    return await this.sendMessage(jid, { sticker }, options);
  }

  /**
   * Send location message
   */
  async sendLocation(jid, latitude, longitude, options = {}) {
    return await this.sendMessage(jid, {
      location: { 
        degreesLatitude: latitude, 
        degreesLongitude: longitude 
      }
    }, options);
  }

  /**
   * Send contact message
   */
  async sendContact(jid, contacts, options = {}) {
    return await this.sendMessage(jid, { 
      contacts: { 
        displayName: contacts[0].displayName, 
        contacts 
      } 
    }, options);
  }

  /**
   * Reply to message
   */
  async reply(jid, text, quoted, options = {}) {
    return await this.sendMessage(jid, { text }, { 
      quoted, 
      ...options 
    });
  }

  /**
   * React to message
   */
  async react(jid, emoji, key) {
    return await this.sendMessage(jid, {
      react: {
        text: emoji,
        key
      }
    });
  }

  /**
   * Download media from message
   */
  async downloadMedia(message, filename = null) {
    try {
      const buffer = await downloadMediaMessage(
        message,
        'buffer',
        {},
        { 
          logger: pino({ level: 'silent' }),
          reuploadRequest: this.sock.updateMediaMessage
        }
      );
      
      return buffer;
    } catch (error) {
      logger.error('Failed to download media:', error);
      throw error;
    }
  }

  /**
   * Get message type
   */
  getMessageType(message) {
    return getContentType(message.message);
  }

  /**
   * Check if user is admin in group
   */
  async isAdmin(jid, userJid) {
    try {
      const groupMetadata = await this.sock.groupMetadata(jid);
      const participant = groupMetadata.participants.find(p => p.id === userJid);
      return participant?.admin === 'admin' || participant?.admin === 'superadmin';
    } catch (error) {
      logger.error('Failed to check admin status:', error);
      return false;
    }
  }

  /**
   * Get group metadata
   */
  async getGroupMetadata(jid) {
    try {
      return await this.sock.groupMetadata(jid);
    } catch (error) {
      logger.error('Failed to get group metadata:', error);
      return null;
    }
  }

  /**
   * Add participant to group
   */
  async addParticipant(jid, participants) {
    try {
      return await this.sock.groupParticipantsUpdate(jid, participants, 'add');
    } catch (error) {
      logger.error('Failed to add participant:', error);
      throw error;
    }
  }

  /**
   * Remove participant from group
   */
  async removeParticipant(jid, participants) {
    try {
      return await this.sock.groupParticipantsUpdate(jid, participants, 'remove');
    } catch (error) {
      logger.error('Failed to remove participant:', error);
      throw error;
    }
  }

  /**
   * Promote participant to admin
   */
  async promoteParticipant(jid, participants) {
    try {
      return await this.sock.groupParticipantsUpdate(jid, participants, 'promote');
    } catch (error) {
      logger.error('Failed to promote participant:', error);
      throw error;
    }
  }

  /**
   * Demote admin to participant
   */
  async demoteParticipant(jid, participants) {
    try {
      return await this.sock.groupParticipantsUpdate(jid, participants, 'demote');
    } catch (error) {
      logger.error('Failed to demote participant:', error);
      throw error;
    }
  }

  /**
   * Update group settings
   */
  async updateGroupSettings(jid, setting) {
    try {
      return await this.sock.groupSettingUpdate(jid, setting);
    } catch (error) {
      logger.error('Failed to update group settings:', error);
      throw error;
    }
  }

  /**
   * Update group subject
   */
  async updateGroupSubject(jid, subject) {
    try {
      return await this.sock.groupUpdateSubject(jid, subject);
    } catch (error) {
      logger.error('Failed to update group subject:', error);
      throw error;
    }
  }

  /**
   * Update group description
   */
  async updateGroupDescription(jid, description) {
    try {
      return await this.sock.groupUpdateDescription(jid, description);
    } catch (error) {
      logger.error('Failed to update group description:', error);
      throw error;
    }
  }

  /**
   * Set presence (typing, available, etc.)
   */
  async sendPresenceUpdate(presence, jid) {
    try {
      await this.sock.sendPresenceUpdate(presence, jid);
    } catch (error) {
      logger.error('Failed to send presence update:', error);
    }
  }

  /**
   * Mark message as read
   */
  async readMessages(keys) {
    try {
      await this.sock.readMessages(keys);
    } catch (error) {
      logger.error('Failed to read messages:', error);
    }
  }

  /**
   * Block user
   */
  async blockUser(jid) {
    try {
      await this.sock.updateBlockStatus(jid, 'block');
    } catch (error) {
      logger.error('Failed to block user:', error);
      throw error;
    }
  }

  /**
   * Unblock user
   */
  async unblockUser(jid) {
    try {
      await this.sock.updateBlockStatus(jid, 'unblock');
    } catch (error) {
      logger.error('Failed to unblock user:', error);
      throw error;
    }
  }

  /**
   * Get profile picture URL
   */
  async getProfilePicture(jid) {
    try {
      return await this.sock.profilePictureUrl(jid, 'image');
    } catch (error) {
      return null;
    }
  }

  /**
   * Update profile picture
   */
  async updateProfilePicture(jid, media) {
    try {
      return await this.sock.updateProfilePicture(jid, media);
    } catch (error) {
      logger.error('Failed to update profile picture:', error);
      throw error;
    }
  }

  /**
   * Get user status
   */
  async getUserStatus(jid) {
    try {
      return await this.sock.fetchStatus(jid);
    } catch (error) {
      logger.error('Failed to get user status:', error);
      return null;
    }
  }

  /**
   * Close connection
   */
  async close() {
    if (this.sock) {
      this.sock.ev.removeAllListeners();
      this.sock.end();
      this.isConnected = false;
      logger.info('WhatsApp connection closed');
    }
  }

  /**
   * Get connection state
   */
  getConnectionState() {
    return {
      connected: this.isConnected,
      qrCode: this.qrCode,
      reconnectAttempts: this.reconnectAttempts
    };
  }
}

export default BaileysClient; 