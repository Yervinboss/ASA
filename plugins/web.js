const { cornice, numeroDi } = require('../lib')

const NOMI = {
  android: 'Android 📱',
  ios: 'iPhone 🍎',
  web: 'WhatsApp Web 🌐',
  desktop: 'WhatsApp Desktop 💻',
  altro: 'non riconosciuto ❔',
}

// IP pubblico del computer/telefono dove gira il bot (non quello di chi scrive)
async function ipPubblico() {
  for (const url of ['https://ipinfo.io/json', 'https://api.ipify.org?format=json']) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(5000) })
      const j = await r.json()
      if (j.ip) return j
    } catch {}
  }
  return null
}

module.exports = [
  {
    cmd: ['web', 'dispositivo'], nome: 'web', categoria: 'strumenti', cooldown: 5000,
    descrizione: 'Da che dispositivo scrivi e stato del bot (l\'IP lo vede solo il proprietario)',
    async run(ctx) {
      const a = ctx.sock.asa
      const web = ctx.disp === 'web' || ctx.disp === 'desktop'
      const righe = [
        '👤 Stai scrivendo da: ' + (NOMI[ctx.disp] || NOMI.altro),
        web ? '🔗 Questo messaggio arriva da WhatsApp Web/Desktop' : '📲 Questo messaggio non arriva da WhatsApp Web/Desktop',
        '_(è una stima dal formato del messaggio, non una certezza)_',
        '',
        '🤖 Bot online come: ' + (numeroDi(ctx.sock.user?.id) || '?'),
        '⏱️ Attivo da: ' + (a ? a.durata(Date.now() - a.stats.avvio) : '?'),
        '🔁 Riconnessioni: ' + (a ? a.stats.riconnessioni : '?'),
        '📡 Ritardo messaggio: ' + Math.max(0, ctx.inizio - ctx.ricevuto) + ' ms',
      ]
      if (ctx.owner && !ctx.gruppo) {
        const ip = await ipPubblico()
        righe.push('', '🌍 IP del bot: ' + (ip ? ip.ip + (ip.org ? ' (' + ip.org + ')' : '') : 'non disponibile'))
      } else if (ctx.owner) {
        righe.push('', '🌍 IP del bot: te lo mostro solo in chat privata')
      }
      await ctx.reply(cornice('WEB', righe))
    },
  },
]
