/**
 * Manajemen Database dengan MongoDB dan fallback ke JSON
 * Mendukung auto-fallback jika MongoDB tidak tersedia
 */

import mongoose from 'mongoose';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import settings from './settings.js';
import logger from '../lib/logger.js';

class Database { 
  constructor() {
    this.type = 'json'; // 'mongodb' atau 'json'
    this.data = new Map();
    this.jsonPath = './src/database/';
    this.isReady = false;
    
    this.init();
  }

  /**
   * Inisialisasi database
   */
  async init() {
    try {
      // Coba koneksi MongoDB terlebih dahulu
      if (settings.database.mongodb.uri && settings.database.mongodb.uri !== "mongodb://localhost:27017/whatsapp-bot") {
        await this.connectMongoDB();
      } else {
        throw new Error('MongoDB URI not configured, using JSON fallback');
      }
    } catch (error) {
      logger.warn(`MongoDB connection failed: ${error.message}`);
      logger.info('Switching to JSON file database...');
      this.initJSONDatabase();
    }
  }

  /**
   * Koneksi ke MongoDB
   */
  async connectMongoDB() {
    await mongoose.connect(settings.database.mongodb.uri, settings.database.mongodb.options);
    this.type = 'mongodb';
    logger.info('Connected to MongoDB successfully');
    
    // Setup MongoDB schemas
    this.setupSchemas();
    this.isReady = true;
  }

  /**
   * Setup MongoDB Schemas
   */
  setupSchemas() {
    // User Schema
    const userSchema = new mongoose.Schema({
      jid: { type: String, unique: true, required: true },
      name: String,
      premium: { type: Boolean, default: false },
      banned: { type: Boolean, default: false },
      limit: { type: Number, default: 50 },
      exp: { type: Number, default: 0 },
      level: { type: Number, default: 1 },
      registered: { type: Boolean, default: false },
      regTime: Date,
      lastActive: { type: Date, default: Date.now }
    });

    // Chat Schema
    const chatSchema = new mongoose.Schema({
      jid: { type: String, unique: true, required: true },
      welcome: { type: Boolean, default: true },
      antilink: { type: Boolean, default: false },
      mute: { type: Boolean, default: false },
      lastActive: { type: Date, default: Date.now }
    });

    // Store Schema untuk session data
    const storeSchema = new mongoose.Schema({
      key: { type: String, unique: true, required: true },
      data: mongoose.Schema.Types.Mixed,
      createdAt: { type: Date, default: Date.now },
      updatedAt: { type: Date, default: Date.now }
    });

    this.User = mongoose.model('User', userSchema);
    this.Chat = mongoose.model('Chat', chatSchema);
    this.Store = mongoose.model('Store', storeSchema);
  }

  /**
   * Inisialisasi JSON Database
   */
  initJSONDatabase() {
    this.type = 'json';
    
    // Buat direktori jika belum ada
    if (!existsSync(this.jsonPath)) {
      mkdirSync(this.jsonPath, { recursive: true });
    }

    // Load existing JSON files
    this.loadJSONFiles();
    this.isReady = true;
    logger.info('JSON database initialized');
  }

  /**
   * Load file JSON ke memory
   */
  loadJSONFiles() {
    const files = ['users.json', 'chats.json', 'store.json'];
    
    files.forEach(file => {
      const filePath = join(this.jsonPath, file);
      const key = file.replace('.json', '');
      
      try {
        if (existsSync(filePath)) {
          const data = JSON.parse(readFileSync(filePath, 'utf8'));
          this.data.set(key, data);
        } else {
          this.data.set(key, {});
          this.saveJSONFile(key);
        }
      } catch (error) {
        logger.error(`Error loading ${file}:`, error.message);
        this.data.set(key, {});
      }
    });
  }

  /**
   * Simpan data ke file JSON
   */
  saveJSONFile(key) {
    if (this.type !== 'json') return;
    
    const filePath = join(this.jsonPath, `${key}.json`);
    const data = this.data.get(key) || {};
    
    try {
      writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    } catch (error) {
      logger.error(`Error saving ${key}.json:`, error.message);
    }
  }

  /**
   * Get user data
   */
  async getUser(jid) {
    if (this.type === 'mongodb') {
      let user = await this.User.findOne({ jid });
      if (!user) {
        user = new this.User({ jid });
        await user.save();
      }
      return user.toObject();
    } else {
      const users = this.data.get('users') || {};
      if (!users[jid]) {
        users[jid] = {
          jid,
          name: '',
          premium: false,
          banned: false,
          limit: 50,
          exp: 0,
          level: 1,
          registered: false,
          regTime: null,
          lastActive: new Date()
        };
        this.data.set('users', users);
        this.saveJSONFile('users');
      }
      return users[jid];
    }
  }

  /**
   * Update user data
   */
  async updateUser(jid, data) {
    if (this.type === 'mongodb') {
      await this.User.updateOne({ jid }, { $set: { ...data, lastActive: new Date() } }, { upsert: true });
    } else {
      const users = this.data.get('users') || {};
      users[jid] = { ...users[jid], ...data, lastActive: new Date() };
      this.data.set('users', users);
      this.saveJSONFile('users');
    }
  }

  /**
   * Get chat data
   */
  async getChat(jid) {
    if (this.type === 'mongodb') {
      let chat = await this.Chat.findOne({ jid });
      if (!chat) {
        chat = new this.Chat({ jid });
        await chat.save();
      }
      return chat.toObject();
    } else {
      const chats = this.data.get('chats') || {};
      if (!chats[jid]) {
        chats[jid] = {
          jid,
          welcome: true,
          antilink: false,
          mute: false,
          lastActive: new Date()
        };
        this.data.set('chats', chats);
        this.saveJSONFile('chats');
      }
      return chats[jid];
    }
  }

  /**
   * Update chat data
   */
  async updateChat(jid, data) {
    if (this.type === 'mongodb') {
      await this.Chat.updateOne({ jid }, { $set: { ...data, lastActive: new Date() } }, { upsert: true });
    } else {
      const chats = this.data.get('chats') || {};
      chats[jid] = { ...chats[jid], ...data, lastActive: new Date() };
      this.data.set('chats', chats);
      this.saveJSONFile('chats');
    }
  }

  /**
   * Set store data (untuk session & temporary data)
   */
  async setStore(key, value) {
    if (this.type === 'mongodb') {
      await this.Store.updateOne(
        { key }, 
        { $set: { data: value, updatedAt: new Date() } }, 
        { upsert: true }
      );
    } else {
      const store = this.data.get('store') || {};
      store[key] = value;
      this.data.set('store', store);
      this.saveJSONFile('store');
    }
  }

  /**
   * Get store data
   */
  async getStore(key) {
    if (this.type === 'mongodb') {
      const result = await this.Store.findOne({ key });
      return result ? result.data : null;
    } else {
      const store = this.data.get('store') || {};
      return store[key] || null;
    }
  }

  /**
   * Delete store data
   */
  async deleteStore(key) {
    if (this.type === 'mongodb') {
      await this.Store.deleteOne({ key });
    } else {
      const store = this.data.get('store') || {};
      delete store[key];
      this.data.set('store', store);
      this.saveJSONFile('store');
    }
  }

  /**
   * Get all users
   */
  async getAllUsers() {
    if (this.type === 'mongodb') {
      return await this.User.find({}).lean();
    } else {
      const users = this.data.get('users') || {};
      return Object.values(users);
    }
  }

  /**
   * Get database statistics
   */
  async getStats() {
    if (this.type === 'mongodb') {
      const userCount = await this.User.countDocuments();
      const chatCount = await this.Chat.countDocuments();
      return { type: 'mongodb', users: userCount, chats: chatCount };
    } else {
      const users = Object.keys(this.data.get('users') || {}).length;
      const chats = Object.keys(this.data.get('chats') || {}).length;
      return { type: 'json', users, chats };
    }
  }

  /**
   * Close database connection
   */
  async close() {
    if (this.type === 'mongodb') {
      await mongoose.connection.close();
      logger.info('MongoDB connection closed');
    }
  }
}

export default new Database(); 