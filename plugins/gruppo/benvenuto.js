const { db, config, sangue, numeroDi, menzione, bersagli, gruppiCache, coincide, base, idDi, moderazione } = require('./_comune')

module.exports = {
  ...base,
  nome: 'benvenuto',
  desc: 'Attiva o disattiva il benvenuto',
  uso: 'on|off',
  admin: true,
  cmd: ['benvenuto', 'welcome'],
  run: async ({ args, jid, reply, prefisso }) => {
    const g = db.gruppo(jid)
    const a = (args[0] || '').toLowerCase()
    if (a === 'on') g.benvenuto = true
    else if (a === 'off') g.benvenuto = false
    else return reply(`Uso: ${prefisso}benvenuto on|off\nStato attuale: ${g.benvenuto ? 'attivo' : 'spento'}`)
    db.salva()
    await reply(g.benvenuto ? '✅ Benvenuto attivato.' : 'Benvenuto disattivato.')
  },
  eventi: {
    'group-participants.update': async ({ sock, dati }) => {
      const g = db.dati.gruppi?.[dati.id]
      if (!g?.benvenuto || !['add', 'remove'].includes(dati.action)) return
      const lista = (dati.participants || []).map(idDi).filter(Boolean)
      if (!lista.length) return
      let nome = 'questo gruppo'
      try { nome = (await sock.groupMetadata(dati.id)).subject || nome } catch {}
      const tag = lista.map(menzione).join(' ')
      const testo = dati.action === 'add'
        ? `⚔️ Benvenuto ${tag} in *${nome}*!\n_« Ogni guerra comincia con un contratto. »_ 🕯️`
        : `🕯️ ${tag} ha lasciato il campo di battaglia.`
      const carta = await require('../../carte').benvenuto(sock, lista[0], nome, dati.action).catch(() => null)
      if (carta) await sock.sendMessage(dati.id, { image: carta, caption: testo, mentions: lista })
      else await sock.sendMessage(dati.id, { text: testo, mentions: lista })
    },
  },
}
