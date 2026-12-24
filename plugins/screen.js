const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')
const run = require('util').promisify(execFile)

const FONT = ['/system/fonts/Roboto-Regular.ttf', '/system/fonts/DroidSans.ttf'].find(f => fs.existsSync(f))
const font = FONT ? ['-font', FONT] : []
const magick = async (...args) => (await run('magick', args.map(String), { timeout: 40000 })).stdout.trim()

module.exports = {
  nome: 'screen',
  categoria: 'games',
  desc: 'Crea un finto screenshot di chat (meme)',
  uso: '<testo>',
  cmd: ['screen'],
  cooldown: 5000,
  timeout: 90000,
  run: async (ctx) => {
    const { sock, m, jid, prefisso } = ctx
    const scritto = ctx.testo.trim()
    if (!scritto) return ctx.reply(`Scrivi ${prefisso}screen il tuo testo`)
    if (scritto.length > 300) return ctx.reply('Massimo 300 caratteri.')
    const S = 'img/screenchat.png'
    if (!fs.existsSync(S)) return ctx.reply('Manca il file img/screenchat.png')

    const testo = scritto.replace(/^@+/, '').replace(/\\/g, '\\\\').replace(/%/g, '%%')
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screen-'))
    const f = (n) => path.join(dir, n)
    try {
      const stile = [...font, '-pointsize', 34]
      const largo = Number(await magick(...stile, 'label:' + testo, '-format', '%w', 'info:'))
      const tw = Math.max(380, Math.min(largo + 4, 700))
      await magick('-background', '#134d37', '-fill', '#e9edef', ...stile, '-size', tw + 'x', 'caption:' + testo, f('t.png'))
      const th = Number(await magick(f('t.png'), '-format', '%h', 'info:'))

      const bh = th + 66, x = 866 - (tw + 40), y = 870, e = Math.max(0, bh - 69)
      const ora = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', hour12: false })
      await magick(S, '-crop', '40x34+810+897', '+repage', f('ora.png'))
      await magick(S, '-crop', '900x645+0+955', '+repage', f('menu.png'))
      await magick(S, '-background', '#181818', '-extent', `900x${1600 + e}`,
        '-fill', '#1c1c1c', '-draw', `rectangle 356,955 868,${955 + e}`,
        f('menu.png'), '-geometry', `+0+${955 + e}`, '-composite',
        '-fill', '#134d37',
        '-draw', `roundrectangle ${x},${y} 866,${y + bh} 28,28`,
        '-draw', `polygon 840,${y + bh} 878,${y + bh} 862,${y + bh - 24}`,
        f('t.png'), '-geometry', `+${x + 20}+${y + 14}`, '-composite',
        f('ora.png'), '-geometry', `+810+${y + bh - 42}`, '-composite',
        ...font, '-pointsize', 25, '-fill', '#8fb8ab', '-gravity', 'NorthEast', '-annotate', `+94+${y + bh - 40}`, ora,
        f('out.png'))
      await sock.sendMessage(jid, { senzaCanale: true, image: fs.readFileSync(f('out.png')) }, { quoted: m })
    } catch (e) {
      console.log('screen ->', e.message)
      await ctx.reply(e.code === 'ENOENT' ? 'Serve ImageMagick: pkg install imagemagick' : 'Non sono riuscito a creare l’immagine.')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  },
}
