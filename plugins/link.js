const num = (j) => String(j || '').split('@')[0].split(':')[0]

async function controlla(ctx) {
  const { sock, m, jid } = ctx
  if (!jid.endsWith('@g.us')) {
    await ctx.reply('Funziona solo nei gruppi.')
    return null
  }
  const meta = await sock.groupMetadata(jid)
  if (!m.key.fromMe) {
    const chi = [m.key.participant, m.key.participantAlt].filter(Boolean).map(num)
    const p = meta.participants.find(x => [x.id, x.lid, x.phoneNumber].filter(Boolean).some(j => chi.includes(num(j))))
    if (!p?.admin) {
      await ctx.reply('Solo gli admin possono usarlo.')
      return null
    }
  }
  return meta
}

const comando = (nome, cmd, desc, azione) => ({
  nome, cmd, desc,
  categoria: 'gruppo',
  cooldown: 5000,
  run: async (ctx) => {
    try {
      const meta = await controlla(ctx)
      if (meta) await azione(ctx, meta)
    } catch (e) {
      console.log(nome, '->', e.message)
      await ctx.reply('Non ci sono riuscito. Controlla che il bot sia admin.')
    }
  },
})

const URL = 'https://chat.whatsapp.com/'

module.exports = [
  comando('link', ['link'], 'Link del gruppo', async (ctx, meta) => {
    const codice = await ctx.sock.groupInviteCode(ctx.jid)
    await ctx.reply(`🔗 *${meta.subject}*\n${URL}${codice}`)
  }),
  comando('reimposta', ['reimposta'], 'Cambia il link del gruppo', async (ctx) => {
    const codice = await ctx.sock.groupRevokeInvite(ctx.jid)
    await ctx.reply(`♻️ Link reimpostato. Il vecchio non vale più.\n${URL}${codice}`)
  }),
  comando('qrcode', ['qrcode', 'qr'], 'QR code del gruppo', async (ctx, meta) => {
    const QR = require('qrcode')
    const codice = await ctx.sock.groupInviteCode(ctx.jid)
    const image = await QR.toBuffer(URL + codice, { width: 800, margin: 2 })
    await ctx.invia({ image, caption: `📱 Inquadra per entrare in *${meta.subject}*` })
  }),
]
