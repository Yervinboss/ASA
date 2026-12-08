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
  'la porta e aperta solo in uscita',
  'nessun perdono per chi non ascolta',
  'il tempio non dimentica chi lo disturba',
  'chi ignora la regola lascia il campo',
]

module.exports = {
  nome: 'kick',
  categoria: 'gruppo',
  desc: 'Espelle uno o più membri (rispondi, tagga o scrivi il numero)',
  uso: '@utente [@utente2] [motivo]',
  gruppo: true,
  admin: true,
  botAdmin: true,
  cmd: ['kick', 'rimuovi', 'espelli'],

  run: async (ctx) => {
    const { sock, jid, m, impostazioni: imp, prefisso, args } = ctx

    // dati freschi del gruppo (come fa anche promuovi/retrocedi)
    const gr = await ctx.infoGruppo(true).catch(() => null)
    if (!gr) return ctx.errore('Non riesco a leggere i dati del gruppo, riprova tra poco.')

    // bersagli: messaggio citato, membri taggati, numeri scritti nel comando
    const trovati = new Map()   // jid -> partecipante (se è nel gruppo)
    for (const j of bersagli(m, args)) {
      if (!trovati.has(j)) trovati.set(j, gr.meta.participants.find(x => coincide(x, numeroDi(j))))
    }

    if (!trovati.size) {
      return ctx.reply([
        titolo('kick'),
        '',
        '† rispondi a un messaggio, tagga uno o piu membri o scrivi il numero',
        `† esempio: ${prefisso}kick @utente spam`,
        `† piu persone: ${prefisso}kick @utente1 @utente2`,
      ].join('\n'))
    }

    // chi non si può espellere
    const bot = [sock.user?.id, sock.user?.lid].filter(Boolean).map(numeroDi)
    const owners = [].concat(config.owner || []).map(numeroDi).filter(Boolean)
    const daRimuovere = []
    const saltati = []   // { id, perche }
    for (const [id, p] of trovati) {
      const n = numeroDi(id)
      if (!p) saltati.push({ id, perche: 'non e nel gruppo' })
      else if (bot.includes(n)) saltati.push({ id, perche: 'sono io' })
      else if (owners.includes(n) || owners.some(o => coincide(p, o))) saltati.push({ id, perche: 'e un proprietario' })
      else if (p.admin || gr.admins.some(a => coincide(a, n))) saltati.push({ id, perche: 'e admin del gruppo' })
      else daRimuovere.push({ id, n })
    }

    const tag = (id) => '@' + numeroDi(id)

    if (!daRimuovere.length) {
      return sock.sendMessage(jid, {
        text: [titolo('kick'), '', ...saltati.map(s => riga('ignorato', `${tag(s.id)} (${s.perche})`)), '', '† nessuno da espellere'].join('\n'),
        mentions: saltati.map(s => s.id),
      }, { quoted: m })
    }

    const motivo = args.filter(a => !a.startsWith('@') && !/^\+?\d{7,15}$/.test(a)).join(' ').trim()

    ctx.reagisci('🪚')
    let esito = []
    try {
      esito = await sock.groupParticipantsUpdate(jid, daRimuovere.map(x => x.id), 'remove')
    } catch (e) {
      console.log('Errore kick ->', e.message)
      return ctx.errore('Non sono riuscito a espellere: controlla che io sia admin del gruppo.')
    }
    gruppiCache.del(jid)   // l'elenco dei membri è cambiato

    const ok = daRimuovere.filter(x => {
      const r = Array.isArray(esito) ? esito.find(e => e.jid === x.id) : null
      return !r || String(r.status) === '200'
    })
    const falliti = daRimuovere.filter(x => !ok.includes(x))

    // pulizia: azzero gli avvisi degli espulsi e tolgo il messaggio citato
    if (imp?.avvisi) {
      for (const x of ok) { delete imp.avvisi[x.n]; const pp = trovati.get(x.id); if (pp) delete imp.avvisi[numeroDi(pp.id)] }
      ctx.salva()
    }
    if (ctx.citato?.id && ctx.citato?.partecipante) {
      await sock.sendMessage(jid, { delete: { remoteJid: jid, fromMe: false, id: ctx.citato.id, participant: ctx.citato.partecipante } }).catch(() => {})
    }

    const righe = [
      titolo('espulso'),
      '',
      riga(ok.length > 1 ? 'membri' : 'membro', ok.map(x => tag(x.id)).join(' ') || 'nessuno'),
      ...(motivo ? [riga('motivo', motivo)] : []),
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
