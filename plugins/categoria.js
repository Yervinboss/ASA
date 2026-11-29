const fs = require('fs')
const path = require('path')
const pino = require('pino')
const { downloadMediaMessage } = require('@itsliaaa/baileys')
const categorie = require('../categorie')
const ui = require('../ui')

module.exports = [
  {
    nome: 'addcategoria',
    categoria: 'owner',
    owner: true,
    cmd: ['addcategoria'],
    run: async ({ args, reply, prefisso }) => {
      const id = (args[0] || '').toLowerCase()
      if (!/^[a-z0-9]+$/.test(id)) return reply(`Uso: ${prefisso}addcategoria musica 🎵 Musica`)
      const icona = args[1] || '📁'
      const titolo = args.slice(2).join(' ') || id[0].toUpperCase() + id.slice(1)
      categorie.salva({ id, icona, titolo })
      await reply(`✅ ${icona} ${titolo}\nNei plugin: categoria: '${id}'`)
    },
  },
  {
    nome: 'setcategoria',
    categoria: 'owner',
    owner: true,
    cmd: ['setcategoria'],
    run: async ({ sock, m, jid, reply, citato, prefisso, args, plugins }) => {
      categorie.sincronizza(plugins)
      const cat = ui.trovaCategoria(args[0])
      if (!cat) return reply(`Uso: ${prefisso}setcategoria <id> (con una foto)`)
      let bersaglio = m
      if (!m.message?.imageMessage && citato?.message?.imageMessage) {
        bersaglio = { key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message }
      }
      if (!bersaglio.message?.imageMessage) return reply(`Invia una foto con ${prefisso}setcategoria ${cat.id}`)
      const buffer = await downloadMediaMessage(bersaglio, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
      const file = ui.percorsoCategoria(cat.id)
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, buffer)
      await reply(`✅ Foto di ${cat.titolo} aggiornata`)
    },
  },
]
