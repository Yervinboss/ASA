const config = require('../config')
const { cifre, chiSono } = require('../lib/esilio')
const { downloadContentFromMessage, normalizeMessageContent } = require('@itsliaaa/baileys')

const eCreatore = (m) => chiSono(m).some(j => config.creatori.some(c => cifre(c) === cifre(j)))

module.exports = [
  {
    nome: 'setnome',
    categoria: 'owner',
    desc: 'Cambia il nome di Asa',
    uso: '<nuovo nome>',
    cmd: ['setnome'],
    run: async (ctx) => {
      if (!eCreatore(ctx.m)) return ctx.reply('Solo il creatore può farlo.')
      const nome = ctx.testo.trim()
      if (!nome || nome.length > 25) return ctx.reply('Scrivi un nome di massimo 25 caratteri.')
      try {
        await ctx.sock.updateProfileName(nome)
        await ctx.reply('✅ Ora mi chiamo ' + nome)
      } catch (e) {
        console.log('setnome ->', e.message)
        await ctx.reply('Non sono riuscito a cambiare il nome.')
      }
    },
  },
  {
    nome: 'setfoto',
    categoria: 'owner',
    desc: 'Cambia la foto profilo di Asa',
    uso: 'rispondi a una foto',
    cmd: ['setfoto'],
    timeout: 60000,
    run: async (ctx) => {
      const { sock, m } = ctx
      if (!eCreatore(m)) return ctx.reply('Solo il creatore può farlo.')
      const mio = normalizeMessageContent(m.message) || {}
      const citato = normalizeMessageContent(mio.extendedTextMessage?.contextInfo?.quotedMessage)
      const foto = mio.imageMessage || citato?.imageMessage
      if (!foto) return ctx.reply('Rispondi a una foto con .setfoto')
      try {
        const pezzi = []
        for await (const p of await downloadContentFromMessage(foto, 'image')) pezzi.push(p)
        await sock.updateProfilePicture(sock.user.id.replace(/:\d+/, ''), Buffer.concat(pezzi))
        await ctx.reply('✅ Foto profilo aggiornata.')
      } catch (e) {
        console.log('setfoto ->', e.message)
        await ctx.reply('Non sono riuscito a cambiare la foto.')
      }
    },
  },
]
