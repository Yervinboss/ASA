const cat = require('../categorie')

const trova = (plugins, n) => plugins.get(String(n || '').toLowerCase().replace(/^\./, ''))
const owner = { categoria: 'owner', owner: true }

module.exports = [
  {
    ...owner, nome: 'setsottotitolo', cmd: ['setsottotitolo'],
    run: async ({ args, reply, prefisso, plugins }) => {
      const t = args.join(' ').trim()
      if (!t) return reply(`Uso: ${prefisso}setsottotitolo war devil`)
      const o = cat.leggiMenu(); o.sottotitolo = t; cat.salvaMenu(o)
      cat.sincronizza(plugins)
      await reply('✅ Sottotitolo aggiornato')
    },
  },
  {
    ...owner, nome: 'setfirma', cmd: ['setfirma'],
    run: async ({ args, reply, prefisso, plugins }) => {
      const t = args.join(' ').trim()
      if (!t) return reply(`Uso: ${prefisso}setfirma ⚔️ Asa`)
      const o = cat.leggiMenu(); o.firma = t; cat.salvaMenu(o)
      cat.sincronizza(plugins)
      await reply('✅ Firma aggiornata')
    },
  },
  {
    ...owner, nome: 'nascondi', cmd: ['nascondi'],
    run: async ({ args, reply, prefisso, plugins }) => {
      const p = trova(plugins, args[0])
      if (!p) return reply(`Uso: ${prefisso}nascondi <comando>`)
      const id = p.cmd[0]
      const o = cat.leggiMenu()
      if (!o.nascosti.includes(id)) o.nascosti.push(id)
      cat.salvaMenu(o); cat.sincronizza(plugins)
      await reply(`✅ ${id} nascosto dal menu`)
    },
  },
  {
    ...owner, nome: 'mostra', cmd: ['mostra'],
    run: async ({ args, reply, prefisso, plugins }) => {
      const p = trova(plugins, args[0])
      if (!p) return reply(`Uso: ${prefisso}mostra <comando>`)
      const id = p.cmd[0]
      const o = cat.leggiMenu()
      o.nascosti = o.nascosti.filter(x => x !== id)
      cat.salvaMenu(o); cat.sincronizza(plugins)
      await reply(`✅ ${id} di nuovo nel menu`)
    },
  },
  {
    ...owner, nome: 'sposta', cmd: ['sposta'],
    run: async ({ args, reply, prefisso, plugins }) => {
      const p = trova(plugins, args[0])
      const dest = (args[1] || '').toLowerCase()
      if (!p || !/^[a-z0-9]+$/.test(dest)) return reply(`Uso: ${prefisso}sposta <comando> <categoria>\n${prefisso}sposta <comando> reset`)
      const id = p.cmd[0]
      const o = cat.leggiMenu()
      if (dest === 'reset') delete o.spostati[id]
      else o.spostati[id] = dest
      cat.salvaMenu(o); cat.sincronizza(plugins)
      await reply(dest === 'reset' ? `✅ ${id} rimesso a posto` : `✅ ${id} → ${dest}`)
    },
  },
]
