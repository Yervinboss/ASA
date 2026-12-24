const { dati } = require('../bestemmie')

module.exports = [
  {
    nome: 'bestemmie', categoria: 'fun', desc: 'Quante bestemmie', uso: '[@persona]', cmd: ['bestemmie'],
    run: async (ctx) => {
      const { sock, m, jid } = ctx
      if (!jid.endsWith('@g.us')) return ctx.reply('Funziona solo nei gruppi.')
      const info = m.message?.extendedTextMessage?.contextInfo
      const chi = info?.mentionedJid?.[0] || info?.participant || m.key.participant
      const n = dati()[jid]?.[chi] || 0
      await sock.sendMessage(jid, { text: `📿 @${chi.split('@')[0]}: *${n}* bestemmie`, mentions: [chi] })
    },
  },
  {
    nome: 'classifica', categoria: 'fun', desc: 'Classifica bestemmie', cmd: ['classifica'],
    run: async (ctx) => {
      const top = Object.entries(dati()[ctx.jid] || {}).sort((a, b) => b[1] - a[1]).slice(0, 10)
      if (!top.length) return ctx.reply('Ancora nessuna bestemmia.')
      const righe = top.map(([chi, n], i) => `${i + 1}. @${chi.split('@')[0]} » ${n}`)
      await ctx.sock.sendMessage(ctx.jid, { text: '🏆 *Classifica*\n' + righe.join('\n'), mentions: top.map(x => x[0]) })
    },
  },
]
