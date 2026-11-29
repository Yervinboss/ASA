const db = require('../../db')
const config = require('../../config')
const { intestazione } = require('../../stile')
const { numeroDi, menzione, leggiTesto, messaggiCache } = require('../../lib')

const LINK_WA = /chat\.whatsapp\.com\/[A-Za-z0-9]{10,}/i
const LINK_ANY = /(https?:\/\/|www\.)\S+/i
const flood = new Map()          // gruppo:utente -> orari recenti
const SOGLIA = { messaggi: 6, secondi: 8 }
const MAX_AVVISI = 3

const CHIAVI = {
  antilink: { chiave: 'antilink', nome: 'Antilink', valori: ['on', 'off', 'tutti'] },
  antispam: { chiave: 'antispam', nome: 'Antispam', valori: ['on', 'off'] },
  antieliminati: { chiave: 'antieliminati', nome: 'Messaggi eliminati', valori: ['on', 'off'] },
  soloadmin: { chiave: 'soloadmin', nome: 'Solo admin', valori: ['on', 'off'] },
}

// avviso + eliminazione del messaggio; al terzo avviso il membro viene rimosso
async function punisci(ctx, motivo) {
  const { sock, jid, m, chi } = ctx
  const g = db.gruppo(jid)
  g.avvisi = g.avvisi || {}
  const n = numeroDi(chi)
  g.avvisi[n] = (g.avvisi[n] || 0) + 1
  const quanti = g.avvisi[n]
  db.salva()
  await sock.sendMessage(jid, { delete: m.key }).catch(() => {})
  if (quanti >= MAX_AVVISI) {
    delete g.avvisi[n]
    db.salva()
    await sock.sendMessage(jid, { text: `🪚 ${menzione(chi)} ha raggiunto ${MAX_AVVISI} avvisi (${motivo}) ed è stato rimosso.`, mentions: [chi] })
    await sock.groupParticipantsUpdate(jid, [chi], 'remove').catch(() => {})
  } else {
    await sock.sendMessage(jid, { text: `🩸 ${menzione(chi)} ${motivo}. Avviso *${quanti}/${MAX_AVVISI}*.`, mentions: [chi] })
  }
}

function imposta(chiave) {
  const def = CHIAVI[chiave]
  return {
    nome: chiave,
    categoria: 'gruppo',
    desc: `${def.nome}: ${def.valori.join('|')}`,
    uso: def.valori.join('|'),
    admin: true,
    cmd: [chiave],
    run: async ({ jid, args, reply, prefisso }) => {
      const g = db.gruppo(jid)
      const a = (args[0] || '').toLowerCase()
      if (!def.valori.includes(a)) return reply(`Uso: ${prefisso}${chiave} ${def.valori.join('|')}\nStato attuale: ${g[def.chiave] || 'off'}`)
      g[def.chiave] = a === 'off' ? false : a
      db.salva()
      await reply(a === 'off' ? `${def.nome} disattivato.` : `✅ ${def.nome} attivo${a === 'tutti' ? ' (blocca tutti i link)' : ''}.`)
    },
  }
}

module.exports = { intestazione, numeroDi, menzione, leggiTesto, messaggiCache, db, config, LINK_WA, LINK_ANY, flood, SOGLIA, MAX_AVVISI, CHIAVI, punisci, imposta }
