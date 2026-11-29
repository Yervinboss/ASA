// ───────── stile gotico † 𝔷𝔢𝔫𝔬 † ─────────
const MAIU = { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' }
function gotico(t) {
  return [...String(t)].map(c => {
    if (c >= 'a' && c <= 'z') return String.fromCodePoint(0x1D586 + c.charCodeAt(0) - 97)
    if (c >= 'A' && c <= 'Z') return String.fromCodePoint(0x1D56C + c.charCodeAt(0) - 65)
    return c
  }).join('')
}
const g = (t) => t
const titolo = (t) => `༺ ${gotico(t)} ༻`
const riga = (k, v) => `† ${gotico(k)} » ${v}`

module.exports = {
  nome: 'antieliminati',
  categoria: 'gruppo',
  desc: 'Messaggi eliminati: attiva o disattiva',
  uso: 'on|off',
  admin: true,
  cmd: ['antieliminati'],
  run: async (ctx) => {
    const { impostazioni: imp, args, prefisso } = ctx
    const a = (args[0] || '').toLowerCase()

    if (a === 'on' || a === 'off') {
      imp.antieliminati = a === 'on'
      ctx.salva()
      return ctx.reply([
        titolo('antieliminati'),
        '',
        riga('stato', a === 'on' ? 'attivo' : 'disattivato'),
        '',
        `† ${g(a === 'on' ? 'cio che viene cancellato non sparisce' : 'cancellate pure, per ora non guardo')}`,
      ].join('\n'))
    }

    const testo = [
      titolo('antieliminati'),
      '',
      riga('stato', imp.antieliminati ? 'attivo' : 'disattivato'),
      '',
      `† ${g('scegli se tengo traccia dei messaggi cancellati')}`,
    ].join('\n')
    await ctx.nativo(testo, [
      { text: `༺ ${gotico('attiva')} ༻`, id: `${prefisso}antieliminati on` },
      { text: `༺ ${gotico('disattiva')} ༻`, id: `${prefisso}antieliminati off` },
    ])
  },
}
