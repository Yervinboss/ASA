const pino = require('pino')
const { downloadMediaMessage, normalizeMessageContent } = require('@itsliaaa/baileys')
const { numeroDi, messaggiCache } = require('../lib')
const { titolo, riga, gotico } = require('./_comune')

const TIPI = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage']

module.exports = {
  nome: 'antieliminati',
  categoria: 'gruppo',
  desc: 'Rimanda i messaggi eliminati (restano in memoria 30 minuti)',
  uso: 'on|off',
  admin: true,
  cmd: ['antieliminati'],

  // quando qualcuno elimina un messaggio per tutti, arriva un "messaggio di revoca": lo ritrovo nella cache e lo rimando
  messaggio: async (ctx) => {
    if (!ctx.impostazioni?.antieliminati) return false
    const p = (normalizeMessageContent(ctx.m.message) || {}).protocolMessage
    if (!p || !p.key?.id || !(p.type === 0 || p.type === 'REVOKE')) return false

    const orig = messaggiCache.get(p.key.id)
    if (!orig) return false
    const x = normalizeMessageContent(orig) || {}
    const autore = p.key.participant || ctx.chi
    const chi = ctx.chi
    const mentions = [...new Set([autore, chi])]
    const testa = [
      titolo('messaggio eliminato'), '',
      riga('autore', '@' + numeroDi(autore)),
      ...(numeroDi(autore) !== numeroDi(chi) ? [riga('eliminato da', '@' + numeroDi(chi))] : []),
    ].join('\n')

    try {
      const testo = x.conversation || x.extendedTextMessage?.text
      if (testo) {
        await ctx.sock.sendMessage(ctx.jid, { text: testa + '\n\n' + testo, mentions })
        return false
      }
      const tipo = TIPI.find(t => x[t])
      if (!tipo) return false
      const buffer = await downloadMediaMessage(
        { key: { remoteJid: ctx.jid, id: p.key.id, participant: autore }, message: orig },
        'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: ctx.sock.updateMediaMessage },
      )
      const d = x[tipo]
      const didascalia = d.caption ? testa + '\n\n' + d.caption : testa
      if (tipo === 'imageMessage') await ctx.sock.sendMessage(ctx.jid, { image: buffer, caption: didascalia, mentions })
      else if (tipo === 'videoMessage') await ctx.sock.sendMessage(ctx.jid, { video: buffer, caption: didascalia, mentions })
      else if (tipo === 'documentMessage') {
        await ctx.sock.sendMessage(ctx.jid, { document: buffer, mimetype: d.mimetype, fileName: d.fileName || 'file' })
        await ctx.sock.sendMessage(ctx.jid, { text: testa, mentions })
      } else if (tipo === 'audioMessage') {
        await ctx.sock.sendMessage(ctx.jid, { text: testa, mentions })
        await ctx.sock.sendMessage(ctx.jid, { audio: buffer, mimetype: d.mimetype || 'audio/ogg; codecs=opus', ptt: !!d.ptt })
      } else {
        await ctx.sock.sendMessage(ctx.jid, { text: testa, mentions })
        await ctx.sock.sendMessage(ctx.jid, { sticker: buffer })
      }
    } catch (e) { console.log('antieliminati: non riesco a rimandare ->', e.message) }
    return false
  },

  run: async (ctx) => {
    const { impostazioni: imp, args, prefisso } = ctx
    const a = (args[0] || '').toLowerCase()

    if (a === 'on' || a === 'off') {
      imp.antieliminati = a === 'on'
      ctx.salva()
      return ctx.reply([
        titolo('antieliminati'), '',
        riga('stato', a === 'on' ? 'attivo' : 'disattivato'), '',
        `† ${a === 'on' ? 'cio che viene cancellato non sparisce' : 'cancellate pure, per ora non guardo'}`,
      ].join('\n'))
    }

    const testo = [
      titolo('antieliminati'), '',
      riga('stato', imp.antieliminati ? 'attivo' : 'disattivato'), '',
      '† scegli se tengo traccia dei messaggi cancellati',
    ].join('\n')
    await ctx.nativo(testo, [
      { text: `༺ ${gotico('attiva')} ༻`, id: `${prefisso}antieliminati on` },
      { text: `༺ ${gotico('disattiva')} ༻`, id: `${prefisso}antieliminati off` },
    ])
  },
}
