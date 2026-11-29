const { numeroDi } = require('../lib')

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
  'chi ignora la regola lascia il tempio',
  'la porta e aperta solo in uscita',
  'nessun perdono per chi non ascolta',
]
const FRASI_AVVISO = [
  'ti ho visto, non ripeterlo',
  'il prossimo passo e l ultimo',
  'ricorda cosa e permesso',
]

// link sempre permessi (domini e relativi sottodomini: vm.tiktok.com, m.youtube.com, ecc.)
const PERMESSI = ['instagram.com', 'instagr.am', 'tiktok.com', 'youtube.com', 'youtu.be']

// estensioni di dominio riconosciute anche senza http:// o www.
const TLD = [
  'com', 'it', 'net', 'org', 'io', 'me', 'co', 'tv', 'xyz', 'info', 'biz', 'app', 'dev', 'gg', 'ly', 'to', 'cc',
  'ru', 'de', 'fr', 'es', 'uk', 'eu', 'us', 'ws', 'link', 'site', 'online', 'top', 'club', 'shop', 'store',
  'live', 'ai', 'gl', 'be', 'ink', 'win', 'vip', 'pro', 'one', 'fun', 'page', 'bio', 'sh', 'ch', 'nl', 'pl',
  'br', 'in', 'cn', 'jp', 'tk', 'ml', 'ga', 'cf', 'gq', 'su', 'ua', 'tr', 'ro', 'gd', 'am', 'fm', 'st', 'cloud',
].join('|')

// 1) link con http:// https:// www.   2) domini "nudi" (esempio.com/qualcosa), esclusi gli indirizzi email
const TROVA_LINK = new RegExp(
  '(?:https?:\\/\\/|www\\.)[^\\s]+|(?<![@\\w.\\-])(?:[a-z0-9\\-]+\\.)+(?:' + TLD + ')(?![a-z0-9\\-])(?:[\\/?#:][^\\s]*)?',
  'gi'
)

const leggi = (imp) => (imp && imp.antilink && typeof imp.antilink === 'object' ? imp.antilink : null)

function dominio(url) {
  return url
    .replace(/^https?:\/\//i, '')
    .split(/[\/?#:\s]/)[0]
    .toLowerCase()
    .replace(/^www\./, '')
}

const permesso = (url) => {
  const d = dominio(url)
  return PERMESSI.some(p => d === p || d.endsWith('.' + p))
}

// true se il testo contiene almeno un link NON permesso
function haLinkVietato(testo) {
  const trovati = testo.match(TROVA_LINK) || []
  return trovati.some(u => !permesso(u))
}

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
  nome: 'antilink',
  categoria: 'gruppo',
  desc: 'Antilink (ok solo Instagram, TikTok, YouTube): kick, warn, disattiva',
  uso: 'kick|warn|off',
  admin: true,
  cmd: ['antilink'],

  // parte da solo su ogni messaggio di gruppo (lo chiama l'handler)
  messaggio: async (ctx) => {
    const conf = leggi(ctx.impostazioni)
    if (!conf || ctx.owner) return false
    if (!haLinkVietato(ctx.testo || '')) return false
    const gr = await ctx.infoGruppo().catch(() => null)
    if (!gr || gr.eAdmin || !gr.botAdmin) return false
    await punisci(ctx, conf.modo, 'link non permesso')
    return true
  },

  run: async (ctx) => {
    const { impostazioni: imp, args, prefisso } = ctx
    const a = (args[0] || '').toLowerCase()
    const conf = leggi(imp)

    if (a === 'off') {
      imp.antilink = false
      ctx.salva()
      return ctx.reply([titolo('antilink'), '', riga('stato', 'disattivato')].join('\n'))
    }

    if (a === 'kick' || a === 'warn') {
      imp.antilink = { modo: a }
      ctx.salva()
      const cosa = a === 'kick' ? 'espulsione immediata' : `${MAX_AVVISI} avvisi poi espulsione`
      return ctx.reply([
        titolo('antilink'),
        '',
        riga('stato', 'attivo'),
        riga('modo', a),
        riga('sanzione', cosa),
        riga('permessi', 'instagram, tiktok, youtube'),
      ].join('\n'))
    }

    const testo = [
      titolo('antilink'),
      '',
      riga('stato', conf ? `attivo (${conf.modo})` : 'disattivato'),
      riga('permessi', 'instagram, tiktok, youtube'),
      '',
      `† ${g('scegli la sorte di chi porta altri link')}`,
    ].join('\n')
    await ctx.nativo(testo, [
      { text: `༺ ${gotico('kick')} ༻`, id: `${prefisso}antilink kick` },
      { text: `༺ ${gotico('warn')} ༻`, id: `${prefisso}antilink warn` },
      { text: `༺ ${gotico('disattiva')} ༻`, id: `${prefisso}antilink off` },
    ])
  },
}
