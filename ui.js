const fs = require('fs')
const path = require('path')
const config = require('./config')
const { sangue, maiuscoletto, intestazione, riquadro, frase } = require('./stile')
const { durata, numeroDi } = require('./lib')

const T = '`'.repeat(3)
const NUM = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣']
const MODI = ['nativeflow', 'lista', 'bottoni', 'carousel', 'testo']
const avvio = Date.now()

const pre = () => config.prefisso
const visibili = (plugins) => [...new Set(plugins.values())].filter(x => x.categoria && !x.nascosto && !x._nascostoMenu)
const comandiDi = (plugins, id) => visibili(plugins).filter(x => x.categoria === id)
const percorsoImmagine = () => path.resolve(__dirname, config.menu.immagine)
const immagine = () => (fs.existsSync(percorsoImmagine()) ? percorsoImmagine() : null)
const percorsoCategoria = (id) => path.resolve(__dirname, 'immagini', 'categorie', id + '.jpg')
const immagineCategoria = (id) => (fs.existsSync(percorsoCategoria(id)) ? percorsoCategoria(id) : null)

function trovaCategoria(t) {
  const x = String(t || '').toLowerCase().trim()
  return config.categorie.find((c, i) => String(i + 1) === x || c.id === x || c.titolo.toLowerCase() === x)
}

// modo del menu: richiesto a mano > config > automatico in base al dispositivo
function daFormato(ctx) {
  const f = (config.ui && config.ui.formato || {})[ctx.disp]
  const modo = f === 'template' ? 'bottoni' : f
  if (MODI.includes(modo)) return modo
  return ctx.disp === 'android' ? 'nativeflow' : config.menu.modoAltri
}

function scegliModo(ctx, forzato) {
  if (MODI.includes(forzato)) return forzato
  const mio = ctx.stato && ctx.stato.modi && ctx.stato.modi[numeroDi(ctx.chi)]
  if (MODI.includes(mio)) return mio
  let modo = config.menu.modo === 'auto' ? daFormato(ctx) : config.menu.modo
  // la lista WhatsApp classica nei gruppi spesso non si vede: lì uso il formato del dispositivo
  if (modo === 'lista' && ctx.gruppo) modo = daFormato(ctx) === 'lista' ? 'testo' : daFormato(ctx)
  return modo
}

// ───────── testi ─────────

function schermata(ctx, aiuto) {
  const { m, plugins, chi } = ctx
  const num = numeroDi(chi)
  const nome = m.pushName || 'Guerriero'
  const rif = aiuto === 'bottone' ? nome : '@' + num
  const totale = visibili(plugins).length
  const blocchi = config.categorie.map(c => {
    const lista = comandiDi(plugins, c.id)
    const righe = lista.length ? lista.map(x => `🩸 ${pre()}${x.cmd[0]}`) : [`🩸 ${maiuscoletto('in arrivo')}`]
    return riquadro(c.icona, c.titolo, righe, c.id)
  })
  const suggerimento = aiuto === 'bottone'
    ? 'tocca il pulsante qui sotto per le categorie'
    : `scrivi ${pre()}menu <categoria> per i dettagli`
  return [
    intestazione('⚔️', config.nome + ' · ' + config.menu.sottotitolo),
    '',
    `Saluti, ${rif}! 🪚`,
    '',
    `──➤ ⛓️ *${sangue('CONTRATTISTA')}*`,
    `✧ *Nome* : ${nome}`,
    `✧ *Tag* : ${rif}`,
    `✧ *Prefisso* : ${pre()}`,
    `✧ *Comandi* : ${totale}`,
    `✧ *Attiva da* : ${durata(Date.now() - avvio)}`,
    '',
    ...(aiuto === 'bottone' ? [] : [blocchi.join('\n\n'), '']),
    `_${frase()}_`,
    "",
    `_${maiuscoletto(suggerimento)}_`,
    config.stile.firma,
  ].join('\n')
}

function righeCategoria(cat, plugins) {
  const lista = comandiDi(plugins, cat.id)
  const righe = lista.length
    ? lista.map(x => `🩸 ${pre()}${x.cmd[0]}${x.uso ? ' ' + x.uso : ''}`)
    : ['🩸 ' + maiuscoletto('in arrivo')]
  return riquadro(cat.icona, cat.titolo, righe, cat.id).split('\n')
}

function testoCategoria(cat, plugins) {
  return [intestazione(cat.icona, cat.titolo, cat.id), '', ...righeCategoria(cat, plugins), '', `${pre()}menu ${maiuscoletto('per tornare indietro')}`, config.stile.firma].join('\n')
}

// ───────── sezioni per liste e bottoni ─────────

function sezioniCategorie(plugins) {
  const scorciatoie = ['ping', 'info', 'canale']
    .filter(c => plugins.has(c))
    .map(c => ({ header: '', title: pre() + c, description: plugins.get(c).desc || '', id: pre() + c }))
  const sezioni = [{
    title: '📜 Categorie',
    rows: config.categorie.map(c => {
      const n = comandiDi(plugins, c.id).length
      return { header: '', title: `${c.icona} ${c.titolo}`, description: n ? `${n} comandi` : 'In arrivo', id: `${pre()}menu ${c.id}` }
    }),
  }]
  if (scorciatoie.length) sezioni.push({ title: '⚡ Scorciatoie', rows: scorciatoie })
  return sezioni
}

// WhatsApp accetta poche righe per sezione: le divido a blocchi da 10
function sezioniComandi(cat, lista) {
  const righe = lista.map(x => ({ header: '', title: pre() + x.cmd[0], description: x.desc || '', id: pre() + x.cmd[0] }))
  const sezioni = []
  for (let i = 0; i < righe.length; i += 10) {
    const n = righe.length > 10 ? ' ' + (i / 10 + 1) : ''
    sezioni.push({ title: `${cat.icona} ${cat.titolo}${n}`, rows: righe.slice(i, i + 10) })
  }
  return sezioni
}

// stesse sezioni ma nel formato del messaggio "lista" classico (rowId al posto di id)
const perLista = (sezioni) => sezioni.map(s => ({
  title: s.title,
  rows: s.rows.map(r => ({ title: r.title, description: r.description, rowId: r.id })),
}))

// ───────── invio con fallback ─────────

async function provaInvio(tentativi, timeout = 25000) {
  for (const [nome, invia] of tentativi) {
    let timer
    try {
      const r = await Promise.race([
        invia(),
        new Promise((_, no) => { timer = setTimeout(() => no(new Error('timeout dopo ' + timeout / 1000 + 's')), timeout) }),
      ])
      return r
    } catch (e) {
      console.log('Invio fallito con', nome, '->', e.message)
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}

async function inviaMenu(ctx, forzato) {
  const { sock, jid, m, plugins, chi } = ctx
  const modo = scegliModo(ctx, forzato)
  const img = immagine()
  const sezioni = sezioniCategorie(plugins)
  // immagine separata: prima la foto da sola, poi il menu con i bottoni
  const separata = !!img && config.menu.immagineSeparata !== false
  let fotoInviata = false
  const prima = async () => {
    if (!separata || fotoInviata) return
    await sock.sendMessage(jid, { senzaCanale: true, image: { url: img } }, citata)
    fotoInviata = true
  }
  const media = (t) => (img && !separata && !fotoInviata ? { image: { url: img }, caption: t } : { text: t })
  const conBottone = schermata(ctx, 'bottone')
  const conNumero = schermata(ctx, 'numero')
  const citata = { quoted: m }
  const rapidi = [
    ...(config.canale.link ? [{ text: '📢 Canale', url: config.canale.link }] : []),
    ...(plugins.has('ping') ? [{ text: '🏓 Ping', id: pre() + 'ping' }] : []),
  ]

  const metodi = {
    nativeflow: async () => { await prima(); return sock.sendMessage(jid, { senzaCanale: true,
      ...media(conBottone), mentions: [chi], footer: config.stile.firma,
      nativeFlow: [{ text: '📜 Categorie', sections: sezioni }, ...rapidi],
    }, citata) },

    lista: async () => {
      await prima()
      return sock.sendMessage(jid, { senzaCanale: true,
        text: conBottone, mentions: [chi], footer: config.stile.firma,
        title: `⚔️ ${config.nome}`, buttonText: '📜 Categorie', sections: perLista(sezioni),
      }, citata)
    },

    bottoni: async () => { await prima(); return sock.sendMessage(jid, { senzaCanale: true,
      ...media(conBottone), mentions: [chi], footer: config.stile.firma,
      buttons: [{ text: '📜 Categorie', sections: sezioni }, ...(plugins.has('ping') ? [{ text: '🏓 Ping', id: pre() + 'ping' }] : [])],
    }, citata) },

    carousel: () => sock.sendMessage(jid, { senzaCanale: true,
      text: conBottone, mentions: [chi], footer: config.stile.firma,
      cards: config.categorie.slice(0, 10).map(c => ({
        ...(img ? { image: { url: img } } : {}),
        caption: `${c.icona} *${sangue(c.titolo.toUpperCase())}*\n_${comandiDi(plugins, c.id).length || 'presto'} comandi_`,
        footer: config.stile.firma,
        nativeFlow: [{ text: `📂 Apri ${c.titolo}`, id: `${pre()}menu ${c.id}` }],
      })),
    }, citata),

    // iPhone: prima la foto, poi il menu in testo (così il testo porta il "Visualizza canale" in fondo)
    testo: async () => { await prima(); return sock.sendMessage(jid, { senzaCanale: true, ...media(conNumero), mentions: [chi] }, citata) },
  }

  const tentativi = [[modo, metodi[modo]]]
  if (modo !== 'testo') tentativi.push(['testo', metodi.testo])
  tentativi.push(['solo testo', () => sock.sendMessage(jid, { senzaCanale: true, text: conNumero, mentions: [chi] }, citata)])

  const inviato = await provaInvio(tentativi)
  if (inviato?.key?.id) {
    // chi risponde con il numero (o il nome) della categoria la apre
    ctx.attendi(inviato.key.id, async (risposta, nuovo) => {
      const cat = trovaCategoria(risposta)
      if (!cat) return false
      await inviaCategoria(nuovo, cat)
      return true
    })
  }
  return inviato
}

async function inviaCategoria(ctx, cat) {
  const { sock, jid, m, plugins } = ctx
  const testo = testoCategoria(cat, plugins)
  const citata = { quoted: m }
  const imgCat = immagineCategoria(cat.id)
  const tentativi = []
  // foto e elenco in un solo messaggio; se la didascalia è troppo lunga, due messaggi
  if (imgCat && testo.length <= 1020) {
    tentativi.push(['foto con elenco', () => sock.sendMessage(jid, { senzaCanale: true, image: { url: imgCat }, caption: testo }, citata)])
  } else if (imgCat) {
    tentativi.push(['foto e poi elenco', async () => {
      await sock.sendMessage(jid, { senzaCanale: true, image: { url: imgCat }, caption: cat.icona + ' ' + cat.titolo }, citata)
      return sock.sendMessage(jid, { senzaCanale: true, text: testo }, citata)
    }])
  }
  tentativi.push(['testo', () => sock.sendMessage(jid, { senzaCanale: true, text: testo }, citata)])
  return provaInvio(tentativi)
}

// tabella con tutti i comandi (rich response), se non supportata manda il testo
async function inviaTutti(ctx) {
  const righe = []
  for (const c of config.categorie) {
    for (const x of comandiDi(ctx.plugins, c.id)) righe.push([pre() + x.cmd[0], c.titolo, x.desc || '-'])
  }
  const riserva = config.categorie.map(c => righeCategoria(c, ctx.plugins).join('\n')).join('\n\n')
  return ctx.speciale({
    disclaimerText: config.stile.firma,
    richResponse: [
      { text: `Tutti i comandi di ${config.nome}` },
      { title: 'Comandi', table: [{ isHeading: true, items: ['Comando', 'Categoria', 'Descrizione'] }, ...righe.map(items => ({ isHeading: false, items }))] },
    ],
  }, riserva)
}

module.exports = {
  MODI, percorsoImmagine, percorsoCategoria, trovaCategoria, scegliModo, comandiDi,
  inviaMenu, inviaCategoria, inviaTutti,
}
