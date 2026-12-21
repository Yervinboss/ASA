const israele = require('../lib/israele')

module.exports = [
  {
    nome: 'israele',
    categoria: 'fun',
    desc: 'Mette la bandiera di Israele sulla foto profilo',
    uso: '@persona (o rispondi a un suo messaggio)',
    cmd: ['israele'],
    cooldown: 5000,
    timeout: 60000,
    run: async (ctx) => {
      const { sock, m, jid } = ctx
      const info = Object.values(m.message || {}).find(v => v && v.contextInfo)?.contextInfo || {}
      const chi = info.mentionedJid?.[0] || info.participant
      if (!chi) return ctx.reply('Tagga qualcuno o rispondi a un suo messaggio.')

      let url
      try { url = await sock.profilePictureUrl(chi, 'image') } catch {}
      if (!url) return ctx.reply('Non riesco a vedere la sua foto profilo.')

      try {
        const image = await israele(url)
        await sock.sendMessage(jid, {
          senzaCanale: true,
          image,
          caption: '🇮🇱 @' + chi.split('@')[0],
          mentions: [chi],
        }, { quoted: m })
      } catch (e) {
        console.log('israele ->', e.message)
        await ctx.reply('Non sono riuscito a creare l’immagine.')
      }
    },
  },
]
