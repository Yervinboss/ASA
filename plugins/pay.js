'use strict'

const baileys = require('@itsliaaa/baileys')

const CURRENCY = 'XXX'
const MAX_AMOUNT = 999_999

function resolveOwnerJid(sock) {
  const raw = sock?.user?.id || ''
  const clean = raw.split(':')[0].split('@')[0]
  return clean ? `${clean}@s.whatsapp.net` : raw
}

function parseAmount(args = []) {
  const token = args.find((a) => /^\d{1,6}$/.test(String(a).trim()))
  const num = Number.parseInt(token ?? '10', 10)
  if (!Number.isFinite(num) || num <= 0) return 10
  return Math.min(num, MAX_AMOUNT)
}

function extractTargetJid(m) {
  const root = m?.message || {}
  const ctxInfo =
    root.extendedTextMessage?.contextInfo ||
    root.imageMessage?.contextInfo ||
    root.videoMessage?.contextInfo ||
    root.documentMessage?.contextInfo ||
    {}

  return ctxInfo.mentionedJid?.[0] || ctxInfo.participant || null
}

function formatFineMessage({ targetJid, amount }) {
  const tag = String(targetJid || '').split('@')[0]
  return [
    '╭─── 〔 ⚖️ 𝐑𝐄𝐆𝐈𝐒𝐓𝐑𝐎 𝐃𝐈 𝐀𝐒𝐀 〕',
    '│',
    `│  👤 *Debitore*  : @${tag}`,
    `│  🪙 *Importo*   : ${amount} monete di Asa`,
    `│  🏷️ *Valuta*    : ${CURRENCY} (simulata)`,
    '│',
    '╰────────────────────',
    '_Ricevuta scherzosa — nessun addebito reale._',
  ].join('\n')
}

function buildPaymentPayload({ text, mentions, amount, ownerJid }) {
  const scaled = amount * 1000
  return {
    requestPaymentMessage: {
      currencyCodeIso4217: CURRENCY,
      amount1000: scaled,
      requestFrom: ownerJid,
      expiryTimestamp: 0,
      amount: {
        value: scaled,
        offset: 1000,
        currencyCode: CURRENCY,
      },
      noteMessage: {
        extendedTextMessage: {
          text,
          contextInfo: { mentionedJid: mentions },
        },
      },
    },
  }
}

async function sendFakePayment(sock, jid, payload, ownerJid) {
  const waMsg = await baileys.generateWAMessageFromContent(jid, payload, {
    userJid: ownerJid,
  })
  return sock.relayMessage(jid, waMsg.message, { messageId: waMsg.key.id })
}

module.exports = [
  {
    nome: 'pay',
    categoria: 'fun',
    desc: 'Emette una multa simulata con card di pagamento finto',
    uso: '@persona [importo]',
    cmd: ['pay'],

    run: async (ctx) => {
      const targetJid = extractTargetJid(ctx.m)
      if (!targetJid) {
        return ctx.reply('Menziona o rispondi a qualcuno: `.pay @persona 50`')
      }

      const amount = parseAmount(ctx.args)
      const mentions = [targetJid]
      const text = formatFineMessage({ targetJid, amount })
      const ownerJid = resolveOwnerJid(ctx.sock)
      const payload = buildPaymentPayload({ text, mentions, amount, ownerJid })

      try {
        await sendFakePayment(ctx.sock, ctx.jid, payload, ownerJid)
      } catch {
        await ctx.sock.sendMessage(ctx.jid, { text, mentions })
      }
    },
  },
]
