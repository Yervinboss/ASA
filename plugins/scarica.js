const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')
const run = require('util').promisify(execFile)

const SITI = /https?:\/\/([\w-]+\.)*(youtube\.com|youtu\.be|tiktok\.com|instagram\.com)\/\S+/i

const comando = (tipo, desc) => ({
  nome: tipo,
  categoria: 'musica',
  desc,
  uso: '<link TikTok, YouTube o Instagram>',
  cmd: [tipo],
  cooldown: 5000,
  timeout: 360000,
  run: async (ctx) => {
    const { m, prefisso } = ctx
    const info = Object.values(m.message || {}).find(v => v && v.contextInfo)?.contextInfo || {}
    const q = info.quotedMessage || {}
    const link = (ctx.testo + ' ' + (q.conversation || q.extendedTextMessage?.text || '')).match(SITI)?.[0]
    if (!link) return ctx.reply(`Scrivi ${prefisso}${tipo} seguito da un link TikTok, YouTube o Instagram.`)
    ctx.reagisci('⏳')

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-'))
    const formato = tipo === 'audio'
      ? ['-f', 'bestaudio/best', '-x', '--audio-format', 'mp3']
      : ['-S', 'vcodec:h264,res:720,acodec:aac', '--merge-output-format', 'mp4', '--recode-video', 'mp4']
    try {
      await run('yt-dlp', ['--no-playlist', '--no-warnings', '--socket-timeout', '20',
        '--match-filter', 'duration <=? 900', ...formato,
        '-o', path.join(dir, 'file.%(ext)s'), '--', link], { timeout: 300000, maxBuffer: 20 * 1024 * 1024 })
      const nome = fs.readdirSync(dir).find(f => f.endsWith(tipo === 'audio' ? '.mp3' : '.mp4'))
      if (!nome) return ctx.reply('Non ho scaricato niente: forse dura più di 15 minuti.')
      const file = path.join(dir, nome)
      if (fs.statSync(file).size > 95 * 1024 * 1024) return ctx.reply('Il file è troppo pesante per WhatsApp.')
      await ctx.invia(tipo === 'audio'
        ? { audio: { url: file }, mimetype: 'audio/mpeg' }
        : { video: { url: file }, mimetype: 'video/mp4' })
    } catch (e) {
      if (/tiktok\.com/i.test(link)) {
        try {
          const r = await fetch('https://www.tikwm.com/api/?url=' + encodeURIComponent(link), { signal: AbortSignal.timeout(20000) })
          const d = (await r.json()).data
          if (d?.play && d.duration <= 900) {
            const video = new URL(d.play, 'https://www.tikwm.com').href
            if (tipo === 'video') return await ctx.invia({ video: { url: video }, mimetype: 'video/mp4' })
            const mp3 = path.join(dir, 'riserva.mp3')
            await run('ffmpeg', ['-y', '-i', video, '-vn', '-b:a', '192k', mp3], { timeout: 120000 })
            return await ctx.invia({ audio: { url: mp3 }, mimetype: 'audio/mpeg' })
          }
        } catch (err) { console.log('tikwm ->', err.message) }
      }
      console.log(tipo + ' ->', String(e.stderr || e.message).slice(-400))
      await ctx.reply(e.code === 'ENOENT' ? 'Serve yt-dlp: pkg install yt-dlp ffmpeg'
        : 'Download non riuscito. Il contenuto deve essere pubblico.')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  },
})

module.exports = [comando('audio', 'Scarica l’audio da un link'), comando('video', 'Scarica il video da un link')]
