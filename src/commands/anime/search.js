/**
 * Command: Anime Search
 * Mencari informasi anime menggunakan Jikan API
 */

import func from '../../lib/func.js';
import apiConfig from '../../config/api.js';

export default {
  name: 'animesearch',
  description: 'Cari informasi anime dari MyAnimeList',
  usage: 'animesearch <nama anime>',
  example: '!animesearch Naruto\n!animesearch Attack on Titan',
  category: 'anime',
  aliases: ['anime', 'searchanime', 'mal'],
  
  async execute({ args, reply, react }) {
    await react('🔍');
    
    try {
      if (args.length === 0) {
        await reply('❓ Masukkan nama anime yang ingin dicari!\n\nContoh: `!animesearch Naruto`');
        return;
      }
      
      const query = args.join(' ');
      
      // Search anime
      const searchResults = await this.searchAnime(query);
      
      if (!searchResults || searchResults.length === 0) {
        await reply(`❌ Anime dengan nama *${query}* tidak ditemukan.`);
        await react('❌');
        return;
      }
      
      // Get detailed info untuk anime pertama
      const anime = searchResults[0];
      const detailInfo = await this.getAnimeDetails(anime.mal_id);
      
      let response = await this.formatAnimeInfo(detailInfo || anime);
      
      // Tambahkan hasil pencarian lainnya jika ada
      if (searchResults.length > 1) {
        response += '\n\n🔍 *Anime lain yang ditemukan:*\n';
        searchResults.slice(1, 4).forEach((result, index) => {
          response += `${index + 2}. ${result.title} (${result.year || 'N/A'})\n`;
        });
        
        if (searchResults.length > 4) {
          response += `... dan ${searchResults.length - 4} lainnya`;
        }
      }
      
      await reply(response);
      await react('🎌');
      
    } catch (error) {
      await react('❌');
      await reply(`❌ Error: ${error.message}`);
    }
  },
  
  async searchAnime(query) {
    try {
      const encodedQuery = encodeURIComponent(query);
      const url = `${apiConfig.endpoints.anime.jikan}/anime?q=${encodedQuery}&limit=5`;
      
      const response = await func.fetchJson(url);
      
      if (response && response.data) {
        return response.data;
      }
      
      return null;
    } catch (error) {
      throw new Error(`Gagal mencari anime: ${error.message}`);
    }
  },
  
  async getAnimeDetails(malId) {
    try {
      const url = `${apiConfig.endpoints.anime.jikan}/anime/${malId}/full`;
      const response = await func.fetchJson(url);
      
      if (response && response.data) {
        return response.data;
      }
      
      return null;
    } catch (error) {
      // Return null jika gagal get details, akan fallback ke basic info
      return null;
    }
  },
  
  async formatAnimeInfo(anime) {
    let info = `🎌 *ANIME INFO*\n\n`;
    
    // Basic information
    info += `📺 *Title:* ${anime.title}\n`;
    
    if (anime.title_english && anime.title_english !== anime.title) {
      info += `🌐 *English:* ${anime.title_english}\n`;
    }
    
    if (anime.title_japanese && anime.title_japanese !== anime.title) {
      info += `🇯🇵 *Japanese:* ${anime.title_japanese}\n`;
    }
    
    // Status and basic info
    info += `📊 *Status:* ${anime.status || 'Unknown'}\n`;
    info += `📅 *Year:* ${anime.year || anime.aired?.from?.split('-')[0] || 'Unknown'}\n`;
    
    if (anime.episodes) {
      info += `📺 *Episodes:* ${anime.episodes}\n`;
    }
    
    if (anime.duration) {
      info += `⏱️ *Duration:* ${anime.duration}\n`;
    }
    
    // Score and ranking
    if (anime.score) {
      info += `⭐ *Score:* ${anime.score}/10`;
      if (anime.scored_by) {
        info += ` (${func.formatNumber(anime.scored_by)} votes)`;
      }
      info += '\n';
    }
    
    if (anime.rank) {
      info += `🏆 *Rank:* #${anime.rank}\n`;
    }
    
    if (anime.popularity) {
      info += `📈 *Popularity:* #${anime.popularity}\n`;
    }
    
    // Genres
    if (anime.genres && anime.genres.length > 0) {
      const genres = anime.genres.map(g => g.name).join(', ');
      info += `🎭 *Genres:* ${genres}\n`;
    }
    
    // Studios
    if (anime.studios && anime.studios.length > 0) {
      const studios = anime.studios.map(s => s.name).join(', ');
      info += `🏢 *Studio:* ${studios}\n`;
    }
    
    // Synopsis
    if (anime.synopsis) {
      let synopsis = anime.synopsis;
      // Clean up synopsis
      synopsis = synopsis.replace(/\[Written by MAL Rewrite\]/g, '');
      synopsis = synopsis.replace(/\n/g, ' ').trim();
      
      // Truncate if too long
      if (synopsis.length > 300) {
        synopsis = synopsis.substring(0, 300) + '...';
      }
      
      info += `\n📝 *Synopsis:*\n${synopsis}\n`;
    }
    
    // Additional info
    info += `\n🔗 *MyAnimeList:* https://myanimelist.net/anime/${anime.mal_id}`;
    
    // Source and rating
    if (anime.source) {
      info += `\n📚 *Source:* ${anime.source}`;
    }
    
    if (anime.rating) {
      info += `\n🔞 *Rating:* ${anime.rating}`;
    }
    
    return info;
  }
}; 