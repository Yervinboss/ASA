const fs = require('fs')
const config = require('../config')
const { cifre, chiSono, esilia, grazia, tutti } = require('../lib/esilio')

const tra = (lista, j) => lista.some(x => cifre(x) === cifre(j))
const eCreatore = (m) => chiSono(m).some(j => tra(config.creatori, j))
const eOwner = (m) => chiSono(m).some(j => tra(config.owner, j))
const tag = (j) => '@' + cifre(j)
const scrivi = (ctx, text, mentions) =>
  ctx.sock.sendMessage(ctx.jid, { senzaCanale: true, text, mentions }, { quoted: ctx.m })

const salvaOwner = () => fs.writeFileSync('dati/owner.json',
  JSON.stringify(config.owner.filter(j => !tra(config.creatori, j))))

const comando = (nome, desc, permesso, azione) => ({
  nome,
  categoria: 'gruppo',
  desc,
  uso: '@persona (o rispondi a un suo messaggio)',
  cmd: [nome],
  run: async (ctx) => {
    const { sock, m } = ctx
    if (!permesso(m)) return ctx.reply('Non puoi usare questo comando.')
    const info = Object.values(m.message || {}).find(v => v && v.contextInfo)?.contextInfo || {}
    const chi = info.mentionedJid?.[0] || info.participant
    if (!chi) return ctx.reply('Tagga qualcuno o rispondi a un suo messaggio.')
    if (tra(config.creatori, chi) || cifre(chi) === cifre(sock.user?.id)) return ctx.reply('Il creatore e Asa non si toccano.')
    await scrivi(ctx, azione(chi, m), [chi])
  },
})

module.exports = [
  comando('esilio', 'Esilia una persona dal bot', eOwner, (chi, m) => {
    if (tra(config.owner, chi) && !eCreatore(m)) return 'Solo il creatore può esiliare un owner.'
    esilia(chi)
    return `⚔️ ${tag(chi)} è stata esiliata dal regno di Asa.`
  }),
  comando('grazia', 'Toglie l’esilio', eOwner, (chi) =>
    grazia(chi) ? `🕊️ ${tag(chi)} ha ricevuto la grazia.` : `${tag(chi)} non era in esilio.`),
  comando('addowner', 'Aggiunge un owner', eCreatore, (chi) => {
    grazia(chi)
    if (!tra(config.owner, chi)) config.owner.push(chi)
    salvaOwner()
    return `👑 ${tag(chi)} ora è owner.`
  }),
  comando('delowner', 'Toglie un owner', eCreatore, (chi) => {
    const i = config.owner.findIndex(x => cifre(x) === cifre(chi))
    if (i < 0) return `${tag(chi)} non era owner.`
    config.owner.splice(i, 1)
    salvaOwner()
    return `🗡️ ${tag(chi)} non è più owner.`
  }),
  {
    nome: 'esiliati',
    categoria: 'gruppo',
    desc: 'Lista degli esiliati',
    cmd: ['esiliati'],
    run: async (ctx) => {
      if (!eOwner(ctx.m)) return ctx.reply('Non puoi usare questo comando.')
      const lista = tutti()
      if (!lista.length) return ctx.reply('Nessuno è in esilio.')
      await scrivi(ctx, '⚔️ Esiliati\n\n' + lista.map((j, i) => `${i + 1}. ${tag(j)}`).join('\n'), lista)
    },
  },
]
