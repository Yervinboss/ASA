const fs = require('fs')
const path = require('path')
const pino = require('pino')
const { downloadMediaMessage } = require('@itsliaaa/baileys')
const config = require('../config')
const { percorsoCategoria } = require('../ui')

module.exports = config.categorie.map((c) => {
  const nomi = [...new Set(['set' + c.id, 'set' + c.titolo.toLowerCase().replace(/\s+/g, '')])]
  return {
    nome: 'set' + c.id,
    nascosto: true,
    owner: true,
    cmd: nomi,
    run: async ({ sock, m, jid, reply, citato, prefisso }) => {
      let bersaglio = m
      if (!m.message?.imageMessage && citato?.message?.imageMessage) {
        bersaglio = {
          key: { remoteJid: jid, id: citato.id, participant: citato.partecipante },
          message: citato.message,
        }
      }
      if (!bersaglio.message?.imageMessage) {
        return reply(`Invia una foto con la didascalia ${prefisso}${nomi[0]}, oppure rispondi a una foto con ${prefisso}${nomi[0]}`)
      }
      const buffer = await downloadMediaMessage(
        bersaglio, 'buffer', {},
        { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage },
      )
      const file = percorsoCategoria(c.id)
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, buffer)
      await reply(`✅ Foto della categoria ${c.titolo} aggiornata. Aprila dal ${prefisso}menu per vederla.`)
    },
  }
})
