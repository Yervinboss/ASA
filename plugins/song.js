const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')
const { arricchisci, creaMp3 } = require('../lib/songinfo')

let yts = null
try { yts = require('yt-search') } catch {}
let firma = ''
try { firma = require('../config').stile.firma || '' } catch {}

const MAX_VIDEO = 10 * 60
const MAX_AUDIO = 30 * 60
const url = (id) => 'https://www.youtube.com/watch?v=' + id

const gotico = (t) => [...String(t)].map(c => c >= 'a' && c <= 'z' ? String.fromCodePoint(0x1D586 + c.charCodeAt(0) - 97) : c).join('')
const tempo = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
const pulito = (t) => String(t || '').replace(/[*_~`]/g, '').trim()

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
    } catch (e) { console.log('song: yt-search fallito ->', e.message) }
  }
  const out = await lancia('yt-dlp', ['--no-warnings', '--skip-download', '--dump-single-json', '--socket-timeout', '15', link ? '--no-playlist' : '--flat-playlist', link ? query : 'ytsearch1:' + query], 45000)
  const j = JSON.parse(out)
  const v = j.entries ? j.entries[0] : j
  if (!v || !v.id) throw new Error('nessun risultato')
  return salva({ id: v.id, title: v.title, uploader: v.uploader || v.channel, duration: v.duration, views: v.view_count })
}

async function elenco(query) {
  if (yts) {
    try {
      return (await yts(query)).videos.slice(0, 6).map(v => ({ id: v.videoId, titolo: pulito(v.title), durata: v.seconds }))
    } catch (e) { console.log('song altri ->', e.message) }
  }
  const out = await lancia('yt-dlp', ['--no-warnings', '--dump-single-json', '--flat-playlist', 'ytsearch6:' + query], 45000)
  return (JSON.parse(out).entries || []).map(v => ({ id: v.id, titolo: pulito(v.title), durata: v.duration || 0 }))
}

const info = async (id) => cache.get(id) || cerca(url(id))

global.asaSong = { cerca, precarica: () => Promise.resolve() }

module.exports = [
  {
    nome: 'song',
    categoria: 'musica',
    desc: 'Cerca una canzone: audio, testo, MP3 e video',
    uso: '<nome o link>',
    cmd: ['song', 'play'],
    argomenti: 1,
    timeout: 90000,
    run: async (ctx) => {
      const { sock, m, jid, prefisso } = ctx
      const query = ctx.testo.trim()
      if (!query) return ctx.reply(`Scrivi ${prefisso}song nome della canzone`)
      ctx.reagisci('🔎')
      let s
      try {
        s = await cerca(query)
        s.query = /^https?:/i.test(query) ? '' : query
        s.pronto = false
        await arricchisci(s)
      } catch (e) {
        if (e.code === 'ENOENT') return ctx.reply('Serve yt-dlp: pkg install yt-dlp')
        console.log('song ricerca ->', (e.stderr || e.message).slice(-300))
        return ctx.reply('Non ho trovato niente, prova con un altro titolo.')
      }
      const testo = [
        `༺ ${gotico('song')} ༻`, '',
        `*${pulito(s.nome)}*`,
        (s.vero ? '' : 'Canale: ') + pulito(s.cantante), '',
        ...(s.album ? ['💿 Album: ' + pulito(s.album)] : []),
        ...(s.uscita ? ['📅 Uscita: ' + s.uscita] : []),
        ...(s.viste ? ['👁️ Visualizzazioni: ' + s.viste.toLocaleString('it-IT')] : []),
        `⏱️ ${tempo(s.durata)}`,
      ].join('\n')

      const brano = s.vero ? s.cantante + ' ' + s.nome : s.nome
      const formati = [
        { testo: '📁 MP3', comando: 'songdl mp3 ' + s.id },
        { testo: '🎬 Video', comando: 'songdl video ' + s.id },
        { testo: '➕ Playlist', comando: 'pl add ' + url(s.id) },
      ]
      const registra = (x) => {
        if (!x?.key?.id) return
        ;(global.asaBrani ||= new Map()).set(x.key.id, [{ id: s.id, titolo: s.titolo, artista: s.artista, durata: s.durata }])
        if (global.asaBrani.size > 200) global.asaBrani.delete(global.asaBrani.keys().next().value)
      }
      try {
        registra(await sock.sendMessage(jid, { senzaCanale: true, image: { url: s.cover }, caption: testo, footer: firma,
          buttons: [
            { text: '🎧 Audio', id: `${prefisso}songdl audio ${s.id}` },
            { text: '📝 Testo', id: `${prefisso}testo ${brano}` },
            { text: '📂 Formati', id: `${prefisso}songformati ${s.id}` },
          ] }, { quoted: m }))
      } catch (e) {
        console.log('song bottoni ->', e.message)
        registra(await sock.sendMessage(jid, { senzaCanale: true, image: { url: s.cover }, caption: testo }, { quoted: m }))
        await ctx.menu('🎵 DOWNLOAD', [{ testo: '🎧 Audio', comando: 'songdl audio ' + s.id }, ...formati])
      }
    },
  },
  {
    nome: 'songformati',
    categoria: 'musica',
    nascosto: true,
    cmd: ['songformati'],
    argomenti: 1,
    run: async (ctx) => {
      const id = ctx.args[0]
      if (!/^[\w-]{11}$/.test(id || '')) return ctx.reply('Brano non valido.')
      await ctx.menu('📂 FORMATI', [
        { testo: '📁 MP3', comando: 'songdl mp3 ' + id },
        { testo: '🎬 Video', comando: 'songdl video ' + id },
        { testo: '➕ Playlist', comando: 'pl add ' + url(id) },
      ])
    },
  },
  {
    nome: 'songaltri',
    categoria: 'musica',
    nascosto: true,
    cmd: ['songaltri'],
    argomenti: 1,
    timeout: 60000,
    run: async (ctx) => {
      const id = ctx.args[0]
      if (!/^[\w-]{11}$/.test(id || '')) return ctx.reply('Brano non valido.')
      ctx.reagisci('🔎')
      const s = await info(id)
      const altri = (await elenco(s.query || s.titolo)).filter(v => v.id !== id).slice(0, 5)
      if (!altri.length) return ctx.reply('Non ho trovato altri risultati.')
      await ctx.menu('🔁 ALTRI RISULTATI', altri.map(v => ({ testo: `${v.titolo.slice(0, 45)} (${tempo(v.durata)})`, comando: 'song ' + url(v.id) })))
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
      const nomeBase = 'asa-song-' + Date.now() + '-' + Math.floor(Math.random() * 1e6)
      const dentro = (f) => path.join(os.tmpdir(), f)
      try {
        const s = await arricchisci(await info(id))
        const limite = tipo === 'video' ? MAX_VIDEO : MAX_AUDIO
        if (s.durata > limite) return ctx.reply(`Troppo lungo: massimo ${limite / 60} minuti per questo formato.`)
        const formato = tipo === 'video' ? 'best[ext=mp4]/best' : 'bestaudio/best'
        await ytdlp(['--no-playlist', '--no-warnings', '--no-mtime', '-N', '4', '--socket-timeout', '15', '-f', formato, '-o', dentro(nomeBase + '.%(ext)s'), url(id)], 300000)
        const trovato = fs.readdirSync(os.tmpdir()).find(f => f.startsWith(nomeBase) && !f.endsWith('.part'))
        if (!trovato) throw new Error('file non creato')
        const file = dentro(trovato)
        if (fs.statSync(file).size > 95 * 1024 * 1024) return ctx.reply('Il file è troppo pesante per WhatsApp.')
        const titolo = s.nome.replace(/[\\/:"<>|?*]+/g, '').slice(0, 80) || 'canzone'
        if (tipo === 'audio') {
          const ogg = dentro(nomeBase + '-vocale.ogg')
          await lancia('ffmpeg', ['-y', '-i', file, '-vn', '-c:a', 'libopus', '-b:a', '96k', '-ar', '48000', '-ac', '1', '-f', 'ogg', ogg])
          await ctx.invia({ audio: { url: ogg }, mimetype: 'audio/ogg; codecs=opus', ptt: true })
        } else if (tipo === 'mp3') {
          const mp3 = dentro(nomeBase + '-finale.mp3')
          await creaMp3(file, mp3, s)
          await ctx.invia({ document: { url: mp3 }, mimetype: 'audio/mpeg', fileName: titolo + '.mp3' })
        } else {
          await ctx.invia({ video: { url: file }, mimetype: 'video/mp4', caption: titolo })
        }
      } catch (e) {
        if (e.code === 'ENOENT') return ctx.reply('Serve yt-dlp e ffmpeg: pkg install yt-dlp ffmpeg')
        console.log('songdl ->', (e.stderr || e.message).slice(-300))
        return ctx.reply('Download non riuscito, riprova.')
      } finally {
        for (const f of fs.readdirSync(os.tmpdir()).filter(x => x.startsWith(nomeBase))) fs.rm(dentro(f), () => {})
      }
    },
  },
]
