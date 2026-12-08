const fs = require('fs')
const os = require('os')
const path = require('path')
const pino = require('pino')
const crypto = require('crypto')
const { execFile } = require('child_process')
const { downloadMediaMessage, normalizeMessageContent } = require('@itsliaaa/baileys')

const ffmpeg = (args) => new Promise((ok, no) => execFile('ffmpeg', args, { timeout: 60000 }, (e) => (e ? no(e) : ok())))

// metadati WhatsApp: nome pacchetto e autore dentro il file webp
function creaExif(pack, autore) {
  const json = Buffer.from(JSON.stringify({
    'sticker-pack-id': crypto.randomBytes(16).toString('hex'),
    'sticker-pack-name': pack,
    'sticker-pack-publisher': autore,
    emojis: [],
  }), 'utf8')
  const testa = Buffer.from([0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00])
  const exif = Buffer.concat([testa, json])
  exif.writeUInt32LE(json.length, 14)
  return exif
}

function conExif(webp, exif) {
  if (webp.toString('ascii', 0, 4) !== 'RIFF' || webp.toString('ascii', 8, 12) !== 'WEBP') throw new Error('webp non valido')
  let chunks = []
  for (let o = 12; o + 8 <= webp.length;) {
    const tipo = webp.toString('ascii', o, o + 4)
    const len = webp.readUInt32LE(o + 4)
    chunks.push({ tipo, dati: Buffer.from(webp.subarray(o + 8, o + 8 + len)) })
    o += 8 + len + (len % 2)
  }
  chunks = chunks.filter(c => c.tipo !== 'EXIF')
  let vp8x = chunks.find(c => c.tipo === 'VP8X')
  if (!vp8x) {
    const d = Buffer.alloc(10)
    if (chunks.some(c => c.tipo === 'ALPH' || c.tipo === 'VP8L')) d[0] |= 0x10
    d.writeUIntLE(511, 4, 3)
    d.writeUIntLE(511, 7, 3)
    vp8x = { tipo: 'VP8X', dati: d }
    chunks.unshift(vp8x)
  }
  vp8x.dati[0] |= 0x08
  chunks.push({ tipo: 'EXIF', dati: exif })
  const parti = chunks.map(c => {
    const h = Buffer.alloc(8)
    h.write(c.tipo, 0, 'ascii')
    h.writeUInt32LE(c.dati.length, 4)
    return Buffer.concat([h, c.dati, c.dati.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)])
  })
  const corpo = Buffer.concat(parti)
  const testa = Buffer.alloc(12)
  testa.write('RIFF', 0, 'ascii')
  testa.writeUInt32LE(4 + corpo.length, 4)
  testa.write('WEBP', 8, 'ascii')
  return Buffer.concat([testa, corpo])
}

module.exports = [
  {
    nome: 'sticker',
    categoria: 'strumenti',
    desc: 'Foto o video in sticker',
    uso: '[intero] [pacchetto | autore]',
    cmd: ['sticker', 's', 'stiker'],
    timeout: 200000,
    cooldown: 4000,
    run: async ({ sock, m, jid, citato, args, reply, invia, prefisso }) => {
      let bersaglio = m
      let x = normalizeMessageContent(m.message) || {}
      if (!x.imageMessage && !x.videoMessage && citato?.message) {
        x = normalizeMessageContent(citato.message) || {}
        bersaglio = { key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message }
      }
      const video = !!x.videoMessage
      if (!x.imageMessage && !video) return reply(`Invia una foto o un video con ${prefisso}s, oppure rispondi a uno`)
      if (video && (x.videoMessage.seconds || 0) > 10) return reply('Video troppo lungo: massimo 10 secondi.')
      if (video && Number(String(x.videoMessage.fileLength || 0)) > 25 * 1048576) return reply('Video troppo pesante: massimo 25 MB.')

      const parti = args.join(' ').split('|').map(t => t.trim())
      const intero = /(^|\s)(intero|full|tutto)(\s|$)/i.test(parti[0])
      const pack = parti[0].replace(/(^|\s)(intero|full|tutto)(\s|$)/ig, ' ').trim() || 'ASA-BOT'
      const autore = parti[1] || m.pushName || 'Asa'

      const buffer = await downloadMediaMessage(bersaglio, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
      const id = Date.now() + '-' + Math.floor(Math.random() * 1e6)
      const entrata = path.join(os.tmpdir(), `asa-${id}.${video ? 'mp4' : 'jpg'}`)
      const uscita = path.join(os.tmpdir(), `asa-${id}.webp`)
      fs.writeFileSync(entrata, buffer)
      try {
        const filtro = (intero
          ? 'scale=512:512:force_original_aspect_ratio=decrease:flags=lanczos,pad=512:512:-1:-1:color=0x00000000'
          : 'scale=512:512:force_original_aspect_ratio=increase:flags=lanczos,crop=512:512') + ',format=yuva420p'
        const prove = video
          ? [{ q: 30, fps: 10, t: 10 }, { q: 22, fps: 8, t: 10 }, { q: 15, fps: 8, t: 9 }, { q: 10, fps: 8, t: 8 }, { q: 6, fps: 6, t: 6 }]
          : [{ q: 85 }, { q: 70 }, { q: 55 }, { q: 40 }, { q: 25 }]
        const limite = video ? 400 * 1024 : 90 * 1024
        for (const p of prove) {
          const opzioni = video
            ? ['-vf', filtro + ',fps=' + p.fps, '-t', String(p.t), '-loop', '0', '-an', '-q:v', String(p.q), '-compression_level', '6']
            : ['-vf', filtro, '-q:v', String(p.q), '-compression_level', '6', '-preset', 'picture']
          await ffmpeg(['-y', '-i', entrata, ...opzioni, '-vcodec', 'libwebp', uscita])
          if (fs.statSync(uscita).size <= limite) break
        }
        if (fs.statSync(uscita).size > (video ? 500 : 100) * 1024) return reply('Troppo pesante per diventare sticker, prova con un file piu semplice.')
        let webp = fs.readFileSync(uscita)
        try { webp = conExif(webp, creaExif(pack, autore)) } catch (e) { console.log('Exif sticker ->', e.message) }
        await invia({ sticker: webp })
      } catch (e) {
        if (e.code === 'ENOENT') return reply('Serve ffmpeg: pkg install ffmpeg')
        throw e
      } finally {
        for (const f of [entrata, uscita]) fs.rm(f, () => {})
      }
    },
  },
  {
    nome: 'ruba',
    categoria: 'strumenti',
    desc: 'Rifà uno sticker col tuo nome',
    uso: '[pacchetto | autore]',
    cmd: ['ruba', 'steal'],
    run: async ({ sock, m, jid, citato, args, reply, invia, prefisso }) => {
      const st = citato?.message && normalizeMessageContent(citato.message)?.stickerMessage
      if (!st) return reply(`Rispondi a uno sticker con ${prefisso}ruba`)
      const parti = args.join(' ').split('|').map(t => t.trim())
      const pack = parti[0] || 'ASA-BOT'
      const autore = parti[1] || m.pushName || 'Asa'
      const bersaglio = { key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message }
      const buffer = await downloadMediaMessage(bersaglio, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
      await invia({ sticker: conExif(buffer, creaExif(pack, autore)) })
    },
  },
]
