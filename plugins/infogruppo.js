const config = require('../config')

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
  nome: 'infogruppo',
  categoria: 'gruppo',
  desc: 'Informazioni sul gruppo',
  gruppo: true,
  cmd: ['infogruppo', 'gp'],

  run: async (ctx) => {
    const { meta, admins } = await ctx.infoGruppo(true)
    const creato = meta.creation ? new Date(meta.creation * 1000).toLocaleDateString('it-IT') : '-'
    const testo = [
      titolo('infogruppo'),
      '',
      riga('nome', meta.subject || 'Gruppo'),
      riga('membri', String(meta.participants.length)),
      riga('admin', String(admins.length)),
      riga('creato il', creato),
      riga('chat', meta.announce ? 'solo admin' : 'tutti'),
      riga('modifica info', meta.restrict ? 'solo admin' : 'tutti'),
      ...(meta.desc ? ['', meta.desc.slice(0, 300)] : []),
      '',
      config.stile.firma,
    ].join('\n')
    await ctx.nativo(testo, [{ text: `༺ ${gotico('copia id')} ༻`, copy: meta.id }])
  },
}
