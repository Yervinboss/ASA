// ༺ trova · ASA-BOT ༻
// Rispondi a uno sticker: il bot risale al pacchetto e te lo manda

const PACK = 'ASA-BOT'
const AUTORE = 'BY ZENO'

const API = 'https://api.sticker.ly/v4/stickerPack/smartSearch'
const HEADERS = {
  'user-agent': 'androidapp.stickerly/3.17.0 (Redmi Note 4; U; Android 29; in-ID; id;)',
  'content-type': 'application/json',
}
const MIN_STICKER = 3
const MAX_STICKER = 20

let baileys = null
for (const nome of ['baileys', '@itsliaaa/baileys', '@whiskeysockets/baileys', '@adiwajshing/baileys']) {
  try { baileys = require(nome); break } catch { /* provo il prossimo */ }
}

// ───────── stile gotico grassetto ─────────
function gotico(t) {
  return [...String(t)].map((c) => {
    if (c >= 'a' && c <= 'z') return String.fromCodePoint(0x1D586 + c.charCodeAt(0) - 97)
    if (c >= 'A' && c <= 'Z') return String.fromCodePoint(0x1D56C + c.charCodeAt(0) - 65)
    return c
  }).join('')
}
const testata = (t) => `༺ ${gotico(t)} ༻`
const riga = (k, v) => `† ${gotico(k)} » ${v}`

// ───────── legge nome/autore/id scritti dentro lo sticker ─────────
function leggiExif(webp) {
  try {
    let pos = 12
    while (pos + 8 <= webp.length) {
      const fcc = webp.toString('ascii', pos, pos + 4)
      const len = webp.readUInt32LE(pos + 4)
      if (fcc === 'EXIF') {
        const s = webp.subarray(pos + 8, pos + 8 + len).toString('utf8')
        const fine = s.lastIndexOf('}')
        for (let a = s.indexOf('{'); a >= 0 && fine > a; a = s.indexOf('{', a + 1)) {
          try { return JSON.parse(s.slice(a, fine + 1)) } catch { /* provo la graffa dopo */ }
        }
      }
      pos += 8 + len + (len % 2)
    }
  } catch { /* nessun exif */ }
  return null
}

// ───────── scrive ASA-BOT dentro lo sticker ─────────
function metadati(webp, idPacchetto) {
  try {
    if (webp.toString('ascii', 0, 4) !== 'RIFF' || webp.toString('ascii', 8, 12) !== 'WEBP') return webp
    const json = Buffer.from(JSON.stringify({ 'sticker-pack-id': idPacchetto, 'sticker-pack-name': PACK, 'sticker-pack-publisher': AUTORE, emojis: [''] }), 'utf8')
    const testa = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00])
    const exif = Buffer.concat([testa, json])
    exif.writeUInt32LE(json.length, 14)

    const parti = []
    let pos = 12
    while (pos + 8 <= webp.length) {
      const fcc = webp.toString('ascii', pos, pos + 4)
      const len = webp.readUInt32LE(pos + 4)
      if (pos + 8 + len > webp.length) break
      if (fcc !== 'EXIF') parti.push({ fcc, data: Buffer.from(webp.subarray(pos + 8, pos + 8 + len)) })
      pos += 8 + len + (len % 2)
    }
    if (!parti.length) return webp

    if (parti[0].fcc === 'VP8X') {
      parti[0].data[0] |= 0x08
    } else {
      const p = parti[0]
      let w, h, alfa = 0
      if (p.fcc === 'VP8 ') { w = p.data.readUInt16LE(6) & 0x3fff; h = p.data.readUInt16LE(8) & 0x3fff }
      else if (p.fcc === 'VP8L') { const b = p.data.readUInt32LE(1); w = (b & 0x3fff) + 1; h = ((b >> 14) & 0x3fff) + 1; alfa = (b >> 28) & 1 }
      else return webp
      const vp8x = Buffer.alloc(10)
      vp8x[0] = 0x08 | (alfa ? 0x10 : 0)
      vp8x.writeUIntLE(w - 1, 4, 3)
      vp8x.writeUIntLE(h - 1, 7, 3)
      parti.unshift({ fcc: 'VP8X', data: vp8x })
    }
    parti.push({ fcc: 'EXIF', data: exif })

    const blocchi = parti.map(({ fcc, data }) => {
      const hd = Buffer.alloc(8)
      hd.write(fcc, 0, 'ascii')
      hd.writeUInt32LE(data.length, 4)
      return Buffer.concat([hd, data, Buffer.alloc(data.length % 2)])
    })
    const corpo = Buffer.concat([Buffer.from('WEBP'), ...blocchi])
    const riff = Buffer.alloc(8)
    riff.write('RIFF', 0, 'ascii')
    riff.writeUInt32LE(corpo.length, 4)
    return Buffer.concat([riff, corpo])
  } catch {
    return webp
  }
}

// ───────── ricerca su Sticker.ly ─────────
async function cerca(nome, autore) {
  const r = await fetch(API, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify({
      keyword: nome,
      enabledKeywordSearch: true,
      filter: {
        extendSearchResult: false, onlyAnimated: false, onlyStatic: false,
        stickerType: 'ALL', searchBy: 'ALL', languages: ['en'],
        sortBy: 'RECOMMENDED', minStickerCount: 1,
      },
    }),
    signal: AbortSignal.timeout(10000),
  })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  const j = await r.json()

  const q = nome.toLowerCase().trim()
  const aut = autore.toLowerCase().trim()
  const punti = (p) => {
    const n = (p.name || '').toLowerCase().trim()
    let s = 0
    if (n === q) s += 100
    else if (n && (n.includes(q) || q.includes(n))) s += 40
    else return 0
    if (aut && (p.authorName || '').toLowerCase().trim() === aut) s += 60
    return s
  }
  return (j?.result?.stickerPacks || [])
    .filter((p) => p.resourceUrlPrefix && (p.resourceFiles || []).length >= MIN_STICKER)
    .map((p) => ({ p, s: punti(p) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || (b.p.exportCount || 0) - (a.p.exportCount || 0))
    .map((x) => x.p)[0] || null
}

async function scarica(url) {
  let motivo = 'sconosciuto'
  for (let t = 0; t < 2; t++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) })
      if (!r.ok) { motivo = 'HTTP ' + r.status; continue }
      const buf = Buffer.from(await r.arrayBuffer())
      if (buf.length < 100 || buf.length > 512 * 1024) { motivo = 'dimensione ' + buf.length; return null }
      return buf
    } catch (e) { motivo = e.message }
  }
  console.log('trova: download fallito ->', motivo, url)
  return null
}

module.exports = {
  nome: 'trova',
  categoria: 'strumenti',
  desc: 'Rispondi a uno sticker e ricevi il suo pacchetto',
  uso: '(rispondi a uno sticker)',
  cmd: ['trova', 'trovapack', 'packdi'],
  argomenti: 0,
  cooldown: 15000,
  timeout: 120000,

  run: async (ctx) => {
    const { sock, m, jid } = ctx

    const info = Object.values(m.message || {}).map((x) => x && x.contextInfo).find(Boolean)
    const citato = info && info.quotedMessage
    const st = citato && (citato.stickerMessage || (citato.ephemeralMessage && citato.ephemeralMessage.message && citato.ephemeralMessage.message.stickerMessage))
    if (!st) return ctx.errore(`Rispondi a uno sticker con ${ctx.prefisso}trova`)
    if (!baileys) return ctx.reply('Non trovo la libreria per scaricare lo sticker.')

    ctx.reagisci('🔎')

    let webp
    try {
      const flusso = await baileys.downloadContentFromMessage(st, 'sticker')
      const pezzi = []
      for await (const p of flusso) pezzi.push(p)
      webp = Buffer.concat(pezzi)
    } catch (e) {
      console.log('trova: scarico sticker ->', e.message)
      ctx.reagisci('❌')
      return ctx.reply('Non riesco a scaricare quello sticker, riprova.')
    }

    const exif = leggiExif(webp)
    if (!exif) {
      ctx.reagisci('❌')
      return ctx.reply('Questo sticker non ha dentro il nome del pacchetto, quindi non riesco a risalire.')
    }

    let nome = String(exif['sticker-pack-name'] || '').trim()
    const autore = String(exif['sticker-pack-publisher'] || '').trim()
    const idp = String(exif['sticker-pack-id'] || '')
    // sticker mandati dal bot: il tema è nell'id
    if ((!nome || nome === PACK) && idp.startsWith('asa-bot-')) nome = idp.slice(8).replace(/-/g, ' ').trim()
    if (!nome || nome === PACK) {
      ctx.reagisci('❌')
      return ctx.reply('Questo sticker non dice da quale pacchetto arriva.')
    }

    let pack
    try { pack = await cerca(nome, nome === String(exif['sticker-pack-name'] || '').trim() ? autore : '') } catch (e) {
      console.log('trova: ricerca ->', e.message)
      ctx.reagisci('❌')
      return ctx.reply('Non riesco a cercare il pacchetto in questo momento, riprova tra poco.')
    }
    if (!pack) {
      ctx.reagisci('❌')
      return ctx.reply(`Non ho trovato il pacchetto *${nome}*.`)
    }

    const files = pack.resourceFiles.slice(0, MAX_STICKER)
    const bufs = (await Promise.all(files.map((f) => scarica(pack.resourceUrlPrefix + f)))).filter(Boolean)
    if (!bufs.length) {
      ctx.reagisci('❌')
      return ctx.reply('Ho trovato il pacchetto ma non riesco a scaricare gli sticker.')
    }

    await ctx.reply([
      testata('pacchetto'),
      '',
      riga('trovato', pack.name || nome),
      pack.authorName ? riga('autore', pack.authorName) : null,
      riga('sticker', String(bufs.length)),
      pack.shareUrl ? riga('link', pack.shareUrl) : null,
    ].filter((x) => x !== null).join('\n'))

    const id = 'asa-bot-' + nome.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30)
    const marcati = bufs.map((b) => metadati(b, id))

    try {
      await sock.sendMessage(jid, {
        senzaCanale: true,
        cover: marcati[0],
        stickers: marcati.map((data) => ({ data, emojis: ['✨'] })),
        name: (pack.name || nome).slice(0, 40),
        publisher: `${PACK} · ${AUTORE}`,
        description: `Pacchetto creato da ${PACK}`,
      }, { quoted: m })
      ctx.reagisci('✅')
      return
    } catch (e) { console.log('trova: pacchetto unico fallito ->', e.message) }

    for (const s of marcati) {
      try {
        await sock.sendMessage(jid, { sticker: s, senzaCanale: true })
        await new Promise((r) => setTimeout(r, 500))
      } catch (e) { console.log('trova: sticker saltato ->', e.message) }
    }
    ctx.reagisci('✅')
  },
}
