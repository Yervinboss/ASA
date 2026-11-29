const { numeroDi } = require('../lib')

const flood = new Map() // gruppo:utente -> orari recenti
const SOGLIA = { messaggi: 6, secondi: 8 }
const MAX_AVVISI = 3

// ───────── stile gotico † 𝔷𝔢𝔫𝔬 † ─────────
const MAIU = { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' }
function gotico(t) {
  return [...String(t)].map(c => {
    if (c >= 'a' && c <= 'z') return String.fromCodePoint(0x1D586 + c.charCodeAt(0) - 97)
    if (c >= 'A' && c <= 'Z') return String.fromCodePoint(0x1D56C + c.charCodeAt(0) - 65)
    return c
  }).join('')
}
const g = (t) => t
const titolo = (t) => `༺ ${gotico(t)} ༻`
const riga = (k, v) => `† ${gotico(k)} » ${v}`
const sorteggia = (a) => a[Math.floor(Math.random() * a.length)]

const FRASI_ESPULSIONE = [
  'troppo rumore per questo tempio',
  'il silenzio vince sempre',
  'chi inonda il campo ne viene cacciato',
]
const FRASI_AVVISO = [
  'rallenta, nessuno ti insegue',
  'il prossimo passo e l ultimo',
  'un messaggio alla volta',
]

const leggi = (imp) => (imp && imp.antispam && typeof imp.antispam === 'object' ? imp.antispam : null)

setInterval(() => {
  const ora = Date.now()
  for (const [k, v] of flood) if (!v.length || ora - v[v.length - 1] > SOGLIA.secondi * 1000) flood.delete(k)
}, 60000).unref()

// elimina il messaggio e poi: kick = espulsione immediata, warn = avviso (al terzo viene espulso)
async function punisci(ctx, modo, motivo) {
  const { sock, jid, m, chi, impostazioni: imp } = ctx
  const tag = '@' + numeroDi(chi)
  await sock.sendMessage(jid, { delete: m.key }).catch(() => {})

  const espelli = async (nota) => {
    await sock.sendMessage(jid, {
      text: [titolo('espulso'), '', tag, riga('motivo', motivo), ...(nota ? [riga('nota', nota)] : []), '', `† ${g(sorteggia(FRASI_ESPULSIONE))}`].join('\n'),
      mentions: [chi],
    })
    await sock.groupParticipantsUpdate(jid, [chi], 'remove').catch(() => {})
  }

  if (modo === 'kick') return espelli()

  imp.avvisi = imp.avvisi || {}
  const n = numeroDi(chi)
  imp.avvisi[n] = (imp.avvisi[n] || 0) + 1
  const quanti = imp.avvisi[n]

  if (quanti >= MAX_AVVISI) {
    delete imp.avvisi[n]
    ctx.salva()
    return espelli('avvisi esauriti')
  }

  ctx.salva()
  await sock.sendMessage(jid, {
    text: [`༺ ${gotico('avviso')} ${quanti}/${MAX_AVVISI} ༻`, '', tag, riga('motivo', motivo), riga('restano', String(MAX_AVVISI - quanti)), '', `† ${g(sorteggia(FRASI_AVVISO))}`].join('\n'),
    mentions: [chi],
  })
}

module.exports = {
  nome: 'antispam',
  categoria: 'gruppo',
  desc: 'Antispam: kick, warn, disattiva',
  uso: 'kick|warn|off',
  admin: true,
  cmd: ['antispam'],

  // parte da solo su ogni messaggio di gruppo (lo chiama l'handler)
  messaggio: async (ctx) => {
    const conf = leggi(ctx.impostazioni)
    if (!conf || ctx.owner) return false
    const chiave = ctx.jid + ':' + ctx.chi
    const ora = Date.now()
    const recenti = (flood.get(chiave) || []).filter(t => ora - t < SOGLIA.secondi * 1000)
    recenti.push(ora)
    flood.set(chiave, recenti)
    if (recenti.length <= SOGLIA.messaggi) return false

    const gr = await ctx.infoGruppo().catch(() => null)
    if (!gr || gr.eAdmin || !gr.botAdmin) return false
    flood.delete(chiave)
    await punisci(ctx, conf.modo, 'spam')
    return true
  },

  run: async (ctx) => {
    const { impostazioni: imp, args, prefisso } = ctx
    const a = (args[0] || '').toLowerCase()
    const conf = leggi(imp)
    const soglia = `${SOGLIA.messaggi} messaggi in ${SOGLIA.secondi}s`

    if (a === 'off') {
      imp.antispam = false
      ctx.salva()
      return ctx.reply([titolo('antispam'), '', riga('stato', 'disattivato')].join('\n'))
    }

    if (a === 'kick' || a === 'warn') {
      imp.antispam = { modo: a }
      ctx.salva()
      const cosa = a === 'kick' ? 'espulsione immediata' : `${MAX_AVVISI} avvisi poi espulsione`
      return ctx.reply([
        titolo('antispam'),
        '',
        riga('stato', 'attivo'),
        riga('modo', a),
        riga('sanzione', cosa),
        riga('soglia', soglia),
      ].join('\n'))
    }

    const testo = [
      titolo('antispam'),
      '',
      riga('stato', conf ? `attivo (${conf.modo})` : 'disattivato'),
      riga('soglia', soglia),
      '',
      `† ${g('scegli la sorte di chi fa spam')}`,
    ].join('\n')
    await ctx.nativo(testo, [
      { text: `༺ ${gotico('kick')} ༻`, id: `${prefisso}antispam kick` },
      { text: `༺ ${gotico('warn')} ༻`, id: `${prefisso}antispam warn` },
      { text: `༺ ${gotico('disattiva')} ༻`, id: `${prefisso}antispam off` },
    ])
  },
}
