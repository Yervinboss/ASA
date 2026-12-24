const LINGUE = ['it', 'en', 'es', 'fr', 'de', 'pt', 'ru', 'ja', 'ko', 'zh', 'ar', 'ro', 'sq', 'uk', 'pl', 'tr', 'nl', 'hi']

async function traduci(testo, lingua) {
  const res = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${lingua}&dt=t`, {
    method: 'POST',
    body: new URLSearchParams({ q: testo }),
  })
  if (!res.ok) throw new Error('errore ' + res.status)
  const d = await res.json()
  return { testo: d[0].map(x => x[0]).join(''), da: d[2] }
}

module.exports = [
  {
    nome: 'traduci',
    categoria: 'strumenti',
    desc: 'Traduce un messaggio',
    uso: 'rispondi a un messaggio (lingua facoltativa: en, es, fr...)',
    cmd: ['traduci', 'traduce'],
    cooldown: 3000,
    run: async (ctx) => {
      const { sock, m, jid } = ctx
      const argomenti = sock.asa.testoDi(m).trim().replace(/^\S+\s*/, '')
      const info = Object.values(m.message || {}).find(v => v && v.contextInfo)?.contextInfo || {}
      let q = info.quotedMessage || {}
      q = q.ephemeralMessage?.message || q.viewOnceMessage?.message || q.viewOnceMessageV2?.message || q
      let originale = q.conversation || q.extendedTextMessage?.text || q.imageMessage?.caption || q.videoMessage?.caption

      let lingua = 'it'
      const [primo = ''] = argomenti.split(/\s+/)
      const scelta = LINGUE.includes(primo.toLowerCase())
      if (scelta) lingua = primo.toLowerCase()
      if (!originale) originale = scelta ? argomenti.slice(primo.length).trim() : argomenti
      if (!originale) return ctx.reply('Rispondi a un messaggio con .traduci')

      try {
        const pezzi = originale.match(/[\s\S]{1,1500}(?=\s|$)|[\s\S]{1,1500}/g)
        let finale = '', da = ''
        for (const p of pezzi) {
          const r = await traduci(p, lingua)
          finale += r.testo
          da = da || r.da
        }
        await sock.sendMessage(jid, { senzaCanale: true, text: `🌍 ${da} → ${lingua}\n\n${finale}` }, { quoted: m })
      } catch (e) {
        console.log('traduci ->', e.message)
        await ctx.reply('Traduzione non riuscita, riprova tra poco.')
      }
    },
  },
]
