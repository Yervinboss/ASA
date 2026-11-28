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
    { id: 'musica', icona: '🎵', titolo: 'Musica' },
    { id: 'strumenti', icona: '🛠️', titolo: 'Strumenti' },
    { id: 'gruppo', icona: '👥', titolo: 'Gruppo' },
    { id: 'canale', icona: '📢', titolo: 'Canale' },
  ],

  menu: {
    // auto | nativeflow | lista | bottoni | carousel | testo
    modo: 'auto',
    // modo usato in auto quando il dispositivo NON è Android
    modoAltri: 'testo',
    immagine: 'immagini/menu.jpg',
    immagineSeparata: true,   // true = prima manda la foto, poi il menu con i bottoni
    sottotitolo: 'war devil',
    citazione: '« Ogni guerra comincia con un contratto. »',
  },

  bot: {
    online: false,        // true = risulta sempre online (le notifiche sul telefono non arrivano)
    ignoraVecchi: 60,     // ignora messaggi più vecchi di N secondi (0 = non ignorare)
    cooldown: 1500,       // ms tra un comando e l'altro per lo stesso utente
    reazioni: true,       // ✅ / ❌ sul messaggio del comando
    scrivendo: true,      // mostra "sta scrivendo..."
    leggi: false,         // segna i messaggi come letti
    soloAndroid: true,    // bottoni/rich response solo su Android (su iOS spesso non si vedono)
  },

  stile: {
    firma: '⚔️ Asa',
    errore: 'Hai sbagliato qualcosa. Riprova.',
  },
}
