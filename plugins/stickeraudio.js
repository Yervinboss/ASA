const fs = require('fs')
const os = require('os')
const path = require('path')
const pino = require('pino')
const { execFile } = require('child_process')
const { downloadMediaMessage, normalizeMessageContent, prepareWAMessageMedia, generateWAMessageFromContent } = require('@itsliaaa/baileys')

const PACK = 'ASA-BOT'
const AUTORE = 'BY ASA'
const MASSIMO = 20
const LIMITE = 480 * 1024
const TENTATIVI = [
  { q: 35, fps: 12 },
  { q: 28, fps: 10 },
  { q: 20, fps: 10 },
  { q: 15, fps: 8 },
  { q: 10, fps: 8 },
  { q: 7, fps: 6 },
  { q: 4, fps: 5 },
]

const ffmpeg = (args) => new Promise((ok, no) => execFile('ffmpeg', args, { timeout: 45000 }, (e) => (e ? no(e) : ok())))

const sonda = (f) => new Promise((ok) => execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], (e, out) => ok(e ? '?' : Number(out).toFixed(1))))

function infoWebp(buf) {
  let i = 12, tot = 0, n = 0
  while (i + 8 <= buf.length) {
    const t = buf.toString('ascii', i, i + 4)
    const l = buf.readUInt32LE(i + 4)
    if (t === 'ANMF') { tot += buf.readUIntLE(i + 8 + 12, 3); n++ }
    i += 8 + l + (l % 2)
  }
  return { n, tot }
}

function metadati(webp) {
  if (webp.toString('ascii', 12, 16) !== 'VP8X') return webp
  const json = Buffer.from(JSON.stringify({ 'sticker-pack-id': 'asa-bot', 'sticker-pack-name': PACK, 'sticker-pack-publisher': AUTORE, emojis: [''] }), 'utf8')
  const testa = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00])
  const exif = Buffer.concat([testa, json])
  exif.writeUInt32LE(json.length, 14)
  const out = Buffer.from(webp)
  out[20] |= 0x08
  const chunk = Buffer.alloc(8)
  chunk.write('EXIF', 0, 'ascii')
  chunk.writeUInt32LE(exif.length, 4)
  const pad = Buffer.alloc(exif.length % 2)
  const tot = Buffer.concat([out, chunk, exif, pad])
  tot.writeUInt32LE(tot.length - 8, 4)
  return tot
}

module.exports = {
  nome: 'stickeraudio',
  categoria: 'strumenti',
  desc: 'Video in sticker con audio',
  cmd: ['sa', 'stickeraudio'],
  timeout: 150000,
  cooldown: 4000,
  run: async ({ sock, m, jid, citato, reply, prefisso }) => {
    let bersaglio = m
    let x = normalizeMessageContent(m.message) || {}
    if (!x.videoMessage && citato?.message) {
      x = normalizeMessageContent(citato.message) || {}
      bersaglio = { key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message }
    }
    if (!x.videoMessage) return reply(`Rispondi a un video con ${prefisso}sa`)
    if ((x.videoMessage.seconds || 0) > MASSIMO) return reply(`Video troppo lungo: massimo ${MASSIMO} secondi.`)

    const buffer = await downloadMediaMessage(bersaglio, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
    const id = Date.now() + '-' + Math.floor(Math.random() * 1e6)
    const mp4 = path.join(os.tmpdir(), `asa-${id}.mp4`)
    const webp = path.join(os.tmpdir(), `asa-${id}.webp`)
    const ogg = path.join(os.tmpdir(), `asa-${id}.ogg`)
    fs.writeFileSync(mp4, buffer)
    try {
      const durata = Math.min(x.videoMessage.seconds || MASSIMO, MASSIMO)
      const inizio = Date.now()
      for (const t of TENTATIVI) {
        if (Date.now() - inizio > 100000) break
        const filtro = `scale=512:512:force_original_aspect_ratio=increase:flags=lanczos,crop=512:512,format=yuva420p,fps=${t.fps}`
        await ffmpeg(['-y', '-i', mp4, '-vf', filtro, '-t', String(durata), '-loop', '0', '-an', '-q:v', String(t.q), '-compression_level', '6', '-vcodec', 'libwebp', webp])
        if (fs.statSync(webp).size <= LIMITE) break
      }
      if (fs.statSync(webp).size > 500 * 1024) return reply('Video troppo pesante per diventare sticker, prova uno piu corto o piu semplice.')

      let haAudio = true
      try {
        await ffmpeg(['-y', '-i', mp4, '-vn', '-t', String(durata), '-map', 'a:0', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', '-application', 'voip', ogg])
      } catch (e) {
        if (e.code === 'ENOENT') throw e
        haAudio = false
      }


      const up = { upload: sock.waUploadToServer }
      const figura = await prepareWAMessageMedia({ sticker: metadati(fs.readFileSync(webp)) }, up)
      figura.stickerMessage.isAnimated = true
      if (haAudio) {
        const voce = await prepareWAMessageMedia({ audio: fs.readFileSync(ogg), mimetype: 'audio/ogg; codecs=opus', ptt: false }, up)
        figura.stickerMessage.audioMessage = { ...voce.audioMessage, seconds: durata, ptt: false }
        try {
          const cartella = path.join(__dirname, '..', 'dati', 'stickeraudio')
          fs.mkdirSync(cartella, { recursive: true })
          fs.copyFileSync(ogg, path.join(cartella, Buffer.from(figura.stickerMessage.fileSha256).toString('hex') + '.ogg'))
        } catch (e) { console.log('audio dello sticker non salvato ->', e.message) }
      }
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
