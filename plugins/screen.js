const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')
const run = require('util').promisify(execFile)

const FONT = ['/system/fonts/Roboto-Regular.ttf', '/system/fonts/DroidSans.ttf'].find(f => fs.existsSync(f))
const font = FONT ? ['-font', FONT] : []
const magick = async (...args) => (await run('magick', args.map(String), { timeout: 40000 })).stdout.trim()

const COLORI = { io: '#134d37', lui: '#1c1c1c' }

function spunte(x, y) {
  const v = (ox) => `polyline ${x + ox},${y + 4} ${x + ox + 4},${y + 8} ${x + ox + 11},${y - 2}`
  return ['-stroke', '#53bdeb', '-strokewidth', 2, '-fill', 'none', '-draw', v(0), '-draw', v(6)]
}

module.exports = {
  nome: 'screen',
  categoria: 'games',
  desc: 'Crea un finto screenshot di chat (meme)',
  uso: '<msg>|<msg>... (> davanti = messaggio ricevuto)',
  cmd: ['screen'],
  cooldown: 5000,
  timeout: 90000,
  run: async (ctx) => {
    const { sock, m, jid, prefisso } = ctx
    const grezzo = ctx.testo.trim()
    if (!grezzo) return ctx.reply(`Scrivi ${prefisso}screen il tuo testo. Più messaggi: separali con |, metti > davanti a quelli ricevuti.\nEs: ${prefisso}screen Ciao|>come va?|bene grazie`)

    const righe = grezzo.split('|').map((r) => r.trim()).filter(Boolean).slice(0, 12)
    if (!righe.length) return ctx.reply('Testo vuoto.')
    for (const r of righe) if (r.replace(/^>/, '').length > 300) return ctx.reply('Massimo 300 caratteri a messaggio.')

    const S = 'img/screenchat.png'
    if (!fs.existsSync(S)) return ctx.reply('Manca il file img/screenchat.png')

    const pulisci = (t) => t.replace(/\\/g, '\\\\').replace(/%/g, '%%')
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screen-'))
    const f = (n) => path.join(dir, n)
    try {
      const stile = [...font, '-pointsize', 34]
      const msgs = []
      for (const r of righe) {
        const ricevuto = r.startsWith('>')
        const testo = pulisci(r.replace(/^>+/, ''))
        const largo = Number(await magick(...stile, 'label:' + testo, '-format', '%w', 'info:'))
        const tw = Math.max(380, Math.min(largo + 4, 700))
        const file = f('t' + msgs.length + '.png')
        const col = ricevuto ? COLORI.lui : COLORI.io
        await magick('-background', col, '-fill', '#e9edef', ...stile, '-size', tw + 'x', 'caption:' + testo, file)
        const th = Number(await magick(file, '-format', '%h', 'info:'))
        msgs.push({ ricevuto, file, tw, th, col })
      }

      const GAP = 18
      const altezzaBolle = msgs.reduce((s, x) => s + x.th + 66 + GAP, 0) - GAP
      const ora = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', hour12: false })
      await magick(S, '-crop', '40x34+810+897', '+repage', f('ora.png'))
      await magick(S, '-crop', '900x645+0+955', '+repage', f('menu.png'))

      const extra = Math.max(0, altezzaBolle - 69)
      const args = [S, '-background', '#181818', '-extent', `900x${1600 + extra}`,
        '-fill', '#1c1c1c', '-draw', `rectangle 356,955 868,${955 + extra}`,
        f('menu.png'), '-geometry', `+0+${955 + extra}`, '-composite']

      let y = 870
      for (const msg of msgs) {
        const bh = msg.th + 66
        const x = msg.ricevuto ? 34 : 866 - (msg.tw + 40)
        args.push('-fill', msg.col, '-draw', `roundrectangle ${x},${y} ${x + msg.tw + 40},${y + bh} 28,28`)
        args.push('-draw', msg.ricevuto
          ? `polygon 34,${y + bh} -4,${y + bh} 56,${y + bh - 24}`
          : `polygon 840,${y + bh} 878,${y + bh} 862,${y + bh - 24}`)
        args.push(msg.file, '-geometry', `+${x + 20}+${y + 14}`, '-composite')
        if (!msg.ricevuto) args.push(...spunte(x + msg.tw + 2, y + bh - 30))
        y += bh + GAP
      }
      args.push(f('ora.png'), '-geometry', `+810+${y - GAP - 42}`, '-composite',
        ...font, '-pointsize', 25, '-fill', '#8fb8ab', '-gravity', 'NorthEast', '-annotate', `+94+${y - GAP - 40}`, ora,
        f('out.png'))
      await magick(...args)

      await sock.sendMessage(jid, { senzaCanale: true, image: fs.readFileSync(f('out.png')) }, { quoted: m })
    } catch (e) {
      console.log('screen ->', e.message)
      await ctx.reply(e.code === 'ENOENT' ? 'Serve ImageMagick: pkg install imagemagick' : 'Non sono riuscito a creare l’immagine.')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  },
}
