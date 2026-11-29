const cat = require('../categorie')
const config = require('../config')
const ui = require('../ui')

const base = { categoria: 'owner', owner: true }

module.exports = [
  {
    ...base, nome: 'rmcategoria', cmd: ['rmcategoria'],
    run: async ({ args, reply, prefisso, plugins }) => {
      cat.sincronizza(plugins)
      const c = ui.trovaCategoria(args[0])
      if (!c) return reply(`Uso: ${prefisso}rmcategoria <id>`)
      const o = cat.leggiMenu()
      if (!o.rimosse.includes(c.id)) o.rimosse.push(c.id)
      cat.salvaMenu(o)
      cat.sincronizza(plugins)
      await reply(`✅ ${c.titolo} tolta dal menu`)
    },
  },
  {
    ...base, nome: 'ordina', cmd: ['ordina'],
    run: async ({ args, reply, prefisso, plugins }) => {
      cat.sincronizza(plugins)
      const ids = args.map(a => (ui.trovaCategoria(a) || {}).id).filter(Boolean)
      if (!ids.length) return reply(`Uso: ${prefisso}ordina strumenti gruppo giochi`)
      const o = cat.leggiMenu()
      o.ordine = [...new Set(ids)]
      cat.salvaMenu(o)
      cat.sincronizza(plugins)
      await reply('✅ Ordine aggiornato')
    },
  },
  {
    ...base, nome: 'categorie', cmd: ['categorie'],
    run: async ({ reply, plugins }) => {
      cat.sincronizza(plugins)
      await reply(config.categorie.map((c, i) => `${i + 1}. ${c.icona} ${c.titolo} (${c.id})`).join('\n'))
    },
  },
]
