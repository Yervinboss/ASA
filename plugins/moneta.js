const { bersagli, menzione, numeroDi, box, attivoDi, rpg, tira, base } = require('./_giochi')

module.exports = {
  ...base,
  nome: 'moneta',
  desc: 'Testa o croce',
  cmd: ['moneta', 'coin'],
  run: async ({ nativo, prefisso }) => {
    await nativo(box('🪙', 'moneta', [`✧ *È uscito* : ${tira(2) === 1 ? 'TESTA' : 'CROCE'}`], 'giochi'), [{ text: '🪙 Rilancia', id: prefisso + 'moneta' }])
  },
}
