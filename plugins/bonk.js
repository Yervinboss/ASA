const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')
const run = require('util').promisify(execFile)

module.exports = [
  {
    nome: 'bonk',
    categoria: 'fun',
    desc: 'Dai un bonk a qualcuno',
    uso: '@persona (o rispondi a un suo messaggio)',
    cmd: ['bonk'],
    cooldown: 5000,
    timeout: 60000,
    run: async (ctx) => {
      const { sock, m, jid } = ctx
      if (!jid.endsWith('@g.us')) return ctx.reply('Funziona solo nei gruppi.')
      if (!fs.existsSync('icone/bonk.png')) return ctx.reply('Manca il file icone/bonk.png')

      const info = Object.values(m.message || {}).find(v => v && v.contextInfo)?.contextInfo || {}
      const chi = info.mentionedJid?.[0] || info.participant || m.key.participant

      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bonk-'))
      try {
        let avatar = 'icone/default.png'
        try {
          const res = await fetch(await sock.profilePictureUrl(chi, 'image'))
          if (!res.ok) throw new Error('foto')
          avatar = path.join(dir, 'avatar.jpg')
          fs.writeFileSync(avatar, Buffer.from(await res.arrayBuffer()))
        } catch {}
        if (!fs.existsSync(avatar)) return ctx.reply('Non riesco a vedere la sua foto profilo.')

        const out = path.join(dir, 'bonk.png')
        await run('ffmpeg', ['-y', '-i', 'icone/bonk.png', '-i', avatar,
          '-filter_complex', '[1]scale=128:128[a];[0][a]overlay=120:90',
          '-frames:v', '1', out])

        await sock.sendMessage(jid, { senzaCanale: true, image: fs.readFileSync(out) }, { quoted: m })
      } catch (e) {
        console.log('bonk ->', e.message)
        await ctx.reply('Non sono riuscito a creare il bonk.')
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    },
  },
]
