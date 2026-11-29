const db = require('../../db')
const config = require('../../config')
const { sangue } = require('../../stile')
const { numeroDi, menzione, bersagli, gruppiCache, coincide } = require('../../lib')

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

module.exports = { db, config, sangue, numeroDi, menzione, bersagli, gruppiCache, coincide, base, idDi, moderazione }
