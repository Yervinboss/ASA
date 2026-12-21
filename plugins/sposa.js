const fs = require('fs')
const path = require('path')
const { archivio, bersagli, numeroDi, coincide, durata } = require('../lib')
const { sangue, maiuscoletto } = require('../stile')

// ───────── dati: ./dati/sposi.json ─────────
const db = archivio('sposi', { coppie: {}, proposte: {} })
const SCADENZA = 2 * 60 * 1000
const sorteggia = (a) => a[Math.floor(Math.random() * a.length)]
const tag = (jid) => '@' + numeroDi(jid)
const data = (t) => new Date(t).toLocaleDateString('it-IT')

const FRASI_SI = [
  'il contratto e firmato col sangue',
  'il diavolo ha fatto da testimone',
  'fino a che la guerra non vi separi',
  'due anime dannate, un solo patto',
  'ora nessuno può spezzare il vostro patto',
]
const FRASI_NO = [
  'il cuore di ghiaccio non si scioglie',
  'la proposta cade nel silenzio',
  'neanche il diavolo poteva convincerlo',
  'il rifiuto brucia più del fuoco',
]
const FRASI_DIVORZIO = [
  'il contratto è stracciato',
  'il patto di sangue si spezza',
  'ognuno torna alla sua guerra',
  'il diavolo si riprende la firma',
]

// immagine della card: la scegli tu con .set sposa (immagini/sposa.jpg)
const percorsoCard = path.resolve(__dirname, '..', 'immagini', 'sposa.jpg')
const miniatura = () => (fs.existsSync(percorsoCard) ? fs.readFileSync(percorsoCard) : null)

// la "card" sopra il messaggio: una finta citazione con immagine e scritta
function card(ctx, scritta) {
  const img = miniatura()
  const testo = (ctx.stato && ctx.stato.sposaTesto) || sangue(scritta)
  return {
    key: { remoteJid: ctx.jid, fromMe: false, id: 'ASA' + Date.now(), participant: '0@s.whatsapp.net' },
    message: { locationMessage: { name: testo, ...(img ? { jpegThumbnail: img } : {}) } },
    participant: '0@s.whatsapp.net',
  }
}

// chiave unica di una persona: numero o LID, quello che usa il gruppo
async function persona(ctx, jid) {
  const n = numeroDi(jid)
  try {
    const g = await ctx.infoGruppo()
    const p = g.meta.participants.find(x => coincide(x, n))
    if (p) return { n: numeroDi(p.id), jid }
  } catch {}
  return { n, jid }
}

// manda il messaggio con la card sopra; se la card non va, lo manda semplice
async function manda(ctx, contenuto, scritta) {
  try { return await ctx.sock.sendMessage(ctx.jid, contenuto, { quoted: card(ctx, scritta) }) } catch (e) {
    console.log('sposa: card fallita ->', e.message)
    return ctx.sock.sendMessage(ctx.jid, contenuto, { quoted: ctx.m })
  }
}

const ripulisci = () => {
  const ora = Date.now()
  for (const [id, pr] of Object.entries(db.dati.proposte)) if (ora > pr.scade) delete db.dati.proposte[id]
}

// ───────── risposta alla proposta (bottoni o risposta con sì / no) ─────────
async function risposta(ctx, scelta, id) {
  const pr = db.dati.proposte[id]
  if (!pr || Date.now() > pr.scade) {
    if (pr) { delete db.dati.proposte[id]; db.salva() }
    await ctx.reply('⌛ Questa proposta è scaduta.')
    return true
  }
  const chi = await persona(ctx, ctx.chi)
  if (chi.n !== pr.a) { await ctx.reply('Questa proposta non è per te.'); return false }
  delete db.dati.proposte[id]
  const coppie = db.dati.coppie
  const mentions = [pr.jidDa, pr.jidA]

  if (scelta === 'no') {
    db.salva()
    await manda(ctx, { text: [`༺ ${sangue('rifiutato')} ༻`, '', `† ${tag(pr.jidA)} ${sangue('ha rifiutato')} ${tag(pr.jidDa)} 💔`, '', `_${maiuscoletto(sorteggia(FRASI_NO))}_`].join('\n'), mentions }, 'proposta')
    return true
  }

  if (coppie[pr.da] || coppie[pr.a]) {
    db.salva()
    await ctx.reply('Uno dei due si è già sposato nel frattempo.')
    return true
  }
  const ora = Date.now()
  coppie[pr.da] = { con: pr.a, jidCon: pr.jidA, dal: ora }
  coppie[pr.a] = { con: pr.da, jidCon: pr.jidDa, dal: ora }
  db.salva()

  // piccolo bonus solo al primo matrimonio di ognuno
  let bonus = false
  try {
    const rpg = require('../rpg')
    for (const j of mentions) {
      const u = rpg.utente(j)
      if (!u.sposato) { u.sposato = true; u.soldi += 100; bonus = true }
    }
    require('../db').salva()
  } catch {}

  await manda(ctx, { text: [
    `༺ ${sangue('matrimonio')} ༻`, '',
    `† ${tag(pr.jidDa)} 💍 ${tag(pr.jidA)}`,
    `† ${sangue('data')} » ${data(ora)}`,
    ...(bonus ? [`† ${sangue('regalo')} » +100 🪙 a testa`] : []),
    '', `_${maiuscoletto(sorteggia(FRASI_SI))}_`,
  ].join('\n'), mentions }, 'matrimonio')
  return true
}

module.exports = [
  {
    nome: 'sposa',
    categoria: 'fun',
    desc: 'Chiedi a qualcuno di sposarti (card personalizzabile con .set sposa)',
    uso: '@utente  |  rispondi a un messaggio',
    cmd: ['sposa', 'sposami'],
    gruppo: true,
    cooldown: 1500,

    run: async (ctx) => {
      const { sock, jid, m, args, prefisso: p } = ctx
      const sub = (args[0] || '').toLowerCase()
      if (sub === 'si' || sub === 'no') return risposta(ctx, sub, args[1])

      const bers = bersagli(m, args)
      if (!bers[0]) return ctx.reply(`༺ ${sangue('sposa')} ༻\n\n† menziona la persona da sposare\n† oppure rispondi a un suo messaggio`)

      const io = await persona(ctx, ctx.chi)
      const lui = await persona(ctx, bers[0])
      if (io.n === lui.n) return ctx.reply('Non puoi sposare te stesso, il contratto non lo permette.')
      if (sock.user && numeroDi(sock.user.id) === lui.n) return ctx.reply('Io sono sposato con la guerra.')

      const coppie = db.dati.coppie
      if (coppie[io.n]) return ctx.reply(`Sei già sposato con ${tag(coppie[io.n].jidCon)}. Prima ${p}divorzia.`, { mentions: [coppie[io.n].jidCon] })
      if (coppie[lui.n]) return ctx.reply(`${tag(lui.jid)} è già sposato con ${tag(coppie[lui.n].jidCon)}.`, { mentions: [lui.jid, coppie[lui.n].jidCon] })

      ripulisci()
      for (const [id, pr] of Object.entries(db.dati.proposte)) if (pr.da === io.n) delete db.dati.proposte[id]
      const id = Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36)
      db.dati.proposte[id] = { da: io.n, jidDa: io.jid, a: lui.n, jidA: lui.jid, scade: Date.now() + SCADENZA }
      db.salva()

      const testo = [
        `༺ ${sangue('sposa')} ༻`, '',
        `† ${tag(io.jid)} ${sangue('chiede la mano di')} ${tag(lui.jid)} 💍`, '',
        `_${maiuscoletto('solo lui può rispondere, ha 2 minuti')}_`,
      ].join('\n')
      const mentions = [io.jid, lui.jid]

      let inviato = null
      try {
        inviato = await manda(ctx, { text: testo, mentions, footer: require('../config').stile.firma,
          buttons: [{ text: '💍 Accetto', id: `${p}sposa si ${id}` }, { text: '💔 Rifiuto', id: `${p}sposa no ${id}` }] }, 'proposta')
      } catch (e) {
        console.log('sposa: bottoni falliti ->', e.message)
        inviato = await ctx.sock.sendMessage(jid, { text: testo + '\n\n_oppure rispondi a questo messaggio con "sì" o "no"_', mentions }, { quoted: m }).catch(() => null)
      }

      // chi non vede i bottoni può rispondere al messaggio con sì / no
      if (inviato?.key?.id) {
        ctx.attendi(inviato.key.id, async (t, c2) => {
          const x = String(t).trim().toLowerCase()
          const scelta = /^(s|si|sì|ok|accetto|yes)\b/.test(x) ? 'si' : /^(no|rifiuto)\b/.test(x) ? 'no' : null
          if (!scelta) return false
          return risposta(c2, scelta, id)
        })
      }
      return inviato
    },
  },
  {
    nome: 'coppia',
    categoria: 'fun',
    desc: 'Con chi sei sposato e da quanto tempo',
    uso: '[@utente]',
    cmd: ['coppia', 'sposi'],
    cooldown: 1500,

    run: async (ctx) => {
      const { m, args, prefisso: p } = ctx
      const bers = bersagli(m, args)
      const lui = await persona(ctx, bers[0] || ctx.chi)
      const c = db.dati.coppie[lui.n]
      const stesso = !bers[0]
      if (!c) {
        return ctx.reply(stesso
          ? `Non sei sposato. Prova con ${p}sposa @utente`
          : `${tag(lui.jid)} non è sposato.`, { mentions: [lui.jid] })
      }
      return ctx.reply([
        `༺ ${sangue('coppia')} ༻`, '',
        `† ${tag(lui.jid)} 💍 ${tag(c.jidCon)}`,
        `† ${sangue('sposati dal')} » ${data(c.dal)}`,
        `† ${sangue('insieme da')} » ${durata(Date.now() - c.dal)}`,
        '', `_${maiuscoletto('un patto di sangue dura più di un amore')}_`,
      ].join('\n'), { mentions: [lui.jid, c.jidCon] })
    },
  },
  {
    nome: 'divorzia',
    categoria: 'fun',
    desc: 'Rompi il matrimonio',
    uso: '',
    cmd: ['divorzia', 'divorzio'],
    cooldown: 1500,

    run: async (ctx) => {
      const io = await persona(ctx, ctx.chi)
      const c = db.dati.coppie[io.n]
      if (!c) return ctx.reply('Non sei sposato, non hai niente da rompere.')
      if (!(await ctx.conferma(`Vuoi davvero divorziare da ${tag(c.jidCon)}?`))) return ctx.reply('Ok, il matrimonio resta in piedi.')
      // controllo di nuovo: in questi secondi poteva essere cambiato
      const ancora = db.dati.coppie[io.n]
      if (!ancora) return ctx.reply('Il matrimonio era già finito.')
      delete db.dati.coppie[io.n]
      delete db.dati.coppie[ancora.con]
      db.salva()
      return manda(ctx, { text: [
        `༺ ${sangue('divorzio')} ༻`, '',
        `† ${tag(io.jid)} 💔 ${tag(ancora.jidCon)}`,
        `† ${sangue('dopo')} » ${durata(Date.now() - ancora.dal)}`,
        '', `_${maiuscoletto(sorteggia(FRASI_DIVORZIO))}_`,
      ].join('\n'), mentions: [io.jid, ancora.jidCon] }, 'divorzio')
    },
  },
]
