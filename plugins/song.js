const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')

let yts = null
try { yts = require('yt-search') } catch {}

// come arrivano le scelte: 'bottoni' (3 pulsanti), 'lista' (tendina) o 'numero' (rispondi con 1, 2, 3)
const MODO = 'bottoni'
const MAX_VIDEO = 10 * 60
const MAX_AUDIO = 30 * 60
let firma = ''
try { firma = require('../config').stile.firma || '' } catch {}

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

const lancia = (cmd, args, ms = 120000) => new Promise((ok, no) =>
  execFile(cmd, args, { timeout: ms, maxBuffer: 30 * 1024 * 1024 }, (e, out, err) => (e ? no(Object.assign(e, { stderr: String(err || '') })) : ok(String(out)))))

const ALT = [['--extractor-args', 'youtube:player_client=ios,web_safari'], ['--extractor-args', 'youtube:player_client=tv']]
// prova normale e, se YouTube rifiuta subito, altri client (se scade il tempo non riprova: sarebbe solo più lungo)
async function ytdlp(args, ms) {
  let ultimo
  for (const extra of [[], ...ALT]) {
    try { return await lancia('yt-dlp', [...extra, ...args], ms) } catch (e) { if (e.code === 'ENOENT' || e.killed) throw e; ultimo = e }
  }
  throw ultimo
}

const tempo = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
const pulito = (t) => String(t || '').replace(/[*_~`]/g, '').trim()

// scarica l'audio in anticipo mentre guardi la card: al tocco del bottone è già pronto
const pronti = new Map()
const svuota = (id) => {
  pronti.delete(id)
  for (const f of fs.readdirSync(os.tmpdir()).filter(x => x.startsWith('asa-pre-' + id))) fs.rm(path.join(os.tmpdir(), f), () => {})
}
function precarica(id) {
  if (pronti.has(id)) return pronti.get(id)
  const base = 'asa-pre-' + id
  const p = lancia('yt-dlp', ['--no-playlist', '--no-warnings', '--no-mtime', '-N', '4', '--socket-timeout', '15', '-f', 'bestaudio/best', '-o', path.join(os.tmpdir(), base + '.%(ext)s'), 'https://www.youtube.com/watch?v=' + id], 300000).then(() => {
    const f = fs.readdirSync(os.tmpdir()).find(x => x.startsWith(base) && !x.endsWith('.part'))
    if (!f) throw new Error('file non creato')
    return path.join(os.tmpdir(), f)
  })
  p.catch(() => pronti.delete(id))
  pronti.set(id, p)
  setTimeout(() => svuota(id), 10 * 60 * 1000).unref()
  return p
}

// dati dei brani già cercati: al tocco del bottone non serve cercare di nuovo
const cache = new Map()
const salva = (v) => {
  const s = { id: v.id, titolo: pulito(v.title) || 'Senza titolo', artista: pulito(v.uploader) || '-', durata: v.duration || 0, viste: v.views || 0 }
  cache.set(s.id, s)
  if (cache.size > 100) cache.delete(cache.keys().next().value)
  return s
}

async function cerca(query) {
  const link = /^https?:\/\//i.test(query)
  const mId = link && query.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/)
  if (yts && (!link || mId)) {
    try {
      const v = link ? await yts({ videoId: mId[1] }) : (await yts(query)).videos[0]
      if (v && v.videoId) return salva({ id: v.videoId, title: v.title, uploader: v.author && v.author.name, duration: v.seconds, views: v.views })
    } catch (e) { console.log('song: yt-search fallito, uso yt-dlp ->', e.message) }
  }
  const out = await lancia('yt-dlp', ['--no-warnings', '--skip-download', '--dump-single-json', '--socket-timeout', '15', link ? '--no-playlist' : '--flat-playlist', link ? query : 'ytsearch1:' + query], 45000)
  const j = JSON.parse(out)
  const v = j.entries ? j.entries[0] : j
  if (!v || !v.id) throw new Error('nessun risultato')
  return salva({ id: v.id, title: v.title, uploader: v.uploader || v.channel, duration: v.duration, views: v.view_count })
}

global.asaSong = { cerca, precarica: () => Promise.resolve() }
module.exports = [
  {
    nome: 'song',
    categoria: 'musica',
    desc: 'Cerca una canzone: audio, video o MP3',
    uso: '<nome o link>',
    cmd: ['song', 'play'],
    argomenti: 1,
    timeout: 90000,
    run: async (ctx) => {
      const { sock, m, jid, prefisso } = ctx
      ctx.reagisci('🔎')
      let s
      try { s = await cerca(ctx.testo) } catch (e) {
        if (e.code === 'ENOENT') return ctx.reply('Serve yt-dlp: pkg install yt-dlp')
        console.log('song ricerca ->', JSON.stringify(ctx.testo), '->', (e.stderr || e.message).slice(-300))
        return ctx.reply('Non ho trovato niente, prova con un altro titolo.')
      }
      const testo = [
        testata('song'), '',
        riga('titolo', `*${s.titolo}*`),
        riga('artista', s.artista),
        riga('durata', tempo(s.durata)),
        ...(s.viste ? [riga('viste', s.viste.toLocaleString('it-IT'))] : []),
        '', '_scegli il formato qui sotto_',
      ].join('\n')
      const miniatura = `https://i.ytimg.com/vi/${s.id}/hqdefault.jpg`

      const comandi = { audio: `${prefisso}songdl audio ${s.id}`, video: `${prefisso}songdl video ${s.id}`, mp3: `${prefisso}songdl mp3 ${s.id}`, apl: `${prefisso}pl add https://www.youtube.com/watch?v=${s.id}` }
      const citata = { quoted: m }
      const regS = (x) => { if (x?.key?.id) { (global.asaBrani ||= new Map()).set(x.key.id, [{ id: s.id, titolo: s.titolo, artista: s.artista, durata: s.durata }]); if (global.asaBrani.size > 200) global.asaBrani.delete(global.asaBrani.keys().next().value) } return x }
      const modi = {
        bottoni: () => sock.sendMessage(jid, { senzaCanale: true, image: { url: miniatura }, caption: testo, footer: firma,
          buttons: [{ text: '🎧 Audio', id: comandi.audio }, { text: '🎬 Video', id: comandi.video }, { text: '➕ PL', id: comandi.apl }] }, citata),
        lista: async () => {
          regS(await sock.sendMessage(jid, { senzaCanale: true, image: { url: miniatura }, caption: testo }, citata))
          return sock.sendMessage(jid, { senzaCanale: true, text: 'Scegli il formato 👇', footer: firma, title: '🎵 Download', buttonText: '⬇️ Formato',
            sections: [{ title: 'Formati', rows: [
              { title: '🎧 Audio', description: 'Come vocale', rowId: comandi.audio },
              { title: '🎬 Video', description: 'Video MP4', rowId: comandi.video },
              { title: '➕ PL', description: 'Aggiungi alla playlist', rowId: comandi.apl },
            ] }] }, citata)
        },
        numero: async () => {
          regS(await sock.sendMessage(jid, { senzaCanale: true, image: { url: miniatura }, caption: testo }, citata))
          return ctx.menu('🎵 DOWNLOAD', [
            { testo: '🎧 Audio', comando: 'songdl audio ' + s.id },
            { testo: '🎬 Video', comando: 'songdl video ' + s.id },
            { testo: '➕ PL', comando: 'pl add https://www.youtube.com/watch?v=' + s.id },
          ])
        },
      }
      for (const nome of [MODO, ...['bottoni', 'lista', 'numero'].filter(x => x !== MODO)]) {
        try { regS(await modi[nome]()); return } catch (e) { console.log('song invio con', nome, 'fallito ->', e.message) }
      }
      await ctx.reply(testo + `\n\nScrivi ${prefisso}songdl audio|video|mp3 ${s.id}`)
    },
  },
  {
    nome: 'songdl',
    categoria: 'musica',
    nascosto: true,
    cmd: ['songdl'],
    argomenti: 2,
    cooldown: 2000,
    timeout: 360000,
    run: async (ctx) => {
      const [tipo, id] = ctx.args
      if (!['audio', 'video', 'mp3'].includes(tipo) || !/^[\w-]{11}$/.test(id || '')) return ctx.reply('Formato non valido.')
      ctx.reagisci('⏳')
      let s = cache.get(id)
      if (!s) {
        try { s = await cerca('https://www.youtube.com/watch?v=' + id) } catch (e) {
          if (e.code === 'ENOENT') return ctx.reply('Serve yt-dlp: pkg install yt-dlp')
          console.log('songdl info ->', (e.stderr || e.message).slice(-300))
          return ctx.reply('Non riesco a leggere questo video.')
        }
      }
      const limite = tipo === 'video' ? MAX_VIDEO : MAX_AUDIO
      if (s.durata > limite) return ctx.reply(`Troppo lungo: massimo ${limite / 60} minuti per questo formato.`)
      const nome = s.titolo.replace(/[\\/:"<>|?]+/g, '').slice(0, 80) || 'canzone'
      const base = 'asa-song-' + Date.now() + '-' + Math.floor(Math.random() * 1e6)
      const opz = {
        audio: ['-f', 'bestaudio/best'],
        mp3: ['-f', 'bestaudio/best', '-x', '--audio-format', 'mp3', '--audio-quality', '192K'],
        video: ['-f', 'best[ext=mp4]/best'],
      }[tipo]
      try {
        await ytdlp(['--no-playlist', '--no-warnings', '--no-mtime', '-N', '4', '--socket-timeout', '15', ...opz, '-o', path.join(os.tmpdir(), base + '.%(ext)s'), 'https://www.youtube.com/watch?v=' + id], 300000)
        const trovato = fs.readdirSync(os.tmpdir()).find(f => f.startsWith(base) && !f.endsWith('.part'))
        if (!trovato) throw new Error('file non creato')
        const file = path.join(os.tmpdir(), trovato)
        if (fs.statSync(file).size > 95 * 1024 * 1024) return ctx.reply('Il file è troppo pesante per WhatsApp.')
        if (tipo === 'audio') {
          const ogg = path.join(os.tmpdir(), base + '-vocale.ogg')
          await lancia('ffmpeg', ['-y', '-i', file, '-vn', '-c:a', 'libopus', '-b:a', '96k', '-ar', '48000', '-ac', '1', '-f', 'ogg', ogg], 120000)
          await ctx.invia({ audio: { url: ogg }, mimetype: 'audio/ogg; codecs=opus', ptt: true })
        } else if (tipo === 'mp3') {
          await ctx.invia({ document: { url: file }, mimetype: 'audio/mpeg', fileName: nome + '.mp3' })
        } else {
          await ctx.invia({ video: { url: file }, mimetype: 'video/mp4', caption: riga('titolo', nome) })
        }
      } catch (e) {
        if (e.code === 'ENOENT') return ctx.reply('Serve yt-dlp e ffmpeg: pkg install yt-dlp ffmpeg')
        console.log('songdl ->', (e.stderr || e.message).slice(-300))
        throw e
      } finally {
        for (const f of fs.readdirSync(os.tmpdir()).filter(x => x.startsWith(base))) fs.rm(path.join(os.tmpdir(), f), () => {})
      }
    },
  },
]
