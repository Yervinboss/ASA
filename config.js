module.exports = {
  nome: 'Asa',
  prefisso: '.',
  sessione: 'sessione',
  // numeri o LID dei proprietari (ne puoi mettere quanti vuoi)
  owner: ['12786855841877@lid'],
  canale: { link: 'https://whatsapp.com/channel/0029Vb9Tp7oIiRorOxxJnj1q', jid: '120363430057616481@newsletter', nome: 'Asa' },

  // categorie del menu: l'id deve combaciare con "categoria" nei plugin
  categorie: [
    { id: 'giochi', icona: '⚔️', titolo: 'Guerra' },
    { id: 'games', icona: '🕹️', titolo: 'Games' },
    { id: 'strumenti', icona: '🛠️', titolo: 'Strumenti' },
    { id: 'gruppo', icona: '👥', titolo: 'Gruppo' },
    { id: 'canale', icona: '📢', titolo: 'Canale' },
  ],

  ui: {
    // Come vengono mostrati bottoni, liste e card su ogni dispositivo.
    //   nativeflow = bottoni + lista a tendina (Android)
    //   template   = bottoni "classici", max 3 (iPhone e WhatsApp Web/Desktop)
    //   bottoni    = bottoni vecchio stile
    //   lista      = lista WhatsApp (solo chat privata)
    //   carousel   = card scorrevoli
    //   testo      = solo testo, si risponde con il numero (funziona ovunque)
    // Se un invio fallisce si scende da solo al testo.
    // Chi vuole cambiare formato può usare .modo (ognuno il suo).
    formato: { android: 'nativeflow', ios: 'template', web: 'template', desktop: 'template', altro: 'testo' },
    // dispositivi che ricevono tabelle e codice colorato ("rich response"); aggiungi 'ios' se sul tuo si vedono
    richResponse: ['android'],
  },

  menu: {
    immagine: 'immagini/menu.jpg',
    immagineSeparata: true,   // true = prima manda la foto, poi il menu con i bottoni
    sottotitolo: 'war devil',
    modo: 'lista',
    modoAltri: 'lista',
    citazione: '« Ogni guerra comincia con un contratto. »',
    // categorie che diventano bottoni nel menu "template" (iPhone): al massimo 3
    rapidiTemplate: ['giochi', 'strumenti', 'gruppo'],
  },

  bot: {
    online: false,        // true = risulta sempre online (le notifiche sul telefono non arrivano)
    ignoraVecchi: 60,     // ignora messaggi più vecchi di N secondi (0 = non ignorare)
    cooldown: 1500,       // ms tra un comando e l'altro per lo stesso utente
    reazioni: true,       // ✅ / ❌ sul messaggio del comando
    scrivendo: true,      // mostra "sta scrivendo..."
    leggi: false,         // segna i messaggi come letti
  },

  stile: {
    firma: '⚔️ Asa',
    errore: 'Hai sbagliato qualcosa. Riprova.',
  },
}

module.exports.creatori = [...module.exports.owner]
try { module.exports.owner.push(...require('./dati/owner.json')) } catch {}
