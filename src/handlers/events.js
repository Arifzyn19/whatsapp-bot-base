/**
 * Event handler dan loader untuk Baileys events
 * Memuat semua event handler dari direktori events
 */

import { readdirSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';
import logger from '../lib/logger.js';
import func from '../lib/func.js';

class EventHandler {
  constructor() {
    this.events = new Map();
    this.eventsPath = './src/events';
    
    this.loadEvents();
  }

  /**
   * Load semua event handler
   */
  async loadEvents() {
    try {
      const startTime = Date.now();
      const files = readdirSync(this.eventsPath)
        .filter(file => file.endsWith('.js'));

      for (const file of files) {
        await this.loadEvent(file);
      }

      const loadTime = Date.now() - startTime;
      logger.info(`✅ Loaded ${this.events.size} event handlers in ${func.formatDuration(loadTime)}`);
    } catch (error) {
      logger.error('Failed to load events:', error.message);
    }
  }

  /**
   * Load single event file
   */
  async loadEvent(file) {
    try {
      const filePath = join(process.cwd(), this.eventsPath, file);
      const fileUrl = pathToFileURL(filePath).href;
      
      // Import event dengan cache busting
      const eventModule = await import(`${fileUrl}?t=${Date.now()}`);
      const eventHandler = eventModule.default;

      // Validasi struktur event
      if (!this.validateEvent(eventHandler)) {
        logger.warn(`Invalid event structure in ${file}`);
        return;
      }

      // Set metadata
      eventHandler.file = file;
      eventHandler.filepath = filePath;

      // Register event
      this.events.set(eventHandler.name, eventHandler);

      logger.trace(`Loaded event: ${eventHandler.name} from ${file}`);
    } catch (error) {
      logger.error(`Failed to load event ${file}:`, error.message);
    }
  }

  /**
   * Validasi struktur event
   */
  validateEvent(eventHandler) {
    if (!eventHandler || typeof eventHandler !== 'object') return false;
    if (!eventHandler.name || typeof eventHandler.name !== 'string') return false;
    if (!eventHandler.execute || typeof eventHandler.execute !== 'function') return false;
    
    return true;
  }

  /**
   * Setup event listeners pada Baileys socket
   */
  setupEventListeners(sock) {
    try {
      for (const [eventName, eventHandler] of this.events) {
        // Skip jika event tidak aktif
        if (eventHandler.disabled) {
          logger.debug(`Event ${eventName} is disabled, skipping`);
          continue;
        }

        // Buat wrapper function untuk handle error
        const wrappedHandler = this.createEventWrapper(eventHandler, sock);

        // Register event listener
        sock.ev.on(eventName, wrappedHandler);
        
        logger.debug(`Registered event listener: ${eventName}`);
      }

      logger.info(`✅ Setup ${this.events.size} event listeners`);
    } catch (error) {
      logger.error('Failed to setup event listeners:', error.message);
    }
  }

  /**
   * Create wrapper untuk event handler dengan error handling
   */
  createEventWrapper(eventHandler, sock) {
    return async (...args) => {
      try {
        const startTime = Date.now();
        
        // Execute event handler
        await eventHandler.execute(sock, ...args);
        
        const duration = Date.now() - startTime;
        
        // Log performance jika event memakan waktu lama
        if (duration > 1000) {
          logger.logPerformance(`Event ${eventHandler.name}`, duration);
        }
        
        logger.trace(`Event ${eventHandler.name} executed successfully`);
      } catch (error) {
        logger.error(`Event ${eventHandler.name} execution failed:`, error.message);
        
        // Log stack trace untuk debugging
        if (process.env.NODE_ENV === 'development') {
          logger.debug('Event error stack:', error.stack);
        }
      }
    };
  }

  /**
   * Get event handler by name
   */
  getEvent(name) {
    return this.events.get(name);
  }

  /**
   * Get all events
   */
  getAllEvents() {
    return Array.from(this.events.values());
  }

  /**
   * Enable/disable event
   */
  toggleEvent(eventName, enabled = true) {
    const event = this.events.get(eventName);
    if (!event) return false;

    event.disabled = !enabled;
    logger.info(`Event ${eventName} ${enabled ? 'enabled' : 'disabled'}`);
    
    return true;
  }

  /**
   * Reload single event
   */
  async reloadEvent(fileName) {
    try {
      // Remove from cache
      const filePath = join(process.cwd(), this.eventsPath, fileName);
      delete require.cache[filePath];
      
      // Get old event name untuk unregister
      const oldEvent = Array.from(this.events.values())
        .find(e => e.file === fileName);
      
      if (oldEvent) {
        this.events.delete(oldEvent.name);
      }
      
      // Reload event
      await this.loadEvent(fileName);
      
      logger.info(`Reloaded event: ${fileName}`);
      return true;
    } catch (error) {
      logger.error(`Failed to reload event ${fileName}:`, error.message);
      return false;
    }
  }

  /**
   * Reload semua events
   */
  async reloadAllEvents() {
    try {
      this.events.clear();
      await this.loadEvents();
      logger.info('All events reloaded successfully');
      return true;
    } catch (error) {
      logger.error('Failed to reload all events:', error.message);
      return false;
    }
  }

  /**
   * Get event statistics
   */
  getStats() {
    const stats = {
      totalEvents: this.events.size,
      enabledEvents: 0,
      disabledEvents: 0,
      eventTypes: {}
    };

    for (const event of this.events.values()) {
      if (event.disabled) {
        stats.disabledEvents++;
      } else {
        stats.enabledEvents++;
      }

      // Group by event type/category
      const category = event.category || 'misc';
      if (!stats.eventTypes[category]) {
        stats.eventTypes[category] = 0;
      }
      stats.eventTypes[category]++;
    }

    return stats;
  }

  /**
   * List semua events dengan status
   */
  listEvents() {
    const eventList = [];

    for (const event of this.events.values()) {
      eventList.push({
        name: event.name,
        description: event.description || 'No description',
        category: event.category || 'misc',
        enabled: !event.disabled,
        file: event.file
      });
    }

    return eventList.sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Remove event listener dari socket
   */
  removeEventListeners(sock) {
    try {
      for (const eventName of this.events.keys()) {
        sock.ev.removeAllListeners(eventName);
      }
      
      logger.info('All event listeners removed');
    } catch (error) {
      logger.error('Failed to remove event listeners:', error.message);
    }
  }

  /**
   * Test event execution (untuk debugging)
   */
  async testEvent(eventName, mockData = {}, sock = null) {
    try {
      const event = this.events.get(eventName);
      if (!event) {
        throw new Error(`Event ${eventName} not found`);
      }

      logger.info(`Testing event: ${eventName}`);
      
      const startTime = Date.now();
      await event.execute(sock, mockData);
      const duration = Date.now() - startTime;
      
      logger.info(`Event ${eventName} test completed in ${func.formatDuration(duration)}`);
      return true;
    } catch (error) {
      logger.error(`Event ${eventName} test failed:`, error.message);
      return false;
    }
  }
}

export default new EventHandler(); 