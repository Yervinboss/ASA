const fs = require('fs')
function patch(file, coppie) {
  let t = fs.readFileSync(file, 'utf8')
  for (const [a, b] of coppie) {
    if (!t.includes(a)) throw new Error(file + ' - non trovato: ' + a.slice(0, 60))
    t = t.replace(a, b)
  }
  fs.writeFileSync(file, t)
}

// cache dei messaggi condivisa (serve per rimandare quelli eliminati)
patch('lib.js', [
  ["const gruppiCache = creaCache(60 * 1000)", "const gruppiCache = creaCache(60 * 1000)\nconst messaggiCache = creaCache(30 * 60 * 1000)"],
  ["dispositivo, durata, megabyte, creaCache, gruppiCache, coincide,", "dispositivo, durata, megabyte, creaCache, gruppiCache, messaggiCache, coincide,"],
])
patch('asa.js', [
  ["const messaggi = creaCache(10 * 60 * 1000)", "const messaggi = require('./lib').messaggiCache"],
])

// il gestore chiama i controlli dei plugin su ogni messaggio di gruppo
patch('handler.js', [
  ["  if (!testo.startsWith(config.prefisso)) return\n",
   "  if (base.gruppo) {\n    for (const p of new Set(plugins.values())) {\n      if (!p.messaggio) continue\n      try { if (await p.messaggio({ ...base, testo }) === true) return } catch (e) { console.log('Errore nel controllo', p.nome, '->', e.message) }\n    }\n  }\n\n  if (!testo.startsWith(config.prefisso)) return\n"],
])

// carte immagine: profilo, livello, benvenuto
patch('plugins/profilo.js', [
  ["    run: async ({ m, chi, args, nativo, prefisso }) => {\n      const [altro] = bersagli(m, args)",
   "    run: async ({ sock, invia, m, chi, args, nativo, prefisso }) => {\n      const [altro] = bersagli(m, args)"],
  ["      await nativo(testo, [\n        { text: '🎁 Daily', id: prefisso + 'daily' },",
   "      const carta = await require('../carte').profilo(sock, target, u, p, pos).catch(e => { console.log('Carta non creata ->', e.message); return null })\n      if (carta) return invia({ image: carta, caption: `👤 ${u.nome || numeroDi(target)} · liv. ${p.livello} · ${u.soldi} 🪙` })\n      await nativo(testo, [\n        { text: '🎁 Daily', id: prefisso + 'daily' },"],
])
patch('rpg.js', [
  ["    await ctx.reply(`🩸 *LIVELLO ${dopo}!* Hai ricevuto ${premio} 🪙`).catch(() => {})",
   "    const carta = await require('./carte').livello(ctx.sock, ctx.chi, u, dopo, premio).catch(() => null)\n    if (carta) await ctx.invia({ image: carta, caption: `🩸 *LIVELLO ${dopo}!* +${premio} 🪙` }).catch(() => {})\n    else await ctx.reply(`🩸 *LIVELLO ${dopo}!* Hai ricevuto ${premio} 🪙`).catch(() => {})"],
])
patch('plugins/gruppo.js', [
  ["        await sock.sendMessage(dati.id, { text: testo, mentions: lista })",
   "        const carta = await require('../carte').benvenuto(sock, lista[0], nome, dati.action).catch(() => null)\n        if (carta) await sock.sendMessage(dati.id, { image: carta, caption: testo, mentions: lista })\n        else await sock.sendMessage(dati.id, { text: testo, mentions: lista })"],
])
console.log('patch5 ok')
