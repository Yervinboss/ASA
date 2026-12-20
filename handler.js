const config = require('./config')
const {
  leggiTesto, citato, numeroDi, tempoDi, eOwner, dispositivo,
  gruppiCache, coincide, caricaPlugin,
  archivio, cornice, simile, identitaMessaggio,
} = require('./lib')

const attese = new Map()        // id messaggio -> { fn, jid } (risposte "con il numero")
const cooldown = new Map()      // identità:comando -> ultimo uso
const avvisi = new Map()        // chiave -> ultima volta che il bot ha risposto con un avviso (così non spamma)
const nativoRotto = new Map()   // chat -> quando i bottoni nativi hanno fallito (per non ritentarli a ogni messaggio)

const TEMPO_HOOK = 5000         // un controllo "messaggio" più lento di così viene ignorato
const PAUSA_NATIVO = 10 * 60 * 1000

// dati che restano anche dopo il riavvio: utenti bloccati, manutenzione, impostazioni dei gruppi, uso dei comandi
const stato = archivio('stato', { bloccati: {}, manutenzione: false, gruppi: {}, comandi: {} })
const S = stato.dati

setInterval(() => {
  const ora = Date.now()
  for (const [k, t] of cooldown) if (ora - t > 10 * 60 * 1000) cooldown.delete(k)
  for (const [k, t] of avvisi) if (ora - t > 120000) avvisi.delete(k)
  for (const [k, t] of nativoRotto) if (ora - t > PAUSA_NATIVO) nativoRotto.delete(k)
}, 5 * 60 * 1000).unref()

// ───────── salvataggio ritardato (raggruppa le scritture, non scrive il file a ogni comando) ─────────
let timerSalva = null
function salvaTardi(ms = 3000) {
  if (timerSalva) return
  timerSalva = setTimeout(() => {
    timerSalva = null
    try { stato.salva() } catch (e) { console.log('Salvataggio stato non riuscito ->', e.message) }
  }, ms)
  timerSalva.unref()
}
process.on('exit', () => { if (timerSalva) { try { stato.salva() } catch {} } })

const impostazioni = (jid) => (S.gruppi[jid] ||= { disattivati: [], soloAdmin: false })

// true se posso mandare un avviso (non ne ho già mandato uno uguale da poco)
function puoiAvvisare(chiave, ms = 30000) {
  const ora = Date.now()
  if (ora - (avvisi.get(chiave) || 0) < ms) return false
  avvisi.set(chiave, ora)
  return true
}

// l'utente è bloccato? Controlla tutte le sue identità (numero e LID); i ban a tempo scadono da soli
function bloccato(m) {
  const ora = Date.now()
  for (const n of identitaMessaggio(m)) {
    const b = S.bloccati[n]
    if (!b) continue
    if (b.scade && b.scade < ora) { delete S.bloccati[n]; stato.salva(); continue }
    return b
  }
  return null
}

// menzioni e risposta del messaggio (contextInfo), anche se dentro un messaggio temporaneo o "visualizza una volta"
function contextInfoDi(m) {
  const msg = m.message || {}
  const interno = msg.ephemeralMessage?.message || msg.viewOnceMessage?.message || msg
  return Object.values(interno).map(v => v?.contextInfo).find(Boolean) || null
}

// esegue una promessa ma smette di aspettarla dopo `ms` (restituisce null)
function conTempo(promessa, ms) {
  let t
  return Promise.race([
    promessa,
    new Promise(res => { t = setTimeout(() => res(null), ms); t.unref() }),
  ]).finally(() => clearTimeout(t))
}

// true appena uno dei controlli restituisce true; false se finiscono tutti senza
function qualcunoTrue(promesse) {
  return new Promise(res => {
    let restanti = promesse.length
    if (!restanti) return res(false)
    for (const p of promesse) p.then(v => { if (v === true) res(true); else if (--restanti === 0) res(false) })
  })
}

// ───────── dati del gruppo (con cache) ─────────

async function infoGruppo(sock, m, forza = false) {
  const jid = m.key.remoteJid
  let meta = forza ? null : gruppiCache.get(jid)
  if (!meta) {
    meta = await sock.groupMetadata(jid)
    gruppiCache.set(jid, meta)
  }
  const chi = [m.key.participant, m.key.participantAlt].filter(Boolean).map(numeroDi)
  const bot = [sock.user?.id, sock.user?.lid].filter(Boolean).map(numeroDi)
  const admins = meta.participants.filter(p => p.admin)
  return {
    meta,
    admins,
    eAdmin: admins.some(p => chi.some(n => coincide(p, n))),
    botAdmin: admins.some(p => bot.some(n => coincide(p, n))),
  }
}

// ───────── contesto passato ai plugin ─────────

function creaBase(sock, m, plugins) {
  const jid = m.key.remoteJid
  const disp = dispositivo(m.key.id)
  const avanzato = !config.bot.soloAndroid || disp === 'android'
  const citata = { quoted: m }
  let datiGruppo = null   // infoGruppo si legge una volta sola per messaggio

  const base = {
    sock, m, jid, plugins, disp, avanzato,
    gruppo: jid.endsWith('@g.us'),
    chi: m.key.participant || jid,
    prefisso: config.prefisso,
    inizio: Date.now(),
    ricevuto: tempoDi(m) * 1000,
    owner: eOwner(m),
    citato: citato(m),

    // dati persistenti a disposizione dei comandi: ctx.stato (globale), ctx.impostazioni (del gruppo), ctx.archivio('nome') per averne di tuoi
    stato: S,
    salva: stato.salva,
    archivio,
    impostazioni: jid.endsWith('@g.us') ? impostazioni(jid) : null,

    reply: (t, extra = {}) => sock.sendMessage(jid, { text: t, ...extra }, citata),
    invia: (contenuto, opzioni = {}) => sock.sendMessage(jid, contenuto, { ...citata, ...opzioni }),
    reagisci: (emoji) => sock.sendMessage(jid, { react: { key: m.key, text: emoji } }).catch(() => {}),
    modifica: (msg, testo) => sock.sendMessage(jid, { text: testo, edit: msg.key }),
    elimina: (key) => sock.sendMessage(jid, { delete: key }),
    ricarica: () => caricaPlugin(plugins),
    attendi: (id, fn) => {
      attese.set(id, { fn, jid })
      setTimeout(() => attese.delete(id), 10 * 60 * 1000).unref()
    },
    ok: (t, extra = {}) => sock.sendMessage(jid, { text: '✅ ' + t, ...extra }, citata),
    errore: (t, extra = {}) => sock.sendMessage(jid, { text: '❌ ' + t, ...extra }, citata),
  }

  // dati del gruppo: la prima chiamata li legge, le altre riusano il risultato (forza = true li rilegge)
  base.infoGruppo = (forza) => {
    if (forza || !datiGruppo) {
      const p = infoGruppo(sock, m, forza)
      datiGruppo = p
      p.catch(() => { if (datiGruppo === p) datiGruppo = null })
    }
    return datiGruppo
  }

  // lancia un altro comando come se l'utente l'avesse scritto: ctx.esegui('menu giochi')
  // mantiene menzioni e risposta del messaggio originale, così il comando lanciato vede lo stesso bersaglio
  base.esegui = (comando) => {
    const testo = comando.startsWith(config.prefisso) ? comando : config.prefisso + comando
    const ci = contextInfoDi(m)
    const message = ci ? { extendedTextMessage: { text: testo, contextInfo: ci } } : { conversation: testo }
    return gestisci(sock, { ...m, message, _livello: (m._livello || 0) + 1 }, plugins)
  }

  // menu "con il numero": l'utente risponde al messaggio con un numero e parte la voce scelta
  // voci: [{ testo, info?, esegui?(ctx), comando? }]  (se c'è `comando` lo lancia al posto di esegui)
  base.menu = async (titolo, voci, { intro = '', piede = 'Rispondi a questo messaggio con un numero' } = {}) => {
    const righe = voci.map((v, i) => (i + 1) + '. ' + v.testo + (v.info ? '\n     _' + v.info + '_' : ''))
    const corpo = [...(intro ? [intro, ''] : []), ...righe]
    const inviato = await base.reply(cornice(titolo, corpo, piede))
    if (!inviato?.key?.id) return inviato
    base.attendi(inviato.key.id, async (t, ctx2) => {
      if (ctx2.chi !== base.chi) return false
      const v = voci[(/^\d{1,2}$/.test(t) ? Number(t) : 0) - 1]
      if (!v) return false
      if (v.esegui) await v.esegui(ctx2)
      else if (v.comando) await ctx2.esegui(v.comando)
      return true
    })
    return inviato
  }

  // fa una domanda e aspetta che chi ha scritto il comando risponda al messaggio: restituisce il testo, oppure null se scade
  base.chiedi = async (domanda, secondi = 60) => {
    const inviato = await base.reply(domanda)
    if (!inviato?.key?.id) return null
    return new Promise(res => {
      const id = inviato.key.id
      const timer = setTimeout(() => { attese.delete(id); res(null) }, secondi * 1000)
      base.attendi(id, async (t, ctx2) => {
        if (ctx2.chi !== base.chi) return false
        clearTimeout(timer)
        attese.delete(id)
        res(t)
        return true
      })
    })
  }

  // come chiedi, ma risponde true/false (sì / no)
  base.conferma = async (domanda, secondi = 30) => {
    const r = await base.chiedi(domanda + '\n\n_Rispondi a questo messaggio con "sì" o "no"_', secondi)
    return !!r && /^(s|si|sì|y|yes|ok|certo|conferma)\b/i.test(r.trim())
  }

  // testo con bottoni nativeFlow: se il dispositivo non li regge, manda solo il testo
  // se i bottoni falliscono, per qualche minuto in quella chat si manda subito il testo (senza ritentare a ogni messaggio)
  base.nativo = async (testo, bottoni, extra = {}) => {
    if (avanzato && !nativoRotto.has(jid)) {
      try {
        return await sock.sendMessage(jid, { text: testo, footer: config.stile.firma, nativeFlow: bottoni, ...extra }, citata)
      } catch (e) {
        nativoRotto.set(jid, Date.now())
        console.log('nativeFlow non inviabile, uso il testo ->', e.message)
      }
    }
    return sock.sendMessage(jid, { text: testo, ...(extra.mentions ? { mentions: extra.mentions } : {}) }, citata)
  }

  // contenuto speciale (rich response, tabelle, codice...): se non va, manda il testo di riserva
  base.speciale = async (contenuto, riserva) => {
    if (avanzato) {
      try { return await sock.sendMessage(jid, contenuto, citata) } catch (e) {
        console.log('messaggio speciale non inviabile, uso il testo ->', e.message)
      }
    }
    return sock.sendMessage(jid, { text: riserva }, citata)
  }

  return base
}

// ───────── controlli prima di lanciare un comando (ognuno risponde da solo e restituisce true se il comando va fermato) ─────────

async function bloccaManutenzione(ctx) {
  if (!S.manutenzione || ctx.owner) return false
  if (puoiAvvisare('manut:' + ctx.jid, 60000)) await ctx.reply('🛠️ Il bot è in manutenzione, riprova più tardi.').catch(() => {})
  return true
}

async function bloccaPermessi(ctx, plugin) {
  const no = async (t) => { await ctx.reply(t).catch(() => {}); return true }
  if (plugin.owner && !ctx.owner) return no('Solo il proprietario può usare questo comando.')
  if ((plugin.gruppo || plugin.admin || plugin.botAdmin) && !ctx.gruppo) return no('Questo comando funziona solo nei gruppi.')
  if (plugin.privato && ctx.gruppo) return no('Questo comando funziona solo in chat privata.')
  if (plugin.admin || plugin.botAdmin) {
    const g = await ctx.infoGruppo().catch(() => null)
    if (!g) return no('Non riesco a leggere i dati del gruppo, riprova tra poco.')
    if (plugin.admin && !g.eAdmin && !ctx.owner) return no('Solo gli admin del gruppo possono usare questo comando.')
    if (plugin.botAdmin && !g.botAdmin) return no('Per usare questo comando devo essere admin del gruppo.')
  }
  return false
}

// impostazioni del gruppo: comandi spenti e modalità "solo admin" (un plugin con `sempre: true` le salta)
async function bloccaImpostazioni(ctx, plugin) {
  if (!ctx.gruppo || ctx.owner || plugin.sempre) return false
  const imp = impostazioni(ctx.jid)
  if (imp.disattivati.includes(plugin.nome)) {
    if (puoiAvvisare('off:' + ctx.jid + plugin.nome, 30000)) await ctx.reply('🔇 Il comando *' + config.prefisso + plugin.nome + '* è disattivato in questo gruppo.').catch(() => {})
    return true
  }
  if (imp.soloAdmin) {
    const g = await ctx.infoGruppo().catch(() => null)
    if (!g?.eAdmin) return true
  }
  return false
}

// un plugin può avere `argomenti: 1` (minimo) e `uso: '.ban @utente'`
async function bloccaArgomenti(ctx, plugin) {
  if (!plugin.argomenti || ctx.args.length >= plugin.argomenti) return false
  await ctx.reply('ℹ️ Uso: ' + (plugin.uso || config.prefisso + plugin.nome + ' ...')).catch(() => {})
  return true
}

// anti-spam: si controllano tutte le identità dell'utente (numero e LID), così cambiare identità non aggira l'attesa
// se aspetti troppo poco ti metto solo ⏳, senza riempire la chat
function bloccaCooldown(ctx, plugin) {
  const ids = [...identitaMessaggio(ctx.m)]
  if (!ids.length) ids.push(ctx.chi)
  const ora = Date.now()
  const limite = plugin.cooldown ?? config.bot.cooldown ?? 0
  const resta = Math.max(...ids.map(i => limite - (ora - (cooldown.get(i + ':' + plugin.nome) || 0))))
  if (!ctx.owner && resta > 0) {
    if (puoiAvvisare('cd:' + ids[0] + ':' + plugin.nome, 5000)) ctx.reagisci('⏳')
    return true
  }
  for (const i of ids) cooldown.set(i + ':' + plugin.nome, ora)
  return false
}

// ───────── esecuzione del comando ─────────

// i guadagni dell'rpg non devono mai far fallire un comando riuscito
function premia(ctx) {
  try { Promise.resolve(require('./rpg').guadagna(ctx)).catch(() => {}) } catch {}
}

async function lancia(sock, ctx, plugin) {
  const { comando } = ctx
  if (config.bot.leggi) sock.readMessages([ctx.m.key]).catch(() => {})
  if (config.bot.scrivendo) sock.sendPresenceUpdate('composing', ctx.jid).catch(() => {})

  const limite = plugin.timeout ?? config.bot.timeoutComando ?? 120000   // 0 = nessun limite
  let scadenza
  try {
    const corsa = [plugin.run(ctx)]
    if (limite > 0) corsa.push(new Promise((_, no) => { scadenza = setTimeout(() => no(new Error('il comando ha impiegato più di ' + limite / 1000 + 's')), limite) }))
    await Promise.race(corsa)
    S.comandi[plugin.nome] = (S.comandi[plugin.nome] || 0) + 1
    salvaTardi()
    if (config.bot.reazioni) ctx.reagisci('✅')
    if (!plugin.nascosto) premia(ctx)
  } catch (e) {
    console.log('Errore nel comando', comando, '->', e)
    if (config.bot.reazioni) ctx.reagisci('❌')
    await ctx.reply(config.stile.errore).catch(() => {})
    // se config.bot.segnalaErrori è true, ti scrive il problema in privato (al primo owner)
    const primo = config.bot.segnalaErrori && [].concat(config.owner).map(numeroDi).filter(Boolean)[0]
    if (primo) {
      sock.sendMessage(primo + '@s.whatsapp.net', {
        text: cornice('ERRORE', ['Comando: ' + config.prefisso + comando, 'Chat: ' + ctx.jid, 'Utente: ' + numeroDi(ctx.chi), '', String(e?.message || e).slice(0, 300)]),
      }).catch(() => {})
    }
  } finally {
    clearTimeout(scadenza)
    if (config.bot.scrivendo) sock.sendPresenceUpdate('paused', ctx.jid).catch(() => {})
  }
}

// ───────── smistamento dei messaggi ─────────

// plugin con un controllo `messaggio` (antilink, antispam...)
const hookDi = (plugins) => [...new Set(plugins.values())].filter(p => p.messaggio)

async function gestisci(sock, m, plugins) {
  if ((m._livello || 0) > 3) return   // protezione: un comando che ne lancia un altro all'infinito
  const testo = String(leggiTesto(m) || '')
  const jid = m.key.remoteJid
  const gruppo = jid.endsWith('@g.us')
  const eComando = testo.startsWith(config.prefisso)
  const c = citato(m)
  const attesa = (!m._livello && c) ? attese.get(c.id) : null   // un comando lanciato da un altro non risponde alle attese
  const hooks = !m._livello ? hookDi(plugins).filter((p) => gruppo || p.ancheInPrivato) : []

  // messaggio che al bot non serve (non è un comando, nessuno aspetta una risposta, nessun controllo da fare): non costruisco nulla
  if (!eComando && !attesa && !hooks.length) return

  // utenti bloccati: il bot li ignora del tutto (i proprietari non si possono bloccare)
  if (!eOwner(m) && bloccato(m)) return

  const base = creaBase(sock, m, plugins)

  // risposta a un messaggio che aspettava una risposta (es. il menu "con il numero")
  if (attesa && attesa.jid === jid) {
    try { if (await attesa.fn(testo.trim(), base)) return } catch (e) { console.log('Errore nella risposta attesa ->', e) }
  }

  // controlli dei plugin su ogni messaggio di gruppo: partono insieme, ognuno con un tempo massimo
  if (hooks.length) {
    const prove = hooks.map(p => conTempo(
      Promise.resolve().then(() => p.messaggio({ ...base, testo })).catch(e => { console.log('Errore nel controllo', p.nome, '->', e.message); return null }),
      TEMPO_HOOK,
    ))
    if (await qualcunoTrue(prove)) return
  }

  if (!eComando) return
  const trovato = testo.slice(config.prefisso.length).match(/^\s*(\S+)([\s\S]*)$/)
  if (!trovato) return
  const comando = trovato[1].toLowerCase()
  const resto = trovato[2].trim()
  const plugin = plugins.get(comando)

  // comando sbagliato: "intendevi ...?" (si attiva con config.bot.suggerimenti = true)
  if (!plugin) {
    if (config.bot.suggerimenti && comando.length >= 3) {
      const s = simile(comando, [...plugins.keys()])
      if (s && puoiAvvisare('sugg:' + base.chi, 10000)) await base.reply('🤔 Comando non trovato. Intendevi *' + config.prefisso + s + '*?').catch(() => {})
    }
    return
  }

  const ctx = { ...base, comando, args: resto ? resto.split(/\s+/) : [], testo: resto }

  if (await bloccaManutenzione(ctx)) return
  if (await bloccaImpostazioni(ctx, plugin)) return   // prima di tutto: in modalità solo admin chi non è admin viene ignorato, senza risposte
  if (await bloccaPermessi(ctx, plugin)) return
  if (await bloccaArgomenti(ctx, plugin)) return
  if (bloccaCooldown(ctx, plugin)) return

  await lancia(sock, ctx, plugin)
}

module.exports = { gestisci, infoGruppo, stato: S, salvaStato: stato.salva }
