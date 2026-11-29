const fs = require('fs')
const path = require('path')

const base = { categoria: 'owner', owner: true }
const file = (n) => path.join(__dirname, 'custom-' + n + '.js')

module.exports = [
  {
    ...base, nome: 'addcomando', cmd: ['addcomando'],
    run: async ({ args, reply, prefisso, plugins }) => {
      const parti = args.join(' ').split('|').map(x => x.trim())
      const [nome, categoria] = (parti[0] || '').toLowerCase().split(/\s+/)
      const risposta = parti.length > 2 ? parti.slice(2).join(' | ') : parti[1]
      const desc = parti.length > 2 ? parti[1] : ''
      if (!/^[a-z0-9]+$/.test(nome || '') || !/^[a-z0-9]+$/.test(categoria || '') || !risposta) {
        return reply(`Uso: ${prefisso}addcomando nome categoria | spiegazione | risposta`)
      }
      if (plugins.has(nome) && !fs.existsSync(file(nome))) return reply(`❌ ${prefisso}${nome} esiste già`)
      const codice = 'module.exports = {\n' +
        `  nome: ${JSON.stringify(nome)},\n` +
        `  categoria: ${JSON.stringify(categoria)},\n` +
        `  desc: ${JSON.stringify(desc)},\n` +
        `  cmd: [${JSON.stringify(nome)}],\n` +
        `  run: async (ctx) => ctx.reply(${JSON.stringify(risposta)}),\n` +
        '}\n'
      fs.writeFileSync(file(nome), codice)
      await reply(`✅ ${prefisso}${nome} attivo in ${categoria}`)
    },
  },
  {
    ...base, nome: 'rmcomando', cmd: ['rmcomando'],
    run: async ({ args, reply, prefisso }) => {
      const nome = (args[0] || '').toLowerCase().replace(/^\./, '')
      if (!/^[a-z0-9]+$/.test(nome)) return reply(`Uso: ${prefisso}rmcomando nome`)
      if (!fs.existsSync(file(nome))) return reply('❌ Non è un comando creato con addcomando')
      fs.unlinkSync(file(nome))
      await reply(`✅ ${prefisso}${nome} eliminato`)
    },
  },
]
