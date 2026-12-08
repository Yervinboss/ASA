const os = require('os')
const config = require('../config')
const { durata, megabyte } = require('../lib')

// ───────── stile gotico grassetto ─────────
function gotico(t) {
  return [...String(t)].map(c => {
    if (c >= 'a' && c <= 'z') return String.fromCodePoint(0x1D586 + c.charCodeAt(0) - 97)
    if (c >= 'A' && c <= 'Z') return String.fromCodePoint(0x1D56C + c.charCodeAt(0) - 65)
    return c
  }).join('')
}
const titolo = (t) => `༺ ${gotico(t)} ༻`
const riga = (k, v) => `† ${gotico(k)} » ${v}`

// barra di avanzamento: ████░░░░░░ 40%
function barra(pct, n = 10) {
  const p = Math.min(100, Math.max(0, Math.round(pct) || 0))
  const pieni = Math.round((p / 100) * n)
  return '█'.repeat(pieni) + '░'.repeat(n - pieni) + ` ${p}%`
}

// valutazione della latenza
function valuta(ms) {
  if (ms <= 300) return '🟢 ottima'
  if (ms <= 800) return '🟡 buona'
  if (ms <= 1500) return '🟠 lenta'
  return '🔴 critica'
}

module.exports = {
  nome: 'ping',
  categoria: 'strumenti',
  desc: 'Velocità e stato del bot',
  cmd: ['ping'],
  run: async ({ nativo, reagisci, prefisso }) => {
    const t0 = Date.now()
    await reagisci('🏓')   // il tempo di andata e ritorno con WhatsApp
    const ms = Date.now() - t0

    const ramBot = process.memoryUsage().rss
    const ramTot = os.totalmem()
    const ramUsata = ramTot - os.freemem()

    // carico CPU (media 1 min / numero core); su alcuni sistemi può essere 0
    const core = os.cpus().length || 1
    const cpu = (os.loadavg()[0] / core) * 100

    const testo = [
      titolo('ping'),
      '',
      riga('risposta', `${ms} ms`),
      riga('stato', valuta(ms)),
      '',
      riga('attiva da', durata(process.uptime() * 1000)),
      riga('server acceso', durata(os.uptime() * 1000)),
      '',
      riga('cpu', `${barra(cpu)} (${core} core)`),
      riga('ram bot', megabyte(ramBot)),
      riga('ram server', `${megabyte(ramUsata)} / ${megabyte(ramTot)}`),
      `   ${barra((ramUsata / ramTot) * 100)}`,
      '',
      riga('node', process.version),
      riga('sistema', `${os.platform()} ${os.arch()}`),
      '',
      config.stile.firma,
    ].join('\n')

    await nativo(testo, [
      { text: '🔄 Riprova', id: prefisso + 'ping' },
      { text: '📜 Menu', id: prefisso + 'menu' },
    ])
  },
}
