const db = require('./db')
const { numeroDi } = require('./lib')

const tutti = () => (db.dati.utenti = db.dati.utenti || {})

function utente(jid, nome) {
  const n = numeroDi(jid)
  const u = (tutti()[n] = tutti()[n] || { xp: 0, soldi: 0, vittorie: 0, daily: 0, serie: 0 })
  if (nome) u.nome = nome
  return u
}

// livello L inizia a 50*(L-1)^2 xp
const livello = (xp) => Math.floor(Math.sqrt(xp / 50)) + 1
const soglia = (l) => 50 * (l - 1) * (l - 1)

function progresso(xp) {
  const l = livello(xp)
  const da = soglia(l)
  const a = soglia(l + 1)
  return { livello: l, attuale: xp - da, serve: a - da, perc: (xp - da) / (a - da) }
}

const barra = (p, n = 10) => {
  const pieni = Math.max(0, Math.min(n, Math.round(p * n)))
  return '▰'.repeat(pieni) + '▱'.repeat(n - pieni)
}

// ogni comando dà un po' di esperienza; al cambio di livello c'è un premio
async function guadagna(ctx) {
  const u = utente(ctx.chi, ctx.m.pushName)
  const prima = livello(u.xp)
  u.xp += 3 + Math.floor(Math.random() * 6)
  const dopo = livello(u.xp)
  if (dopo > prima) {
    const premio = 25 * dopo
    u.soldi += premio
    const carta = await require('./carte').livello(ctx.sock, ctx.chi, u, dopo, premio).catch(() => null)
    if (carta) await ctx.invia({ image: carta, caption: `🩸 *LIVELLO ${dopo}!* +${premio} 🪙` }).catch(() => {})
    else await ctx.reply(`🩸 *LIVELLO ${dopo}!* Hai ricevuto ${premio} 🪙`).catch(() => {})
  }
  db.salva()
}

function vittoria(jid) {
  const u = utente(jid)
  u.soldi += 50
  u.xp += 20
  u.vittorie++
  db.salva()
}

const classifica = () => Object.entries(tutti()).sort((a, b) => b[1].xp - a[1].xp)

module.exports = { utente, livello, progresso, barra, guadagna, vittoria, classifica }
