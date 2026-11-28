// I diavoli collezionabili di Asa: si evocano con .evoca e danno un bonus nei duelli

const RARITA = {
  comune:      { nome: 'Comune',      icona: '⚪', peso: 55, atk: 2,  frase: 'Un debole sussurro risponde...' },
  raro:        { nome: 'Raro',        icona: '🔵', peso: 28, atk: 5,  frase: 'Una presenza inquietante si avvicina...' },
  epico:       { nome: 'Epico',       icona: '🟣', peso: 11, atk: 9,  frase: "L'aria si fa pesante. Qualcosa di antico ti guarda..." },
  leggendario: { nome: 'Leggendario', icona: '🟠', peso: 5,  atk: 14, frase: 'LA TERRA TREMA! Un diavolo enorme sta salendo!' },
  mitico:      { nome: 'Mitico',      icona: '🔴', peso: 1,  atk: 22, frase: 'IL CIELO SI SPACCA IN DUE!!!' },
}
const ORDINE = ['mitico', 'leggendario', 'epico', 'raro', 'comune']

const DIAVOLI = [
  { id: 'fame',     nome: 'Diavolo della Fame',     corto: 'Fame',     rar: 'comune',      mossa: 'divora ogni difesa' },
  { id: 'sonno',    nome: 'Diavolo del Sonno',      corto: 'Sonno',    rar: 'comune',      mossa: 'addormenta il nemico' },
  { id: 'polvere',  nome: 'Diavolo della Polvere',  corto: 'Polvere',  rar: 'comune',      mossa: 'riduce tutto in cenere' },
  { id: 'silenzio', nome: 'Diavolo del Silenzio',   corto: 'Silenzio', rar: 'comune',      mossa: 'zittisce ogni paura' },
  { id: 'paura',    nome: 'Diavolo della Paura',    corto: 'Paura',    rar: 'raro',        mossa: 'terrorizza chi lo guarda' },
  { id: 'sangue',   nome: 'Diavolo del Sangue',     corto: 'Sangue',   rar: 'raro',        mossa: 'trasforma le ferite in armi' },
  { id: 'ghiaccio', nome: 'Diavolo del Ghiaccio',   corto: 'Ghiaccio', rar: 'raro',        mossa: 'congela il campo di battaglia' },
  { id: 'specchio', nome: 'Diavolo dello Specchio', corto: 'Specchio', rar: 'raro',        mossa: 'rimanda il colpo al nemico' },
  { id: 'pistola',  nome: 'Diavolo della Pistola',  corto: 'Pistola',  rar: 'epico',       mossa: 'non sbaglia mai bersaglio' },
  { id: 'veleno',   nome: 'Diavolo del Veleno',     corto: 'Veleno',   rar: 'epico',       mossa: 'ogni graffio e una condanna' },
  { id: 'tempesta', nome: 'Diavolo della Tempesta', corto: 'Tempesta', rar: 'epico',       mossa: 'scatena il cielo sul nemico' },
  { id: 'morte',    nome: 'Diavolo della Morte',    corto: 'Morte',    rar: 'leggendario', mossa: 'chiude ogni duello' },
  { id: 'tempo',    nome: 'Diavolo del Tempo',      corto: 'Tempo',    rar: 'leggendario', mossa: 'colpisce prima di essere visto' },
  { id: 'inferno',  nome: "Diavolo dell'Inferno",   corto: 'Inferno',  rar: 'leggendario', mossa: 'brucia anche le ombre' },
  { id: 'guerra',   nome: 'Asa, il Diavolo della Guerra', corto: 'Asa - Guerra', rar: 'mitico', mossa: 'ogni guerra comincia con lui' },
]

// estrae un diavolo a caso, pesando la rarità
function estrai() {
  let x = Math.random() * Object.values(RARITA).reduce((s, r) => s + r.peso, 0)
  let rar = 'comune'
  for (const [k, r] of Object.entries(RARITA)) {
    x -= r.peso
    if (x < 0) { rar = k; break }
  }
  const pool = DIAVOLI.filter(d => d.rar === rar)
  return pool[Math.floor(Math.random() * pool.length)]
}

const trova = (id) => DIAVOLI.find(d => d.id === id)

// attacco = bonus della rarità + 2 per ogni copia in più
const attacco = (d, copie) => RARITA[d.rar].atk + Math.max(0, copie - 1) * 2

// il diavolo equipaggiato di un utente (o null)
function attivoDi(u) {
  const d = u && u.attivo && trova(u.attivo)
  const copie = d ? (u.diavoli && u.diavoli[d.id]) || 0 : 0
  if (!d || !copie) return null
  return { diavolo: d, rar: RARITA[d.rar], atk: attacco(d, copie), copie }
}

module.exports = { RARITA, ORDINE, DIAVOLI, estrai, trova, attacco, attivoDi }
