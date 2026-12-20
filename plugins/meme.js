const { bersagli, numeroDi } = require('../lib')
const { sangue } = require('../stile')

const sorteggia = (a) => a[Math.floor(Math.random() * a.length)]

// ogni misuratore: comando, scritta e tre frasi (percentuale bassa, media, alta)
const MISURATORI = [
  { cmd: ['gay'], titolo: 'gay', frasi: [
    'il contratto non ti ha ancora scelto',
    'il diavolo ha qualche sospetto',
    'il contratto e firmato col glitter' ] },
  { cmd: ['lesbica', 'lesbo'], titolo: 'lesbica', frasi: [
    'ancora nessun segnale dall inferno',
    'il diavolo prende appunti',
    'l inferno ti ha gia dato la tessera' ] },
  { cmd: ['alcolizzato', 'ubriaco'], titolo: 'alcolizzato', frasi: [
    'il bicchiere e ancora mezzo pieno',
    'il sangue sta diventando vino',
    'nel tuo sangue c e piu vino che sangue' ] },
  { cmd: ['sobrio'], titolo: 'sobrio', frasi: [
    'il bar ti conosce per nome',
    'a meta strada tra il tempio e la taverna',
    'lucido come una lama appena affilata' ] },
  { cmd: ['fortunato'], titolo: 'fortunato', frasi: [
    'oggi il diavolo ti volta le spalle',
    'ne la sorte ne il contratto ti odiano',
    'perfino il diavolo ti invidia' ] },
  { cmd: ['sfigato'], titolo: 'sfigato', frasi: [
    'ti salvi per un soffio',
    'la sfortuna ti segue a distanza',
    'il contratto ti ha scelto per sbaglio' ] },
  { cmd: ['ricco'], titolo: 'ricco', frasi: [
    'le tasche contano solo ragnatele',
    'il portafoglio respira ancora',
    'dormi su un mucchio di monete maledette' ] },
  { cmd: ['pazzo', 'matto'], titolo: 'pazzo', frasi: [
    'sei fin troppo normale per questa guerra',
    'una vite allentata, niente di grave',
    'perfino il diavolo si tiene a distanza' ] },
  { cmd: ['bello'], titolo: 'bello', frasi: [
    'hai una bella personalita, dicono',
    'niente male, il diavolo ti guarda due volte',
    'bellezza da contratto: nessuno puo rifiutare' ] },
  { cmd: ['nerd'], titolo: 'nerd', frasi: [
    'la tastiera ti guarda con diffidenza',
    'sai dove stanno i manuali',
    'vivi dentro il terminale' ] },
]

const barra = (p) => '█'.repeat(Math.round(p / 10)) + '░'.repeat(10 - Math.round(p / 10))

module.exports = MISURATORI.map(x => ({
  nome: x.cmd[0],
  categoria: 'fun',
  desc: `Misura quanto sei ${x.titolo} (per ridere)`,
  uso: '@utente  |  rispondi a un messaggio',
  cmd: x.cmd,
  cooldown: 3000,

  run: async ({ m, args, chi, reply }) => {
    const bers = bersagli(m, args)
    const chiave = bers[0] || chi
    const p = Math.floor(Math.random() * 101)
    const frase = x.frasi[p < 34 ? 0 : p < 67 ? 1 : 2]

    return reply([
      `༺ ${sangue(x.titolo)} ༻`,
      '',
      `† @${numeroDi(chiave)} » *${p}%*`,
      `† ${barra(p)}`,
      '',
      `🩸 ${sangue(frase)}`,
    ].join('\n'), { mentions: [chiave] })
  },
}))
