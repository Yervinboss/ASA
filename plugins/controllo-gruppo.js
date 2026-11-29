const { intestazione, numeroDi, menzione, leggiTesto, messaggiCache, db, config, LINK_WA, LINK_ANY, flood, SOGLIA, MAX_AVVISI, CHIAVI, punisci, imposta } = require('./_protezioni')

module.exports = {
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
}
