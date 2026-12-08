const { numeroDi } = require('../lib')
const { titolo, riga } = require('./_comune')

const inCorso = new Set()   // gruppi in cui sto già elaborando (così un doppio tocco non fa pasticci)
const pausa = (ms) => new Promise(r => setTimeout(r, ms))

// prefissi internazionali più comuni, per raggruppare i numeri nel riepilogo
const CODICI = new Set(('1 7 20 27 30 31 32 33 34 36 39 40 41 43 44 45 46 47 48 49 51 52 53 54 55 56 57 58 60 61 62 63 64 65 66 81 82 84 86 90 91 92 93 94 95 98 ' +
  '212 213 216 218 220 221 225 233 234 237 249 250 251 254 255 256 351 352 353 354 355 356 357 358 359 370 371 372 373 374 375 376 377 378 380 381 382 385 386 387 389 ' +
  '420 421 423 852 853 855 880 886 960 961 962 963 964 965 966 967 968 971 972 973 974 975 976 977 992 993 994 995 996 998').split(' '))

function prefissoDi(num) {
  for (let n = 1; n <= 3; n++) if (CODICI.has(num.slice(0, n))) return num.slice(0, n)
  return num.slice(0, 2)
}

// numero di telefono vero di chi chiede (nei gruppi con LID può non esserci)
async function telefono(sock, r) {
  const cand = [r.phone_number, r.phoneNumber, r.pn, r.jid, r.lid].filter(Boolean).map(String)
  const pn = cand.find(x => x.endsWith('@s.whatsapp.net'))
  if (pn) return numeroDi(pn)
  const nudo = cand.find(x => /^\+?\d{7,15}$/.test(x))
  if (nudo) return nudo.replace(/\D/g, '')
  const lid = cand.find(x => x.endsWith('@lid'))
  if (lid) {
    try {
      const m = await sock.signalRepository?.lidMapping?.getPNForLID?.(lid)
      if (m) return numeroDi(m)
    } catch {}
  }
  return null
}

async function leggi(sock, jid) {
  const lista = (await sock.groupRequestParticipantsList(jid)) || []
  const out = []
  for (const r of lista) if (r?.jid) out.push({ id: r.jid, num: await telefono(sock, r) })
  return out
}

// cosa vuole l'admin: tutti | rifiuta | solo certi prefissi (39 = Italia)
function leggiModo(args) {
  const a = (args[0] || '').toLowerCase().replace(/^\+/, '')
  if (!a) return null
  if (['tutti', 'accetta', 'accettatutti', 'all'].includes(a)) return { tipo: 'tutti' }
  if (['rifiuta', 'rifiutatutti', 'reject', 'no'].includes(a)) return { tipo: 'rifiuta' }
  if (['it', 'italia', 'italiani'].includes(a)) return { tipo: 'prefissi', prefissi: ['39'] }
  const nums = args.map(x => x.replace(/^\+/, '')).filter(x => /^\d{1,3}$/.test(x))
  return nums.length ? { tipo: 'prefissi', prefissi: [...new Set(nums)] } : null
}

// accetta o rifiuta a gruppetti con una pausa (così WhatsApp non blocca), poi riprova solo quelli falliti
async function applica(sock, jid, ids, azione, avanza) {
  const fatti = []
  const sparite = []   // richieste ritirate o persone già dentro
  let coda = ids
  for (const giro of [{ n: 15, attesa: 2000 }, { n: 5, attesa: 3000 }]) {
    const ancora = []
    for (let i = 0; i < coda.length; i += giro.n) {
      const gruppetto = coda.slice(i, i + giro.n)
      try {
        const r = await sock.groupRequestParticipantsUpdate(jid, gruppetto, azione)
        const esiti = Array.isArray(r) ? r : []
        for (const id of gruppetto) {
          const e = esiti.find(x => x.jid === id)
          const s = e ? String(e.status) : '200'
          if (s === '200') fatti.push(id)
          else if (s === '404' || s === '409') sparite.push(id)
          else ancora.push(id)
        }
      } catch { ancora.push(...gruppetto) }
      if (avanza) await avanza(fatti.length + sparite.length)
      await pausa(giro.attesa)
    }
    coda = ancora
    if (!coda.length) break
  }
  return { fatti, sparite, falliti: coda }
}

async function lavora(ctx) {
  const { sock, jid, prefisso } = ctx

  let richieste
  try { richieste = await leggi(sock, jid) } catch (e) {
    console.log('req: lettura richieste ->', e.message)
    return ctx.errore('Non riesco a leggere le richieste. Controlla che nel gruppo sia attiva l\'approvazione dei nuovi membri.')
  }
  if (!richieste.length) return ctx.reply([titolo('richieste'), '', riga('in attesa', 'nessuna')].join('\n'))

  const modo = leggiModo(ctx.args)

  // senza argomenti: riepilogo e tre pulsanti
  if (!modo) {
    const it = richieste.filter(r => r.num && r.num.startsWith('39')).length
    const senza = richieste.filter(r => !r.num).length
    const altri = {}
    for (const r of richieste) if (r.num && !r.num.startsWith('39')) altri[prefissoDi(r.num)] = (altri[prefissoDi(r.num)] || 0) + 1
    const top = Object.entries(altri).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([p, n]) => `+${p}: ${n}`).join(', ')
    const testo = [
      titolo('richieste'), '',
      riga('in attesa', String(richieste.length)),
      riga('+39 italiani', String(it)),
      riga('altri prefissi', (richieste.length - it - senza) + (top ? ` (${top})` : '')),
      ...(senza ? [riga('senza numero', `${senza} (non riconoscibili)`)] : []),
      '',
      `† ${prefisso}req tutti  ·  ${prefisso}req rifiuta  ·  ${prefisso}req 39`,
      `† altri prefissi: ${prefisso}req 39 44 (accetta solo quelli)`,
    ].join('\n')
    return ctx.nativo(testo, [
      { text: '✅ Accetta tutti', id: `${prefisso}req tutti` },
      { text: '❌ Rifiuta tutti', id: `${prefisso}req rifiuta` },
      { text: '🇮🇹 Solo +39 (no VoIP)', id: `${prefisso}req 39` },
    ])
  }

  // chi accettare, chi rifiutare, chi lasciare in attesa
  let accetta = [], rifiuta = [], attesa = []
  if (modo.tipo === 'tutti') accetta = richieste
  else if (modo.tipo === 'rifiuta') rifiuta = richieste
  else {
    for (const r of richieste) {
      if (!r.num) attesa.push(r)
      else if (modo.prefissi.some(p => r.num.startsWith(p))) accetta.push(r)
      else rifiuta.push(r)
    }
  }

  const totale = accetta.length + rifiuta.length
  const inviato = await ctx.reply(`⏳ Elaboro ${totale} richieste su ${richieste.length}...`)
  const aggiorna = (t) => ctx.modifica(inviato, t).catch(() => {})
  const progresso = (base) => (n) => aggiorna(`⏳ Elaboro le richieste: ${base + n}/${totale}`)
  const vuoto = { fatti: [], sparite: [], falliti: [] }

  let esito = vuoto, esito2 = vuoto
  if (accetta.length) esito = await applica(sock, jid, accetta.map(r => r.id), 'approve', progresso(0))
  if (rifiuta.length) esito2 = await applica(sock, jid, rifiuta.map(r => r.id), 'reject', progresso(accetta.length))

  const falliti = esito.falliti.length + esito2.falliti.length
  const sparite = esito.sparite.length + esito2.sparite.length
  const righe = [
    titolo('richieste'), '',
    ...(accetta.length ? [riga('accettati', String(esito.fatti.length))] : []),
    ...(rifiuta.length ? [riga('rifiutati', String(esito2.fatti.length))] : []),
    ...(sparite ? [riga('gia gestiti', String(sparite))] : []),
    ...(attesa.length ? [riga('lasciati in attesa', `${attesa.length} (numero non riconoscibile)`)] : []),
    ...(falliti ? [riga('non riusciti', `${falliti}, riprova con ${prefisso}req`)] : []),
  ]
  if (modo.tipo === 'prefissi') righe.push('', `† regola: accetto solo +${modo.prefissi.join(' +')}`)
  await aggiorna(righe.join('\n'))
}

module.exports = {
  nome: 'req',
  categoria: 'gruppo',
  desc: 'Richieste di ingresso: accetta tutti, rifiuta tutti, solo +39',
  uso: 'tutti | rifiuta | 39',
  gruppo: true,
  admin: true,
  botAdmin: true,
  cooldown: 3000,
  timeout: 600000,
  cmd: ['req', 'richieste'],

  // un solo giro alla volta per gruppo (un doppio tocco sul pulsante non parte due volte)
  run: async (ctx) => {
    if (inCorso.has(ctx.jid)) return ctx.reply('⏳ Sto già elaborando le richieste di questo gruppo, aspetta la fine.')
    inCorso.add(ctx.jid)
    try { await lavora(ctx) } finally { inCorso.delete(ctx.jid) }
  },
}
