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
  nome: 'apri',
  categoria: 'gruppo',
  desc: 'Apre il gruppo: scrivono tutti',
  gruppo: true,
  admin: true,
  botAdmin: true,
  cmd: ['apri', 'open'],

  run: async (ctx) => {
    await ctx.sock.groupSettingUpdate(ctx.jid, 'not_announcement')
    gruppiCache.del(ctx.jid)
    await ctx.invia({
      text: [
        titolo('gruppo aperto'),
        '',
        riga('chat', 'scrivono tutti'),
        riga('eseguito da', '@' + numeroDi(ctx.chi)),
        '',
        '† il tempio torna a farsi sentire',
      ].join('\n'),
      mentions: [ctx.chi],
    })
  },
}
