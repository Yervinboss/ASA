const path = require('path')
const { execFile } = require('child_process')

const RADICE = path.join(__dirname, '..')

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

const lancia = (cmd, args, ms) => new Promise((ok, no) =>
  execFile(cmd, args, { cwd: RADICE, timeout: ms, maxBuffer: 5 * 1024 * 1024 }, (e, out, err) =>
    (e ? no(Object.assign(e, { stderr: String(err || out || '') })) : ok(String(out).trim()))))
const git = (args, ms = 60000) => lancia('git', args, ms)

module.exports = {
  nome: 'update',
  categoria: 'strumenti',
  desc: 'Aggiorna il bot da GitHub e lo riavvia',
  cmd: ['update', 'aggiorna'],
  owner: true,
  nascosto: true,
  cooldown: 5000,
  timeout: 900000,

  run: async (ctx) => {
    ctx.reagisci('🔄')
    let prima
    try { prima = await git(['rev-parse', 'HEAD']) } catch (e) {
      if (e.code === 'ENOENT') return ctx.errore('Git non è installato: pkg install git')
      return ctx.errore('Questa cartella non è un repository git. Prima va collegata a GitHub.')
    }
    try { await git(['pull', '--ff-only'], 120000) } catch (e) {
      console.log('update: git pull ->', e.stderr || e.message)
      return ctx.errore('git pull non è riuscito:\n' + String(e.stderr || e.message).trim().slice(-300))
    }
    const dopo = await git(['rev-parse', 'HEAD'])
    if (dopo === prima) return ctx.ok('Il bot è già aggiornato.')

    const file = (await git(['diff', '--name-only', prima, dopo])).split('\n').filter(Boolean)
    const commit = (await git(['log', '--oneline', '--no-decorate', '-n', '5', prima + '..' + dopo])).split('\n').filter(Boolean)

    let dipendenze = 'invariate'
    if (file.some(f => f === 'package.json' || f === 'package-lock.json')) {
      await ctx.reply('📦 Installo le nuove dipendenze...')
      try {
        await lancia('npm', ['install', '--no-audit', '--no-fund'], 600000)
        dipendenze = 'aggiornate'
      } catch (e) {
        console.log('update: npm install ->', e.stderr || e.message)
        return ctx.errore('Il codice è aggiornato ma npm install è fallito:\n' + String(e.stderr || e.message).trim().slice(-300) + '\n\nNon riavvio il bot.')
      }
    }

    const riavvio = !!process.env.ASA_AVVIATORE
    const testo = [
      testata('update'), '',
      riga('file', String(file.length)),
      riga('dipendenze', dipendenze),
      ...commit.map(c => riga('commit', c.slice(0, 70))),
      '',
      riavvio ? '_riavvio il bot..._' : '_aggiornato, ma per riavviarmi da solo devo partire con_ *bash avvia.sh*_. Riavviami a mano per ora._',
    ].join('\n')
    await ctx.reply(testo)
    if (riavvio) {
      if (ctx.salva) ctx.salva()
      setTimeout(() => process.exit(42), 3000)
    }
  },
}
