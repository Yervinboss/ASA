const config = require('./config')
const {
  leggiTesto, citato, numeroDi, tempoDi, eOwner, dispositivo,
  gruppiCache, coincide, caricaPlugin,
} = require('./lib')

const attese = new Map()      // id messaggio -> { fn, jid } (risposte "con il numero")
const cooldown = new Map()    // utente:comando -> ultimo uso

setInterval(() => {
  const ora = Date.now()
  for (const [k, t] of cooldown) if (ora - t > 60000) cooldown.delete(k)
}, 5 * 60 * 1000).unref()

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
  const testo = leggiTesto(m)
  const base = creaBase(sock, m, plugins)

  // risposta a un messaggio che aspettava una risposta (es. il menu "con il numero")
  const c = base.citato
  if (c && attese.has(c.id)) {
    const attesa = attese.get(c.id)
    if (attesa.jid === base.jid) {
      try { if (await attesa.fn(testo.trim(), base)) return } catch (e) { console.log('Errore nella risposta attesa ->', e) }
    }
  }

  if (base.gruppo) {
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
  if (!plugin) return

  const ctx = { ...base, comando, args: resto ? resto.split(/\s+/) : [], testo: resto }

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

  // anti-spam
  const chiave = ctx.chi + ':' + plugin.nome
  const ora = Date.now()
  if (!ctx.owner && ora - (cooldown.get(chiave) || 0) < (plugin.cooldown ?? config.bot.cooldown)) return
  cooldown.set(chiave, ora)

  if (config.bot.leggi) sock.readMessages([m.key]).catch(() => {})
  if (config.bot.scrivendo) sock.sendPresenceUpdate('composing', ctx.jid).catch(() => {})

  try {
    await plugin.run(ctx)
    if (config.bot.reazioni) ctx.reagisci('✅')
    if (!plugin.nascosto) require('./rpg').guadagna(ctx).catch(() => {})
  } catch (e) {
    console.log('Errore nel comando', comando, '->', e)
    if (config.bot.reazioni) ctx.reagisci('❌')
    await ctx.reply(config.stile.errore).catch(() => {})
  } finally {
    if (config.bot.scrivendo) sock.sendPresenceUpdate('paused', ctx.jid).catch(() => {})
  }
}

module.exports = { gestisci, infoGruppo }
