const fs = require('fs')
const os = require('os')
const path = require('path')
const pino = require('pino')
const { execFile } = require('child_process')
const { downloadMediaMessage, normalizeMessageContent } = require('@itsliaaa/baileys')

let firma = ''
try { firma = require('../config').stile.firma || '' } catch {}
const LIB = path.join(process.env.PREFIX || '/data/data/com.termux/files/usr', 'lib')
let PYLIB = ''
try { PYLIB = fs.readdirSync(LIB).find(f => /^libpython[\d.]+\.so$/.test(f)) || '' } catch {}
const LDP = 'LD_PRELOAD=' + (PYLIB ? path.join(LIB, PYLIB) : '')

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

const lancia = (cmd, args, ms = 60000) => new Promise((ok, no) =>
  execFile(cmd, args, { timeout: ms, maxBuffer: 10 * 1024 * 1024 }, (e, out, err) => (e ? no(Object.assign(e, { stderr: String(err || '') })) : ok(String(out)))))

module.exports = {
  nome: 'shazam',
  categoria: 'musica',
  desc: 'Riconosce una canzone da un audio o un video',
  uso: '(rispondi a un audio o video)',
  cmd: ['shazam'],
  timeout: 180000,
  run: async (ctx) => {
    const { sock, m, jid, citato, prefisso } = ctx
    let bersaglio = m
    let x = normalizeMessageContent(m.message) || {}
    if (!x.audioMessage && !x.videoMessage && !x.stickerMessage && citato?.message) {
      x = normalizeMessageContent(citato.message) || {}
      bersaglio = { key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message }
    }
    let daDisco = null
    if (x.stickerMessage) {
      const h = x.stickerMessage.fileSha256
      const hex = h ? (typeof h === 'string' ? Buffer.from(h, 'base64') : Buffer.from(h)).toString('hex') : ''
      const file = hex && path.join(__dirname, '..', 'dati', 'stickeraudio', hex + '.ogg')
      if (!file || !fs.existsSync(file)) {
        return ctx.reply(`Di questo sticker non ho l'audio. Funziona solo con gli sticker creati dal bot con ${prefisso}sa o ${prefisso}sv dopo questo aggiornamento.`)
      }
      daDisco = file
      x = { audioMessage: {} }
    }
    if (!x.audioMessage && !x.videoMessage) return ctx.reply(`Rispondi a un audio, un vocale o un video con ${prefisso}shazam`)
    ctx.reagisci('🎧')

    const id = Date.now() + '-' + Math.floor(Math.random() * 1e6)
    const entrata = path.join(os.tmpdir(), `shz-${id}.bin`)
    const wav = path.join(os.tmpdir(), `shz-${id}.wav`)
    try {
      const buffer = daDisco ? fs.readFileSync(daDisco) : await downloadMediaMessage(bersaglio, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
      fs.writeFileSync(entrata, buffer)
      let r = { ok: false }
      for (const da of ['0', '15', '35']) {
        await lancia('ffmpeg', ['-y', '-ss', da, '-i', entrata, '-vn', '-t', '15', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav])
        if (da !== '0' && fs.statSync(wav).size < 100000) break
        const out = await lancia('env', [LDP, 'python', path.join(__dirname, '..', 'shazam.py'), wav])
        r = JSON.parse(out.trim().split('\n').pop())
        if (r.ok) break
      }
      if (!r.ok) {
        if (r.errore) console.log('shazam ->', r.errore)
        return ctx.reply('Non sono riuscito a riconoscere la canzone. Prova con un pezzo più lungo e con meno rumore.')
      }
      const testo = [
        testata('shazam'), '',
        riga('titolo', `*${r.titolo}*`),
        riga('artista', r.artista),
        ...(r.album ? [riga('album', r.album)] : []),
        ...(r.anno ? [riga('anno', r.anno)] : []),
        '', '_premi il pulsante per ascoltarla_',
      ].join('\n')
      const regShz = (x) => { if (x?.key?.id) { (global.asaBrani ||= new Map()).set(x.key.id, [{ titolo: r.titolo, artista: r.artista, durata: 0 }]); if (global.asaBrani.size > 200) global.asaBrani.delete(global.asaBrani.keys().next().value) } return x }
      let cmdScarica = `${prefisso}song ${r.artista} ${r.titolo}`
let cmdMp3 = null
      try {
        const s = await global.asaSong.cerca(`${r.artista} ${r.titolo}`)
        cmdScarica = `${prefisso}songdl audio ${s.id}`
cmdMp3 = `${prefisso}songdl mp3 ${s.id}`
        
      } catch (e) { console.log('shazam ricerca ->', e.message) }
      if (r.copertina) {
        try {
          return regShz(await sock.sendMessage(jid, { senzaCanale: true, image: { url: r.copertina }, caption: testo, footer: firma,
            buttons: [{ text: '🎧 Audio', id: cmdScarica }, { text: '📝 Testo', id: `${prefisso}testo ${r.artista} ${r.titolo}` }, ...(cmdMp3 ? [{ text: '📁 MP3', id: cmdMp3 }] : [])] }, { quoted: m }))
        } catch (e) { console.log('shazam invio fallito ->', e.message) }
      }
      await ctx.reply(testo + `\n\nScrivi ${cmdScarica}`)
    } catch (e) {
      if (e.code === 'ENOENT') return ctx.reply('Servono python e ffmpeg: pkg install python ffmpeg')
      console.log('shazam ->', (e.stderr || e.message).slice(-400))
      return ctx.reply('Non sono riuscito a riconoscerla, riprova tra poco.')
    } finally {
      for (const f of [entrata, wav]) fs.rm(f, () => {})
    }
  },
}
