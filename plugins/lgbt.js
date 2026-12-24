const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')

const ffmpeg = (args) => new Promise((ok, no) =>
  execFile('ffmpeg', args, { timeout: 60000 }, (e) => (e ? no(e) : ok())))

const COLORI = ['E40303', 'FF8C00', 'FFED00', '008026', '004DFF', '750787']

module.exports = [
  {
    nome: 'lgbt',
    categoria: 'fun',
    desc: 'Foto profilo con bandiera arcobaleno',
    uso: '[@persona]',
    cmd: ['lgbt'],
    cooldown: 5000,
    timeout: 90000,
    run: async (ctx) => {
      const { sock, m, jid } = ctx
      const info = m.message?.extendedTextMessage?.contextInfo
      const io = m.key.fromMe
        ? sock.user.id.replace(/:\d+@/, '@')
        : (m.key.participant || jid)
      const chi = info?.mentionedJid?.[0] || info?.participant || io

      const base = path.join(os.tmpdir(), 'asa-lgbt-' + Date.now())
      const dentro = base + '-in.jpg'
      const fuori = base + '-out.jpg'
      try {
        let url
        try { url = await sock.profilePictureUrl(chi, 'image') } catch {}
        if (!url) return ctx.reply('Non riesco a vedere la foto profilo (assente o privata).')

        const r = await fetch(url, { signal: AbortSignal.timeout(15000) })
        if (!r.ok) throw new Error('HTTP ' + r.status)
        fs.writeFileSync(dentro, Buffer.from(await r.arrayBuffer()))

        const filtro = [
          'scale=720:720:force_original_aspect_ratio=increase',
          'crop=720:720',
          ...COLORI.map((c, i) => `drawbox=x=0:y=${i * 120}:w=iw:h=120:color=0x${c}@0.45:t=fill`),
        ].join(',')
        await ffmpeg(['-y', '-i', dentro, '-vf', filtro, '-frames:v', '1', fuori])

        await ctx.invia({ image: fs.readFileSync(fuori), caption: '🏳️‍🌈' })
      } catch (e) {
        console.log('lgbt ->', e.message)
        await ctx.reply('Non sono riuscito a creare l’immagine.')
      } finally {
        for (const f of [dentro, fuori]) fs.rm(f, () => {})
      }
    },
  },
]
