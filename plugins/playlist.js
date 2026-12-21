const fs = require('fs')
const path = require('path')
const pino = require('pino')
const { downloadMediaMessage } = require('@itsliaaa/baileys')
const { archivio, numeroDi } = require('../lib')
const config = require('../config')
const st = require('../stile')
const ui = require('../ui')

// ───────── dati: ./dati/playlist.json (ogni utente ha le sue playlist e il suo tema) ─────────
const db = archivio('playlist', { utenti: {} })
const CARTELLA = path.resolve(__dirname, '..', 'immagini', 'playlist')
const fotoDi = (n) => path.join(CARTELLA, n + '.jpg')
const cardDi = (n) => path.join(CARTELLA, n + '-card.jpg')

const MAX_LISTE = 10
const MAX_BRANI = 50

// ───────── tema: tutto quello che l'utente può cambiare ─────────
const STILI = {
  gotico: st.sangue, bold: st.grassetto, mono: st.mono, serif: st.serif,
  maiuscoletto: st.maiuscoletto, normale: (t) => String(t),
}
const CORNICI = ['gotico', 'riquadro', 'minimal', 'sangue', 'nessuna']
const MODI = ['auto', 'nativeflow', 'lista', 'bottoni', 'testo']
const TEMA_BASE = {
  stile: 'gotico', cornice: 'gotico', puntino: '†', freccia: '»',
  firma: null,            // null = firma del bot
  titolo: null,           // null = nome della playlist
  scritta: 'playlist',    // scritta della card sopra il messaggio
  durata: true, artista: true, numeri: true, card: true, profilo: true, nomi: false, formato: 'audio', modo: 'auto',
}
const PRESET = {
  war: { stile: 'gotico', cornice: 'gotico', puntino: '†', freccia: '»' },
  neon: { stile: 'bold', cornice: 'riquadro', puntino: '🎧', freccia: '➜' },
  pulito: { stile: 'normale', cornice: 'minimal', puntino: '•', freccia: '-', card: false },
  notte: { stile: 'maiuscoletto', cornice: 'sangue', puntino: '🌙', freccia: '›' },
}

const tempo = (s) => {
  s = Math.max(0, Math.floor(s || 0))
  const h = Math.floor(s / 3600)
  const mm = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`
}
const pulisci = (t, max) => String(t || '').replace(/[\r\n]+/g, ' ').trim().slice(0, max)
const si = (t) => (/^(on|si|sì|1|attiva|attivo)$/i.test(t) ? true : /^(off|no|0|spegni|spento)$/i.test(t) ? false : null)
const mescola = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]] } return r }

const utente = (ctx) => (db.dati.utenti[numeroDi(ctx.chi)] ||= { attiva: '', liste: {}, tema: {} })
const temaDi = (u) => ({ ...TEMA_BASE, ...u.tema })
const attiva = (u) => u.liste[String(u.attiva || '').toLowerCase()] || null

function creaLista(u, nome) {
  const k = nome.toLowerCase()
  u.liste[k] = u.liste[k] || { nome, brani: [] }
  u.attiva = u.liste[k].nome
  return u.liste[k]
}

// ───────── grafica ─────────
function incornicia(t, titolo, righe) {
  const T = STILI[t.stile](titolo)
  const firma = t.firma === null ? config.stile.firma : t.firma
  const piede = firma ? ['', `_${firma}_`] : []
  let corpo
  if (t.cornice === 'riquadro') {
    corpo = ['╭━━━「 ' + T + ' 」━━━', ...righe.map(r => (r === '' ? '┃' : '┃ ' + r)), '╰━━━━━━━━━━━━━━━━']
  } else if (t.cornice === 'minimal') {
    corpo = [`— ${T} —`, '', ...righe]
  } else if (t.cornice === 'sangue') {
    corpo = ['🩸━━━━━━━━━━━━━━🩸', '  ' + T, '🩸━━━━━━━━━━━━━━🩸', '', ...righe]
  } else if (t.cornice === 'nessuna') {
    corpo = [T, '', ...righe]
  } else {
    corpo = [`༺ ${T} ༻`, '', ...righe]
  }
  return [...corpo, ...piede].join('\n')
}

function render(ctx, u, t, pl, conNomi = true) {
  const S = STILI[t.stile]
  const nome = t.titolo || (pl && pl.nome) || 'playlist'
  const righe = [`${t.puntino} ${S('di')} ${t.freccia} ${pulisci(ctx.m.pushName, 20) || 'tu'}`, '']
  if (!pl || !pl.brani.length) {
    righe.push(`${t.puntino} ${S('vuota')}`, `${t.puntino} ${ctx.prefisso}pl add <canzone>`)
  } else {
    if (conNomi) {
      pl.brani.forEach((b, i) => {
        righe.push(`${t.puntino} ${t.numeri ? (i + 1) + '. ' : ''}*${b.titolo}*${t.artista ? ' — ' + b.artista : ''}${t.durata ? ' ⏱ ' + tempo(b.durata) : ''}`)
      })
    } else {
      righe.push(`${t.puntino} ${S('scegli il brano dal pulsante')}`)
    }
    const tot = pl.brani.reduce((a, b) => a + (b.durata || 0), 0)
    righe.push('', `${t.puntino} ${S('brani')} ${t.freccia} ${pl.brani.length}${t.durata ? ` · ${S('totale')} ${tempo(tot)}` : ''}`)
  }
  return incornicia(t, nome, righe)
}

// la "card" sopra il messaggio: finta citazione con la tua immagine e la tua scritta
function cardFinta(ctx, t, num, extra) {
  const miniatura = fs.existsSync(cardDi(num)) ? fs.readFileSync(cardDi(num)) : (extra || null)
  return {
    key: { remoteJid: ctx.jid, fromMe: false, id: 'ASA' + Date.now(), participant: '0@s.whatsapp.net' },
    message: { locationMessage: { name: STILI[t.stile](t.scritta), ...(miniatura ? { jpegThumbnail: miniatura } : {}) } },
    participant: '0@s.whatsapp.net',
  }
}

// foto profilo di chi scrive il comando (se la nasconde o non ce l'ha, si va avanti senza)
const cacheProfilo = new Map()
async function fotoProfilo(ctx) {
  const k = numeroDi(ctx.chi)
  const c = cacheProfilo.get(k)
  if (c && Date.now() - c.quando < 10 * 60 * 1000) return c.dati
  let dati = null
  try {
    const url = await Promise.race([ctx.sock.profilePictureUrl(ctx.chi, 'image'), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 6000))])
    if (url) {
      dati = { url, thumb: null }
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(8000) })
        const { Jimp } = require('jimp')
        const img = await Jimp.read(Buffer.from(await r.arrayBuffer()))
        img.cover({ w: 300, h: 300 })
        dati.thumb = await img.getBuffer('image/jpeg', { quality: 70 })
      } catch {}
    }
  } catch {}
  cacheProfilo.set(k, { quando: Date.now(), dati })
  return dati
}

// ───────── invio: bottoni, lista o numero, con ripiego automatico ─────────
async function mostra(ctx) {
  const { sock, jid, m, prefisso: p } = ctx
  const u = utente(ctx)
  const t = temaDi(u)
  const pl = attiva(u)
  const num = numeroDi(ctx.chi)
  const brani = pl ? pl.brani : []
  let foto = fs.existsSync(fotoDi(num)) ? fotoDi(num) : null
  let miniaturaProfilo = null
  if (t.profilo) {
    const pr = await fotoProfilo(ctx)
    if (pr) miniaturaProfilo = pr.thumb
  }
  const citata = { quoted: t.card ? cardFinta(ctx, t, num, miniaturaProfilo) : m }
  const semplice = { quoted: m }

  let modo = ui.scegliModo(ctx, t.modo !== 'auto' ? t.modo : undefined)
  if (modo === 'carousel') modo = 'testo'
  if (!brani.length) modo = 'testo'
  const testo = render(ctx, u, t, pl, t.nomi || modo === 'testo')

  const righe = brani.slice(0, 50).map((b, i) => ({
    header: '', title: `${i + 1}. ${b.titolo}`.slice(0, 24), description: `${b.artista} · ${tempo(b.durata)}`.slice(0, 72),
    id: `${p}pl play ${i + 1}`, rowId: `${p}pl play ${i + 1}`,
  }))
  const sezioni = []
  for (let i = 0; i < righe.length; i += 10) sezioni.push({ title: `🎵 ${i + 1}-${Math.min(i + 10, righe.length)}`, rows: righe.slice(i, i + 10) })
  const rapidi = [{ text: '🔀 Mix', id: `${p}pl mix` }, { text: '🎛️ Tema', id: `${p}pl tema` }]
  const firma = t.firma === null ? config.stile.firma : t.firma

  let fotoInviata = false
  const prima = async (forza) => {
    if (!foto || fotoInviata || (!forza && testo.length <= 1020)) return
    await sock.sendMessage(jid, { senzaCanale: true, image: { url: foto } }, citata)
    fotoInviata = true
  }
  const media = () => (foto && testo.length <= 1020 ? { image: { url: foto }, caption: testo } : { text: testo })

  const metodi = {
    nativeflow: async () => { await prima(); return sock.sendMessage(jid, { senzaCanale: true, ...media(), footer: firma, nativeFlow: [{ text: '🎧 Brani', sections: sezioni }, ...rapidi] }, citata) },
    lista: async () => { await prima(true); return sock.sendMessage(jid, { senzaCanale: true, text: testo, footer: firma, title: '🎧 Playlist', buttonText: '▶️ Scegli', sections: sezioni.map(s => ({ title: s.title, rows: s.rows.map(r => ({ title: r.title, description: r.description, rowId: r.rowId })) })) }, citata) },
    bottoni: async () => { await prima(); return sock.sendMessage(jid, { senzaCanale: true, ...media(), footer: firma, buttons: [{ text: '▶️ Play 1', id: `${p}pl play 1` }, ...rapidi] }, citata) },
    testo: async () => { await prima(true); return sock.sendMessage(jid, { senzaCanale: true, text: (modo === 'testo' ? testo : render(ctx, u, t, pl, true)) + (brani.length ? `\n\n_${STILI[t.stile]('rispondi con un numero per ascoltare')}_` : '') }, citata) },
  }

  let inviato = null
  for (const nome of [modo, 'testo']) {
    try { inviato = await metodi[nome](); break } catch (e) { console.log('playlist invio con', nome, 'fallito ->', e.message) }
  }
  if (!inviato) inviato = await sock.sendMessage(jid, { text: testo }, semplice).catch(() => null)
  if (inviato?.key?.id && brani.length) {
    ctx.attendi(inviato.key.id, async (r, c2) => {
      const n = /^\d{1,2}$/.test(String(r).trim()) ? Number(r) : 0
      if (!n || n > brani.length) return false
      await c2.esegui(`pl play ${n}`)
      return true
    })
  }
  return inviato
}

// ───────── foto (copertina) ─────────
async function salvaFoto(ctx, num) {
  const { sock, m, jid, citato } = ctx
  let bers = m
  if (!m.message?.imageMessage && citato?.message?.imageMessage) {
    bers = { key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message }
  }
  if (!bers.message?.imageMessage) return false
  const buffer = await downloadMediaMessage(bers, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
  let grande = buffer
  let piccola = buffer
  try {
    const { Jimp } = require('jimp')
    const a = await Jimp.read(buffer); a.cover({ w: 640, h: 640 }); grande = await a.getBuffer('image/jpeg', { quality: 85 })
    const b = await Jimp.read(buffer); b.cover({ w: 300, h: 300 }); piccola = await b.getBuffer('image/jpeg', { quality: 70 })
  } catch (e) { console.log('playlist: non riesco a ridurre la foto ->', e.message) }
  fs.mkdirSync(CARTELLA, { recursive: true })
  fs.writeFileSync(fotoDi(num), grande)
  fs.writeFileSync(cardDi(num), piccola)
  return true
}

// ───────── .pl tema ─────────
async function comandoTema(ctx, u, args) {
  const p = ctx.prefisso
  const t = temaDi(u)
  const num = numeroDi(ctx.chi)
  const chiave = (args[0] || '').toLowerCase()
  const valore = args.slice(1).join(' ')
  const v = valore.toLowerCase()
  const fatto = async (msg) => { db.salva(); await ctx.ok(msg); await mostra(ctx) }

  if (!chiave) {
    return ctx.reply(incornicia({ ...t, firma: '' }, 'tema', [
      `stile » ${t.stile}  (${Object.keys(STILI).join(', ')})`,
      `cornice » ${t.cornice}  (${CORNICI.join(', ')})`,
      `puntino » ${t.puntino}   freccia » ${t.freccia}`,
      `titolo » ${t.titolo || 'nome della playlist'}`,
      `firma » ${t.firma === null ? 'quella del bot' : t.firma || 'nessuna'}`,
      `durata » ${t.durata ? 'sì' : 'no'}   artista » ${t.artista ? 'sì' : 'no'}   numeri » ${t.numeri ? 'sì' : 'no'}`,
      `card » ${t.card ? 'sì' : 'no'}   scritta » ${t.scritta}   profilo » ${t.profilo ? 'sì' : 'no'}   nomi » ${t.nomi ? 'sì' : 'no'}`,
      `formato » ${t.formato}  (audio, video, mp3)`,
      `modo » ${t.modo}  (${MODI.join(', ')})`,
      `copertina » ${fs.existsSync(fotoDi(num)) ? 'impostata' : 'nessuna'}`,
      '',
      `${p}pl tema preset ${Object.keys(PRESET).join('|')}`,
      `${p}pl tema stile bold`,
      `${p}pl tema cornice riquadro`,
      `${p}pl tema puntino 🔥`,
      `${p}pl tema firma il mio nome`,
      `${p}pl tema durata off`,
      `${p}pl tema scritta le mie hit`,
      `${p}pl tema copertina  (con una foto)`,
      `${p}pl tema reset`,
    ]))
  }

  if (chiave === 'reset') { u.tema = {}; fs.rmSync(fotoDi(num), { force: true }); fs.rmSync(cardDi(num), { force: true }); return fatto('Tema ripristinato.') }
  if (chiave === 'preset') {
    if (!PRESET[v]) return ctx.reply(`Preset disponibili: ${Object.keys(PRESET).join(', ')}`)
    u.tema = { ...u.tema, ...PRESET[v] }
    return fatto(`Preset ${v} applicato.`)
  }
  if (chiave === 'stile') {
    if (!STILI[v]) return ctx.reply(`Stili: ${Object.keys(STILI).join(', ')}`)
    u.tema.stile = v; return fatto('Stile aggiornato.')
  }
  if (chiave === 'cornice') {
    if (!CORNICI.includes(v)) return ctx.reply(`Cornici: ${CORNICI.join(', ')}`)
    u.tema.cornice = v; return fatto('Cornice aggiornata.')
  }
  if (chiave === 'puntino' || chiave === 'freccia') {
    const s = pulisci(valore, 4)
    if (!s) return ctx.reply(`Uso: ${p}pl tema ${chiave} 🔥`)
    u.tema[chiave] = s; return fatto('Simbolo aggiornato.')
  }
  if (chiave === 'firma' || chiave === 'titolo' || chiave === 'scritta') {
    if (!valore) return ctx.reply(`Uso: ${p}pl tema ${chiave} <testo>  (oppure "reset")`)
    if (v === 'reset') delete u.tema[chiave]
    else if (chiave === 'firma' && /^(nessuna|niente|off)$/.test(v)) u.tema.firma = ''
    else u.tema[chiave] = pulisci(valore, chiave === 'firma' ? 40 : 30)
    return fatto('Aggiornato.')
  }
  if (['durata', 'artista', 'numeri', 'card', 'profilo', 'nomi'].includes(chiave)) {
    const b = si(v)
    if (b === null) return ctx.reply(`Uso: ${p}pl tema ${chiave} on|off`)
    u.tema[chiave] = b; return fatto('Aggiornato.')
  }
  if (chiave === 'formato') {
    if (!['audio', 'video', 'mp3'].includes(v)) return ctx.reply('Formati: audio, video, mp3')
    u.tema.formato = v; return fatto('Formato aggiornato.')
  }
  if (chiave === 'modo') {
    if (!MODI.includes(v)) return ctx.reply(`Modi: ${MODI.join(', ')}`)
    u.tema.modo = v; return fatto('Modo aggiornato.')
  }
  if (chiave === 'copertina') {
    if (v === 'reset') { fs.rmSync(fotoDi(num), { force: true }); fs.rmSync(cardDi(num), { force: true }); return fatto('Copertina rimossa.') }
    const ok = await salvaFoto(ctx, num)
    if (!ok) return ctx.reply(`Invia una foto con la didascalia ${p}pl tema copertina, oppure rispondi a una foto.\nPer toglierla: ${p}pl tema copertina reset`)
    return fatto('Copertina aggiornata.')
  }
  return ctx.reply(`Non conosco "${chiave}". Scrivi ${p}pl tema per vedere le opzioni.`)
}

// i brani che arrivano da una card (album, shazam) si cercano su YouTube solo quando li ascolti
async function idDi(b) {
  if (b.id) return b.id
  if (!global.asaSong) throw new Error('song non caricato')
  const s = await global.asaSong.cerca(b.q || `${b.artista} ${b.titolo}`)
  b.id = s.id
  db.salva()
  return b.id
}

// rispondi alla card di .song / .album / .shazam con .pl: aggiunge tutti i brani della card
async function daCard(ctx, u, voci) {
  const pl = attiva(u) || creaLista(u, 'La mia playlist')
  let nuovi = 0
  let doppi = 0
  for (const v of voci) {
    if (pl.brani.length >= MAX_BRANI) break
    const titolo = pulisci(v.titolo, 80) || 'Senza titolo'
    const artista = pulisci(v.artista, 60) || '-'
    const doppio = pl.brani.some(b => (v.id && b.id === v.id) || (b.titolo.toLowerCase() === titolo.toLowerCase() && b.artista.toLowerCase() === artista.toLowerCase()))
    if (doppio) { doppi++; continue }
    pl.brani.push({ id: v.id || null, ...(v.id ? {} : { q: `${artista} ${titolo}` }), titolo, artista, durata: v.durata || 0 })
    nuovi++
  }
  db.salva()
  const fuori = voci.length - nuovi - doppi
  await ctx.ok(`Aggiunti ${nuovi} brani a "${pl.nome}"` + (doppi ? ` (${doppi} già presenti)` : '') + (fuori > 0 ? ` (${fuori} fuori: massimo ${MAX_BRANI})` : ''))
}

const AIUTO = (p) => [
  `${p}pl  » la tua playlist`,
  `${p}pl add <canzone o link>`,
  `rispondi a una card (song, album, shazam) con ${p}pl » aggiunge tutto`,
  `${p}pl del <n>  |  ${p}pl sposta <n> <n>`,
  `${p}pl play <n>  |  ${p}pl mix`,
  `${p}pl crea <nome>  |  ${p}pl usa <nome>`,
  `${p}pl liste  |  ${p}pl rinomina <nome>`,
  `${p}pl elimina <nome>`,
  `${p}pl tema  » personalizza la grafica`,
]

module.exports = {
  nome: 'playlist',
  categoria: 'musica',
  desc: 'Le tue playlist, con grafica personalizzabile',
  uso: 'add|del|play|mix|crea|usa|liste|tema',
  cmd: ['playlist', 'pl'],
  cooldown: 1500,
  timeout: 90000,

  run: async (ctx) => {
    const p = ctx.prefisso
    const u = utente(ctx)
    const sub = (ctx.args[0] || '').toLowerCase()
    const args = ctx.args.slice(1)
    const resto = args.join(' ').trim()
    const t = temaDi(u)
    const S = STILI[t.stile]

    const daRisposta = ctx.citato && global.asaBrani && global.asaBrani.get(ctx.citato.id)
    if (!sub || ((sub === 'add' || sub === 'aggiungi' || sub === '+') && !resto)) {
      if (daRisposta) return daCard(ctx, u, daRisposta)
      if (ctx.citato) return ctx.reply(`Rispondi alla card di ${p}song, ${p}album o ${p}shazam (inviata dopo l'ultimo riavvio del bot).`)
    }
    if (!sub || sub === 'vedi' || sub === 'mostra') return mostra(ctx)
    if (sub === 'tema' || sub === 'grafica') return comandoTema(ctx, u, args)
    if (sub === 'aiuto' || sub === 'help') return ctx.reply(incornicia(t, 'playlist', AIUTO(p)))

    if (sub === 'crea' || sub === 'nuova') {
      const nome = pulisci(resto, 30)
      if (!nome) return ctx.reply(`Uso: ${p}pl crea <nome>`)
      if (!u.liste[nome.toLowerCase()] && Object.keys(u.liste).length >= MAX_LISTE) return ctx.reply(`Puoi avere al massimo ${MAX_LISTE} playlist.`)
      creaLista(u, nome); db.salva()
      await ctx.ok(`Playlist "${nome}" pronta e attiva.`)
      return mostra(ctx)
    }

    if (sub === 'usa' || sub === 'apri') {
      const l = u.liste[resto.toLowerCase()]
      if (!l) return ctx.reply(`Non trovo "${resto}". Scrivi ${p}pl liste.`)
      u.attiva = l.nome; db.salva()
      return mostra(ctx)
    }

    if (sub === 'liste' || sub === 'elenco') {
      const tutte = Object.values(u.liste)
      if (!tutte.length) return ctx.reply(`Non hai ancora playlist: ${p}pl crea <nome>`)
      const attivaId = String(u.attiva || '').toLowerCase()
      return ctx.reply(incornicia(t, 'le tue playlist', tutte.map(l => `${t.puntino} ${l.nome.toLowerCase() === attivaId ? '▶️ ' : ''}*${l.nome}* ${t.freccia} ${l.brani.length}`)))
    }

    if (sub === 'rinomina') {
      const pl = attiva(u); const nome = pulisci(resto, 30)
      if (!pl || !nome) return ctx.reply(`Uso: ${p}pl rinomina <nuovo nome>`)
      if (u.liste[nome.toLowerCase()] && nome.toLowerCase() !== pl.nome.toLowerCase()) return ctx.reply('Hai già una playlist con questo nome.')
      delete u.liste[pl.nome.toLowerCase()]
      pl.nome = nome; u.liste[nome.toLowerCase()] = pl; u.attiva = nome; db.salva()
      return mostra(ctx)
    }

    if (sub === 'elimina') {
      const l = u.liste[(resto || u.attiva || '').toLowerCase()]
      if (!l) return ctx.reply(`Uso: ${p}pl elimina <nome>`)
      if (!(await ctx.conferma(`Eliminare la playlist *${l.nome}* (${l.brani.length} brani)?`))) return ctx.reply('Ok, non tocco niente.')
      delete u.liste[l.nome.toLowerCase()]
      if (String(u.attiva).toLowerCase() === l.nome.toLowerCase()) u.attiva = Object.values(u.liste)[0]?.nome || ''
      db.salva()
      return ctx.ok('Playlist eliminata.')
    }

    if (sub === 'add' || sub === 'aggiungi' || sub === '+') {
      if (!resto) return ctx.reply(`Uso: ${p}pl add <nome canzone o link>`)
      if (!global.asaSong) return ctx.reply('Il comando song non è caricato.')
      ctx.reagisci('🔎')
      let s
      try { s = await global.asaSong.cerca(resto) } catch (e) {
        if (e.code === 'ENOENT') return ctx.reply('Serve yt-dlp: pkg install yt-dlp')
        return ctx.reply('Non ho trovato niente, prova con un altro titolo.')
      }
      const pl = attiva(u) || creaLista(u, 'La mia playlist')
      if (pl.brani.some(b => b.id === s.id)) return ctx.reply(`"${s.titolo}" è già nella playlist.`)
      if (pl.brani.length >= MAX_BRANI) return ctx.reply(`Massimo ${MAX_BRANI} brani per playlist.`)
      pl.brani.push({ id: s.id, titolo: s.titolo, artista: s.artista, durata: s.durata })
      db.salva()
      return ctx.ok(`Aggiunta: ${s.titolo}`)
    }

    const pl = attiva(u)

    if (sub === 'del' || sub === 'rimuovi' || sub === 'togli') {
      const nn = [...new Set(args.map(Number).filter(n => Number.isInteger(n) && pl && n >= 1 && n <= pl.brani.length))].sort((a, b) => b - a)
      if (!nn.length) return ctx.reply(`Uso: ${p}pl del <numero>  (anche più numeri: ${p}pl del 1 4)`)
      for (const n of nn) pl.brani.splice(n - 1, 1)
      db.salva()
      return mostra(ctx)
    }

    if (sub === 'sposta') {
      const a = Number(args[0]); const b = Number(args[1])
      if (!pl || !(a >= 1 && a <= pl.brani.length) || !(b >= 1 && b <= pl.brani.length)) return ctx.reply(`Uso: ${p}pl sposta <da> <a>`)
      const [x] = pl.brani.splice(a - 1, 1)
      pl.brani.splice(b - 1, 0, x)
      db.salva()
      return mostra(ctx)
    }

    if (sub === 'play' || sub === 'ascolta') {
      const n = Number(args[0])
      if (!pl || !(n >= 1 && n <= pl.brani.length)) return ctx.reply(`Uso: ${p}pl play <numero>`)
      let id
      try { id = await idDi(pl.brani[n - 1]) } catch (e) { return ctx.reply('Non trovo questo brano su YouTube, riprova tra poco.') }
      return ctx.esegui(`songdl ${t.formato} ${id}`)
    }

    if (sub === 'mix' || sub === 'random') {
      if (!pl || !pl.brani.length) return ctx.reply('La playlist è vuota.')
      const b = mescola(pl.brani)[0]
      await ctx.reply(`${t.puntino} ${S('mix')} ${t.freccia} ${b.titolo}`)
      let id
      try { id = await idDi(b) } catch (e) { return ctx.reply('Non trovo questo brano su YouTube, riprova tra poco.') }
      return ctx.esegui(`songdl ${t.formato} ${id}`)
    }

    return ctx.reply(incornicia(t, 'playlist', AIUTO(p)))
  },
}
