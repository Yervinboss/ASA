const { normalizeMessageContent } = require('@itsliaaa/baileys')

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

// rimette in lettere normali il gotico, per leggere le card di .song e .shazam
function normale(t) {
  return [...String(t)].map(c => {
    const n = c.codePointAt(0)
    if (n >= 0x1D586 && n <= 0x1D59F) return String.fromCharCode(97 + n - 0x1D586)
    if (n >= 0x1D56C && n <= 0x1D585) return String.fromCharCode(65 + n - 0x1D56C)
    return c
  }).join('')
}

const pulisci = (t) => String(t || '')
  .replace(/[\[(][^\])]*(official|video|lyrics?|audio|testo|visuali[sz]er|hd|4k|remaster)[^\])]*[\])]/gi, '')
  .replace(/\s+-\s+topic$/i, '')
  .replace(/vevo$/i, '')
  .replace(/[*_~`]/g, '')
  .replace(/\s{2,}/g, ' ')
  .trim()

const base = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const enc = encodeURIComponent

const json = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'AsaBot/1.0' } })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  return r.json()
}

// legge titolo e artista dalle card di .song e .shazam
function leggiCard(testo) {
  const t = normale(testo)
  const titolo = (t.match(/^†\s*titolo\s*»\s*(.+)$/im) || [])[1]
  const artista = (t.match(/^†\s*artista\s*»\s*(.+)$/im) || [])[1]
  return { titolo: pulisci(titolo), artista: pulisci(artista) }
}

async function trovaTesto({ titolo, artista, libera }) {
  const frase = [artista, titolo].filter(Boolean).join(' ') || libera
  const tentativi = []
  if (titolo && artista) tentativi.push('track_name=' + enc(titolo) + '&artist_name=' + enc(artista))
  tentativi.push('q=' + enc(frase))
  if (titolo) tentativi.push('q=' + enc(titolo))
  for (const q of tentativi) {
    try {
      const lista = await json('https://lrclib.net/api/search?' + q)
      const con = (lista || []).filter(x => x.plainLyrics)
      const giusta = (titolo && con.find(x => base(x.trackName).includes(base(titolo)))) || con[0]
      if (giusta) return { titolo: giusta.trackName, artista: giusta.artistName, album: giusta.albumName, testo: giusta.plainLyrics }
    } catch (e) { console.log('testo: lrclib ->', e.message) }
  }
  if (titolo && artista) {
    try {
      const r = await json('https://api.lyrics.ovh/v1/' + enc(artista) + '/' + enc(titolo))
      if (r && r.lyrics) return { titolo, artista, album: '', testo: r.lyrics.trim() }
    } catch (e) { console.log('testo: lyrics.ovh ->', e.message) }
  }
  return null
}

// cerca nel messaggio citato (anche dentro bottoni e messaggi interattivi) il testo della card di .song/.shazam
function cercaCard(oggetto, livello = 0) {
  if (livello > 8 || oggetto == null) return ''
  if (typeof oggetto === 'string') return oggetto.includes('†') && oggetto.includes('»') ? oggetto : ''
  if (typeof oggetto !== 'object' || ArrayBuffer.isView(oggetto)) return ''
  for (const v of Object.values(oggetto)) {
    const t = cercaCard(v, livello + 1)
    if (t) return t
  }
  return ''
}

async function copertina(titolo, artista) {
  try {
    const q = [artista, titolo].filter(Boolean).join(' ')
    const r = await json('https://api.deezer.com/search/track?limit=5&q=' + enc(q))
    const t = (r.data || []).find(x => x.album && (x.album.cover_xl || x.album.cover_big))
    return t ? (t.album.cover_xl || t.album.cover_big) : null
  } catch (e) {
    console.log('testo: copertina ->', e.message)
    return null
  }
}

module.exports = {
  nome: 'testo',
  categoria: 'musica',
  desc: 'Testo di una canzone (nome, oppure rispondi a .song o .shazam)',
  uso: '<canzone>  oppure rispondi alla card di .song / .shazam',
  cmd: ['testo', 'text', 'lyrics'],
  cooldown: 3000,
  timeout: 60000,

  run: async (ctx) => {
    let dati = { titolo: '', artista: '', libera: ctx.testo.trim() }

    if (!dati.libera) {
      const citato = ctx.citato
      if (!citato || !citato.message) return ctx.errore(`Scrivi il nome della canzone, oppure rispondi alla card di ${ctx.prefisso}song o ${ctx.prefisso}shazam.`)
      const x = normalizeMessageContent(citato.message) || {}
      const testo = cercaCard(citato.message) || x.conversation || (x.extendedTextMessage && x.extendedTextMessage.text) || (x.imageMessage && x.imageMessage.caption) || (x.videoMessage && x.videoMessage.caption) || ''
      const card = leggiCard(testo)
      if (card.titolo) {
        let { titolo, artista } = card
        // titoli di YouTube tipo "Artista - Titolo"
        if (titolo.includes(' - ')) {
          const i = titolo.indexOf(' - ')
          artista = titolo.slice(0, i).trim()
          titolo = titolo.slice(i + 3).trim()
        }
        dati = { titolo, artista, libera: '' }
      } else if (testo.trim() && testo.length <= 120) {
        dati.libera = pulisci(testo)
      } else {
        console.log('testo: card non trovata, campi ->', Object.keys(x).join(','))
        return ctx.errore('Non capisco di quale canzone parli. Rispondi alla card di .song o .shazam, oppure scrivi il nome.')
      }
    }

    ctx.reagisci('📝')
    let trovata = null
    if (dati.libera) {
      try {
        const d = await json('https://api.deezer.com/search/track?limit=1&q=' + enc(dati.libera))
        const t = d.data && d.data[0]
        if (t) trovata = { titolo: t.title_short || t.title, artista: t.artist.name, libera: '' }
      } catch (e) { console.log('testo: deezer ->', e.message) }
    }
    const r = (trovata && await trovaTesto(trovata)) || await trovaTesto(dati)
    if (!r) return ctx.reply('Non ho trovato il testo di questa canzone.')

    const testa = [
      testata('testo'), '',
      riga('titolo', `*${pulisci(r.titolo)}*`),
      riga('artista', pulisci(r.artista)),
      ...(r.album ? [riga('album', pulisci(r.album))] : []),
    ].join('\n')

    // WhatsApp regge testi lunghi, ma li spezzo per leggerli meglio
    const pezzi = []
    let corrente = ''
    for (const linea of String(r.testo).replace(/\r/g, '').trim().split('\n')) {
      if ((corrente + '\n' + linea).length > 6000) { pezzi.push(corrente); corrente = linea }
      else corrente += (corrente ? '\n' : '') + linea
    }
    if (corrente) pezzi.push(corrente)

    const UNICO = false // true: un solo messaggio (copertina + testo); false: foto e testo separati
    const immagine = await copertina(r.titolo, r.artista)
    let inviata = false
    if (immagine && UNICO) {
      try {
        const risposta = await fetch(immagine, { signal: AbortSignal.timeout(15000) })
        const miniatura = Buffer.from(await risposta.arrayBuffer())
        await ctx.sock.sendMessage(ctx.jid, {
          senzaCanale: true,
          text: testa + '\n\n' + pezzi[0],
          contextInfo: { externalAdReply: { title: pulisci(r.titolo), body: pulisci(r.artista), mediaType: 1, renderLargerThumbnail: true, showAdAttribution: false, thumbnail: miniatura, thumbnailUrl: immagine, sourceUrl: immagine } },
        }, { quoted: ctx.m })
        inviata = true
      } catch (e) { console.log('testo: messaggio unico fallito ->', e.message) }
    }
    if (!inviata && immagine) {
      try {
        await ctx.sock.sendMessage(ctx.jid, { senzaCanale: true, image: { url: immagine }, caption: testa }, { quoted: ctx.m })
        await ctx.reply(pezzi[0])
        inviata = true
      } catch (e) { console.log('testo: invio immagine fallito ->', e.message) }
    }
    if (!inviata) await ctx.reply(testa + '\n\n' + pezzi[0])
    for (const p of pezzi.slice(1, 6)) await ctx.reply(p)
  },
}
