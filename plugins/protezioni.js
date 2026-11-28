const db = require('../db')
const config = require('../config')
const { intestazione } = require('../stile')
const { numeroDi, menzione, leggiTesto, messaggiCache } = require('../lib')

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

module.exports = [
  ...Object.keys(CHIAVI).map(imposta),
  {
    nome: 'protezioni',
    categoria: 'gruppo',
    desc: 'Stato delle protezioni del gruppo',
    admin: true,
    cmd: ['protezioni', 'sicurezza'],
    run: async ({ jid, reply, prefisso }) => {
      const g = db.gruppo(jid)
      const stato = (k) => (g[k] ? '🟢 ' + (g[k] === true ? 'on' : g[k]) : '⚪ off')
      await reply([
        intestazione('🛡️', 'protezioni', 'gruppo'),
        '',
        `✧ *Antilink* : ${stato('antilink')}`,
        `✧ *Antispam* : ${stato('antispam')}`,
        `✧ *Messaggi eliminati* : ${stato('antieliminati')}`,
        `✧ *Solo admin* : ${stato('soloadmin')}`,
        `✧ *Benvenuto* : ${stato('benvenuto')}`,
        '',
        `_${prefisso}antilink on|tutti|off · ${prefisso}antispam on|off_`,
        `_${prefisso}antieliminati on|off · ${prefisso}soloadmin on|off_`,
        config.stile.firma,
      ].join('\n'))
    },
  },
  {
    nome: 'avvisi',
    categoria: 'gruppo',
    desc: 'Azzera gli avvisi di un membro (risposta a un suo messaggio)',
    admin: true,
    cmd: ['azzeraavvisi'],
    run: async ({ jid, citato, reply }) => {
      const g = db.gruppo(jid)
      if (!citato?.partecipante) return reply('Rispondi a un messaggio del membro.')
      if (g.avvisi) delete g.avvisi[numeroDi(citato.partecipante)]
      db.salva()
      await reply('✅ Avvisi azzerati.')
    },
  },

  // ───── controllo di ogni messaggio del gruppo (chiamato dal gestore) ─────
  {
    nome: 'controllo-gruppo',
    nascosto: true,
    cmd: ['controllo-gruppo'],
    run: async () => {},
    messaggio: async (ctx) => {
      const { sock, jid, m, chi, testo: tutto, prefisso } = ctx
      const g = db.dati.gruppi?.[jid]
      if (!g) return false

      // messaggio eliminato: lo rimando in chiaro
      const revoca = m.message?.protocolMessage
      if (revoca && revoca.type === 0 && g.antieliminati) {
        const chiave = revoca.key
        const originale = chiave && messaggiCache.get(chiave.id)
        if (originale && !chiave.fromMe) {
          const autore = chiave.participant || chiave.remoteJid
          await sock.sendMessage(jid, { text: `🕯️ ${menzione(autore)} ha eliminato questo messaggio:`, mentions: [autore] })
          await sock.sendMessage(jid, { forward: { key: { ...chiave, remoteJid: jid }, message: originale }, force: true }).catch(e => console.log('Non riesco a rinviare il messaggio eliminato ->', e.message))
        }
        return true
      }

      if (!g.antilink && !g.antispam && !g.soloadmin) return false
      if (ctx.owner) return false
      const info = await ctx.infoGruppo().catch(() => null)
      if (!info || info.eAdmin) return false

      // modalità solo admin: i comandi dei membri vengono ignorati
      if (g.soloadmin && tutto.startsWith(prefisso)) return true

      if (g.antilink) {
        const trovato = g.antilink === 'tutti' ? LINK_ANY.test(tutto) : LINK_WA.test(tutto)
        if (trovato) {
          if (info.botAdmin) await punisci(ctx, 'ha mandato un link non consentito')
          return true
        }
      }

      if (g.antispam) {
        const k = jid + ':' + chi
        const ora = Date.now()
        const lista = (flood.get(k) || []).filter(t => ora - t < SOGLIA.secondi * 1000)
        lista.push(ora)
        flood.set(k, lista)
        if (lista.length > SOGLIA.messaggi) {
          flood.delete(k)
          if (info.botAdmin) await punisci(ctx, 'sta mandando troppi messaggi')
          return true
        }
      }
      return false
    },
  },
]
