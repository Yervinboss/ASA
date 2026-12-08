const { titolo, riga, gotico, punisci, MAX_AVVISI } = require('./_comune')

const FRASI = {
  espulsione: ['chi ignora la regola lascia il tempio', 'la porta e aperta solo in uscita', 'nessun perdono per chi non ascolta'],
  avviso: ['ti ho visto, non ripeterlo', 'il prossimo passo e l ultimo', 'ricorda cosa e permesso'],
}

// link sempre permessi (domini e relativi sottodomini: vm.tiktok.com, m.youtube.com, ecc.)
const PERMESSI = ['instagram.com', 'instagr.am', 'tiktok.com', 'youtube.com', 'youtu.be']

// estensioni di dominio riconosciute anche senza http:// o www.
const TLD = [
  'com', 'it', 'net', 'org', 'io', 'me', 'co', 'tv', 'xyz', 'info', 'biz', 'app', 'dev', 'gg', 'ly', 'to', 'cc',
  'ru', 'de', 'fr', 'es', 'uk', 'eu', 'us', 'ws', 'link', 'site', 'online', 'top', 'club', 'shop', 'store',
  'live', 'ai', 'gl', 'be', 'ink', 'win', 'vip', 'pro', 'one', 'fun', 'page', 'bio', 'sh', 'ch', 'nl', 'pl',
  'br', 'in', 'cn', 'jp', 'tk', 'ml', 'ga', 'cf', 'gq', 'su', 'ua', 'tr', 'ro', 'gd', 'am', 'fm', 'st', 'cloud',
].join('|')

// estensioni che in italiano capitano spesso dopo un punto scritto male: "ciao.Io", "vai.To"
const AMBIGUE = ['io', 'to', 'me', 'it', 'in', 'am', 'st', 'be', 'one', 'pro', 'fun', 'top', 'win', 'live', 'page', 'link', 'site', 'co', 'us', 'ai']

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

// "ciao.Io" (maiuscola dopo il punto, estensione ambigua) è una frase scritta male, non un link
function frasePunteggiata(u) {
  if (/^(https?:\/\/|www\.)/i.test(u)) return false
  const host = u.split(/[\/?#:]/)[0]
  const tld = host.split('.').pop()
  return /^[A-Z][a-z]*$/.test(tld) && AMBIGUE.includes(tld.toLowerCase())
}

// true se il testo contiene almeno un link NON permesso
function haLinkVietato(testo) {
  const trovati = testo.match(TROVA_LINK) || []
  return trovati.some(u => !frasePunteggiata(u) && !permesso(u))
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
    await punisci(ctx, conf.modo, 'link non permesso', FRASI)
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
        titolo('antilink'), '',
        riga('stato', 'attivo'), riga('modo', a), riga('sanzione', cosa),
        riga('permessi', 'instagram, tiktok, youtube'),
      ].join('\n'))
    }

    const testo = [
      titolo('antilink'), '',
      riga('stato', conf ? `attivo (${conf.modo})` : 'disattivato'),
      riga('permessi', 'instagram, tiktok, youtube'),
      '', '† scegli la sorte di chi porta altri link',
    ].join('\n')
    await ctx.nativo(testo, [
      { text: `༺ ${gotico('kick')} ༻`, id: `${prefisso}antilink kick` },
      { text: `༺ ${gotico('warn')} ༻`, id: `${prefisso}antilink warn` },
      { text: `༺ ${gotico('disattiva')} ༻`, id: `${prefisso}antilink off` },
    ])
  },
}
