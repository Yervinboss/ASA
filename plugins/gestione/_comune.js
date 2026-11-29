const config = require('../../config')
const {
  cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide,
  leggiDurata, durata, barra, maiuscola, menzione,
} = require('../../lib')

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

module.exports = { cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide, leggiDurata, durata, barra, maiuscola, menzione, config, ON, OFF, senzaPrefisso, owners, persone }
