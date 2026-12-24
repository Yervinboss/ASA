const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')

let firma = ''
try { firma = require('../config').stile.firma || '' } catch {}
let yts = null
try { yts = require('yt-search') } catch {}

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
const tempo = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
const pulito = (t) => String(t || '').replace(/[*_~`]/g, '').trim()

const json = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  const j = await r.json()
  if (j.error) throw new Error(j.error.message || 'errore api')
  return j
}

const lancia = (cmd, args, ms = 120000) => new Promise((ok, no) =>
  execFile(cmd, args, { timeout: ms, maxBuffer: 30 * 1024 * 1024 }, (e, out, err) => (e ? no(Object.assign(e, { stderr: String(err || '') })) : ok(String(out)))))

const ALT = [['--extractor-args', 'youtube:player_client=ios,web_safari'], ['--extractor-args', 'youtube:player_client=tv']]
async function ytdlp(args, ms) {
  let ultimo
  for (const extra of [[], ...ALT]) {
    try { return await lancia('yt-dlp', [...extra, ...args], ms) } catch (e) { if (e.code === 'ENOENT' || e.killed) throw e; ultimo = e }
  }
  throw ultimo
}

// ordina i video trovati: prima quelli con la durata del brano, poi gli altri (se ne provano fino a 3)
function ordina(candidati, durata, query) {
  const validi = candidati.filter(v => v.id)
  const buoni = validi.filter(v => v.durata > 0 && v.durata <= 1200)
  const tol = Math.max(10, durata * 0.2)
  const vicini = durata ? buoni.filter(v => Math.abs(v.durata - durata) <= tol).sort((a, b) => Math.abs(a.durata - durata) - Math.abs(b.durata - durata)) : []
  const visti = new Set()
  const strana = (v) => {
    const p = String(v.titolo || '').match(/\b(live|cover|remix|karaoke|nightcore|slowed|sped up|instrumental|reaction)\b/i)
    return Boolean(p) && !String(query).toLowerCase().includes(p[0].toLowerCase())
  }
  return [...vicini, ...buoni, ...validi].filter(v => !visti.has(v.id) && visti.add(v.id)).sort((a, b) => strana(a) - strana(b)).slice(0, 5)
}

async function trovaVideo(query, durata) {
  if (yts) {
    try {
      const r = await yts(query)
      const v = ordina((r.videos || []).map(x => ({ id: x.videoId, durata: x.seconds || 0, titolo: x.title })), durata, query)
      if (v.length) return v
    } catch (e) { console.log('album: yt-search fallito ->', e.message) }
  }
  const out = await lancia('yt-dlp', ['--no-warnings', '--skip-download', '--flat-playlist', '--dump-single-json', '--socket-timeout', '15', 'ytsearch8:' + query], 60000)
  const j = JSON.parse(out)
  const v = ordina((j.entries || []).map(x => ({ id: x.id, durata: x.duration || 0, titolo: x.title })), durata, query)
  if (!v.length) throw new Error('nessun risultato')
  return v
}

module.exports = [
  {
    nome: 'album',
    categoria: 'musica',
    desc: 'Mostra tutte le canzoni di un album',
    uso: '<nome album>',
    cmd: ['album'],
    argomenti: 1,
    timeout: 60000,
    run: async (ctx) => {
      const { sock, m, jid, prefisso } = ctx
      ctx.reagisci('💿')
      let alb, brani
      try {
        const ric = await json('https://api.deezer.com/search/album?limit=15&q=' + encodeURIComponent(ctx.testo))
        const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        const parole = norm(ctx.testo).split(/\s+/).filter(Boolean)
        const punti = (a) => parole.filter(p => norm(a.title + ' ' + a.artist?.name).includes(p)).length * 10 + (a.record_type === 'album' ? 3 : 0)
        const trovato = [...(ric.data || [])].sort((a, b) => punti(b) - punti(a))[0]
        if (!trovato) return ctx.reply('Non ho trovato nessun album con questo nome.')
        const [dettagli, elenco] = await Promise.all([
          json('https://api.deezer.com/album/' + trovato.id),
          json('https://api.deezer.com/album/' + trovato.id + '/tracks?limit=100'),
        ])
        alb = dettagli
        brani = (elenco.data || []).slice(0, 50)
      } catch (e) {
        console.log('album ->', e.message)
        return ctx.reply('Non riesco a leggere gli album in questo momento, riprova tra poco.')
      }
      if (!brani.length) return ctx.reply('Questo album non ha brani disponibili.')

      const artistaAlbum = pulito(alb.artist && alb.artist.name) || '-'
      const testo = [
        testata('album'), '',
        riga('titolo', `*${pulito(alb.title)}*`),
        riga('artista', artistaAlbum),
        ...(alb.release_date ? [riga('anno', String(alb.release_date).slice(0, 4))] : []),
        riga('brani', String(alb.nb_tracks || brani.length)),
        ...(alb.duration ? [riga('durata', Math.round(alb.duration / 60) + ' min')] : []),
      ].join('\n')
      const copertina = alb.cover_xl || alb.cover_big || alb.cover_medium
      const schedaBrani = brani.map(t => ({ titolo: pulito(t.title_short || t.title), artista: pulito(t.artist && t.artist.name) || artistaAlbum, durata: t.duration || 0 }))
      const reg = (x) => { if (x?.key?.id) { (global.asaBrani ||= new Map()).set(x.key.id, schedaBrani); if (global.asaBrani.size > 200) global.asaBrani.delete(global.asaBrani.keys().next().value) } return x }
      const citata = { quoted: m }
      try {
        if (!copertina) throw new Error('nessuna copertina')
        reg(await sock.sendMessage(jid, { senzaCanale: true, image: { url: copertina }, caption: testo }, citata))
      } catch (e) { reg(await ctx.reply(testo)) }

      const voci = brani.map((t, i) => {
        const artista = pulito(t.artist && t.artist.name) || artistaAlbum
        const nome = pulito(t.title_short || t.title)
        return {
          titolo: `${i + 1}. ${pulito(t.title)}`.slice(0, 60),
          descrizione: `${tempo(t.duration || 0)} · ${artista}`.slice(0, 70),
          comando: `${prefisso}albumdl ${t.duration || 0} ${artista} ${nome}`.slice(0, 190),
        }
      })
      const sezioni = []
      for (let i = 0; i < voci.length; i += 10) {
        sezioni.push({
          title: `Brani ${i + 1}-${Math.min(i + 10, voci.length)}`,
          rows: voci.slice(i, i + 10).map(v => ({ title: v.titolo, description: v.descrizione, rowId: v.comando })),
        })
      }
      try {
        reg(await sock.sendMessage(jid, { senzaCanale: true, text: alb.nb_tracks > brani.length ? 'Scegli un brano (primi ' + brani.length + ') 👇' : 'Scegli un brano 👇', footer: firma, title: '💿 ' + pulito(alb.title).slice(0, 40), buttonText: '🎵 Brani', sections: sezioni }, citata))
      } catch (e) {
        console.log('album lista fallita ->', e.message)
        await ctx.menu('💿 BRANI', voci.map(v => ({ testo: v.titolo, comando: v.comando.replace(prefisso, '') })))
      }
    },
  },
  {
    nome: 'albumdl',
    categoria: 'musica',
    nascosto: true,
    cmd: ['albumdl'],
    argomenti: 2,
    cooldown: 2000,
    timeout: 420000,
    run: async (ctx) => {
      const durata = Number(ctx.args[0]) || 0
      const query = ctx.args.slice(1).join(' ').trim()
      if (!query) return ctx.reply('Brano non valido.')
      ctx.reagisci('⏳')
      let candidati
      try {
        try { candidati = await trovaVideo(query, durata) } catch (e) {
          if (e.code === 'ENOENT') throw e
          candidati = await trovaVideo(query + ' audio', durata)
        }
      } catch (e) {
        if (e.code === 'ENOENT') return ctx.reply('Serve yt-dlp: pkg install yt-dlp')
        console.log('albumdl ricerca ->', JSON.stringify(query), '->', (e.stderr || e.message).slice(-300))
        return ctx.reply('Non ho trovato questo brano su YouTube.')
      }
      const provare = candidati.filter(v => !v.durata || v.durata <= 1800)
      if (!provare.length) return ctx.reply('Il brano trovato è troppo lungo.')

      const base = 'asa-album-' + Date.now() + '-' + Math.floor(Math.random() * 1e6)
      const ogg = path.join(os.tmpdir(), base + '-vocale.ogg')
      const pulizia = () => { for (const f of fs.readdirSync(os.tmpdir()).filter(x => x.startsWith(base))) fs.rm(path.join(os.tmpdir(), f), () => {}) }
      let pronto = false
      try {
        // se un video non si scarica (bloccato, con limiti di eta, non disponibile) prova il successivo
        const fine = Date.now() + 380000
        for (const video of provare) {
          if (Date.now() > fine) break
          try {
            await ytdlp(['--no-playlist', '--no-warnings', '--no-mtime', '-N', '4', '--socket-timeout', '15', '-f', 'bestaudio/best', '-o', path.join(os.tmpdir(), base + '.%(ext)s'), 'https://www.youtube.com/watch?v=' + video.id], 120000)
            const trovato = fs.readdirSync(os.tmpdir()).find(f => f.startsWith(base) && !f.endsWith('.part') && !f.endsWith('.ogg'))
            if (!trovato) throw new Error('file non creato')
            await lancia('ffmpeg', ['-y', '-i', path.join(os.tmpdir(), trovato), '-vn', '-c:a', 'libopus', '-b:a', '96k', '-ar', '48000', '-ac', '1', '-f', 'ogg', ogg], 120000)
            pronto = true
            break
          } catch (e) {
            if (e.code === 'ENOENT') return ctx.reply('Serve yt-dlp e ffmpeg: pkg install yt-dlp ffmpeg')
            console.log('albumdl: video', video.id, 'non scaricabile ->', (e.stderr || e.message).slice(-200))
            pulizia()
          }
        }
        if (!pronto) return ctx.reply('Non sono riuscito a scaricare questo brano, riprova tra poco.')
        await ctx.invia({ audio: { url: ogg }, mimetype: 'audio/ogg; codecs=opus', ptt: true })
      } finally {
        pulizia()
      }
    },
  },
]
