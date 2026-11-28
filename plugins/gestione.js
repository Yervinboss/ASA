const config = require('../config')
const {
  cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide,
  leggiDurata, durata, barra, maiuscola, menzione,
} = require('../lib')

const ON = /^(on|si|sì|attiva|1|true)$/i
const OFF = /^(off|no|spegni|0|false)$/i
const senzaPrefisso = (t, p) => String(t).toLowerCase().startsWith(p) ? String(t).toLowerCase().slice(p.length) : String(t).toLowerCase()
const owners = () => [].concat(config.owner).map(numeroDi).filter(Boolean)

// da menzioni / messaggio citato / numeri scritti, ricava tutte le identità (numero e LID) di ogni persona
async function persone(ctx) {
  const jids = bersagli(ctx.m, ctx.args)
  const g = ctx.gruppo ? await ctx.infoGruppo().catch(() => null) : null
  return jids.map(jid => {
    const n = numeroDi(jid)
    const p = g?.meta.participants.find(x => coincide(x, n))
    return { jid, ids: p ? identita(p) : [n] }
  })
}

module.exports = [
  {
    cmd: ['stato', 'status'], nome: 'stato', categoria: 'bot', sempre: true,
    descrizione: 'Statistiche e salute del bot',
    async run(ctx) {
      const righe = ctx.sock.asa ? ctx.sock.asa.riepilogo().split('\n') : ['Statistiche non disponibili']
      await ctx.reply(cornice('STATO', [...righe, '', '📡 Ritardo messaggio: ' + Math.max(0, ctx.inizio - ctx.ricevuto) + ' ms']))
    },
  },

  {
    cmd: ['topcomandi'], nome: 'topcomandi', categoria: 'bot', sempre: true,
    descrizione: 'I comandi più usati',
    async run(ctx) {
      const lista = Object.entries(ctx.stato.comandi).sort((a, b) => b[1] - a[1]).slice(0, 10)
      if (!lista.length) return ctx.reply('Nessun comando usato per ora.')
      const max = lista[0][1]
      await ctx.reply(cornice('TOP COMANDI', lista.map(([n, v], i) => (i + 1) + '. ' + ctx.prefisso + n + '  ·  ' + v + '\n    ' + barra(v, max, 8))))
    },
  },

  {
    cmd: ['guida'], nome: 'guida', categoria: 'bot', sempre: true, argomenti: 1,
    descrizione: 'Dettagli su un comando', uso: '.guida nomecomando',
    async run(ctx) {
      const p = ctx.plugins.get(senzaPrefisso(ctx.args[0], ctx.prefisso))
      if (!p) return ctx.errore('Comando non trovato.')
      const permessi = [p.owner && 'solo proprietario', p.admin && 'solo admin', p.botAdmin && 'il bot deve essere admin', p.gruppo && 'solo gruppi', p.privato && 'solo privato'].filter(Boolean)
      await ctx.reply(cornice(ctx.prefisso + p.nome, [
        ...(p.descrizione ? [p.descrizione, ''] : []),
        'Alias: ' + p.cmd.map(c => ctx.prefisso + c).join('  '),
        ...(p.uso ? ['Uso: ' + p.uso] : []),
        'Categoria: ' + maiuscola(p.categoria || p.cat || 'altro'),
        'Permessi: ' + (permessi.join(', ') || 'tutti'),
        ...(p.cooldown ? ['Attesa: ' + p.cooldown / 1000 + 's'] : []),
      ]))
    },
  },

  {
    cmd: ['categorie'], nome: 'categorie', categoria: 'bot', sempre: true,
    descrizione: 'Elenco dei comandi diviso per categorie',
    async run(ctx) {
      const cat = categorie(ctx.plugins)
      const voci = [...cat].map(([nome, lista]) => ({
        testo: maiuscola(nome) + ' (' + lista.length + ')',
        esegui: (c) => c.reply(cornice(nome.toUpperCase(), lista.map(p => ctx.prefisso + p.nome + (p.descrizione ? ' — ' + tronca(p.descrizione, 45) : '')))),
      }))
      await ctx.menu('CATEGORIE', voci, { intro: 'Scegli una categoria:' })
    },
  },

  {
    cmd: ['ban', 'blocca'], nome: 'ban', owner: true, categoria: 'proprietario', argomenti: 0,
    descrizione: 'Il bot ignora un utente (anche a tempo)', uso: '.ban @utente [2h] [motivo]',
    async run(ctx) {
      const gente = await persone(ctx)
      if (!gente.length) return ctx.errore('Menziona qualcuno, rispondi a un suo messaggio o scrivi il numero.')
      const parole = ctx.args.filter(a => !/^@?\d{5,}$/.test(a))
      const tempo = /^\d+[smhgd]$/i.test(parole[0] || '') ? leggiDurata(parole.shift()) : null
      const motivo = parole.join(' ') || 'nessun motivo'
      const fatti = []
      for (const { jid, ids } of gente) {
        if (ids.some(i => owners().includes(i))) { await ctx.errore('Non posso bloccare un proprietario.'); continue }
        for (const i of ids) ctx.stato.bloccati[i] = { motivo, da: numeroDi(ctx.chi), quando: Date.now(), ...(tempo ? { scade: Date.now() + tempo } : {}) }
        fatti.push(jid)
      }
      if (!fatti.length) return
      ctx.salva()
      await ctx.reply(cornice('BAN', [
        ...fatti.map(j => '🚫 ' + menzione(j)),
        'Durata: ' + (tempo ? durata(tempo) : 'per sempre'),
        'Motivo: ' + motivo,
      ]), { mentions: fatti })
    },
  },

  {
    cmd: ['unban', 'sblocca'], nome: 'unban', owner: true, categoria: 'proprietario', argomenti: 0,
    descrizione: 'Toglie il blocco a un utente', uso: '.unban @utente',
    async run(ctx) {
      const gente = await persone(ctx)
      if (!gente.length) return ctx.errore('Menziona qualcuno, rispondi a un suo messaggio o scrivi il numero.')
      let tolti = 0
      for (const { ids } of gente) for (const i of ids) if (ctx.stato.bloccati[i]) { delete ctx.stato.bloccati[i]; tolti++ }
      ctx.salva()
      if (tolti) await ctx.ok('Utente sbloccato.')
      else await ctx.errore('Quell\'utente non era bloccato.')
    },
  },

  {
    cmd: ['bloccati'], nome: 'bloccati', owner: true, categoria: 'proprietario',
    descrizione: 'Elenco degli utenti bloccati',
    async run(ctx) {
      const ora = Date.now()
      const lista = Object.entries(ctx.stato.bloccati).filter(([, b]) => !b.scade || b.scade > ora)
      if (!lista.length) return ctx.reply('Nessun utente bloccato.')
      await ctx.reply(cornice('BLOCCATI (' + lista.length + ')', lista.map(([n, b]) =>
        '🚫 ' + n + (b.scade ? ' · ancora ' + durata(b.scade - ora) : '') + '\n    ' + tronca(b.motivo, 40))))
    },
  },

  {
    cmd: ['manutenzione'], nome: 'manutenzione', owner: true, sempre: true, categoria: 'proprietario', argomenti: 1,
    descrizione: 'In manutenzione il bot risponde solo ai proprietari', uso: '.manutenzione on/off',
    async run(ctx) {
      const v = ctx.args[0]
      if (!ON.test(v) && !OFF.test(v)) return ctx.errore('Scrivi on oppure off.')
      ctx.stato.manutenzione = ON.test(v)
      ctx.salva()
      await ctx.ok('Manutenzione ' + (ctx.stato.manutenzione ? 'attivata' : 'disattivata') + '.')
    },
  },

  {
    cmd: ['disattiva'], nome: 'disattiva', admin: true, sempre: true, categoria: 'gruppo', argomenti: 1,
    descrizione: 'Spegne un comando in questo gruppo', uso: '.disattiva nomecomando',
    async run(ctx) {
      const p = ctx.plugins.get(senzaPrefisso(ctx.args[0], ctx.prefisso))
      if (!p) return ctx.errore('Comando non trovato.')
      if (p.sempre || p.owner) return ctx.errore('Questo comando non si può disattivare.')
      const imp = ctx.impostazioni
      if (!imp.disattivati.includes(p.nome)) imp.disattivati.push(p.nome)
      ctx.salva()
      await ctx.ok(ctx.prefisso + p.nome + ' disattivato in questo gruppo.')
    },
  },

  {
    cmd: ['attiva'], nome: 'attiva', admin: true, sempre: true, categoria: 'gruppo', argomenti: 1,
    descrizione: 'Riaccende un comando spento in questo gruppo', uso: '.attiva nomecomando',
    async run(ctx) {
      const p = ctx.plugins.get(senzaPrefisso(ctx.args[0], ctx.prefisso))
      if (!p) return ctx.errore('Comando non trovato.')
      const imp = ctx.impostazioni
      if (!imp.disattivati.includes(p.nome)) return ctx.errore('Quel comando era già attivo.')
      imp.disattivati = imp.disattivati.filter(x => x !== p.nome)
      ctx.salva()
      await ctx.ok(ctx.prefisso + p.nome + ' riattivato.')
    },
  },

  {
    cmd: ['soloadmin'], nome: 'soloadmin', admin: true, sempre: true, categoria: 'gruppo', argomenti: 1,
    descrizione: 'Solo gli admin possono usare i comandi nel gruppo', uso: '.soloadmin on/off',
    async run(ctx) {
      const v = ctx.args[0]
      if (!ON.test(v) && !OFF.test(v)) return ctx.errore('Scrivi on oppure off.')
      ctx.impostazioni.soloAdmin = ON.test(v)
      ctx.salva()
      await ctx.ok('Modalità solo admin ' + (ctx.impostazioni.soloAdmin ? 'attivata' : 'disattivata') + '.')
    },
  },
]
