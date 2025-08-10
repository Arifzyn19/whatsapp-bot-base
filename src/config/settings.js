/**
 * Pengaturan bot dan konfigurasi global
 * File ini memuat semua pengaturan dasar bot WhatsApp
 */

export default {
  // Informasi Bot
  bot: {
    name: "WhatsApp Bot",
    version: "1.0.0",
    author: "Your Name",
    description: "Bot WhatsApp menggunakan Baileys & Bun"
  },

  // Pengaturan Command
  prefix: {
    single: "!",        // Prefix tunggal
    multi: ["!", ".", "#", "/"],  // Multi prefix
    case: false         // Case sensitive command
  },

  // Owner & Admin
  owner: {
    number: "6285691464024",
    name: "Owner Bot"
  },

  // Pengaturan Database
  database: {
    mongodb: {
      uri: process.env.MONGODB_URI || "mongodb://localhost:27017/whatsapp-bot",
      options: {
        useNewUrlParser: true,
        useUnifiedTopology: true
      }
    },
    fallback: "json" // Fallback ke JSON jika MongoDB gagal
  },

  // API Keys (masukkan di environment variables)
  api: {
    openai: process.env.OPENAI_API_KEY || "",
    google: process.env.GOOGLE_API_KEY || "",
    weather: process.env.WEATHER_API_KEY || ""
  },

  // Pengaturan Session
  session: {
    name: "session",
    path: "./sessions/"
  },

  // Pengaturan Server (untuk web panel)
  server: {
    port: process.env.PORT || 3000,
    host: process.env.HOST || "localhost"
  },

  // Batasan & Cooldown
  limits: {
    messagePerMinute: 20,
    commandCooldown: 3000, // 3 detik
    maxFileSize: 100 * 1024 * 1024 // 100MB
  },

  // Pengaturan Log
  logging: {
    level: "info", // trace, debug, info, warn, error, fatal
    file: true,
    console: true
  },

  // Feature toggles
  features: {
    autoRead: true,
    autoTyping: false,
    autoPresence: true,
    welcomeMessage: true,
    antiSpam: true
  }
}; 