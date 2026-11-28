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

const PAUSA_XP = 20 * 1000          // esperienza al massimo una volta ogni 20 secondi
const PREMI_ORA = 5                 // vittorie che danno premio ogni ora

// ogni comando dà un po' di esperienza (con una pausa); al cambio di livello c'è un premio
async function guadagna(ctx) {
  const u = utente(ctx.chi, ctx.m.pushName)
  const ora = Date.now()
  if (ora - (u.ultimoXp || 0) < PAUSA_XP) return
  u.ultimoXp = ora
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

// vittoria in un duello: si conta sempre, ma il premio c'è solo per le prime vittorie dell'ora
function vittoria(jid) {
  const u = utente(jid)
  const ora = Date.now()
  u.vittorie++
  u.premi = (u.premi || []).filter(t => ora - t < 3600 * 1000)
  if (u.premi.length >= PREMI_ORA) { db.salva(); return false }
  u.premi.push(ora)
  u.soldi += 50
  u.xp += 20
  db.salva()
  return true
}

// aggiunge un diavolo alla collezione (il primo diventa quello equipaggiato); restituisce le copie
function aggiungiDiavolo(jid, id) {
  const u = utente(jid)
  u.diavoli = u.diavoli || {}
  u.diavoli[id] = (u.diavoli[id] || 0) + 1
  if (!u.attivo) u.attivo = id
  db.salva()
  return u.diavoli[id]
}

const classifica = () => Object.entries(tutti()).sort((a, b) => b[1].xp - a[1].xp)

module.exports = { utente, livello, progresso, barra, guadagna, vittoria, aggiungiDiavolo, classifica }
