const { menzione } = require('../lib')
const config = require('../config')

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

function barra(pct, n = 10) {
  const p = Math.min(100, Math.max(0, Math.round(pct)))
  const pieni = Math.round((p / 100) * n)
  return '█'.repeat(pieni) + '░'.repeat(n - pieni) + ` ${p}%`
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms))
const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a
const hex = (n) => [...Array(n)].map(() => rnd(0, 15).toString(16)).join('')
const ipFinto = () => `${rnd(11, 223)}.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(1, 254)}`
const macFinto = () => [...Array(6)].map(() => hex(2)).join(':')

// metti false per NON svelare mai lo scherzo alla fine
const RIVELA_SCHERZO = false
const PAUSA = 900 // ms tra una fase e l'altra

// utente menzionato o a cui si risponde (letto dal messaggio)
function bersaglioDa(m) {
  const msg = m.message || {}
  const interno = msg.ephemeralMessage?.message || msg.viewOnceMessage?.message || msg
  const ci = Object.values(interno).map(v => v?.contextInfo).find(Boolean) || {}
  return ci.mentionedJid?.[0] || ci.participant || null
}

module.exports = {
  nome: 'hack',
  categoria: 'giochi',
  desc: 'Finto hacking (scherzo)',
  uso: '.hack @utente',
  cooldown: 30000,
  cmd: ['hack'],

  run: async (ctx) => {
    const id = ctx.gruppo ? bersaglioDa(ctx.m) : null
    const nome = id ? menzione(id) : (ctx.testo || 'bersaglio')
    const mentions = id ? [id] : []

    // primo messaggio, poi lo modifico a ogni fase
    let inviato = null
    const mostra = async (righe) => {
      const text = righe.join('\n')
      if (inviato?.key) {
        try {
          await ctx.sock.sendMessage(ctx.jid, { text, mentions, edit: inviato.key })
          await sleep(PAUSA)
          return
        } catch (e) { inviato = null }
      }
      inviato = await ctx.invia({ text, mentions })
      await sleep(PAUSA)
    }

    const ip = ipFinto()
    const porte = [21, 22, 80, 443, 3306, 8080].sort(() => Math.random() - 0.5).slice(0, 3)

    await mostra([
      titolo('hack'), '',
      riga('bersaglio', nome),
      riga('stato', '🟡 connessione in corso...'),
      riga('ip', ip),
      riga('mac', macFinto()),
    ])

    await mostra([
      titolo('scansione porte'), '',
      ...porte.map(p => riga(`porta ${p}`, '🟢 aperta')),
      riga('servizio', 'vulnerabile ⚠️'),
    ])

    await mostra([
      titolo('bypass firewall'), '',
      riga('payload', `0x${hex(8)}`),
      riga('progresso', barra(100)),
      riga('firewall', '🔓 aggirato'),
    ])

    let tentativi = rnd(1200, 5000)
    for (const pct of [15, 38, 61, 84, 100]) {
      tentativi += rnd(20000, 90000)
      await mostra([
        titolo('bruteforce password'), '',
        riga('tentativi', tentativi.toLocaleString('it-IT')),
        riga('progresso', barra(pct)),
        riga('hash', `${hex(14)}...`),
      ])
    }

    await mostra([
      titolo('accesso ottenuto'), '',
      riga('utente', 'root'),
      riga('password', '█'.repeat(rnd(8, 12))),
      riga('sessione', `🟢 attiva · ${hex(6)}`),
    ])

    for (const pct of [35, 72, 100]) {
      await mostra([
        titolo('estrazione dati'), '',
        riga('foto', `${rnd(120, 4800)} file`),
        riga('chat', `${rnd(30, 900)} conversazioni`),
        riga('contatti', String(rnd(40, 600))),
        riga('progresso', barra(pct)),
      ])
    }

    await mostra([
      titolo('operazione completata'), '',
      riga('bersaglio', nome),
      riga('esito', '✅ sistema compromesso'),
      riga('tracce', '🧹 cancellate'),
    ])

    if (RIVELA_SCHERZO) {
      await sleep(2500)
      await ctx.invia({ text: `😂 Tranquillo ${nome}, era tutto finto!\n\n${config.stile.firma}`, mentions })
    }
  },
}
