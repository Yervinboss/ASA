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
  nome: 'resetlink',
  categoria: 'gruppo',
  desc: 'Annulla e rigenera il link di invito',
  gruppo: true,
  admin: true,
  botAdmin: true,
  cmd: ['resetlink', 'revoca'],

  run: async (ctx) => {
    await ctx.sock.groupRevokeInvite(ctx.jid)
    await ctx.invia({
      text: [
        titolo('link annullato'),
        '',
        riga('stato', 'il vecchio link non funziona più'),
        riga('eseguito da', '@' + numeroDi(ctx.chi)),
        '',
        `† scrivi ${ctx.prefisso}link per quello nuovo`,
      ].join('\n'),
      mentions: [ctx.chi],
    })
  },
}
