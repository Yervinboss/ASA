const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')

// nome che compare quando salvi lo sticker
const PACK = 'ASA-BOT'
const AUTORE = 'BY ZENO'

const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36'
const enc = encodeURIComponent

// ───────── stile gotico grassetto ─────────
function gotico(t) {
  return [...String(t)].map(c => {
    if (c >= 'a' && c <= 'z') return String.fromCodePoint(0x1D586 + c.charCodeAt(0) - 97)
    if (c >= 'A' && c <= 'Z') return String.fromCodePoint(0x1D56C + c.charCodeAt(0) - 65)
    return c
  }).join('')
}
const testata = (t) => `༺ ${gotico(t)} ༻`
const riga = (k, v) => `† ${gotico(k)} » ${v}`

const lancia = (cmd, args, ms = 60000) => new Promise((ok, no) =>
  execFile(cmd, args, { timeout: ms, maxBuffer: 10 * 1024 * 1024 }, (e, out, err) => (e ? no(Object.assign(e, { stderr: String(err || '') })) : ok(String(out)))))

// scrive nome del pacchetto e autore dentro lo sticker (EXIF), anche se il webp è "semplice"
function metadati(webp, idPacchetto) {
  const json = Buffer.from(JSON.stringify({ 'sticker-pack-id': idPacchetto, 'sticker-pack-name': PACK, 'sticker-pack-publisher': AUTORE, emojis: [''] }), 'utf8')
  const testa = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00])
  const exif = Buffer.concat([testa, json])
  exif.writeUInt32LE(json.length, 14)

  let corpo = Buffer.from(webp.subarray(12))
  const tipo = webp.toString('ascii', 12, 16)
  if (tipo === 'VP8X') {
    corpo[8] |= 0x08
  } else {
    let w, h, alfa = 0
    if (tipo === 'VP8 ') { w = webp.readUInt16LE(26) & 0x3fff; h = webp.readUInt16LE(28) & 0x3fff }
    else if (tipo === 'VP8L') { const b = webp.readUInt32LE(21); w = (b & 0x3fff) + 1; h = ((b >> 14) & 0x3fff) + 1; alfa = (b >> 28) & 1 }
    else return webp
    const vp8x = Buffer.alloc(18)
    vp8x.write('VP8X', 0, 'ascii')
    vp8x.writeUInt32LE(10, 4)
    vp8x[8] = 0x08 | (alfa ? 0x10 : 0)
    vp8x.writeUIntLE(w - 1, 12, 3)
    vp8x.writeUIntLE(h - 1, 15, 3)
    corpo = Buffer.concat([vp8x, corpo])
  }
  const chunk = Buffer.alloc(8)
  chunk.write('EXIF', 0, 'ascii')
  chunk.writeUInt32LE(exif.length, 4)
  const out = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), corpo, chunk, exif, Buffer.alloc(exif.length % 2)])
  out.writeUInt32LE(out.length - 8, 4)
  return out
}

async function cercaBing(query) {
  const url = 'https://www.bing.com/images/search?q=' + enc(query) + '&qft=+filterui:photo-transparent&form=IRFLTR&first=1'
  const r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': UA, 'Accept-Language': 'it-IT,it;q=0.9,en;q=0.8', Cookie: 'SRCHHPGUSR=ADLT=STRICT' } })
  const html = await r.text()
  return [...html.matchAll(/murl&quot;:&quot;(.*?)&quot;/g)].map(m => m[1].replace(/&amp;/g, '&'))
}

async function cercaDDG(query) {
  const home = await (await fetch('https://duckduckgo.com/?q=' + enc(query) + '&iax=images&ia=images', { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': UA } })).text()
  const vqd = (home.match(/vqd=["']?([\d-]+)["']?/) || [])[1]
  if (!vqd) throw new Error('vqd non trovato')
  const r = await fetch(`https://duckduckgo.com/i.js?l=it-it&o=json&q=${enc(query)}&vqd=${vqd}&f=,,,,,&p=1`, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': UA, Referer: 'https://duckduckgo.com/' } })
  const j = await r.json()
  return (j.results || []).map(x => x.image).filter(Boolean)
}

async function candidati(tema) {
  const query = tema + ' sticker png'
  let lista = []
  try { lista = await cercaBing(query) } catch (e) { console.log('pacchetto: bing ->', e.message) }
  if (lista.length < 10) {
    try { lista = lista.concat(await cercaDDG(query)) } catch (e) { console.log('pacchetto: duckduckgo ->', e.message) }
  }
  return [...new Set(lista.filter(u => /^https?:\/\//i.test(u)))].slice(0, 40)
}

async function scarica(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': UA, Accept: 'image/*' } })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  const tipo = r.headers.get('content-type') || ''
  if (!/^image\/(png|jpe?g|webp)/i.test(tipo)) throw new Error('tipo ' + tipo)
  const buf = Buffer.from(await r.arrayBuffer())
  const m4 = buf.subarray(0, 4).toString('hex')
  if (!/^(89504e47|ffd8ff|52494646)/.test(m4)) throw new Error('file non immagine')
  if (buf.length > 8 * 1024 * 1024) throw new Error('troppo grande')
  return buf
}

async function inSticker(buf) {
  const id = Date.now() + '-' + Math.floor(Math.random() * 1e6)
  const entrata = path.join(os.tmpdir(), `pk-${id}.img`)
  const uscita = path.join(os.tmpdir(), `pk-${id}.webp`)
  fs.writeFileSync(entrata, buf)
  try {
    const filtro = 'scale=512:512:force_original_aspect_ratio=decrease:flags=lanczos,pad=512:512:-1:-1:color=0x00000000,format=yuva420p'
    for (const q of [80, 60, 40, 25]) {
      await lancia('ffmpeg', ['-y', '-i', entrata, '-vf', filtro, '-frames:v', '1', '-q:v', String(q), '-compression_level', '6', '-preset', 'picture', '-vcodec', 'libwebp', uscita])
      if (fs.statSync(uscita).size <= 90 * 1024) return fs.readFileSync(uscita)
    }
    throw new Error('troppo pesante')
  } finally {
    fs.rm(entrata, () => {})
    fs.rm(uscita, () => {})
  }
}

// scarica e converte più immagini in parallelo, fermandosi appena ne ha abbastanza
async function preparaTutti(lista, quanti, idPacchetto) {
  const pronti = []
  let i = 0
  const operai = Array.from({ length: 5 }, async () => {
    while (pronti.length < quanti) {
      const url = lista[i++]
      if (!url) return
      try {
        pronti.push(metadati(await inSticker(await scarica(url)), idPacchetto))
      } catch (e) {
        if (e.code === 'ENOENT') throw e
        console.log('pacchetto: immagine scartata ->', e.message)
      }
    }
  })
  await Promise.all(operai)
  return pronti.slice(0, quanti)
}

module.exports = {
  nome: 'pacchetto',
  categoria: 'strumenti',
  desc: 'Manda un pacchetto di sticker su un tema',
  uso: '<tema> [quanti]   esempio: .pacchetto hello kitty 10',
  cmd: ['pacchetto'],
  argomenti: 1,
  cooldown: 20000,
  timeout: 300000,

  run: async (ctx) => {
    const { sock, m, jid } = ctx
    const trovato = ctx.testo.trim().match(/^(.*?)(?:\s+(\d{1,2}))?$/)
    const tema = (trovato[1] || '').replace(/[*_~`]/g, '').trim()
    const quanti = Math.min(15, Math.max(3, Number(trovato[2]) || 8))
    if (!tema) return ctx.errore(`Scrivi il tema, per esempio ${ctx.prefisso}pacchetto hello kitty`)

    ctx.reagisci('🔎')
    let lista
    try { lista = await candidati(tema) } catch (e) {
      console.log('pacchetto: ricerca ->', e.message)
      return ctx.reply('Non riesco a cercare le immagini in questo momento, riprova tra poco.')
    }
    if (!lista.length) return ctx.reply('Non ho trovato immagini per questo tema.')

    await ctx.reply([testata('pacchetto'), '', riga('tema', `*${tema}*`), riga('sticker', String(quanti)), '', '_preparo gli sticker..._'].join('\n'))

    const idPacchetto = 'asa-bot-' + tema.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30)
    let sticker
    try { sticker = await preparaTutti(lista, quanti, idPacchetto) } catch (e) {
      if (e.code === 'ENOENT') return ctx.reply('Serve ffmpeg: pkg install ffmpeg')
      throw e
    }
    if (!sticker.length) return ctx.reply('Non sono riuscito a creare gli sticker, riprova con un altro tema.')
    // tutti insieme, in una botta sola
    const PACCHETTO_VERO = true // true: un solo messaggio con il pacchetto; false: sticker singoli
    let mandato = false
    if (PACCHETTO_VERO && sticker.length >= 3) {
      try {
        await sock.sendMessage(jid, {
          senzaCanale: true,
          cover: sticker[0],
          stickers: sticker.map((data) => ({ data, emojis: ['✨'] })),
          name: tema.slice(0, 40),
          publisher: `${PACK} · ${AUTORE}`,
          description: `Pacchetto creato da ${PACK}`,
        }, { quoted: m })
        mandato = true
      } catch (e) { console.log('pacchetto: pacchetto vero fallito ->', e.message) }
    }
    if (!mandato) {
      await Promise.all(sticker.map((webp, k) => sock.sendMessage(jid, { sticker: webp, senzaCanale: true }, k === 0 ? { quoted: m } : {}).catch((e) => console.log('pacchetto: invio fallito ->', e.message))))
    }
  },
}
