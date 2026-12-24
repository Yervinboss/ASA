const config = require('../config')

const SITO = 'https://speed.cloudflare.com'
const gotico = (t) => [...t].map(c => c >= 'a' && c <= 'z' ? String.fromCodePoint(0x1D586 + c.charCodeAt(0) - 97) : c).join('')

async function cronometra(url, opzioni = {}) {
  const t0 = performance.now()
  const res = await fetch(url, { ...opzioni, signal: AbortSignal.timeout(40000) })
  if (!res.ok) throw new Error('errore ' + res.status)
  await res.arrayBuffer()
  return (performance.now() - t0) / 1000
}

const mbps = (byte, secondi) => byte * 8 / 1e6 / secondi
const barra = (v) => {
  const n = Math.max(1, Math.min(10, Math.round(v / 10)))
  return '▰'.repeat(n) + '▱'.repeat(10 - n)
}
const frase = (v) => v >= 50 ? '“La lama è affilata.”' : v >= 15 ? '“Posso ancora combattere.”' : '“Sto sanguinando…”'

module.exports = {
  nome: 'speed',
  categoria: 'strumenti',
  desc: 'Speed test della connessione di Asa',
  cmd: ['speed', 'speedtest'],
  cooldown: 30000,
  timeout: 90000,
  run: async (ctx) => {
    const { sock, m, jid } = ctx
    const schermo = (pct, righe) => ['⚡ ' + gotico('speed test'), '',
      '▰'.repeat(pct / 10) + '▱'.repeat(10 - pct / 10) + ' ' + pct + '%', '', ...righe].join('\n')
    const msg = await sock.sendMessage(jid, { senzaCanale: true, text: schermo(0, ['🔌 Mi collego…']) }, { quoted: m })
    const aggiorna = async (text) => {
      await sock.sendMessage(jid, { senzaCanale: true, text, edit: msg.key })
      await new Promise(r => setTimeout(r, 700))
    }
    try {
      await cronometra(SITO + '/__down?bytes=0')
      await aggiorna(schermo(20, ['📡 Misuro il ping…']))
      const ping = Math.round(await cronometra(SITO + '/__down?bytes=0') * 1000)
      const rPing = '📡 Ping: ' + ping + ' ms'
      await aggiorna(schermo(40, [rPing, '⬇️ Misuro il download…']))
      const giu = mbps(10e6, await cronometra(SITO + '/__down?bytes=10000000'))
      const rGiu = '⬇️ Download: *' + giu.toFixed(1) + ' Mbps*'
      await aggiorna(schermo(70, [rPing, rGiu, '⬆️ Misuro l’upload…']))
      const su = mbps(4e6, await cronometra(SITO + '/__up', { method: 'POST', body: Buffer.alloc(4e6) }))
      await aggiorna(schermo(100, [rPing, rGiu, '⬆️ Upload: *' + su.toFixed(1) + ' Mbps*', '', frase(giu), '', config.stile.firma]))
    } catch (e) {
      console.log('speed ->', e.message)
      await aggiorna('❌ Speed test non riuscito, riprova tra poco.')
    }
  },
}
