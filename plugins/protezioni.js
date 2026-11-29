const { intestazione, numeroDi, menzione, leggiTesto, messaggiCache, db, config, LINK_WA, LINK_ANY, flood, SOGLIA, MAX_AVVISI, CHIAVI, punisci, imposta } = require('./_protezioni')

module.exports = {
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
}
