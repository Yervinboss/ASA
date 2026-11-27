const fs = require('fs')
const path = require('path')
const pino = require('pino')
const { downloadMediaMessage } = require('@itsliaaa/baileys')
const { percorsoImmagine } = require('../ui')

module.exports = {
  nome: 'setmenu',
  nascosto: true,
  owner: true,
  cmd: ['setmenu'],
  run: async ({ sock, m, jid, reply, citato, prefisso }) => {
    let bersaglio = m
    if (!m.message.imageMessage && citato?.message?.imageMessage) {
      bersaglio = {
        key: { remoteJid: jid, id: citato.id, participant: citato.partecipante },
        message: citato.message,
      }
    }
    if (!bersaglio.message?.imageMessage) {
      return reply(`Invia una foto con la didascalia ${prefisso}setmenu, oppure rispondi a una foto con ${prefisso}setmenu`)
    }
    const buffer = await downloadMediaMessage(
      bersaglio, 'buffer', {},
      { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage },
    )
    const file = percorsoImmagine()
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, buffer)
    await reply(`✅ Foto del menu aggiornata. Scrivi ${prefisso}menu per vederla.`)
  },
}
