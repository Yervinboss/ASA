const config = require('./config')

function leggiTesto(m) {
  const x = m.message || {}
  const flow = x.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson
  if (flow) {
    try { return JSON.parse(flow).id || '' } catch { return '' }
  }
  return x.conversation
    || x.extendedTextMessage?.text
    || x.imageMessage?.caption
    || x.videoMessage?.caption
    || x.buttonsResponseMessage?.selectedButtonId
    || x.listResponseMessage?.singleSelectReply?.selectedRowId
    || x.templateButtonReplyMessage?.selectedId
    || ''
}

const SENZA_CANALE = ['react', 'delete', 'edit', 'pin', 'forward', 'pollUpdate', 'groupStatus']

function applicaCanale(sock) {
  const c = config.canale
  if (!c || !c.jid) return
  const originale = sock.sendMessage.bind(sock)
  sock.sendMessage = (jid, content, opts) => {
    if (content && !jid.endsWith('@newsletter') && !SENZA_CANALE.some(k => k in content)) {
      content = {
        ...content,
        contextInfo: {
          ...(content.contextInfo || {}),
          forwardingScore: 1,
          isForwarded: true,
          forwardedNewsletterMessageInfo: {
            newsletterJid: c.jid,
            newsletterName: c.nome,
            serverMessageId: c.msgId || 100,
          },
        },
      }
    }
    return originale(jid, content, opts)
  }
}

module.exports = { leggiTesto, applicaCanale }
