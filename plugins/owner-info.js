const config = require('../config')
const { cifre, chiSono } = require('../lib/esilio')

const tra = (lista, j) => lista.some(x => cifre(x) === cifre(j))
const tag = (j) => '@' + cifre(j)
const scrivi = (ctx, text, mentions) =>
  ctx.sock.sendMessage(ctx.jid, { senzaCanale: true, text, mentions }, { quoted: ctx.m })

module.exports = [
  {
    nome: 'owner',
    categoria: 'strumenti',
    desc: 'Ti dice il tuo ruolo',
    cmd: ['owner'],
    run: async (ctx) => {
      const io = chiSono(ctx.m)
      if (!io.length) return ctx.reply('Non riesco a riconoscerti.')
      const ruolo = io.some(j => tra(config.creatori, j)) ? '👑 sei il creatore di Asa.'
        : io.some(j => tra(config.owner, j)) ? '⚔️ sei un owner di Asa.'
        : 'non sei un owner.'
      await scrivi(ctx, `${tag(io[0])}, ${ruolo}`, [io[0]])
    },
  },
  {
    nome: 'listaowner',
    categoria: 'strumenti',
    desc: 'Lista di creatore e owner (solo creatore)',
    cmd: ['listaowner'],
    run: async (ctx) => {
      if (!chiSono(ctx.m).some(j => tra(config.creatori, j))) return ctx.reply('Solo il creatore può vedere la lista.')
      const altri = config.owner.filter(j => !tra(config.creatori, j))
      const righe = [
        '👑 Creatore', ...config.creatori.map(tag), '',
        '⚔️ Owner', ...(altri.length ? altri.map((j, i) => `${i + 1}. ${tag(j)}`) : ['Nessuno']),
      ]
      await scrivi(ctx, righe.join('\n'), [...config.creatori, ...altri])
    },
  },
]
