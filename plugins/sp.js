const fs = require('fs')
const path = require('path')
let C = null
try { C = require('@napi-rs/canvas') } catch {}

const FILE = path.join(__dirname, '..', 'dati', 'sp_users.json')
let utenti = {}
try { utenti = JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch {}
const salva = () => { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(utenti)) }

async function lb(percorso) {
  const r = await fetch('https://api.listenbrainz.org' + percorso, { signal: AbortSignal.timeout(15000) })
  if (r.status === 404) return null
  if (!r.ok) throw new Error('HTTP ' + r.status)
  return r.json()
}

async function json(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) })
  return r.json()
}

async function copertina(artista, titolo) {
  try {
    const r = await json('https://itunes.apple.com/search?entity=song&limit=1&term=' + encodeURIComponent(artista + ' ' + titolo))
    const hit = r.results && r.results[0]
    if (hit?.artworkUrl100) return hit.artworkUrl100.replace('100x100', '600x600')
  } catch {}
  return null
}

function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath()
}
function cover(g, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height)
  const dw = img.width * s, dh = img.height * s
  g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}
function fit(g, t, max) {
  if (g.measureText(t).width <= max) return t
  let s = t
  while (s.length > 1 && g.measureText(s + '…').width > max) s = s.slice(0, -1)
  return s + '…'
}
function fa(secondi) {
  if (secondi < 60) return 'adesso'
  const m = Math.floor(secondi / 60)
  if (m < 60) return m + ' min fa'
  const h = Math.floor(m / 60)
  if (h < 24) return h + ' h fa'
  return Math.floor(h / 24) + ' g fa'
}

async function card({ titolo, artista, album, coverUrl, nowplaying, quando, nome, avatarUrl }) {
  const W = 900, H = 300
  const c = C.createCanvas(W, H)
  const g = c.getContext('2d')
  rr(g, 0, 0, W, H, 28); g.clip()

  let cov = null
  if (coverUrl) { try { cov = await C.loadImage(Buffer.from(await (await fetch(coverUrl)).arrayBuffer())) } catch {} }

  if (cov) {
    const s = C.createCanvas(24, 10)
    s.getContext('2d').drawImage(cov, 0, 0, 24, 10)
    g.drawImage(s, 0, 0, W, H)
  } else {
    const gg = g.createLinearGradient(0, 0, W, H)
    gg.addColorStop(0, '#1a1a2e'); gg.addColorStop(1, '#0f3d2e')
    g.fillStyle = gg; g.fillRect(0, 0, W, H)
  }
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, W, H)

  const cx = 36, cy = 30, cs = 240
  g.save(); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 30; g.shadowOffsetY = 10
  rr(g, cx, cy, cs, cs, 22); g.fillStyle = '#222'; g.fill(); g.restore()
  if (cov) { g.save(); rr(g, cx, cy, cs, cs, 22); g.clip(); cover(g, cov, cx, cy, cs, cs); g.restore() }

  const tx = 310, mw = 540
  g.fillStyle = nowplaying ? '#eb5160' : 'rgba(255,255,255,0.4)'
  g.beginPath(); g.arc(tx + 8, 50, 8, 0, Math.PI * 2); g.fill()
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.font = 'bold 20px sans-serif'
  g.fillText(nowplaying ? 'IN ASCOLTO ORA' : 'ULTIMO ASCOLTO', tx + 26, 56)

  g.textAlign = 'right'
  g.font = '18px sans-serif'; g.fillStyle = 'rgba(255,255,255,0.7)'
  g.fillText(fit(g, nome || '', 160), W - 100, 56)
  g.textAlign = 'left'
  if (avatarUrl) {
    try {
      const av = await C.loadImage(Buffer.from(await (await fetch(avatarUrl)).arrayBuffer()))
      g.save(); g.beginPath(); g.arc(W - 70, 46, 26, 0, Math.PI * 2); g.clip()
      g.drawImage(av, W - 96, 20, 52, 52); g.restore()
    } catch {}
  }

  g.fillStyle = '#fff'; g.font = 'bold 44px sans-serif'
  g.fillText(fit(g, titolo, mw), tx, 120)
  g.fillStyle = 'rgba(255,255,255,0.88)'; g.font = '28px sans-serif'
  g.fillText(fit(g, artista, mw), tx, 160)
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = '22px sans-serif'
  g.fillText(fit(g, album || '-', mw), tx, 192)

  g.fillStyle = 'rgba(255,255,255,0.65)'; g.font = '20px sans-serif'
  g.fillText(nowplaying ? 'adesso su ListenBrainz' : fa(quando), tx, 240)

  return c.toBuffer('image/png')
}

module.exports = [
  {
    nome: 'setsp',
    categoria: 'musica',
    desc: 'Collega il tuo username ListenBrainz',
    uso: '<username>',
    cmd: ['setsp'],
    run: async (ctx) => {
      const user = (ctx.testo || '').trim()
      if (!user) return ctx.reply('Scrivi: .setsp tuoUsername (quello di ListenBrainz)')
      let ok
      try { ok = await lb(`/1/user/${encodeURIComponent(user)}/playing-now`) } catch (e) {
        console.log('setsp ->', e.message)
        return ctx.reply('Non riesco a contattare ListenBrainz in questo momento.')
      }
      if (ok === null) return ctx.reply('Non trovo questo username su ListenBrainz.\nCollega prima Spotify qui: https://listenbrainz.org/profile/ → Music Services → Spotify')
      const io = ctx.m.key.fromMe ? ctx.sock.user.id.replace(/:\d+@/, '@') : (ctx.m.key.participant || ctx.jid)
      utenti[io] = user
      salva()
      ctx.reply(`✅ Account ListenBrainz collegato: *${user}*`)
    },
  },
  {
    nome: 'sp',
    categoria: 'musica',
    desc: 'Mostra la canzone in ascolto (ListenBrainz)',
    uso: '[@persona]',
    cmd: ['sp'],
    cooldown: 5000,
    timeout: 30000,
    run: async (ctx) => {
      if (!C) return ctx.reply('Manca la libreria: npm install @napi-rs/canvas')
      const { sock, m, jid } = ctx
      const info = m.message?.extendedTextMessage?.contextInfo
      const io = m.key.fromMe ? sock.user.id.replace(/:\d+@/, '@') : (m.key.participant || jid)
      const chi = info?.mentionedJid?.[0] || info?.participant || io

      const username = utenti[chi]
      if (!username) {
        return ctx.reply(chi === io
          ? 'Non hai collegato ListenBrainz. Usa: .setsp tuoUsername'
          : 'Questa persona non ha collegato ListenBrainz.')
      }

      let titolo, artista, album, nowplaying, quando
      try {
        const ora = await lb(`/1/user/${encodeURIComponent(username)}/playing-now`)
        const inAscolto = ora?.payload?.listens?.[0]
        if (inAscolto) {
          const t = inAscolto.track_metadata
          titolo = t.track_name; artista = t.artist_name; album = t.release_name || ''
          nowplaying = true; quando = 0
        } else {
          const ultimi = await lb(`/1/user/${encodeURIComponent(username)}/listens?count=1`)
          const u = ultimi?.payload?.listens?.[0]
          if (!u) return ctx.reply('Nessun ascolto trovato su ListenBrainz.')
          const t = u.track_metadata
          titolo = t.track_name; artista = t.artist_name; album = t.release_name || ''
          nowplaying = false; quando = Math.floor(Date.now() / 1000) - Number(u.listened_at || 0)
        }
      } catch (e) {
        console.log('sp ->', e.message)
        return ctx.reply('Non riesco a leggere ListenBrainz in questo momento.')
      }

      const coverUrl = await copertina(artista, titolo)
      let nome = chi.split('@')[0], avatarUrl = null
      try { nome = (await sock.getName?.(chi)) || nome } catch {}
      try { avatarUrl = await sock.profilePictureUrl(chi, 'image') } catch {}

      try {
        const buf = await card({ titolo, artista, album, coverUrl, nowplaying, quando, nome, avatarUrl })
        await ctx.invia({ image: buf })
      } catch (e) {
        console.log('sp card ->', e.message)
        await ctx.reply(`🎵 ${titolo} — ${artista}`)
      }
    },
  },
]
