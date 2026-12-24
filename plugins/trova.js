const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')
const run = require('util').promisify(execFile)
const { downloadContentFromMessage, normalizeMessageContent } = require('@itsliaaa/baileys')

const base = (t) => ' ' + String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' '

async function leggi(img, dir, filtro) {
  const png = path.join(dir, 'ocr.png')
  await run('ffmpeg', ['-y', '-i', img, '-vf', filtro, png])
  const { stdout } = await run('tesseract', [png, 'stdout', '--psm', '11'])
  return stdout.split('\n').map(r => r.trim()).filter(r => /\p{L}{3}/u.test(r))
}

async function riconosci(righe, aiuto = '') {
  const tutto = base(righe.join(' ') + ' ' + aiuto)
  const prima = [], dopo = []
  righe.forEach((r, i) => {
    const parti = r.split(/\s[-–—•·]\s/)
    if (parti.length > 1) {
      if (i) prima.push(righe[i - 1] + ' ' + parti[0])
      prima.push(parti.join(' '))
    }
    if (righe[i + 1]) dopo.push(r + ' ' + righe[i + 1])
    if (righe[i + 2]) dopo.push(r + " " + righe[i + 2])
  })
  const extra = aiuto ? righe.map(r => r + ' ' + aiuto) : []
  for (const q of [...extra, ...prima, ...dopo].slice(0, 30)) {
    const res = await fetch('https://api.deezer.com/search/track?limit=5&q=' + encodeURIComponent(q), { signal: AbortSignal.timeout(5000) })
    const t = ((await res.json()).data || []).find(x => tutto.includes(base(x.title_short)) && tutto.includes(base(x.artist.name)))
    if (t) return t
  }
}

module.exports = {
  nome: 'trova',
  categoria: 'musica',
  desc: 'Riconosce la canzone da uno screenshot',
  uso: 'rispondi a uno screenshot',
  cmd: ['trova'],
  cooldown: 5000,
  timeout: 90000,
  run: async (ctx) => {
    const { sock, m, jid, prefisso } = ctx
    const mio = normalizeMessageContent(m.message) || {}
    const citato = normalizeMessageContent(mio.extendedTextMessage?.contextInfo?.quotedMessage)
    const foto = mio.imageMessage || citato?.imageMessage
    if (!foto) return ctx.reply('Rispondi a uno screenshot con .trova')
    ctx.reagisci('🔎')
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trova-'))
    try {
      const pezzi = []
      for await (const p of await downloadContentFromMessage(foto, 'image')) pezzi.push(p)
      const img = path.join(dir, 'foto.jpg')
      fs.writeFileSync(img, Buffer.concat(pezzi))
      let t, lette = []
      for (const extra of ['', ',eq=contrast=1.8', ',negate']) {
        lette = await leggi(img, dir, 'scale=iw*2:-1,format=gray' + extra)
        t = await riconosci(lette, ctx.testo.trim())
        if (t) break
      }
      if (!t) console.log('trova letto ->', lette.join(' | '))
      if (!t) return ctx.reply('Non riesco a riconoscere la canzone. Titolo e artista devono vedersi per intero.')

      const s = await global.asaSong.cerca(t.artist.name + ' ' + t.title)
      await sock.sendMessage(jid, {
        senzaCanale: true,
        image: { url: t.album.cover_xl || t.album.cover_big },
        caption: `🎵 *${t.title}*\n👤 ${t.artist.name}\n💿 ${t.album.title}`,
        footer: 'Asa',
        buttons: [{ text: '🎧 Audio', id: `${prefisso}songdl audio ${s.id}` }, { text: '📁 MP3', id: `${prefisso}songdl mp3 ${s.id}` }],
      }, { quoted: m })
    } catch (e) {
      console.log('trova ->', e.message)
      await ctx.reply(e.code === 'ENOENT' ? 'Serve tesseract: pkg install tesseract' : 'Qualcosa è andato storto, riprova.')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  },
}
