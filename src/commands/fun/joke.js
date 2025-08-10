/**
 * Command: Joke
 * Menampilkan joke random dari API atau database lokal
 */

import func from '../../lib/func.js';
import apiConfig from '../../config/api.js';

export default {
  name: 'joke',
  description: 'Dapatkan joke random yang lucu',
  usage: 'joke [bahasa]',
  example: '!joke\n!joke id\n!joke en',
  category: 'fun',
  aliases: ['humor', 'funny', 'lawak'],
  
  async execute({ args, reply, react }) {
    await react('😄');
    
    try {
      const language = args[0]?.toLowerCase() || 'en';
      
      let joke;
      if (language === 'id' || language === 'indonesia') {
        joke = await this.getIndonesianJoke();
      } else {
        joke = await this.getEnglishJoke();
      }
      
      if (!joke) {
        joke = this.getFallbackJoke();
      }
      
      let response = '😂 *JOKE TIME!*\n\n';
      
      if (joke.setup && joke.punchline) {
        // Two-part joke
        response += `❓ *${joke.setup}*\n\n`;
        response += `💡 *${joke.punchline}*`;
      } else {
        // One-liner joke
        response += joke.joke || joke.text || joke;
      }
      
      if (joke.category) {
        response += `\n\n📂 *Kategori:* ${joke.category}`;
      }
      
      response += '\n\n🎭 _Semoga bisa bikin ketawa!_';
      
      await reply(response);
      await react('😆');
      
    } catch (error) {
      await react('😅');
      const fallback = this.getFallbackJoke();
      await reply(`😅 *Error getting joke, here's a backup one:*\n\n${fallback}`);
    }
  },
  
  async getEnglishJoke() {
    try {
      // Try official joke API
      const response = await func.fetchJson(apiConfig.endpoints.entertainment.jokes + '/random');
      
      if (response && (response.setup || response.joke)) {
        return {
          setup: response.setup,
          punchline: response.punchline,
          category: response.type,
          joke: response.joke
        };
      }
      
      // Fallback to another API
      const dadJoke = await func.fetchJson('https://icanhazdadjoke.com/', {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'WhatsApp Bot (https://github.com/yourrepo)'
        }
      });
      
      if (dadJoke && dadJoke.joke) {
        return {
          joke: dadJoke.joke,
          category: 'Dad Joke'
        };
      }
      
      return null;
    } catch (error) {
      return null;
    }
  },
  
  async getIndonesianJoke() {
    // Database joke Indonesia (karena API terbatas)
    const indonesianJokes = [
  async getIndonesianJoke() {
    // Database joke Indonesia (karena API terbatas)
    const indonesianJokes = [
      {
        setup: 'Kenapa ayam menyeberang jalan?',
        punchline: 'Karena mau ke KFC seberang! 🐔'
      },
      {
        setup: 'Apa bedanya kucing sama kucring?',
        punchline: 'Kalau kucing kakinya empat, kalau kucring kakinya cring cring cring! 🐱'
      },
      {
        setup: 'Kenapa cicak bisa nempel di tembok?',
        punchline: 'Karena pakai Pepsodent! 🦎'
      },
      {
        setup: 'Apa bahasa Jepangnya tukang bakso?',
        punchline: 'Bakso Yaki! 🍜'
      },
      {
        setup: 'Kalau lagi hujan, enaknya ngapain?',
        punchline: 'Ya masuk ke dalam lah! ☔'
      },
      {
        joke: 'Dokter: "Bapak kena diabetes." Pasien: "Kenapa dok?" Dokter: "Kebanyakan main Mobile Legends, jadi sering manis-manis sama musuh!" 🎮'
      },
      {
        joke: 'Ibu: "Nak, mau makan apa?" Anak: "Makan hati mama aja!" Ibu: "Ih, romantis banget." Anak: "Iya, mama goreng ya!" 😂'
      },
      {
        setup: 'Apa sih yang bikin kamu selalu ingat sama aku?',
        punchline: 'Hutang! 💸'
      },
      {
        setup: 'Kenapa Superman bajunya pakai huruf S?',
        punchline: 'Karena kalau pakai M namanya jadi Muperman! 🦸‍♂️'
      },
      {
        joke: 'Chat WhatsApp paling sedih: "Pesan ini telah dihapus" 😢'
      }
    ];
    
    return func.pickRandom(indonesianJokes);
  },
  
  getFallbackJoke() {
    const fallbackJokes = [
      "Why don't scientists trust atoms? Because they make up everything! ⚛️",
      "I told my wife she was drawing her eyebrows too high. She looked surprised! 😮",
      "Why don't eggs tell jokes? They'd crack each other up! 🥚",
      "I'm reading a book about anti-gravity. It's impossible to put down! 📚",
      "Why did the scarecrow win an award? He was outstanding in his field! 🌾",
      "Kenapa komputer suka kedinginan? Karena lupa nutup Windows! 💻",
      "Apa bedanya jomblo sama singel? Kalau jomblo itu sendiri, kalau singel itu lagu! 🎵"
    ];
    
    return func.pickRandom(fallbackJokes);
  }
};