const { bersagli, menzione, numeroDi, box, attivoDi, rpg, tira, base } = require('./_giochi')

module.exports = {
  ...base,
  nome: 'scelta',
  desc: 'Sceglie al posto tuo',
  uso: 'a | b | c',
  cmd: ['scelta', 'scegli'],
  run: async ({ testo, reply, prefisso }) => {
    const opzioni = testo.split('|').map(x => x.trim()).filter(Boolean)
    if (opzioni.length < 2) return reply(`Uso: ${prefisso}scelta pizza | sushi | kebab`)
    await reply(box('🔮', 'scelta', [`✧ *Il destino ha scelto* : ${opzioni[tira(opzioni.length) - 1]}`], 'giochi'))
  },
}
