const fs = require('fs')
const os = require('os')
const path = require('path')
const pino = require('pino')
const { execFile } = require('child_process')
const { downloadMediaMessage, normalizeMessageContent } = require('@itsliaaa/baileys')

const ffmpeg = (args) => new Promise((ok, no) => execFile('ffmpeg', args, { timeout: 60000 }, (e) => (e ? no(e) : ok())))

module.exports = {
  nome: 'sticker',
  categoria: 'strumenti',
  desc: 'Foto o video in sticker ("intero" per non tagliare)',
  uso: '[intero]',
  cmd: ['sticker', 's', 'stiker'],
  run: async ({ sock, m, jid, citato, args, reply, invia, prefisso }) => {
    let bersaglio = m
    let x = normalizeMessageContent(m.message) || {}
    if (!x.imageMessage && !x.videoMessage && citato?.message) {
      x = normalizeMessageContent(citato.message) || {}
      bersaglio = { key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message }
    }
    const video = !!x.videoMessage
    if (!x.imageMessage && !video) return reply(`Invia una foto o un video con la didascalia ${prefisso}sticker, oppure rispondi a uno con ${prefisso}sticker`)
    if (video && (x.videoMessage.seconds || 0) > 10) return reply('Il video è troppo lungo: massimo 10 secondi.')

    const buffer = await downloadMediaMessage(bersaglio, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
    const id = Date.now() + '-' + Math.floor(Math.random() * 1e6)
    const entrata = path.join(os.tmpdir(), `asa-${id}.${video ? 'mp4' : 'jpg'}`)
    const uscita = path.join(os.tmpdir(), `asa-${id}.webp`)
    fs.writeFileSync(entrata, buffer)
    try {
      // di base riempie tutto il quadrato (taglia i bordi); con "intero" tiene tutta l'immagine con bordi trasparenti
      const intero = /^(intero|full|tutto)$/i.test(args[0] || '')
      const filtro = (intero
        ? 'scale=512:512:force_original_aspect_ratio=decrease:flags=lanczos,pad=512:512:-1:-1:color=0x00000000'
        : 'scale=512:512:force_original_aspect_ratio=increase:flags=lanczos,crop=512:512') + ',format=yuva420p'
      const opzioni = video
        ? ['-vf', filtro + ',fps=15', '-t', '8', '-loop', '0', '-an', '-q:v', '70', '-compression_level', '6']
        : ['-vf', filtro, '-q:v', '88', '-compression_level', '6', '-preset', 'picture']
      await ffmpeg(['-y', '-i', entrata, ...opzioni, '-vcodec', 'libwebp', uscita])
      await invia({ sticker: fs.readFileSync(uscita) })
    } catch (e) {
      if (e.code === 'ENOENT') return reply('Per creare gli sticker serve ffmpeg. Nel terminale scrivi: pkg install ffmpeg')
      throw e
    } finally {
      for (const f of [entrata, uscita]) fs.rm(f, () => {})
    }
  },
}
