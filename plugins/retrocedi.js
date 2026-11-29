const config = require('../config')
const { numeroDi, coincide, bersagli, gruppiCache } = require('../lib')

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

const FRASI = [
  'il trono torna vuoto',
  'il potere finisce, il tempio resta',
  'tornato tra i fedeli',
  'la corona passa ad altri',
]

module.exports = {
  nome: 'retrocedi',
  categoria: 'gruppo',
  desc: 'Toglie il ruolo di admin a uno o più membri (rispondi, tagga o scrivi il numero)',
  uso: '@utente [@utente2]',
  gruppo: true,
  admin: true,
  botAdmin: true,
  cmd: ['retrocedi', 'demote', 'r'],

  run: async (ctx) => {
    const { sock, jid, m, prefisso, args } = ctx

    const gr = await ctx.infoGruppo(true).catch(() => null)
    if (!gr) return ctx.errore('Non riesco a leggere i dati del gruppo, riprova tra poco.')

    const trovati = new Map()   // jid -> partecipante (se è nel gruppo)
    for (const j of bersagli(m, args)) {
      if (!trovati.has(j)) trovati.set(j, gr.meta.participants.find(x => coincide(x, numeroDi(j))))
    }

    if (!trovati.size) {
      return ctx.reply([
        titolo('retrocedi'),
        '',
        '† rispondi a un messaggio, tagga uno o piu admin o scrivi il numero',
        `† esempio: ${prefisso}retrocedi @utente`,
      ].join('\n'))
    }

    const bot = [sock.user?.id, sock.user?.lid].filter(Boolean).map(numeroDi)
    const owners = [].concat(config.owner || []).map(numeroDi).filter(Boolean)
    const daRetrocedere = []
    const saltati = []   // { id, perche }
    for (const [id, p] of trovati) {
      const n = numeroDi(id)
      if (!p) saltati.push({ id, perche: 'non e nel gruppo' })
      else if (bot.includes(n)) saltati.push({ id, perche: 'sono io' })
      else if (p.admin === 'superadmin') saltati.push({ id, perche: 'e il creatore del gruppo' })
      else if (owners.includes(n) || owners.some(o => coincide(p, o))) saltati.push({ id, perche: 'e un proprietario' })
      else if (!p.admin && !gr.admins.some(a => coincide(a, n))) saltati.push({ id, perche: 'non e admin' })
      else daRetrocedere.push({ id })
    }

    const tag = (id) => '@' + numeroDi(id)

    if (!daRetrocedere.length) {
      return sock.sendMessage(jid, {
        text: [titolo('retrocedi'), '', ...saltati.map(s => riga('ignorato', `${tag(s.id)} (${s.perche})`)), '', '† nessuno da retrocedere'].join('\n'),
        mentions: saltati.map(s => s.id),
      }, { quoted: m })
    }

    ctx.reagisci('⛓️')
    let esito = []
    try {
      esito = await sock.groupParticipantsUpdate(jid, daRetrocedere.map(x => x.id), 'demote')
    } catch (e) {
      console.log('Errore retrocedi ->', e.message)
      return ctx.errore('Non sono riuscito a retrocedere: controlla che io sia admin del gruppo.')
    }
    gruppiCache.del(jid)   // l'elenco degli admin è cambiato

    const ok = daRetrocedere.filter(x => {
      const r = Array.isArray(esito) ? esito.find(e => e.jid === x.id) : null
      return !r || String(r.status) === '200'
    })
    const falliti = daRetrocedere.filter(x => !ok.includes(x))

    const righe = [
      titolo('retrocesso'),
      '',
      riga(ok.length > 1 ? 'membri' : 'membro', ok.map(x => tag(x.id)).join(' ') || 'nessuno'),
      riga('eseguito da', tag(ctx.chi)),
      ...(falliti.length ? [riga('non riuscito', falliti.map(x => tag(x.id)).join(' '))] : []),
      ...saltati.map(s => riga('ignorato', `${tag(s.id)} (${s.perche})`)),
      '',
      `† ${sorteggia(FRASI)}`,
    ]
    await sock.sendMessage(jid, {
      text: righe.join('\n'),
      mentions: [...ok.map(x => x.id), ...falliti.map(x => x.id), ...saltati.map(s => s.id), ctx.chi],
    })
  },
}
