const { titolo, riga, gotico, punisci, MAX_AVVISI } = require('./_comune')

const flood = new Map() // gruppo:utente -> orari recenti
const SOGLIA = { messaggi: 6, secondi: 8 }

const FRASI = {
  espulsione: ['troppo rumore per questo tempio', 'il silenzio vince sempre', 'chi inonda il campo ne viene cacciato'],
  avviso: ['rallenta, nessuno ti insegue', 'il prossimo passo e l ultimo', 'un messaggio alla volta'],
}

const leggi = (imp) => (imp && imp.antispam && typeof imp.antispam === 'object' ? imp.antispam : null)

module.exports = {
  nome: 'antispam',
  categoria: 'gruppo',
  desc: 'Antispam: kick, warn, disattiva',
  uso: 'kick|warn|off',
  admin: true,
  cmd: ['antispam'],

  // parte da solo su ogni messaggio di gruppo (lo chiama l'handler)
  messaggio: async (ctx) => {
    const conf = leggi(ctx.impostazioni)
    if (!conf || ctx.owner) return false
    const chiave = ctx.jid + ':' + ctx.chi
    const ora = Date.now()
    // pulizia pigra: ogni tanto butto via chi non scrive più (niente timer, quindi niente doppioni al .reload)
    if (flood.size > 300) for (const [k, v] of flood) if (!v.length || ora - v[v.length - 1] > SOGLIA.secondi * 1000) flood.delete(k)
    const recenti = (flood.get(chiave) || []).filter(t => ora - t < SOGLIA.secondi * 1000)
    recenti.push(ora)
    flood.set(chiave, recenti)
    if (recenti.length <= SOGLIA.messaggi) return false

    const gr = await ctx.infoGruppo().catch(() => null)
    if (!gr || gr.eAdmin || !gr.botAdmin) return false
    flood.delete(chiave)
    await punisci(ctx, conf.modo, 'spam', FRASI)
    return true
  },

  run: async (ctx) => {
    const { impostazioni: imp, args, prefisso } = ctx
    const a = (args[0] || '').toLowerCase()
    const conf = leggi(imp)
    const soglia = `${SOGLIA.messaggi} messaggi in ${SOGLIA.secondi}s`

    if (a === 'off') {
      imp.antispam = false
      ctx.salva()
      return ctx.reply([titolo('antispam'), '', riga('stato', 'disattivato')].join('\n'))
    }

    if (a === 'kick' || a === 'warn') {
      imp.antispam = { modo: a }
      ctx.salva()
      const cosa = a === 'kick' ? 'espulsione immediata' : `${MAX_AVVISI} avvisi poi espulsione`
      return ctx.reply([
        titolo('antispam'), '',
        riga('stato', 'attivo'), riga('modo', a), riga('sanzione', cosa), riga('soglia', soglia),
      ].join('\n'))
    }

    const testo = [
      titolo('antispam'), '',
      riga('stato', conf ? `attivo (${conf.modo})` : 'disattivato'),
      riga('soglia', soglia),
      '', '† scegli la sorte di chi fa spam',
    ].join('\n')
    await ctx.nativo(testo, [
      { text: `༺ ${gotico('kick')} ༻`, id: `${prefisso}antispam kick` },
      { text: `༺ ${gotico('warn')} ༻`, id: `${prefisso}antispam warn` },
      { text: `༺ ${gotico('disattiva')} ༻`, id: `${prefisso}antispam off` },
    ])
  },
}
