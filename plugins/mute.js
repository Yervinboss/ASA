const fs = require('fs')
const path = require('path')
const config = require('../config')
const { numeroDi, coincide, bersagli } = require('../lib')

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

const FRASI_MUTE = [
  'il tempio ti toglie la voce',
  'silenzio, il contratto parla',
  'la tua voce e stata sigillata',
  'chi parla troppo perde la lingua',
]
const FRASI_UNMUTE = [
  'la voce ti e restituita',
  'il silenzio e finito, parla con giudizio',
  'il tempio ti ridona la voce',
]

// ───────── durata: 30m, 2h, 1g (senza durata = fino a .unmute) ─────────
const DURATA = /^(\d+)\s*(m|h|g|d)$/i
function leggiDurata(args) {
  for (const a of args) {
    const x = String(a).match(DURATA)
    if (x) {
      const n = Number(x[1]); const u = x[2].toLowerCase()
      return { ms: n * (u === 'm' ? 60e3 : u === 'h' ? 3600e3 : 86400e3), testo: n + (u === 'm' ? (n === 1 ? ' minuto' : ' minuti') : u === 'h' ? (n === 1 ? ' ora' : ' ore') : (n === 1 ? ' giorno' : ' giorni')) }
    }
  }
  return null
}

// ───────── card sopra il messaggio, come kiss: immagine tua (.set mute / .set unmute) oppure un simbolo disegnato ─────────
const cartella = path.resolve(__dirname, '..', 'immagini')
const cache = {}
async function simbolo(muto) {
  const file = path.join(cartella, muto ? 'mute.jpg' : 'unmute.jpg')
  if (fs.existsSync(file)) return fs.readFileSync(file)
  const k = muto ? 'm' : 'u'
  if (cache[k] !== undefined) return cache[k]
  try {
    const { Jimp } = require('jimp')
    const S = 300
    const img = new Jimp({ width: S, height: S, color: 0x141416ff })
    img.scan(0, 0, S, S, function (x, y, i) {
      const d = this.bitmap.data
      const col = (r, g, b) => { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255 }
      // altoparlante: corpo e cono
      const corpo = x >= 70 && x <= 115 && y >= 120 && y <= 180
      const t = (x - 115) / 60
      const cono = x > 115 && x <= 175 && y >= 120 - 40 * t && y <= 180 + 40 * t
      if (corpo || cono) col(240, 240, 240)
      if (muto) {
        // sbarra rossa in diagonale
        if (x >= 55 && x <= 245 && y >= 55 && y <= 245 && Math.abs(x - y) <= 11) col(193, 18, 31)
      } else {
        // onde sonore
        const r = Math.hypot(x - 175, y - 150)
        if (x > 190 && ((r >= 52 && r <= 59) || (r >= 82 && r <= 89))) col(193, 18, 31)
      }
    })
    cache[k] = await img.getBuffer('image/jpeg', { quality: 80 })
  } catch (e) {
    console.log('mute: non riesco a disegnare il simbolo ->', e.message)
    cache[k] = null
  }
  return cache[k]
}

async function inviaCard(ctx, muto, testo, mentions) {
  const { sock, jid, m } = ctx
  const miniatura = await simbolo(muto)
  const card = {
    key: { remoteJid: jid, fromMe: false, id: 'ASA' + Date.now(), participant: '0@s.whatsapp.net' },
    message: { locationMessage: { name: muto ? '🔇 ' + gotico('zitto') : '🔊 ' + gotico('parla'), address: gotico(muto ? 'voce sigillata' : 'voce restituita'), ...(miniatura ? { jpegThumbnail: miniatura } : {}) } },
    participant: '0@s.whatsapp.net',
  }
  try {
    return await sock.sendMessage(jid, { text: testo, mentions }, { quoted: card })
  } catch (e) {
    console.log('mute: card fallita ->', e.message)
    return ctx.reply(testo, { mentions })
  }
}

// ───────── bersagli ─────────
async function trovaBersagli(ctx) {
  const gr = await ctx.infoGruppo(true).catch(() => null)
  if (!gr) return { errore: 'Non riesco a leggere i dati del gruppo, riprova tra poco.' }
  const trovati = new Map()
  for (const j of bersagli(ctx.m, ctx.args)) {
    if (!trovati.has(j)) trovati.set(j, gr.meta.participants.find(x => coincide(x, numeroDi(j))))
  }
  return { gr, trovati }
}

const identificativi = (p, id) => [...new Set([p?.id, p?.lid, p?.phoneNumber, p?.jid, id].filter(Boolean).map(numeroDi))]

module.exports = [
  {
    nome: 'mute',
    categoria: 'gruppo',
    desc: 'Zittisce un membro: il bot cancella i suoi messaggi',
    uso: '@utente [durata: 30m, 2h, 1g]',
    gruppo: true,
    admin: true,
    botAdmin: true,
    cmd: ['mute', 'zitto', 'silenzia'],

    // parte da solo su ogni messaggio di gruppo: se chi scrive e zittito, cancello il messaggio
    messaggio: async (ctx) => {
      const lista = ctx.impostazioni?.mutati
      if (!lista || !lista.length || ctx.owner) return false
      const chi = [ctx.m.key.participant, ctx.m.key.participantAlt].filter(Boolean).map(numeroDi)
      const voce = lista.find(v => v.ids.some(i => chi.includes(i)))
      if (!voce) return false
      if (voce.scade && voce.scade < Date.now()) {
        ctx.impostazioni.mutati = lista.filter(v => v !== voce)
        ctx.salva()
        return false
      }
      const gr = await ctx.infoGruppo().catch(() => null)
      if (!gr || gr.eAdmin || !gr.botAdmin) return false
      await ctx.elimina({ remoteJid: ctx.jid, fromMe: false, id: ctx.m.key.id, participant: ctx.m.key.participant }).catch(() => {})
      return true
    },

    run: async (ctx) => {
      const { impostazioni: imp, prefisso, args, chi, sock } = ctx
      const r = await trovaBersagli(ctx)
      if (r.errore) return ctx.errore(r.errore)
      const { gr, trovati } = r

      if (!trovati.size) {
        const attivi = (imp.mutati || []).filter(v => !v.scade || v.scade > Date.now())
        return ctx.reply([
          titolo('mute'),
          '',
          '† rispondi a un messaggio, tagga un membro o scrivi il numero',
          `† esempio: ${prefisso}mute @utente 30m`,
          `† per liberarlo: ${prefisso}unmute @utente`,
          ...(attivi.length ? ['', riga('zittiti', attivi.map(v => '@' + v.ids[0]).join(' '))] : []),
        ].join('\n'), { mentions: attivi.map(v => v.ids[0] + '@s.whatsapp.net') })
      }

      const bot = [sock.user?.id, sock.user?.lid].filter(Boolean).map(numeroDi)
      const owners = [].concat(config.owner || []).map(numeroDi).filter(Boolean)
      const durata = leggiDurata(args)
      imp.mutati ||= []
      const fatti = []; const saltati = []
      for (const [id, p] of trovati) {
        const n = numeroDi(id)
        if (!p) saltati.push({ id, perche: 'non e nel gruppo' })
        else if (bot.includes(n)) saltati.push({ id, perche: 'sono io' })
        else if (owners.includes(n) || owners.some(o => coincide(p, o))) saltati.push({ id, perche: 'e un proprietario' })
        else if (p.admin || gr.admins.some(a => coincide(a, n))) saltati.push({ id, perche: 'e admin del gruppo' })
        else {
          const ids = identificativi(p, id)
          imp.mutati = imp.mutati.filter(v => !v.ids.some(i => ids.includes(i)))
          imp.mutati.push({ ids, scade: durata ? Date.now() + durata.ms : 0, da: numeroDi(chi) })
          fatti.push(id)
        }
      }
      ctx.salva()

      const tag = (id) => '@' + numeroDi(id)
      if (!fatti.length) {
        return ctx.reply([titolo('mute'), '', ...saltati.map(s => riga('ignorato', `${tag(s.id)} (${s.perche})`)), '', '† nessuno da zittire'].join('\n'), { mentions: saltati.map(s => s.id) })
      }
      const testo = [
        titolo('zitto'),
        '',
        riga(fatti.length > 1 ? 'membri' : 'membro', fatti.map(tag).join(' ')),
        riga('durata', durata ? durata.testo : 'fino a ' + prefisso + 'unmute'),
        riga('da', tag(chi)),
        ...saltati.map(s => riga('ignorato', `${tag(s.id)} (${s.perche})`)),
        '',
        `† ${gotico(sorteggia(FRASI_MUTE))}`,
      ].join('\n')
      return inviaCard(ctx, true, testo, [...fatti, ...saltati.map(s => s.id), chi])
    },
  },

  {
    nome: 'unmute',
    categoria: 'gruppo',
    desc: 'Toglie il silenzio a un membro',
    uso: '@utente',
    gruppo: true,
    admin: true,
    cmd: ['unmute', 'parla', 'liberato'],

    run: async (ctx) => {
      const { impostazioni: imp, prefisso, chi } = ctx
      const r = await trovaBersagli(ctx)
      if (r.errore) return ctx.errore(r.errore)
      const { trovati } = r

      if (!trovati.size) {
        return ctx.reply([titolo('unmute'), '', '† rispondi a un messaggio, tagga un membro o scrivi il numero', `† esempio: ${prefisso}unmute @utente`].join('\n'))
      }

      imp.mutati ||= []
      const liberati = []; const nonMutati = []
      for (const [id, p] of trovati) {
        const ids = identificativi(p, id)
        const prima = imp.mutati.length
        imp.mutati = imp.mutati.filter(v => !v.ids.some(i => ids.includes(i)))
        ;(imp.mutati.length < prima ? liberati : nonMutati).push(id)
      }
      ctx.salva()

      const tag = (id) => '@' + numeroDi(id)
      if (!liberati.length) {
        return ctx.reply([titolo('unmute'), '', riga('non zittito', nonMutati.map(tag).join(' ')), '', '† nessuno da liberare'].join('\n'), { mentions: nonMutati })
      }
      const testo = [
        titolo('parla'),
        '',
        riga(liberati.length > 1 ? 'membri' : 'membro', liberati.map(tag).join(' ')),
        riga('da', tag(chi)),
        ...(nonMutati.length ? [riga('non zittito', nonMutati.map(tag).join(' '))] : []),
        '',
        `† ${gotico(sorteggia(FRASI_UNMUTE))}`,
      ].join('\n')
      return inviaCard(ctx, false, testo, [...liberati, ...nonMutati, chi])
    },
  },
]
