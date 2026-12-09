import { PrismaClient } from '@prisma/client'
import { scryptSync, randomBytes } from 'crypto'
const db = new PrismaClient()
function hash(p:string){const s=randomBytes(16).toString('hex');return `${s}:${scryptSync(p,s,64).toString('hex')}`}
async function main() {
  if (await db.user.count()===0) { await db.user.create({data:{name:'Mario Rossi',email:'demo@itts-belluzzi.it',passwordHash:hash('demo1234')}}); console.log('Demo user: demo@itts-belluzzi.it / demo1234') }
  if (await db.event.count()>0) { console.log('Eventi già presenti'); return }
  const t=new Date(),y=t.getFullYear(),m=t.getMonth(),d=(n:number)=>new Date(y,m,n)
  const seed=[
    {title:'Convocazione Collegio Docenti',num:'64',start:d(12),end:null,cat:'riunione',audience:'docenti',desc:'Ordine del giorno: approvazione verbali, PTOF, progetti PCTO.\nOre 15:00 – Aula Magna.',link:'',needsSign:true},
    {title:'Assemblea di istituto studenti',num:'65',start:d(17),end:null,cat:'studenti',audience:'studenti',desc:'Assemblea – ore 8:30 in palestra.',link:'',needsSign:false},
    {title:'Scrutini intermedi – proposte di voto',num:'66',start:d(24),end:null,cat:'scadenza',audience:'docenti',desc:'Inserire proposte di voto entro le 18:00.',link:'',needsSign:true},
    {title:'Uscita didattica – Museo della Scienza',num:'67',start:d(19),end:d(20),cat:'studenti',audience:'tutti',desc:'Classi 3A e 3B. Partenza ore 7:45.',link:'',needsSign:true},
    {title:'Circolare: aggiornamento sicurezza',num:'68',start:d(5),end:null,cat:'circolare',audience:'docenti',desc:'Prendere visione delle nuove procedure di evacuazione.',link:'',needsSign:true},
    {title:'Ricevimento generale genitori',num:'69',start:d(30),end:null,cat:'docenti',audience:'docenti',desc:'Dalle 15:00 alle 18:00.',link:'',needsSign:false},
  ]
  for(const s of seed) await db.event.create({data:s})
  console.log(`Seed: ${seed.length} eventi`)
}
main().catch(e=>{console.error(e);process.exit(1)}).finally(()=>db.$disconnect())
