const config = require('../config')

const LINK = 'https://yervinboss.github.io/sonic/sonic.html'

// ───────── stile gotico grassetto ─────────
function gotico(t) {
  return [...String(t)].map(c => {
    if (c >= 'a' && c <= 'z') return String.fromCodePoint(0x1D586 + c.charCodeAt(0) - 97)
    if (c >= 'A' && c <= 'Z') return String.fromCodePoint(0x1D56C + c.charCodeAt(0) - 65)
    return c
  }).join('')
}
const titolo = (t) => `༺ ${gotico(t)} ༻`
const riga = (k, v) => `† ${gotico(k)} » ${v}`

module.exports = {
  nome: 'sonic',
  categoria: 'games',
  desc: 'Minigame Sonic: tocca per saltare',
  cooldown: 3000,
  cmd: ['sonic'],
  run: async (ctx) => {
    const { sock, jid, m, avanzato } = ctx
    const testo = [
      titolo('sonic run'),
      '',
      riga('obiettivo', 'salta le punte 🔺 e prendi gli anelli 💍'),
      riga('comandi', 'tocca lo schermo per saltare'),
      riga('record', 'si salva da solo sul telefono'),
      '',
      `† ${gotico('premi il bottone per giocare')}`,
      config.stile.firma,
    ].join('\n')

    if (avanzato) {
      try {
        return await sock.sendMessage(jid, {
          text: testo,
          footer: config.stile.firma,
          nativeFlow: [{ text: '🎮 Asabot', url: LINK }],
        }, { quoted: m })
      } catch (e) { console.log('sonic: bottone non inviabile ->', e.message) }
    }
    await ctx.reply(testo + '\n\n' + LINK)
  },
}
