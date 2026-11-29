const db = require('../db')
const { menzione } = require('../lib')

// ───────── stile gotico grassetto ─────────
function gotico(t) {
  return [...String(t)].map(c => {
    if (c >= 'a' && c <= 'z') return String.fromCodePoint(0x1D586 + c.charCodeAt(0) - 97)
    if (c >= 'A' && c <= 'Z') return String.fromCodePoint(0x1D56C + c.charCodeAt(0) - 65)
    return c
  }).join('')
}
const titolo = (t) => `༺ ${gotico(t)} ༻`
const riga = (k, v) => `† ${gotico(k)} » ${v}`
const sorteggia = (a) => a[Math.floor(Math.random() * a.length)]

const idDi = (p) => (typeof p === 'string' ? p : p.id)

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

module.exports = {
  nome: 'benvenuto',
  categoria: 'gruppo',
  desc: 'Attiva o disattiva il benvenuto',
  uso: 'on|off',
  gruppo: true,
  admin: true,
  cmd: ['benvenuto', 'welcome'],

  run: async ({ args, jid, reply, prefisso }) => {
    const g = db.gruppo(jid)
    const a = (args[0] || '').toLowerCase()
    if (a === 'on') g.benvenuto = true
    else if (a === 'off') g.benvenuto = false
    else {
      return reply([
        titolo('benvenuto'),
        '',
        riga('stato', g.benvenuto ? 'attivo' : 'spento'),
        '',
        `† usa ${prefisso}benvenuto on oppure ${prefisso}benvenuto off`,
      ].join('\n'))
    }
    db.salva()
    await reply([titolo('benvenuto'), '', riga('stato', g.benvenuto ? 'attivo' : 'spento')].join('\n'))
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
        ? [titolo('benvenuto'), '', tag, riga('gruppo', nome), '', `† ${sorteggia(FRASI_ARRIVO)}`].join('\n')
        : [titolo('addio'), '', tag, '', `† ${sorteggia(FRASI_ADDIO)}`].join('\n')
      const carta = await require('../carte').benvenuto(sock, lista[0], nome, dati.action).catch(() => null)
      if (carta) await sock.sendMessage(dati.id, { image: carta, caption: testo, mentions: lista })
      else await sock.sendMessage(dati.id, { text: testo, mentions: lista })
    },
  },
}
