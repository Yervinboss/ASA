const db = require('../db')
const { numeroDi, menzione, leggiTesto } = require('../lib')

const LINK_WA = /chat\.whatsapp\.com\/[A-Za-z0-9]{10,}/i
const LINK_ANY = /(https?:\/\/|www\.)\S+/i
const MAX_AVVISI = 3

// legge la config del gruppo (compatibile con i vecchi valori 'on' / 'tutti')
function leggiConfig(g) {
  const v = g.antilink
  if (!v) return null
  if (typeof v === 'object') return v
  return { modo: 'warn', tutti: v === 'tutti' }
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
  const testo = leggiTesto(ctx.m) || ''
  const trovato = conf.tutti ? LINK_ANY.test(testo) : LINK_WA.test(testo)
  if (!trovato) return false
  await punisci(ctx, conf.modo, 'ha inviato un link')
  return true
}

module.exports = {
  nome: 'antilink',
  categoria: 'gruppo',
  desc: 'Antilink con bottoni: kick, warn, disattiva',
  uso: 'kick|warn|off [tutti]',
  admin: true,
  cmd: ['antilink'],
  controlla,
  run: async ({ sock, jid, m, args, reply, prefisso }) => {
    const g = db.gruppo(jid)
    const a = (args[0] || '').toLowerCase()
    const tutti = (args[1] || '').toLowerCase() === 'tutti'

    if (a === 'off') {
      g.antilink = false
      db.salva()
      return reply('❌ Antilink disattivato.')
    }
    if (a === 'kick' || a === 'warn') {
      g.antilink = { modo: a, tutti }
      db.salva()
      const cosa = a === 'kick' ? 'chi manda un link viene cacciato subito' : `chi manda un link riceve un avviso (al ${MAX_AVVISI}° viene cacciato)`
      return reply(`✅ Antilink attivo in modalità *${a}*${tutti ? ' (blocca tutti i link)' : ''}: ${cosa}.`)
    }

    const conf = leggiConfig(g)
    const stato = conf ? `${conf.modo}${conf.tutti ? ' + tutti i link' : ''}` : 'disattivato'
    const testo = `🔗 *ANTILINK*\nStato attuale: *${stato}*\n\nScegli cosa deve fare il bot:`
    try {
      await sock.sendMessage(jid, {
        text: testo,
        footer: 'Antilink',
        buttons: [
          { buttonId: `${prefisso}antilink kick`, buttonText: { displayText: '🦶 Kick' }, type: 1 },
          { buttonId: `${prefisso}antilink warn`, buttonText: { displayText: '⚠️ Warn' }, type: 1 },
          { buttonId: `${prefisso}antilink off`, buttonText: { displayText: '❌ Disattiva' }, type: 1 },
        ],
        headerType: 1,
      }, { quoted: m })
    } catch {
      await reply(`${testo}\n\n${prefisso}antilink kick\n${prefisso}antilink warn\n${prefisso}antilink off`)
    }
  },
}
