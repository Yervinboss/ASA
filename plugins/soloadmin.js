const { numeroDi } = require('../lib')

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
  nome: 'soloadmin',
  categoria: 'gruppo',
  desc: 'Solo gli admin possono usare il bot in questo gruppo',
  uso: 'on  |  off  (senza niente = cambia)',
  gruppo: true,
  admin: true,
  cmd: ['soloadmin', 'adminonly'],

  run: async (ctx) => {
    const { impostazioni, args, chi, salva, invia } = ctx
    const a = (args[0] || '').toLowerCase()

    let attivo
    if (['on', 'si', 'attiva', 'attivo', '1'].includes(a)) attivo = true
    else if (['off', 'no', 'disattiva', 'spento', '0'].includes(a)) attivo = false
    else attivo = !impostazioni.soloAdmin

    impostazioni.soloAdmin = attivo
    salva()

    await invia({
      text: [
        titolo('solo admin'),
        '',
        riga('stato', attivo ? 'attivo' : 'spento'),
        riga('eseguito da', '@' + numeroDi(chi)),
        '',
        attivo
          ? '† il tempio risponde solo agli admin'
          : '† il tempio risponde a tutti',
      ].join('\n'),
      mentions: [chi],
    })
  },
}
