const fs = require('fs')
const path = require('path')
const pino = require('pino')
const { downloadMediaMessage } = require('@itsliaaa/baileys')
const config = require('../config')

module.exports = {
  nome: 'setmenu',
  nascosto: true,
  cmd: ['setmenu'],
  run: async ({ sock, m, jid, reply }) => {
    const chi = m.key.participant || m.key.remoteJid
    if (!config.owner.includes(chi)) {
      return reply('Solo il proprietario può cambiare la foto del menu.')
    }

    let bersaglio = m
    const info = m.message.extendedTextMessage?.contextInfo
    if (!m.message.imageMessage && info?.quotedMessage?.imageMessage) {
      bersaglio = {
        key: { remoteJid: jid, id: info.stanzaId, participant: info.participant },
        message: info.quotedMessage,
      }
    }
    if (!bersaglio.message?.imageMessage) {
      return reply('Invia una foto con la didascalia .setmenu, oppure rispondi a una foto con .setmenu')
    }

    const buffer = await downloadMediaMessage(
      bersaglio, 'buffer', {},
      { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage },
    )
    const cartella = path.join(__dirname, '..', 'immagini')
    fs.mkdirSync(cartella, { recursive: true })
    fs.writeFileSync(path.join(cartella, 'menu.jpg'), buffer)
    await reply('✅ Foto del menu aggiornata. Scrivi .menu per vederla.')
  },
}
