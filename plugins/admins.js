const { menzione } = require('../lib')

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

const idDi = (p) => (typeof p === 'string' ? p : p.id)

module.exports = {
  nome: 'admins',
  categoria: 'gruppo',
  desc: 'Elenco degli admin del gruppo',
  gruppo: true,
  cmd: ['admins', 'staff'],

  run: async (ctx) => {
    const { admins } = await ctx.infoGruppo()
    // il creatore del gruppo per primo
    const ordinati = [...admins].sort((a, b) => (b.admin === 'superadmin') - (a.admin === 'superadmin'))
    const ids = ordinati.map(idDi)
    const righe = ordinati.map(p => `† ${menzione(idDi(p))}${p.admin === 'superadmin' ? ' (creatore)' : ''}`)
    await ctx.invia({
      text: [titolo('admin del gruppo'), '', riga('totale', String(ids.length)), '', ...righe].join('\n'),
      mentions: ids,
    })
  },
}
