const dns = require('dns').promises
const net = require('net')

const privato = (ip) => /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::|f[cd]|fe80)/i.test(ip)
const attesa = (ms) => new Promise(r => setTimeout(r, ms))

async function pubblico(host) {
  const ips = await dns.lookup(host, { all: true })
  if (ips.some(x => privato(x.address))) throw new Error('indirizzo privato')
}

async function bloccato(filtro, host) {
  try {
    const r = await fetch(`https://${filtro}.cloudflare-dns.com/dns-query?type=A&name=${host}`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(6000) })
    return ((await r.json()).Answer || []).some(a => a.data === '0.0.0.0')
  } catch { return false }
}

async function visita(inizio) {
  let url = inizio
  for (let i = 0; i < 6; i++) {
    await pubblico(url.hostname)
    const res = await fetch(url, { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) })
    const dove = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && dove) {
      url = new URL(dove, url)
      if (!/^https?:$/.test(url.protocol)) break
      continue
    }
    let html = ''
    if (res.body) for await (const pezzo of res.body) {
      html += Buffer.from(pezzo).toString()
      if (html.length > 200000) break
    }
    const titolo = (html.match(/<title[^>]*>([^<]*)/i)?.[1] || '').trim().slice(0, 80)
    return { url, titolo, stato: res.status }
  }
  return { url, titolo: '', stato: 0 }
}

async function giorni(host) {
  try {
    const dominio = host.split('.').slice(-2).join('.')
    const r = await fetch('https://rdap.org/domain/' + dominio, { signal: AbortSignal.timeout(6000) })
    const data = (await r.json()).events.find(e => e.eventAction === 'registration').eventDate
    return Math.floor((Date.now() - new Date(data)) / 864e5)
  } catch { return null }
}

async function foto(url) {
  const servizio = 'https://s0.wp.com/mshots/v1/' + encodeURIComponent(url) + '?w=1200&h=800'
  for (let i = 0; i < 12; i++) {
    const r = await fetch(servizio, { signal: AbortSignal.timeout(15000) })
    if (r.ok && r.headers.get('content-type')?.includes('jpeg')) return Buffer.from(await r.arrayBuffer())
    await attesa(3000)
  }
  const r = await fetch('https://image.thum.io/get/width/1200/crop/800/noanimate/' + url, { signal: AbortSignal.timeout(30000) })
  if (r.ok && /image\/(jpeg|png)/.test(r.headers.get('content-type') || '')) return Buffer.from(await r.arrayBuffer())
}

module.exports = {
  nome: 'web',
  categoria: 'strumenti',
  desc: 'Foto e controllo di un sito',
  uso: '<link>',
  cmd: ['web'],
  cooldown: 10000,
  timeout: 150000,
  run: async (ctx) => {
    const { sock, m, jid, prefisso } = ctx
    const scritto = ctx.testo.trim().split(/\s+/)[0]
    if (!scritto) return ctx.reply(`Scrivi ${prefisso}web seguito dal link`)
    let link
    try {
      link = new URL(/^https?:\/\//i.test(scritto) ? scritto : 'https://' + scritto)
      if (!link.hostname.includes('.')) throw new Error('link')
    } catch { return ctx.reply('Questo link non è valido.') }
    ctx.reagisci('🔎')

    try {
      await pubblico(link.hostname)
      const sito = await visita(link).catch(e => {
        if (e.message === 'indirizzo privato') throw e
        return { url: link, titolo: '', stato: 0 }
      })
      const host = sito.url.hostname
      const [pericolo, famiglia, eta] = await Promise.all([bloccato('security', host), bloccato('family', host), giorni(host)])

      const avvisi = []
      if (sito.url.protocol !== 'https:') avvisi.push('Connessione non protetta (http)')
      if (net.isIP(host)) avvisi.push('Usa un indirizzo IP invece di un nome')
      if (host.includes('xn--')) avvisi.push('Caratteri strani che possono imitare un altro sito')
      if (link.username) avvisi.push('Il link contiene una @ che può ingannare')
      if (host.replace(/^www\./, '') !== link.hostname.replace(/^www\./, '')) avvisi.push('Ti porta su un sito diverso da quello scritto')
      if (eta !== null && eta < 60) avvisi.push('Dominio creato da poco')
      if (!sito.stato) avvisi.push('Il sito non risponde')

      const voto = pericolo ? '🔴 PERICOLOSO: non aprirlo'
        : avvisi.length ? '🟡 Attenzione, controlla bene'
        : '🟢 Nessun segnale di pericolo'
      const testo = [
        '🌐 *' + host + '*',
        ...(sito.titolo ? ['📄 ' + sito.titolo] : []),
        '', voto,
        ...avvisi.map(a => '• ' + a),
        ...(famiglia && !pericolo ? ['🔞 Sito per adulti: niente anteprima'] : []),
        ...(eta !== null ? ['', '📅 Dominio attivo da ' + (eta > 730 ? Math.floor(eta / 365) + ' anni' : eta + ' giorni')] : []),
        '', '_Il controllo aiuta, ma non garantisce che un sito sia sicuro._',
      ].join('\n')

      let immagine
      if (!pericolo && !famiglia) immagine = await foto(sito.url.href).catch(() => null)
      await sock.sendMessage(jid, { senzaCanale: true, ...(immagine ? { image: immagine, caption: testo } : { text: testo + (pericolo || famiglia ? '' : '\n\n📷 Anteprima non disponibile, riprova tra un minuto.') }) }, { quoted: m })
    } catch (e) {
      console.log('web ->', e.message)
      await ctx.reply('Non riesco a controllare questo sito.')
    }
  },
}
