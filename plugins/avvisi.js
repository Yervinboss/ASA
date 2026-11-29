const { intestazione, numeroDi, menzione, leggiTesto, messaggiCache, db, config, LINK_WA, LINK_ANY, flood, SOGLIA, MAX_AVVISI, CHIAVI, punisci, imposta } = require('./_protezioni')

module.exports = {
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
}
