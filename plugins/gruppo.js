const db = require('../db')
const config = require('../config')
const { sangue } = require('../stile')
const { numeroDi, menzione, bersagli, gruppiCache, coincide } = require('../lib')

const base = { categoria: 'gruppo', gruppo: true }
const idDi = (p) => (typeof p === 'string' ? p : p.id)

// promuovi / retrocedi / kick: stessa logica, cambia solo l'azione
function moderazione(azione, esito) {
  return async (ctx) => {
    const { admins } = await ctx.infoGruppo(true)
    const bot = [ctx.sock.user?.id, ctx.sock.user?.lid].filter(Boolean).map(numeroDi)
    let bers = bersagli(ctx.m, ctx.args).filter(j => !bot.includes(numeroDi(j)))
    if (!bers.length) return ctx.reply(`Uso: ${ctx.prefisso}${ctx.comando} @utente (oppure rispondi a un suo messaggio)`)
    if (azione === 'remove') {
      bers = bers.filter(j => !admins.some(p => coincide(p, numeroDi(j))))
      if (!bers.length) return ctx.reply(`Non rimuovo gli admin: toglili prima dal ruolo con ${ctx.prefisso}retrocedi.`)
    }
    const r = await ctx.sock.groupParticipantsUpdate(ctx.jid, bers, azione)
    gruppiCache.del(ctx.jid)
    if (!r.some(x => String(x.status) === '200')) return ctx.reply('Non sono riuscito a farlo (stato ' + r.map(x => x.status).join(', ') + ').')
    await ctx.reply(`${esito} ${bers.map(menzione).join(' ')}`, { mentions: bers })
  }
}

module.exports = [
  {
    ...base,
    nome: 'tutti',
    desc: 'Tagga tutti i membri',
    uso: '[messaggio]',
    admin: true,
    cmd: ['tutti', 'tagall', 'everyone'],
    run: async (ctx) => {
      const testo = `📢 *${sangue('ATTENZIONE')}*\n${ctx.testo || 'Chiamata generale!'}`
      try {
        await ctx.invia({ text: testo + '\n\n@all', mentionAll: true })
      } catch {
        const { meta } = await ctx.infoGruppo()
        const ids = meta.participants.map(idDi)
        await ctx.invia({ text: testo + '\n\n' + ids.map(menzione).join(' '), mentions: ids })
      }
    },
  },
  {
    ...base,
    nome: 'admins',
    desc: 'Elenco degli admin',
    cmd: ['admins', 'staff'],
    run: async (ctx) => {
      const { admins } = await ctx.infoGruppo()
      const ids = admins.map(idDi)
      await ctx.invia({ text: ['🛡️ *' + sangue('ADMIN DEL GRUPPO') + '*', '', ...ids.map(j => '➤ ' + menzione(j))].join('\n'), mentions: ids })
    },
  },
  {
    ...base,
    nome: 'infogruppo',
    desc: 'Informazioni sul gruppo',
    cmd: ['infogruppo', 'gp'],
    run: async (ctx) => {
      const { meta, admins } = await ctx.infoGruppo(true)
      const testo = [
        `👥 *${sangue(meta.subject || 'Gruppo')}*`,
        '',
        `✧ *Membri* : ${meta.participants.length}`,
        `✧ *Admin* : ${admins.length}`,
        `✧ *Creato il* : ${meta.creation ? new Date(meta.creation * 1000).toLocaleDateString('it-IT') : '-'}`,
        `✧ *Chat* : ${meta.announce ? 'solo admin' : 'tutti'}`,
        `✧ *Modifica info* : ${meta.restrict ? 'solo admin' : 'tutti'}`,
        ...(meta.desc ? ['', meta.desc.slice(0, 300)] : []),
        '',
        config.stile.firma,
      ].join('\n')
      await ctx.nativo(testo, [{ text: '📋 Copia ID', copy: meta.id }])
    },
  },
  {
    ...base,
    nome: 'link',
    desc: 'Link di invito del gruppo',
    admin: true,
    botAdmin: true,
    cmd: ['link', 'linkgruppo'],
    run: async (ctx) => {
      const url = 'https://chat.whatsapp.com/' + await ctx.sock.groupInviteCode(ctx.jid)
      await ctx.nativo(`🔗 *${sangue('LINK DEL GRUPPO')}*\n${url}`, [{ text: '🌐 Apri', url }, { text: '📋 Copia', copy: url }])
    },
  },
  {
    ...base,
    nome: 'resetlink',
    desc: 'Annulla e rigenera il link',
    admin: true,
    botAdmin: true,
    cmd: ['resetlink', 'revoca'],
    run: async (ctx) => {
      await ctx.sock.groupRevokeInvite(ctx.jid)
      await ctx.reply(`✅ Link annullato. Scrivi ${ctx.prefisso}link per quello nuovo.`)
    },
  },
  {
    ...base,
    nome: 'chiudi',
    desc: 'Solo gli admin possono scrivere',
    admin: true,
    botAdmin: true,
    cmd: ['chiudi', 'close'],
    run: async (ctx) => {
      await ctx.sock.groupSettingUpdate(ctx.jid, 'announcement')
      await ctx.reply('🔒 Gruppo chiuso: scrivono solo gli admin.')
    },
  },
  {
    ...base,
    nome: 'apri',
    desc: 'Tutti possono scrivere',
    admin: true,
    botAdmin: true,
    cmd: ['apri', 'open'],
    run: async (ctx) => {
      await ctx.sock.groupSettingUpdate(ctx.jid, 'not_announcement')
      await ctx.reply('🔓 Gruppo aperto: possono scrivere tutti.')
    },
  },
  {
    ...base,
    nome: 'kick',
    desc: 'Rimuove un membro',
    uso: '@utente',
    admin: true,
    botAdmin: true,
    cmd: ['kick', 'rimuovi'],
    run: moderazione('remove', '👢 Rimosso:'),
  },
  {
    ...base,
    nome: 'promuovi',
    desc: 'Rende admin un membro',
    uso: '@utente',
    admin: true,
    botAdmin: true,
    cmd: ['promuovi', 'promote', 'p'],
    run: moderazione('promote', '⬆️ Ora è admin:'),
  },
  {
    ...base,
    nome: 'retrocedi',
    desc: 'Toglie il ruolo di admin',
    uso: '@utente',
    admin: true,
    botAdmin: true,
    cmd: ['retrocedi', 'demote', 'r'],
    run: moderazione('demote', '⬇️ Non è più admin:'),
  },
  {
    ...base,
    nome: 'benvenuto',
    desc: 'Attiva o disattiva il benvenuto',
    uso: 'on|off',
    admin: true,
    cmd: ['benvenuto', 'welcome'],
    run: async ({ args, jid, reply, prefisso }) => {
      const g = db.gruppo(jid)
      const a = (args[0] || '').toLowerCase()
      if (a === 'on') g.benvenuto = true
      else if (a === 'off') g.benvenuto = false
      else return reply(`Uso: ${prefisso}benvenuto on|off\nStato attuale: ${g.benvenuto ? 'attivo' : 'spento'}`)
      db.salva()
      await reply(g.benvenuto ? '✅ Benvenuto attivato.' : 'Benvenuto disattivato.')
    },
    eventi: {
      'group-participants.update': async ({ sock, dati }) => {
        const g = db.dati.gruppi?.[dati.id]
        if (!g?.benvenuto || !['add', 'remove'].includes(dati.action)) return
        const lista = (dati.participants || []).map(idDi).filter(Boolean)
        if (!lista.length) return
        let nome = 'questo gruppo'
        try { nome = (await sock.groupMetadata(dati.id)).subject || nome } catch {}
        const tag = lista.map(menzione).join(' ')
        const testo = dati.action === 'add'
          ? `⚔️ Benvenuto ${tag} in *${nome}*!\n_« Ogni guerra comincia con un contratto. »_ 🕯️`
          : `🕯️ ${tag} ha lasciato il campo di battaglia.`
        const carta = await require('../carte').benvenuto(sock, lista[0], nome, dati.action).catch(() => null)
        if (carta) await sock.sendMessage(dati.id, { image: carta, caption: testo, mentions: lista })
        else await sock.sendMessage(dati.id, { text: testo, mentions: lista })
      },
    },
  },
]
