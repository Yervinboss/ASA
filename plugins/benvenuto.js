const db = require('../db')
const { menzione } = require('../lib')
const { titolo, riga, sorteggia } = require('./_comune')

const idDi = (p) => (typeof p === 'string' ? p : p.id)
const stato = () => require('../handler').stato   // un solo archivio per tutte le impostazioni dei gruppi

// legge l'impostazione nuova; se non c'è ancora, usa quella vecchia salvata in dati.json
function attivo(jid) {
  const i = stato().gruppi[jid]
  if (i && 'benvenuto' in i) return !!i.benvenuto
  return !!db.dati.gruppi?.[jid]?.benvenuto
}

const FRASI_ARRIVO = [
  'ogni guerra comincia con un contratto',
  'entra, ma rispetta le regole del tempio',
  'qui si entra in molti, si resta in pochi',
]
const FRASI_ADDIO = [
  'ha lasciato il campo di battaglia',
  'il tempio non trattiene nessuno',
  'un nome in meno sul registro',
]

// la carta con la foto non deve mai bloccare il benvenuto: dopo 8 secondi si manda solo il testo
const conLimite = (p, ms) => Promise.race([p, new Promise(res => setTimeout(() => res(null), ms).unref())])

module.exports = {
  nome: 'benvenuto',
  categoria: 'gruppo',
  desc: 'Attiva o disattiva il benvenuto',
  uso: 'on|off',
  gruppo: true,
  admin: true,
  cmd: ['benvenuto', 'welcome'],

  run: async (ctx) => {
    const { impostazioni: imp, args, reply, prefisso, jid } = ctx
    const a = (args[0] || '').toLowerCase()
    if (a === 'on') imp.benvenuto = true
    else if (a === 'off') imp.benvenuto = false
    else {
      return reply([
        titolo('benvenuto'), '',
        riga('stato', attivo(jid) ? 'attivo' : 'spento'), '',
        `† usa ${prefisso}benvenuto on oppure ${prefisso}benvenuto off`,
      ].join('\n'))
    }
    ctx.salva()
    await reply([titolo('benvenuto'), '', riga('stato', imp.benvenuto ? 'attivo' : 'spento')].join('\n'))
  },

  eventi: {
    'group-participants.update': async ({ sock, dati }) => {
      if (!attivo(dati.id) || !['add', 'remove'].includes(dati.action)) return
      const lista = (dati.participants || []).map(idDi).filter(Boolean)
      if (!lista.length) return
      let nome = 'questo gruppo'
      try { nome = (await sock.groupMetadata(dati.id)).subject || nome } catch {}
      const tag = lista.map(menzione).join(' ')
      const testo = dati.action === 'add'
        ? [titolo('benvenuto'), '', tag, riga('gruppo', nome), '', `† ${sorteggia(FRASI_ARRIVO)}`].join('\n')
        : [titolo('addio'), '', tag, '', `† ${sorteggia(FRASI_ADDIO)}`].join('\n')
      const carta = await conLimite(require('../carte').benvenuto(sock, lista[0], nome, dati.action).catch(() => null), 8000)
      if (carta) await sock.sendMessage(dati.id, { image: carta, caption: testo, mentions: lista })
      else await sock.sendMessage(dati.id, { text: testo, mentions: lista })
    },
  },
}
