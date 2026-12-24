const comando = (nome, cmd, sito, dominio) => ({
  nome,
  categoria: 'musica',
  desc: `Scarica audio o video da ${sito}`,
  uso: `<link ${sito}>`,
  cmd,
  cooldown: 3000,
  run: async (ctx) => {
    const { sock, m, jid, prefisso } = ctx
    const info = Object.values(m.message || {}).find(v => v && v.contextInfo)?.contextInfo || {}
    const q = info.quotedMessage || {}
    const tutto = ctx.testo + ' ' + (q.conversation || q.extendedTextMessage?.text || '')
    const link = (tutto.match(/https?:\/\/\S+/g) || []).find(l => {
      try { return dominio.test(new URL(l).hostname) } catch { return false }
    })
    if (!link) return ctx.reply(`Scrivi ${prefisso}${cmd[0]} seguito da un link ${sito}.`)

    try {
      await sock.sendMessage(jid, {
        senzaCanale: true,
        text: `⚔️ *${sito}*\nCosa vuoi scaricare?`,
        footer: 'Asa',
        buttons: [
          { text: '🎧 Audio', id: `${prefisso}audio ${link}` },
          { text: '🎬 Video', id: `${prefisso}video ${link}` },
        ],
      }, { quoted: m })
    } catch (e) {
      console.log(nome + ' ->', e.message)
      await ctx.reply(`Scrivi ${prefisso}audio ${link} oppure ${prefisso}video ${link}`)
    }
  },
})

module.exports = [
  comando('tiktok', ['tiktok', 'tt', 'tik'], 'TikTok', /(^|\.)tiktok\.com$/i),
  comando('instagram', ['ig', 'instagram'], 'Instagram', /(^|\.)instagram\.com$/i),
  comando('youtube', ['yt', 'youtube'], 'YouTube', /(^|\.)(youtube\.com|youtu\.be)$/i),
]
