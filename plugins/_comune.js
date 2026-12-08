const { numeroDi, coincide } = require('../lib')

// ───────── stile gotico (uno solo per tutte le protezioni) ─────────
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

const MAX_AVVISI = 3
const FRASI_ESPULSIONE = [
  'chi ignora la regola lascia il tempio',
  'la porta e aperta solo in uscita',
  'nessun perdono per chi non ascolta',
]
const FRASI_AVVISO = [
  'ti ho visto, non ripeterlo',
  'il prossimo passo e l ultimo',
  'ricorda cosa e permesso',
]

// chiave unica di una persona nel gruppo: numero o LID, quello che usa il gruppo
// (così .warn, antilink e antispam contano gli avvisi sulla stessa voce)
async function canonico(ctx, jid) {
  const n = numeroDi(jid)
  try {
    const gr = await ctx.infoGruppo()
    const p = gr.meta.participants.find(x => coincide(x, n))
    if (p) return numeroDi(p.id)
  } catch {}
  return n
}

// espelle e dice se ci è riuscito davvero
async function espelli(sock, gruppo, chi) {
  try {
    const r = await sock.groupParticipantsUpdate(gruppo, [chi], 'remove')
    const e = Array.isArray(r) ? (r.find(x => x.jid === chi) || r[0]) : null
    return !e || String(e.status) === '200'
  } catch { return false }
}

// elimina il messaggio e poi: kick = espulsione, warn = avviso (al terzo viene espulso)
// il messaggio viene punito una volta sola anche se più controlli scattano insieme
async function punisci(ctx, modo, motivo, frasi = {}) {
  const { sock, jid, m, chi } = ctx
  if (m._punito) return
  m._punito = true
  const imp = ctx.impostazioni
  const tag = '@' + numeroDi(chi)
  await sock.sendMessage(jid, { delete: m.key }).catch(() => {})

  const caccia = async (nota) => {
    const ok = await espelli(sock, jid, chi)
    const righe = ok
      ? [titolo('espulso'), '', tag, riga('motivo', motivo), ...(nota ? [riga('nota', nota)] : []), '', `† ${sorteggia(frasi.espulsione || FRASI_ESPULSIONE)}`]
      : [titolo('non espulso'), '', tag, riga('motivo', motivo), riga('nota', 'non riesco a espellerlo (creatore del gruppo o permessi mancanti)')]
    await sock.sendMessage(jid, { text: righe.join('\n'), mentions: [chi] }).catch(() => {})
  }

  if (modo === 'kick') return caccia()

  imp.avvisi = imp.avvisi || {}
  const n = await canonico(ctx, chi)
  imp.avvisi[n] = (imp.avvisi[n] || 0) + 1
  const quanti = imp.avvisi[n]

  if (quanti >= MAX_AVVISI) {
    delete imp.avvisi[n]
    ctx.salva()
    return caccia('avvisi esauriti')
  }

  ctx.salva()
  await sock.sendMessage(jid, {
    text: [`༺ ${gotico('avviso')} ${quanti}/${MAX_AVVISI} ༻`, '', tag, riga('motivo', motivo), riga('restano', String(MAX_AVVISI - quanti)), '', `† ${sorteggia(frasi.avviso || FRASI_AVVISO)}`].join('\n'),
    mentions: [chi],
  }).catch(() => {})
}

module.exports = { gotico, titolo, riga, sorteggia, canonico, espelli, punisci, MAX_AVVISI, FRASI_ESPULSIONE, FRASI_AVVISO }
