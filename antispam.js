const db = require('../db')
const { numeroDi, menzione } = require('../lib')

const flood = new Map() // gruppo:utente -> orari recenti
const SOGLIA = { messaggi: 6, secondi: 8 }
const MAX_AVVISI = 3

// legge la config del gruppo (compatibile col vecchio valore 'on')
function leggiConfig(g) {
  const v = g.antispam
  if (!v) return null
  if (typeof v === 'object') return v
  return { modo: 'warn' }
}

async function punisci(ctx, modo, motivo) {
  const { sock, jid, m, chi } = ctx
  const g = db.gruppo(jid)
  await sock.sendMessage(jid, { delete: m.key }).catch(() => {})

  if (modo === 'kick') {
    await sock.sendMessage(jid, { text: `🪚 ${menzione(chi)} ${motivo} ed è stato rimosso.`, mentions: [chi] })
    await sock.groupParticipantsUpdate(jid, [chi], 'remove').catch(() => {})
    return
  }

  g.avvisi = g.avvisi || {}
  const n = numeroDi(chi)
  g.avvisi[n] = (g.avvisi[n] || 0) + 1
  const quanti = g.avvisi[n]
  db.salva()
  if (quanti >= MAX_AVVISI) {
    delete g.avvisi[n]
    db.salva()
    await sock.sendMessage(jid, { text: `🪚 ${menzione(chi)} ha raggiunto ${MAX_AVVISI} avvisi (${motivo}) ed è stato rimosso.`, mentions: [chi] })
    await sock.groupParticipantsUpdate(jid, [chi], 'remove').catch(() => {})
  } else {
    await sock.sendMessage(jid, { text: `🩸 ${menzione(chi)} ${motivo}. Avviso *${quanti}/${MAX_AVVISI}*.`, mentions: [chi] })
  }
}

// da chiamare dall'handler per ogni messaggio di gruppo (solo per i non admin)
async function controlla(ctx) {
  const conf = leggiConfig(db.gruppo(ctx.jid))
  if (!conf) return false
  const chiave = `${ctx.jid}:${ctx.chi}`
  const adesso = Date.now()
  const recenti = (flood.get(chiave) || []).filter(t => adesso - t < SOGLIA.secondi * 1000)
  recenti.push(adesso)
  flood.set(chiave, recenti)
  if (recenti.length <= SOGLIA.messaggi) return false
  flood.delete(chiave)
  await punisci(ctx, conf.modo, 'sta facendo spam')
  return true
}

module.exports = {
  nome: 'antispam',
  categoria: 'gruppo',
  desc: 'Antispam con bottoni: kick, warn, disattiva',
  uso: 'kick|warn|off',
  admin: true,
  cmd: ['antispam'],
  controlla,
  run: async ({ sock, jid, m, args, reply, prefisso }) => {
    const g = db.gruppo(jid)
    const a = (args[0] || '').toLowerCase()

    if (a === 'off') {
      g.antispam = false
      db.salva()
      return reply('❌ Antispam disattivato.')
    }
    if (a === 'kick' || a === 'warn') {
      g.antispam = { modo: a }
      db.salva()
      const cosa = a === 'kick' ? 'chi fa spam viene cacciato subito' : `chi fa spam riceve un avviso (al ${MAX_AVVISI}° viene cacciato)`
      return reply(`✅ Antispam attivo in modalità *${a}*: ${cosa}.`)
    }

    const conf = leggiConfig(g)
    const stato = conf ? conf.modo : 'disattivato'
    const testo = `🚫 *ANTISPAM*\nStato attuale: *${stato}*\nSoglia: ${SOGLIA.messaggi} messaggi in ${SOGLIA.secondi} secondi\n\nScegli cosa deve fare il bot:`
    try {
      await sock.sendMessage(jid, {
        text: testo,
        footer: 'Antispam',
        buttons: [
          { buttonId: `${prefisso}antispam kick`, buttonText: { displayText: '🦶 Kick' }, type: 1 },
          { buttonId: `${prefisso}antispam warn`, buttonText: { displayText: '⚠️ Warn' }, type: 1 },
          { buttonId: `${prefisso}antispam off`, buttonText: { displayText: '❌ Disattiva' }, type: 1 },
        ],
        headerType: 1,
      }, { quoted: m })
    } catch {
      await reply(`${testo}\n\n${prefisso}antispam kick\n${prefisso}antispam warn\n${prefisso}antispam off`)
    }
  },
}
