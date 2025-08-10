/**
 * Helper functions dan utility functions
 * Berisi fungsi-fungsi yang sering digunakan di seluruh aplikasi
 */

import fetch from 'node-fetch';
import moment from 'moment';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileTypeFromBuffer } from 'file-type';
import chalk from 'chalk';

class Functions {
  constructor() {
    moment.locale('id');
  }

  /**
   * Format waktu dengan berbagai format
   */
  formatTime(timestamp = Date.now(), format = 'LLLL') {
    return moment(timestamp).format(format);
  }

  /**
   * Hitung selisih waktu dari sekarang
   */
  timeAgo(timestamp) {
    return moment(timestamp).fromNow();
  }

  /**
   * Format durasi dari milidetik
   */
  formatDuration(ms) {
    const duration = moment.duration(ms);
    const parts = [];
    
    if (duration.days() > 0) parts.push(`${duration.days()}d`);
    if (duration.hours() > 0) parts.push(`${duration.hours()}h`);
    if (duration.minutes() > 0) parts.push(`${duration.minutes()}m`);
    if (duration.seconds() > 0) parts.push(`${duration.seconds()}s`);
    
    return parts.join(' ') || '0s';
  }

  /**
   * Format angka menjadi format Rupiah
   */
  formatRupiah(amount) {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(amount);
  }

  /**
   * Format angka dengan pemisah ribuan
   */
  formatNumber(number) {
    return new Intl.NumberFormat('id-ID').format(number);
  }

  /**
   * Generate random string
   */
  randomString(length = 10) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  /**
   * Generate random number dalam range
   */
  randomNumber(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * Shuffle array
   */
  shuffleArray(array) {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /**
   * Pick random element from array
   */
  pickRandom(array) {
    return array[Math.floor(Math.random() * array.length)];
  }

  /**
   * Fetch JSON dari URL dengan error handling
   */
  async fetchJson(url, options = {}) {
    try {
      const defaultOptions = {
        method: 'GET',
        headers: {
          'User-Agent': 'WhatsApp-Bot/1.0.0'
        },
        timeout: 10000,
        ...options
      };

      const response = await fetch(url, defaultOptions);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const contentType = response.headers.get('content-type');
      if (!contentType?.includes('application/json')) {
        throw new Error('Response is not JSON');
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Failed to fetch JSON from ${url}: ${error.message}`);
    }
  }

  /**
   * Fetch text dari URL
   */
  async fetchText(url, options = {}) {
    try {
      const response = await fetch(url, {
        ...options,
        timeout: 10000
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return await response.text();
    } catch (error) {
      throw new Error(`Failed to fetch text from ${url}: ${error.message}`);
    }
  }

  /**
   * Fetch buffer dari URL
   */
  async fetchBuffer(url, options = {}) {
    try {
      const response = await fetch(url, {
        ...options,
        timeout: 30000
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return await response.buffer();
    } catch (error) {
      throw new Error(`Failed to fetch buffer from ${url}: ${error.message}`);
    }
  }

  /**
   * Download file dan simpan ke disk
   */
  async downloadFile(url, filepath, options = {}) {
    try {
      const buffer = await this.fetchBuffer(url, options);
      writeFileSync(filepath, buffer);
      return filepath;
    } catch (error) {
      throw new Error(`Failed to download file: ${error.message}`);
    }
  }

  /**
   * Get file type dari buffer
   */
  async getFileType(buffer) {
    try {
      const type = await fileTypeFromBuffer(buffer);
      return type || { ext: 'bin', mime: 'application/octet-stream' };
    } catch (error) {
      return { ext: 'bin', mime: 'application/octet-stream' };
    }
  }

  /**
   * Convert bytes ke human readable format
   */
  formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';

    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];

    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  }

  /**
   * Parse WhatsApp JID
   */
  parseJid(jid) {
    const parts = jid.split('@');
    if (parts.length !== 2) return null;

    return {
      user: parts[0],
      server: parts[1],
      full: jid,
      isGroup: parts[1] === 'g.us',
      isUser: parts[1] === 's.whatsapp.net'
    };
  }

  /**
   * Format phone number ke WhatsApp JID
   */
  toJid(number) {
    const clean = number.replace(/\D/g, '');
    if (clean.startsWith('62')) {
      return clean + '@s.whatsapp.net';
    } else if (clean.startsWith('08')) {
      return '62' + clean.slice(1) + '@s.whatsapp.net';
    } else {
      return clean + '@s.whatsapp.net';
    }
  }

  /**
   * Format JID ke nomor telepon yang readable
   */
  formatPhone(jid) {
    const parsed = this.parseJid(jid);
    if (!parsed || !parsed.isUser) return jid;

    const number = parsed.user;
    if (number.startsWith('62')) {
      return '+' + number.slice(0, 2) + ' ' + number.slice(2, 5) + '-' + number.slice(5, 9) + '-' + number.slice(9);
    }
    return '+' + number;
  }

  /**
   * Clean text dari karakter khusus
   */
  cleanText(text) {
    return text
      .replace(/[^\w\s]/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Capitalize first letter
   */
  capitalize(text) {
    return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
  }

  /**
   * Title case
   */
  titleCase(text) {
    return text.replace(/\w\S*/g, (txt) => 
      txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
    );
  }

  /**
   * Truncate text dengan ellipsis
   */
  truncate(text, length = 100, suffix = '...') {
    if (text.length <= length) return text;
    return text.slice(0, length) + suffix;
  }

  /**
   * Remove duplicates dari array
   */
  unique(array) {
    return [...new Set(array)];
  }

  /**
   * Group array by key
   */
  groupBy(array, key) {
    return array.reduce((result, item) => {
      const group = item[key];
      if (!result[group]) {
        result[group] = [];
      }
      result[group].push(item);
      return result;
    }, {});
  }

  /**
   * Deep clone object
   */
  deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /**
   * Check if object is empty
   */
  isEmpty(obj) {
    return obj === null || obj === undefined || 
           (typeof obj === 'object' && Object.keys(obj).length === 0) ||
           (typeof obj === 'string' && obj.trim().length === 0) ||
           (Array.isArray(obj) && obj.length === 0);
  }

  /**
   * Sleep function
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Retry function dengan exponential backoff
   */
  async retry(fn, retries = 3, delay = 1000) {
    for (let i = 0; i < retries; i++) {
      try {
        return await fn();
      } catch (error) {
        if (i === retries - 1) throw error;
        await this.sleep(delay * Math.pow(2, i));
      }
    }
  }

  /**
   * Generate progress bar
   */
  progressBar(current, total, length = 20) {
    const percentage = Math.round((current / total) * 100);
    const filled = Math.round((current / total) * length);
    const empty = length - filled;
    
    const bar = '█'.repeat(filled) + '░'.repeat(empty);
    return `${bar} ${percentage}%`;
  }

  /**
   * Color text untuk console
   */
  colorText(text, color = 'white') {
    const colors = {
      red: chalk.red,
      green: chalk.green,
      yellow: chalk.yellow,
      blue: chalk.blue,
      magenta: chalk.magenta,
      cyan: chalk.cyan,
      white: chalk.white,
      gray: chalk.gray,
      bold: chalk.bold
    };

    return colors[color] ? colors[color](text) : text;
  }

  /**
   * Parse command dari message text
   */
  parseCommand(text, prefix = '!') {
    if (typeof text !== 'string') return null;
    
    const prefixes = Array.isArray(prefix) ? prefix : [prefix];
    const usedPrefix = prefixes.find(p => text.startsWith(p));
    
    if (!usedPrefix) return null;

    const withoutPrefix = text.slice(usedPrefix.length).trim();
    const [command, ...args] = withoutPrefix.split(/\s+/);

    return {
      prefix: usedPrefix,
      command: command.toLowerCase(),
      args,
      text: args.join(' '),
      full: text
    };
  }

  /**
   * Validate URL
   */
  isValidUrl(string) {
    try {
      new URL(string);
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Validate email
   */
  isValidEmail(email) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
  }

  /**
   * Validate phone number
   */
  isValidPhone(phone) {
    const re = /^[+]?[\d\s\-\(\)]{8,}$/;
    return re.test(phone);
  }

  /**
   * Generate hash dari string
   */
  async generateHash(text) {
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    const hash = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hash))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }

  /**
   * Load JSON file dengan error handling
   */
  loadJson(filepath, defaultValue = {}) {
    try {
      if (existsSync(filepath)) {
        const content = readFileSync(filepath, 'utf8');
        return JSON.parse(content);
      }
      return defaultValue;
    } catch (error) {
      return defaultValue;
    }
  }

  /**
   * Save JSON file dengan error handling
   */
  saveJson(filepath, data) {
    try {
      writeFileSync(filepath, JSON.stringify(data, null, 2), 'utf8');
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Get system info
   */
  getSystemInfo() {
    const os = process.platform;
    const arch = process.arch;
    const nodeVersion = process.version;
    const memory = process.memoryUsage();
    const uptime = process.uptime();

    return {
      os,
      arch,
      nodeVersion,
      memory: {
        rss: this.formatBytes(memory.rss),
        heapTotal: this.formatBytes(memory.heapTotal),
        heapUsed: this.formatBytes(memory.heapUsed),
        external: this.formatBytes(memory.external)
      },
      uptime: this.formatDuration(uptime * 1000)
    };
  }
}

export default new Functions(); 