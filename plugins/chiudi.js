const { numeroDi, gruppiCache } = require('../lib')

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
  nome: 'chiudi',
  categoria: 'gruppo',
  desc: 'Chiude il gruppo: scrivono solo gli admin',
  gruppo: true,
  admin: true,
  botAdmin: true,
  cmd: ['chiudi', 'close'],

  run: async (ctx) => {
    await ctx.sock.groupSettingUpdate(ctx.jid, 'announcement')
    gruppiCache.del(ctx.jid)
    await ctx.invia({
      text: [
        titolo('gruppo chiuso'),
        '',
        riga('chat', 'scrivono solo gli admin'),
        riga('eseguito da', '@' + numeroDi(ctx.chi)),
        '',
        '† il tempio resta in silenzio',
      ].join('\n'),
      mentions: [ctx.chi],
    })
  },
}
