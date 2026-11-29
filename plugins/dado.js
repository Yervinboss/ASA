const { bersagli, menzione, numeroDi, box, attivoDi, rpg, tira, base } = require('./_giochi')

module.exports = {
  ...base,
  nome: 'dado',
  desc: 'Tira un dado (di base d20)',
  uso: '[facce]',
  cmd: ['dado', 'd20'],
  run: async ({ args, nativo, prefisso }) => {
    const facce = Math.min(1000, Math.max(2, parseInt(args[0], 10) || 20))
    const r = tira(facce)
    const righe = [`✧ *Dado* : d${facce}`, `✧ *Risultato* : ${r}`]
    if (facce === 20 && r === 20) righe.push('', '🔥 *Colpo critico!*')
    if (facce === 20 && r === 1) righe.push('', '💀 *Fallimento critico...*')
    await nativo(box('🎲', 'dado', righe, 'giochi'), [{ text: '🎲 Rilancia', id: `${prefisso}dado ${facce}` }])
  },
}
