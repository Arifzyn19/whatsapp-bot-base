/**
 * Konfigurasi API dan endpoint eksternal
 * File ini mengatur semua API key dan endpoint yang digunakan bot
 */

import settings from './settings.js';

export default {
  // Base URLs untuk berbagai API
  endpoints: {
    // Anime & Manga APIs
    anime: {
      jikan: 'https://api.jikan.moe/v4',
      anilist: 'https://graphql.anilist.co',
      kitsu: 'https://kitsu.io/api/edge'
    },

    // Image & Media APIs
    image: {
      unsplash: 'https://api.unsplash.com',
      pixabay: 'https://pixabay.com/api',
      pexels: 'https://api.pexels.com/v1'
    },

    // Utility APIs
    utils: {
      screenshot: 'https://api.screenshotmachine.com',
      shortlink: 'https://tinyurl.com/api-create.php',
      translate: 'https://translate.googleapis.com/translate_a/single',
      weather: 'https://api.openweathermap.org/data/2.5',
      news: 'https://newsapi.org/v2'
    },

    // AI & NLP APIs
    ai: {
      openai: 'https://api.openai.com/v1',
      gemini: 'https://generativelanguage.googleapis.com/v1',
      stability: 'https://api.stability.ai/v1'
    },

    // Entertainment APIs
    entertainment: {
      jokes: 'https://official-joke-api.appspot.com',
      quotes: 'https://api.quotable.io',
      memes: 'https://meme-api.herokuapp.com/gimme',
      spotify: 'https://api.spotify.com/v1'
    },

    // Social Media APIs
    social: {
      youtube: 'https://www.googleapis.com/youtube/v3',
      instagram: 'https://graph.instagram.com',
      tiktok: 'https://api.tiktokv.com/aweme/v1'
    }
  },

  // API Keys dari environment variables
  keys: {
    openai: settings.api.openai,
    google: settings.api.google,
    weather: settings.api.weather,
    unsplash: process.env.UNSPLASH_API_KEY || '',
    newsapi: process.env.NEWS_API_KEY || '',
    spotify: process.env.SPOTIFY_CLIENT_ID || '',
    rapidapi: process.env.RAPIDAPI_KEY || ''
  },

  // Headers default untuk requests
  headers: {
    common: {
      'User-Agent': 'WhatsApp-Bot/1.0.0',
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    },
    
    openai: {
      'Authorization': `Bearer ${settings.api.openai}`,
      'Content-Type': 'application/json'
    },
    
    google: {
      'Authorization': `Bearer ${settings.api.google}`,
      'Content-Type': 'application/json'
    },
    
    rapidapi: {
      'X-RapidAPI-Key': process.env.RAPIDAPI_KEY || '',
      'X-RapidAPI-Host': ''
    }
  },

  // Rate limiting configuration
  rateLimit: {
    openai: {
      requests: 60,
      window: 60000 // 1 minute
    },
    google: {
      requests: 100,
      window: 60000
    },
    default: {
      requests: 30,
      window: 60000
    }
  },

  // Timeout configuration (in milliseconds)
  timeout: {
    default: 10000,
    upload: 30000,
    download: 60000
  },

  // Error codes mapping
  errorCodes: {
    400: 'Bad Request',
    401: 'Unauthorized - Check your API key',
    403: 'Forbidden - Access denied',
    404: 'Not Found',
    429: 'Rate limit exceeded',
    500: 'Internal Server Error',
    503: 'Service Unavailable'
  }
}; 