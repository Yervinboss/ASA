const fs = require('fs')
const os = require('os')
const path = require('path')
const pino = require('pino')
const { execFile } = require('child_process')
const { downloadMediaMessage, normalizeMessageContent, prepareWAMessageMedia, generateWAMessageFromContent } = require('@itsliaaa/baileys')

const ffmpeg = (args) => new Promise((ok, no) => execFile('ffmpeg', args, { timeout: 60000 }, (e) => (e ? no(e) : ok())))

const attesa = new Map()
const SCADENZA = 3 * 60 * 1000

module.exports = {
  nome: 'stickervocale',
  categoria: 'strumenti',
  desc: 'Unisce uno sticker animato e un vocale',
  cmd: ['sv', 'stickervocale'],
  run: async ({ sock, m, jid, citato, reply, prefisso }) => {
    if (!citato?.message) return reply(`Rispondi a uno sticker animato o a un vocale con ${prefisso}sv`)
    const x = normalizeMessageContent(citato.message) || {}
    const tipo = x.stickerMessage ? 'sticker' : x.audioMessage ? 'audio' : null
    if (!tipo) return reply('Rispondi a uno sticker animato o a un vocale.')
    if (tipo === 'sticker' && !x.stickerMessage.isAnimated) return reply('Lo sticker deve essere animato.')

    const mittente = m.key.participant || m.key.remoteJid
    const chiave = jid + ':' + mittente
    const bersaglio = { key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message }
    const buffer = await downloadMediaMessage(bersaglio, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
    const nuovo = { tipo, buffer, secondi: x.audioMessage?.seconds || 0, scade: Date.now() + SCADENZA }

    const prima = attesa.get(chiave)
    if (!prima || prima.scade < Date.now() || prima.tipo === tipo) {
      attesa.set(chiave, nuovo)
      return reply(tipo === 'sticker' ? `Sticker preso. Ora rispondi al vocale con ${prefisso}sv` : `Vocale preso. Ora rispondi allo sticker animato con ${prefisso}sv`)
    }
    attesa.delete(chiave)
    const sticker = tipo === 'sticker' ? nuovo : prima
    const voce = tipo === 'audio' ? nuovo : prima

    const id = Date.now() + '-' + Math.floor(Math.random() * 1e6)
    const entrata = path.join(os.tmpdir(), `sv-${id}-in.ogg`)
    const ogg = path.join(os.tmpdir(), `sv-${id}.ogg`)
    fs.writeFileSync(entrata, voce.buffer)
    try {
      await ffmpeg(['-y', '-i', entrata, '-vn', '-t', '10', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', '-application', 'voip', ogg])
      const up = { upload: sock.waUploadToServer }
      const figura = await prepareWAMessageMedia({ sticker: sticker.buffer }, up)
      const audio = await prepareWAMessageMedia({ audio: fs.readFileSync(ogg), mimetype: 'audio/ogg; codecs=opus', ptt: false }, up)
      figura.stickerMessage.isAnimated = true
      figura.stickerMessage.audioMessage = { ...audio.audioMessage, seconds: Math.min(10, voce.secondi || 10), ptt: false }
        try {
          const cartella = path.join(__dirname, '..', 'dati', 'stickeraudio')
          fs.mkdirSync(cartella, { recursive: true })
          fs.copyFileSync(ogg, path.join(cartella, Buffer.from(figura.stickerMessage.fileSha256).toString('hex') + '.ogg'))
        } catch (e) { console.log('audio dello sticker non salvato ->', e.message) }
      const msg = generateWAMessageFromContent(jid, { stickerMessage: figura.stickerMessage }, { quoted: m, userJid: sock.user.id })
      await sock.relayMessage(jid, msg.message, { messageId: msg.key.id })
    } catch (e) {
      console.log('Errore stickervocale ->', e.message)
      return reply(e.code === 'ENOENT' ? 'Serve ffmpeg: pkg install ffmpeg' : 'Non sono riuscito: ' + e.message.slice(0, 120))
    } finally {
      for (const f of [entrata, ogg]) fs.rm(f, () => {})
    }
  },
}
