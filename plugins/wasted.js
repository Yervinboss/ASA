const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')

const FONT = [
  '/system/fonts/Roboto-Bold.ttf',
  '/system/fonts/DroidSans-Bold.ttf',
  '/system/fonts/Roboto-Regular.ttf',
  '/system/fonts/DroidSans.ttf',
].find(f => fs.existsSync(f))

const ffmpeg = (args) => new Promise((ok, no) =>
  execFile('ffmpeg', args, { timeout: 60000 }, (e) => (e ? no(e) : ok())))

module.exports = [
  {
    nome: 'wasted',
    categoria: 'fun',
    desc: 'Foto profilo in stile GTA Wasted',
    uso: '[@persona]',
    cmd: ['wasted'],
    cooldown: 5000,
    timeout: 90000,
    run: async (ctx) => {
      const { sock, m, jid } = ctx
      if (!FONT) return ctx.reply('Non trovo un font di sistema.')

      const info = m.message?.extendedTextMessage?.contextInfo
      const io = m.key.fromMe
        ? sock.user.id.replace(/:\d+@/, '@')
        : (m.key.participant || jid)
      const chi = info?.mentionedJid?.[0] || info?.participant || io

      const base = path.join(os.tmpdir(), 'asa-wasted-' + Date.now())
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
          'hue=s=0',
          'eq=brightness=-0.1:contrast=1.1',
          'drawbox=x=0:y=285:w=iw:h=150:color=black@0.6:t=fill',
          `drawtext=fontfile=${FONT}:text=wasted:fontsize=130:fontcolor=0xC0392B:borderw=5:bordercolor=black:x=(w-text_w)/2:y=(h-text_h)/2`,
        ].join(',')
        await ffmpeg(['-y', '-i', dentro, '-vf', filtro, '-frames:v', '1', fuori])

        await ctx.invia({ image: fs.readFileSync(fuori), caption: '💀 *WASTED*' })
      } catch (e) {
        console.log('wasted ->', e.message)
        await ctx.reply(e.code === 'ENOENT' ? 'Serve ffmpeg: pkg install ffmpeg' : 'Non sono riuscito a creare l’immagine.')
      } finally {
        for (const f of [dentro, fuori]) fs.rm(f, () => {})
      }
    },
  },
]
