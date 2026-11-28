const config = require('./config')
const {
  leggiTesto, citato, numeroDi, tempoDi, eOwner, dispositivo,
  gruppiCache, coincide, caricaPlugin,
  archivio, cornice, simile, identitaMessaggio,
} = require('./lib')

const attese = new Map()      // id messaggio -> { fn, jid } (risposte "con il numero")
const cooldown = new Map()    // utente:comando -> ultimo uso
const avvisi = new Map()      // chiave -> ultima volta che il bot ha risposto con un avviso (così non spamma)

// dati che restano anche dopo il riavvio: utenti bloccati, manutenzione, impostazioni dei gruppi, uso dei comandi
const stato = archivio('stato', { bloccati: {}, manutenzione: false, gruppi: {}, comandi: {} })
const S = stato.dati

setInterval(() => {
  const ora = Date.now()
  for (const [k, t] of cooldown) if (ora - t > 60000) cooldown.delete(k)
  for (const [k, t] of avvisi) if (ora - t > 120000) avvisi.delete(k)
}, 5 * 60 * 1000).unref()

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
    infoGruppo: (forza) => infoGruppo(sock, m, forza),
    ricarica: () => caricaPlugin(plugins),
    attendi: (id, fn) => {
      attese.set(id, { fn, jid })
      setTimeout(() => attese.delete(id), 10 * 60 * 1000).unref()
    },
    ok: (t, extra = {}) => sock.sendMessage(jid, { text: '✅ ' + t, ...extra }, citata),
    errore: (t, extra = {}) => sock.sendMessage(jid, { text: '❌ ' + t, ...extra }, citata),
  }

  // lancia un altro comando come se l'utente l'avesse scritto: ctx.esegui('menu giochi')
  base.esegui = (comando) => {
    const testo = comando.startsWith(config.prefisso) ? comando : config.prefisso + comando
    return gestisci(sock, { ...m, message: { conversation: testo }, _livello: (m._livello || 0) + 1 }, plugins)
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
  base.nativo = async (testo, bottoni, extra = {}) => {
    if (avanzato) {
      try {
        return await sock.sendMessage(jid, { text: testo, footer: config.stile.firma, nativeFlow: bottoni, ...extra }, citata)
      } catch (e) { console.log('nativeFlow non inviabile, uso il testo ->', e.message) }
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

// ───────── smistamento dei messaggi ─────────

async function gestisci(sock, m, plugins) {
  if ((m._livello || 0) > 3) return   // protezione: un comando che ne lancia un altro all'infinito
  const testo = leggiTesto(m)
  const base = creaBase(sock, m, plugins)

  // utenti bloccati: il bot li ignora del tutto (i proprietari non si possono bloccare)
  if (!base.owner && bloccato(m)) return

  // risposta a un messaggio che aspettava una risposta (es. il menu "con il numero")
  const c = base.citato
  if (c && attese.has(c.id)) {
    const attesa = attese.get(c.id)
    if (attesa.jid === base.jid) {
      try { if (await attesa.fn(testo.trim(), base)) return } catch (e) { console.log('Errore nella risposta attesa ->', e) }
    }
  }

  if (base.gruppo && !m._livello) {
    for (const p of new Set(plugins.values())) {
      if (!p.messaggio) continue
      try { if (await p.messaggio({ ...base, testo }) === true) return } catch (e) { console.log('Errore nel controllo', p.nome, '->', e.message) }
    }
  }

  if (!testo.startsWith(config.prefisso)) return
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

  // manutenzione: rispondono solo i proprietari
  if (S.manutenzione && !ctx.owner) {
    if (puoiAvvisare('manut:' + ctx.jid, 60000)) await ctx.reply('🛠️ Il bot è in manutenzione, riprova più tardi.').catch(() => {})
    return
  }

  // permessi
  if (plugin.owner && !ctx.owner) return ctx.reply('Solo il proprietario può usare questo comando.')
  if ((plugin.gruppo || plugin.admin || plugin.botAdmin) && !ctx.gruppo) return ctx.reply('Questo comando funziona solo nei gruppi.')
  if (plugin.privato && ctx.gruppo) return ctx.reply('Questo comando funziona solo in chat privata.')
  if (plugin.admin || plugin.botAdmin) {
    const g = await ctx.infoGruppo().catch(() => null)
    if (!g) return ctx.reply('Non riesco a leggere i dati del gruppo, riprova tra poco.')
    if (plugin.admin && !g.eAdmin && !ctx.owner) return ctx.reply('Solo gli admin del gruppo possono usare questo comando.')
    if (plugin.botAdmin && !g.botAdmin) return ctx.reply('Per usare questo comando devo essere admin del gruppo.')
  }

  // impostazioni del gruppo: comandi spenti e modalità "solo admin" (un plugin con `sempre: true` le salta)
  if (ctx.gruppo && !ctx.owner && !plugin.sempre) {
    const imp = impostazioni(ctx.jid)
    if (imp.disattivati.includes(plugin.nome)) {
      if (puoiAvvisare('off:' + ctx.jid + plugin.nome, 30000)) await ctx.reply('🔇 Il comando *' + config.prefisso + plugin.nome + '* è disattivato in questo gruppo.').catch(() => {})
      return
    }
    if (imp.soloAdmin) {
      const g = await ctx.infoGruppo().catch(() => null)
      if (!g?.eAdmin) return
    }
  }

  // controllo degli argomenti: un plugin può avere `argomenti: 1` (minimo) e `uso: '.ban @utente'`
  if (plugin.argomenti && ctx.args.length < plugin.argomenti) {
    return ctx.reply('ℹ️ Uso: ' + (plugin.uso || config.prefisso + plugin.nome + ' ...'))
  }

  // anti-spam (se aspetti troppo poco ti metto solo ⏳, senza riempire la chat)
  const chiave = ctx.chi + ':' + plugin.nome
  const ora = Date.now()
  const resta = (plugin.cooldown ?? config.bot.cooldown) - (ora - (cooldown.get(chiave) || 0))
  if (!ctx.owner && resta > 0) {
    if (puoiAvvisare('cd:' + chiave, 5000)) ctx.reagisci('⏳')
    return
  }
  cooldown.set(chiave, ora)

  if (config.bot.leggi) sock.readMessages([m.key]).catch(() => {})
  if (config.bot.scrivendo) sock.sendPresenceUpdate('composing', ctx.jid).catch(() => {})

  const limite = plugin.timeout ?? config.bot.timeoutComando ?? 120000   // 0 = nessun limite
  let scadenza
  try {
    const corsa = [plugin.run(ctx)]
    if (limite > 0) corsa.push(new Promise((_, no) => { scadenza = setTimeout(() => no(new Error('il comando ha impiegato più di ' + limite / 1000 + 's')), limite) }))
    await Promise.race(corsa)
    S.comandi[plugin.nome] = (S.comandi[plugin.nome] || 0) + 1
    stato.salva()
    if (config.bot.reazioni) ctx.reagisci('✅')
    if (!plugin.nascosto) require('./rpg').guadagna(ctx).catch(() => {})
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

module.exports = { gestisci, infoGruppo, stato: S, salvaStato: stato.salva }
