const fs = require('fs')
const os = require('os')
const path = require('path')
const pino = require('pino')
const crypto = require('crypto')
const { execFile } = require('child_process')
const { downloadMediaMessage, normalizeMessageContent, prepareWAMessageMedia, generateWAMessageFromContent } = require('@itsliaaa/baileys')

const PACK = 'ASA-BOT'
const AUTORE = 'BY ASA'
const MASSIMO = 20
const SCADENZA = 5 * 60 * 1000
const attesa = new Map()

const ffmpeg = (args) => new Promise((ok, no) => execFile('ffmpeg', args, { timeout: 120000 }, (e) => (e ? no(e) : ok())))

const sonda = (f) => new Promise((ok) => execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], (e, out) => ok(e ? 0 : Number(out) || 0)))

function unico(webp) {
  if (webp.toString('ascii', 0, 4) !== 'RIFF' || webp.toString('ascii', 8, 12) !== 'WEBP') return webp
  const pezzi = []
  let i = 12
  while (i + 8 <= webp.length) {
    const nome = webp.toString('ascii', i, i + 4)
    const l = webp.readUInt32LE(i + 4)
    pezzi.push({ nome, dati: webp.subarray(i + 8, i + 8 + l) })
    i += 8 + l + (l % 2)
  }
  const vp8x = pezzi.find((p) => p.nome === 'VP8X')
  const corpo = pezzi.filter((p) => p.nome !== 'VP8X' && p.nome !== 'EXIF')
  let flags = 0, w = 0, h = 0
  if (vp8x) {
    flags = vp8x.dati[0]
    w = vp8x.dati.readUIntLE(4, 3) + 1
    h = vp8x.dati.readUIntLE(7, 3) + 1
  } else {
    const img = corpo.find((p) => p.nome === 'VP8 ' || p.nome === 'VP8L')
    if (!img) return webp
    if (img.nome === 'VP8L') {
      const b = img.dati.readUInt32LE(1)
      w = (b & 0x3fff) + 1
      h = ((b >>> 14) & 0x3fff) + 1
      if ((b >>> 28) & 1) flags |= 0x10
    } else {
      w = img.dati.readUInt16LE(6) & 0x3fff
      h = img.dati.readUInt16LE(8) & 0x3fff
    }
  }
  flags |= 0x08
  const testa = Buffer.alloc(10)
  testa[0] = flags
  testa.writeUIntLE(w - 1, 4, 3)
  testa.writeUIntLE(h - 1, 7, 3)
  const json = Buffer.from(JSON.stringify({ 'sticker-pack-id': 'asa-' + crypto.randomBytes(6).toString('hex'), 'sticker-pack-name': PACK, 'sticker-pack-publisher': AUTORE, emojis: [''] }), 'utf8')
  const intest = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00])
  const exif = Buffer.concat([intest, json])
  exif.writeUInt32LE(json.length, 14)
  const lista = [{ nome: 'VP8X', dati: testa }, ...corpo, { nome: 'EXIF', dati: exif }]
  const parti = [Buffer.from('RIFF', 'ascii'), Buffer.alloc(4), Buffer.from('WEBP', 'ascii')]
  for (const p of lista) {
    const c = Buffer.alloc(8)
    c.write(p.nome, 0, 'ascii')
    c.writeUInt32LE(p.dati.length, 4)
    parti.push(c, p.dati)
    if (p.dati.length % 2) parti.push(Buffer.alloc(1))
  }
  const tot = Buffer.concat(parti)
  tot.writeUInt32LE(tot.length - 8, 4)
  return tot
}

module.exports = {
  nome: 'stickervocale',
  categoria: 'strumenti',
  desc: 'Unisce uno sticker (animato o no) e un vocale',
  cmd: ['sv', 'stickervocale'],
  ancheInPrivato: true,
  messaggio: require('./_riconosci'),
  run: async ({ sock, m, jid, citato, reply, prefisso }) => {
    for (const [k, v] of attesa) if (v.scade < Date.now()) attesa.delete(k)   // butto via i buffer scaduti
    if (!citato?.message) return reply(`Rispondi a uno sticker o a un vocale con ${prefisso}sv`)
    const x = normalizeMessageContent(citato.message) || {}
    const tipo = x.stickerMessage ? 'sticker' : x.audioMessage ? 'audio' : null
    if (!tipo) return reply('Rispondi a uno sticker (animato o no) oppure a un vocale.')

    const mittente = m.key.participant || m.key.remoteJid
    const chiave = jid + ':' + mittente
    const bersaglio = { key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message }
    const buffer = await downloadMediaMessage(bersaglio, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
    const nuovo = { tipo, buffer, animato: !!x.stickerMessage?.isAnimated, scade: Date.now() + SCADENZA }

    const prima = attesa.get(chiave)
    if (!prima || prima.scade < Date.now() || prima.tipo === tipo) {
      attesa.set(chiave, nuovo)
      const sostituito = prima && prima.scade >= Date.now() && prima.tipo === tipo
      const cosa = tipo === 'sticker' ? 'Sticker' : 'Vocale'
      const manca = tipo === 'sticker' ? 'al vocale' : 'allo sticker'
      return reply(`${cosa} ${sostituito ? 'sostituito' : 'preso'}. Ora rispondi ${manca} con ${prefisso}sv (valido 5 minuti)`)
    }
    attesa.delete(chiave)
    const sticker = tipo === 'sticker' ? nuovo : prima
    const voce = tipo === 'audio' ? nuovo : prima

    const id = Date.now() + '-' + Math.floor(Math.random() * 1e6)
    const entrata = path.join(os.tmpdir(), `sv-${id}-in.bin`)
    const ogg = path.join(os.tmpdir(), `sv-${id}.ogg`)
    fs.writeFileSync(entrata, voce.buffer)
    try {
      await ffmpeg(['-y', '-i', entrata, '-vn', '-t', String(MASSIMO), '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', '-application', 'voip', ogg])
      const durata = Math.max(1, Math.round((await sonda(ogg)) || MASSIMO))

      const up = { upload: sock.waUploadToServer }
      const figura = await prepareWAMessageMedia({ sticker: unico(sticker.buffer) }, up)
      const audio = await prepareWAMessageMedia({ audio: fs.readFileSync(ogg), mimetype: 'audio/ogg; codecs=opus', ptt: false }, up)
      figura.stickerMessage.isAnimated = sticker.animato
      figura.stickerMessage.audioMessage = { ...audio.audioMessage, seconds: durata, ptt: false }
      try {
        const cartella = path.join(__dirname, '..', 'dati', 'stickeraudio')
        fs.mkdirSync(cartella, { recursive: true })
        fs.copyFileSync(ogg, path.join(cartella, Buffer.from(figura.stickerMessage.fileSha256).toString('hex') + '.ogg'))
        const orig = crypto.createHash('sha256').update(sticker.buffer).digest('hex')
        fs.copyFileSync(ogg, path.join(cartella, orig + '.ogg'))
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
