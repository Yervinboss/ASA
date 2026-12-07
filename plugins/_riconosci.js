const fs = require('fs')
const path = require('path')
const pino = require('pino')
const { execFile } = require('child_process')
const { downloadMediaMessage, normalizeMessageContent, prepareWAMessageMedia, generateWAMessageFromContent } = require('@itsliaaa/baileys')

const CARTELLA = path.join(__dirname, '..', 'dati', 'stickeraudio')
const ultimi = new Map()

const sonda = (f) => new Promise((ok) => execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], (e, out) => ok(e ? 0 : Number(out) || 0)))

// quando arriva uno sticker che il bot ha gia fatto con l'audio, lo rimanda con l'audio
module.exports = async function riconosci({ sock, m, jid }) {
  if (m.key.fromMe) return false
  const x = normalizeMessageContent(m.message) || {}
  const s = x.stickerMessage
  if (!s || s.audioMessage || !s.fileSha256) return false

  const hex = Buffer.from(s.fileSha256).toString('hex')
  const file = path.join(CARTELLA, hex + '.ogg')
  if (!fs.existsSync(file)) {
    return false
  }
  const chiave = jid + ':' + hex
  if (Date.now() - (ultimi.get(chiave) || 0) < 8000) return false
  ultimi.set(chiave, Date.now())

  try {
    const buffer = await downloadMediaMessage(m, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
    const durata = Math.max(1, Math.round((await sonda(file)) || 10))
    const up = { upload: sock.waUploadToServer }
    const figura = await prepareWAMessageMedia({ sticker: buffer }, up)
    const audio = await prepareWAMessageMedia({ audio: fs.readFileSync(file), mimetype: 'audio/ogg; codecs=opus', ptt: false }, up)
    figura.stickerMessage.isAnimated = !!s.isAnimated
    figura.stickerMessage.audioMessage = { ...audio.audioMessage, seconds: durata, ptt: false }
    const msg = generateWAMessageFromContent(jid, { stickerMessage: figura.stickerMessage }, { quoted: m, userJid: sock.user.id })
    await sock.relayMessage(jid, msg.message, { messageId: msg.key.id })
  } catch (e) {
    console.log('Errore riconoscimento sticker ->', e.message)
  }
  return false
}
