const fs = require('fs')
const os = require('os')
const path = require('path')
const pino = require('pino')
const { execFile } = require('child_process')
const { downloadMediaMessage, normalizeMessageContent, prepareWAMessageMedia, generateWAMessageFromContent } = require('@itsliaaa/baileys')

const ffmpeg = (args) => new Promise((ok, no) => execFile('ffmpeg', args, { timeout: 60000 }, (e) => (e ? no(e) : ok())))

module.exports = {
  nome: 'stickeraudio',
  categoria: 'strumenti',
  desc: 'Video in sticker con audio',
  cmd: ['sa', 'stickeraudio'],
  run: async ({ sock, m, jid, citato, reply, prefisso }) => {
    let bersaglio = m
    let x = normalizeMessageContent(m.message) || {}
    if (!x.videoMessage && citato?.message) {
      x = normalizeMessageContent(citato.message) || {}
      bersaglio = { key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message }
    }
    if (!x.videoMessage) return reply(`Rispondi a un video con ${prefisso}sa`)
    if ((x.videoMessage.seconds || 0) > 10) return reply('Video troppo lungo: massimo 10 secondi.')

    const buffer = await downloadMediaMessage(bersaglio, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
    const id = Date.now() + '-' + Math.floor(Math.random() * 1e6)
    const mp4 = path.join(os.tmpdir(), `asa-${id}.mp4`)
    const webp = path.join(os.tmpdir(), `asa-${id}.webp`)
    const ogg = path.join(os.tmpdir(), `asa-${id}.ogg`)
    fs.writeFileSync(mp4, buffer)
    try {
      const filtro = 'scale=512:512:force_original_aspect_ratio=increase:flags=lanczos,crop=512:512,format=yuva420p,fps=15'
      await ffmpeg(['-y', '-i', mp4, '-vf', filtro, '-t', '8', '-loop', '0', '-an', '-q:v', '70', '-compression_level', '6', '-vcodec', 'libwebp', webp])
      await ffmpeg(['-y', '-i', mp4, '-vn', '-t', '8', '-c:a', 'libopus', '-b:a', '32k', ogg])
      const up = { upload: sock.waUploadToServer }
      const figura = await prepareWAMessageMedia({ sticker: fs.readFileSync(webp) }, up)
      const voce = await prepareWAMessageMedia({ audio: fs.readFileSync(ogg), mimetype: 'audio/ogg; codecs=opus' }, up)
      figura.stickerMessage.isAnimated = true
      figura.stickerMessage.audioMessage = { ...voce.audioMessage, seconds: Math.min(8, x.videoMessage.seconds || 8), ptt: false }
      const msg = generateWAMessageFromContent(jid, { stickerMessage: figura.stickerMessage }, { quoted: m, userJid: sock.user.id })
      await sock.relayMessage(jid, msg.message, { messageId: msg.key.id })
    } catch (e) {
      console.log('Errore stickeraudio ->', e.message)
      return reply(e.code === 'ENOENT' ? 'Serve ffmpeg: pkg install ffmpeg' : 'Non sono riuscito: ' + e.message.slice(0, 120))
    } finally {
      for (const f of [mp4, webp, ogg]) fs.rm(f, () => {})
    }
  },
}
