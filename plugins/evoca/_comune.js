const db = require('../../db')
const rpg = require('../../rpg')
const D = require('../../diavoli')
const { box, avviso } = require('../../stile')
const { pausa } = require('../../lib')

const COSTO = 100
const base = { categoria: 'giochi' }
const barra = (n) => '▰'.repeat(n) + '▱'.repeat(5 - n)

// i diavoli dell'utente, dal più raro al meno raro (la stessa lista serve per .diavoli e .equipaggia)
function elenco(u) {
  return Object.entries(u.diavoli || {})
    .map(([id, copie]) => [D.trova(id), copie])
    .filter(([d]) => d)
    .sort((x, y) => D.ORDINE.indexOf(x[0].rar) - D.ORDINE.indexOf(y[0].rar) || x[0].nome.localeCompare(y[0].nome))
}

async function carta(sock, jid, u, d, atk, copie) {
  try { return await require('../../carte').diavolo(sock, jid, u, d, D.RARITA[d.rar], atk, copie) }
  catch (e) { console.log('Carta del diavolo non creata ->', e.message); return null }
}

module.exports = { box, avviso, pausa, db, rpg, D, COSTO, base, barra, elenco, carta }
