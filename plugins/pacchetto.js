// ༺ pacchetto · ASA-BOT ༻
// Pacchetti di sticker veri da Sticker.ly, senza ffmpeg e senza canvas

const PACK = 'ASA-BOT'
const AUTORE = 'BY ZENO'

const API = 'https://api.sticker.ly/v4/stickerPack/smartSearch'
const HEADERS = {
  'user-agent': 'androidapp.stickerly/3.17.0 (Redmi Note 4; U; Android 29; in-ID; id;)',
  'content-type': 'application/json',
}

const MIN_STICKER = 3
const MAX_STICKER = 20
const PREDEFINITO = 10
const CACHE_MS = 60 * 60 * 1000
const CACHE_MAX = 40

const ricerche = new Map() // tema -> { ts, packs, giro }
const scaricati = new Map() // id pacchetto -> { ts, bufs }
const dormi = (ms) => new Promise((r) => setTimeout(r, ms))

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

// ───────── cache ─────────
function pulisci(mappa) {
  const ora = Date.now()
  for (const [k, v] of mappa) if (ora - v.ts > CACHE_MS) mappa.delete(k)
  while (mappa.size > CACHE_MAX) mappa.delete(mappa.keys().next().value)
}

// ───────── nome e autore dentro lo sticker (EXIF) ─────────
function metadati(webp, idPacchetto) {
  try {
    if (webp.toString('ascii', 0, 4) !== 'RIFF' || webp.toString('ascii', 8, 12) !== 'WEBP') return webp
    const json = Buffer.from(JSON.stringify({ 'sticker-pack-id': idPacchetto, 'sticker-pack-name': PACK, 'sticker-pack-publisher': AUTORE, emojis: [''] }), 'utf8')
    const testa = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00])
    const exif = Buffer.concat([testa, json])
    exif.writeUInt32LE(json.length, 14)

    // leggo i chunk e butto via l'EXIF vecchio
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
async function cerca(tema, animato) {
  const chiave = tema.toLowerCase()
  const cacheK = chiave + (animato ? '|anim' : '')
  const hit = ricerche.get(cacheK)
  if (hit && Date.now() - hit.ts < CACHE_MS) return hit

  const r = await fetch(API, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify({
      keyword: tema,
      enabledKeywordSearch: true,
      filter: {
        extendSearchResult: false, onlyAnimated: !!animato, onlyStatic: false,
        stickerType: 'ALL', searchBy: 'ALL', languages: ['en'],
        sortBy: 'RECOMMENDED', minStickerCount: 1,
      },
    }),
    signal: AbortSignal.timeout(10000),
  })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  const j = await r.json()

  const parole = chiave.split(/\s+/).filter(Boolean)
  const peso = (p) => p.exportCount || 0
  const tutti = (j?.result?.stickerPacks || []).filter((p) => !!p.animated === !!animato && p.resourceUrlPrefix && (p.resourceFiles || []).length >= MIN_STICKER)
  const pertinente = (p) => { const n = (p.name || '').toLowerCase(); return parole.every((w) => n.includes(w)) }
  const buoni = tutti.filter(pertinente).sort((a, b) => peso(b) - peso(a))
  const altri = tutti.filter((p) => !pertinente(p)).sort((a, b) => peso(b) - peso(a))

  const voce = { ts: Date.now(), packs: (buoni.length ? buoni : altri).slice(0, 6), giro: 0 }
  if (voce.packs.length) { ricerche.set(cacheK, voce); pulisci(ricerche) }
  return voce
}

// ───────── download ─────────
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
  console.log('pacchetto: download fallito ->', motivo, url)
  return null
}

async function scaricaPack(pack) {
  const id = pack.packId || pack.shareUrl || pack.name
  const hit = scaricati.get(id)
  if (hit && Date.now() - hit.ts < CACHE_MS) return hit.bufs
  const files = pack.resourceFiles.slice(0, MAX_STICKER)
  const bufs = (await Promise.all(files.map((f) => scarica(pack.resourceUrlPrefix + f)))).filter(Boolean)
  if (bufs.length) { scaricati.set(id, { ts: Date.now(), bufs }); pulisci(scaricati) }
  return bufs
}

module.exports = {
  nome: 'pacchetto',
  categoria: 'strumenti',
  desc: 'Manda un pacchetto di sticker su un tema',
  uso: '<tema> [quanti]   esempio: .pacchetto naruto 10',
  cmd: ['pacchetto', 'spack'],
  argomenti: 1,
  cooldown: 15000,
  timeout: 120000,

  run: async (ctx) => {
    const { sock, m, jid } = ctx
    const trovato = ctx.testo.trim().match(/^(.*?)(?:\s+(\d{1,2}))?$/)
    let tema = (trovato[1] || '').replace(/[*_~`]/g, '').trim()
    const animato = /\b(animat[oi]|animated|gif)\b/i.test(tema)
    tema = tema.replace(/\b(animat[oi]|animated|gif)\b/ig, '').replace(/\s+/g, ' ').trim()
    const quanti = Math.min(MAX_STICKER, Math.max(MIN_STICKER, Number(trovato[2]) || PREDEFINITO))
    if (!tema) return ctx.errore(`Scrivi un personaggio o un anime, per esempio ${ctx.prefisso}pacchetto naruto`)

    ctx.reagisci('🔎')

    let voce
    try { voce = await cerca(tema, animato) } catch (e) {
      console.log('pacchetto: ricerca ->', e.message)
      ctx.reagisci('❌')
      return ctx.reply('Non riesco a cercare gli sticker in questo momento, riprova tra poco.')
    }
    if (!voce.packs.length) {
      ctx.reagisci('❌')
      return ctx.reply(`Non ho trovato nessun pacchetto per *${tema}*. Prova con un altro nome.`)
    }

    // ripetendo lo stesso tema esce il pacchetto successivo
    let pack, bufs = []
    for (let t = 0; t < Math.min(3, voce.packs.length) && !bufs.length; t++) {
      pack = voce.packs[voce.giro++ % voce.packs.length]
      try { bufs = await scaricaPack(pack) } catch (e) { console.log('pacchetto: download ->', e.message) }
    }
    if (!bufs.length) {
      ctx.reagisci('❌')
      return ctx.reply('Non sono riuscito a scaricare gli sticker, riprova.')
    }
    bufs = bufs.slice(0, quanti)

    const scheda = [
      testata('pacchetto'),
      '',
      riga('tema', `*${tema}*`),
      riga('pacchetto', pack.name || tema),
      pack.authorName ? riga('autore', pack.authorName) : null,
      riga('sticker', String(bufs.length)),
      pack.shareUrl ? riga('link', pack.shareUrl) : null,
    ].filter((x) => x !== null).join('\n')
    await ctx.reply(scheda)

    const idp = 'asa-bot-' + tema.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30)
    const marcati = bufs.map((b) => metadati(b, idp))
    // 1) pacchetto unico con il bottone "Aggiungi"
    if (bufs.length >= MIN_STICKER) {
      try {
        await sock.sendMessage(jid, {
          senzaCanale: true,
          cover: marcati[0],
          stickers: marcati.map((data) => ({ data, emojis: ['✨'] })),
          name: (pack.name || tema).slice(0, 40),
          publisher: `${PACK} · ${AUTORE}`,
          description: `Pacchetto creato da ${PACK}`,
        }, { quoted: m })
        ctx.reagisci('✅')
        return
      } catch (e) { console.log('pacchetto: pacchetto unico fallito ->', e.message) }
    }

    // 2) piano B: sticker singoli con il nome del pacchetto dentro
    const id = 'asa-bot-' + tema.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30)
    for (const webp of bufs) {
      try {
        await sock.sendMessage(jid, { sticker: metadati(webp, id), senzaCanale: true })
        await dormi(500)
      } catch (e) { console.log('pacchetto: sticker saltato ->', e.message) }
    }
    ctx.reagisci('✅')
  },
}
