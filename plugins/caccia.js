const rpg = require('../rpg')
const db = require('../db')
const D = require('../diavoli')
const config = require('../config')
const { riquadro, frase } = require('../stile')
const { numeroDi, durata } = require('../lib')

// ───────── CACCIA AL DIAVOLO ─────────
// Un diavolo selvaggio compare nel gruppo e TUTTI lo combattono insieme, in diretta:
// un solo messaggio che si aggiorna con vita, tempo e classifica dei cacciatori.
// Chi dà l'ultimo colpo cattura il diavolo. Gli altri si dividono le monete in base al danno.

const HP = { comune: 300, raro: 500, epico: 800, leggendario: 1400, mitico: 2400 }
const DURATA = 3 * 60 * 1000          // quanto resta il diavolo prima di fuggire
const PAUSA_GRUPPO = 10 * 60 * 1000   // attesa tra una caccia e l'altra nello stesso gruppo
const PAUSA_CATTURA = 60 * 60 * 1000  // ogni utente può catturare al massimo 1 diavolo all'ora

const cacce = new Map()   // gruppo -> caccia in corso
const ultime = new Map()  // gruppo -> quando è finita l'ultima

const tira = (a, b) => a + Math.floor(Math.random() * (b - a + 1))
const barra = (p, n = 12) => {
  const pieni = Math.max(0, Math.min(n, Math.ceil(p * n)))
  return '▰'.repeat(pieni) + '▱'.repeat(n - pieni)
}

function testo(c) {
  const s = Math.max(0, Math.ceil((c.fine - Date.now()) / 1000))
  const top = [...c.colpi.values()].sort((a, b) => b.danno - a.danno).slice(0, 3)
  const righe = [
    `${c.r.icona} *${c.d.nome}* · ${c.r.nome}`,
    `${barra(c.hp / c.hpMax)} ${c.hp}/${c.hpMax}`,
    `⏳ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}${c.furia ? ' · 🔥 FURIA' : ''}`,
  ]
  if (top.length) righe.push('', ...top.map((t, i) => `${['🥇', '🥈', '🥉'][i]} ${t.nome} · ${t.danno}`))
  righe.push('', `Scrivi *${config.prefisso}colpisci* per attaccare!`)
  return riquadro('🪚', 'caccia al diavolo', righe, 'giochi')
}

// aggiorna il messaggio in diretta (al massimo una modifica ogni 3 secondi)
function aggiorna(c) {
  if (c.chiusa || c.editTimer || !c.msg) return
  const attesa = Math.max(0, 3000 - (Date.now() - c.ultimoEdit))
  c.editTimer = setTimeout(async () => {
    c.editTimer = null
    if (c.chiusa) return
    c.ultimoEdit = Date.now()
    await c.sock.sendMessage(c.jid, { text: testo(c), edit: c.msg.key }).catch(() => {})
  }, attesa)
}

async function chiudi(c, vinto) {
  if (c.chiusa) return
  c.chiusa = true
  clearTimeout(c.timer)
  clearTimeout(c.editTimer)
  cacce.delete(c.jid)
  ultime.set(c.jid, Date.now())
  const invia = (t) => c.sock.sendMessage(c.jid, { text: t }).catch(() => {})
  if (c.msg) await c.sock.sendMessage(c.jid, { text: testo(c).replace(/⏳ .*/, vinto ? '💀 SCONFITTO' : '💨 FUGGITO'), edit: c.msg.key }).catch(() => {})

  if (!vinto) {
    return invia(riquadro('💨', 'il diavolo è fuggito', [`${c.r.icona} *${c.d.nome}* è sparito nell'ombra.`, `Gli restavano ${c.hp} HP.`, '', frase()], 'giochi'))
  }

  const parte = [...c.colpi.values()].sort((a, b) => b.danno - a.danno)
  const totale = parte.reduce((s, x) => s + x.danno, 0) || 1
  const pool = Math.round(c.hpMax / 2)
  const righe = []
  for (const x of parte) {
    const u = rpg.utente(x.jid, x.nome)
    const soldi = Math.max(10, Math.round(pool * x.danno / totale))
    u.soldi += soldi
    u.xp += 10 + Math.round(soldi / 2)
    if (righe.length < 8) righe.push(`${righe.length + 1}. ${x.nome} · ${x.danno} danni · +${soldi} 🪙`)
  }

  const k = c.ultimo
  const ku = rpg.utente(k.jid, k.nome)
  let cattura
  if (Date.now() - (ku.ultimaCattura || 0) >= PAUSA_CATTURA) {
    ku.ultimaCattura = Date.now()
    const copie = rpg.aggiungiDiavolo(k.jid, c.d.id)
    cattura = `🩸 *${k.nome}* cattura il diavolo! ${copie === 1 ? '✨ Nuovo!' : `🔁 Copia n°${copie}`}`
  } else {
    ku.soldi += 100
    cattura = `🗡️ *${k.nome}* dà l'ultimo colpo (+100 🪙: ha già catturato un diavolo da poco)`
  }
  db.salva()

  await invia(riquadro('🏆', 'diavolo sconfitto', [
    `${c.r.icona} *${c.d.nome}*`,
    cattura,
    '',
    ...righe,
  ], 'giochi'))
}

const base = { categoria: 'giochi', gruppo: true }

module.exports = [
  {
    ...base,
    nome: 'caccia',
    desc: 'Un diavolo selvaggio compare: combattetelo tutti insieme',
    cmd: ['caccia', 'boss'],
    cooldown: 5000,
    run: async ({ jid, sock, reply }) => {
      const att = cacce.get(jid)
      if (att) return reply(testo(att))
      const resta = PAUSA_GRUPPO - (Date.now() - (ultime.get(jid) || 0))
      if (resta > 0) return reply(riquadro('🕯️', 'silenzio', [`Il prossimo diavolo sentirà il richiamo tra ${durata(resta)}.`], 'giochi'))

      const d = D.estrai()
      const r = D.RARITA[d.rar]
      const c = {
        sock, jid, d, r, hpMax: HP[d.rar], hp: HP[d.rar], fine: Date.now() + DURATA,
        colpi: new Map(), furia: false, ultimo: null, chiusa: false, msg: null, ultimoEdit: 0, editTimer: null,
      }
      cacce.set(jid, c)
      c.timer = setTimeout(() => chiudi(c, false), DURATA)
      c.timer.unref?.()
      c.msg = await reply(`${r.icona} ${r.frase}\n\n${testo(c)}`)
    },
  },
  {
    ...base,
    nome: 'colpisci',
    desc: 'Attacca il diavolo della caccia',
    cmd: ['colpisci', 'attacca', 'hit'],
    cooldown: 6000,
    run: async ({ jid, chi, m, reply, reagisci, prefisso }) => {
      const c = cacce.get(jid)
      if (!c || c.chiusa) return reply(`Nessun diavolo da cacciare. Richiamane uno con ${prefisso}caccia`)
      const u = rpg.utente(chi, m.pushName)
      const dev = D.attivoDi(u)
      const critico = tira(1, 100) <= (c.furia ? 25 : 12)
      const danno = Math.min(c.hp, (tira(18, 38) + (dev ? dev.atk : 0)) * (critico ? 2 : 1))
      c.hp -= danno

      const num = numeroDi(chi)
      const x = c.colpi.get(num) || { jid: chi, nome: u.nome || m.pushName || 'Guerriero', danno: 0 }
      x.danno += danno
      c.colpi.set(num, x)
      c.ultimo = x
      reagisci(critico ? '💥' : '⚔️')

      if (c.hp <= 0) return chiudi(c, true)
      if (!c.furia && c.hp <= c.hpMax / 2) {
        c.furia = true
        await c.sock.sendMessage(jid, { text: `🔥 *${c.d.nome}* si infuria!\n_${c.d.mossa}_\nI colpi critici sono molto più frequenti!` }).catch(() => {})
      }
      aggiorna(c)
    },
  },
]
