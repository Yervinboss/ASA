const db = require('../db')

const VALORI = ['on', 'off']

module.exports = {
  nome: 'antieliminati',
  categoria: 'gruppo',
  desc: `Messaggi eliminati: ${VALORI.join('|')}`,
  uso: VALORI.join('|'),
  admin: true,
  cmd: ['antieliminati'],
  run: async ({ jid, args, reply, prefisso }) => {
    const g = db.gruppo(jid)
    const a = (args[0] || '').toLowerCase()
    if (!VALORI.includes(a)) return reply(`Uso: ${prefisso}antieliminati ${VALORI.join('|')}\nStato attuale: ${g.antieliminati || 'off'}`)
    g.antieliminati = a === 'off' ? false : a
    db.salva()
    await reply(a === 'off' ? 'Messaggi eliminati disattivato.' : '✅ Messaggi eliminati attivo.')
  },
}
