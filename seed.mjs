// Fictitious records for a new demo database. Dates follow Abidjan time (UTC).
const now = new Date()
const day = (offset, date = 1) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, date)).toISOString().slice(0,10)
const agency = [{
  id: 1, name: 'Lagune Immobilier', agent: 'Aminata Koné',
  address: 'Rue des Flamboyants, Cocody, Abidjan', phone: '+225 27 00 00 00 00',
  email: 'agence@lagune.example', license: 'DÉMO'
}]
const tenants = [
  'Nadia Ahoussou','Yao Kouassi','Irène Bamba','Alain Koffi','Mariam Ouattara',
  'Jean Assi','Salimata Soro','Régis N’Dri','Awa Traoré','Emmanuel Gnago',
  'Inès Yapi','Kader Coulibaly','Fatima Bakayoko','Lionel N’Guessan','Grâce Gnahoré',
  'Ibrahim Touré','Aya Konan','Serge Kouamé','Fatou Diabaté','Marc Tanoh',
  'Karim Sanogo','Estelle Adou','Wilfried Guei','Nina Aké','Paul Kouadio','Sarah Méité'
]
const owners = [
  'Florence N’Da','Issa Doumbia','Lucien Bédié','Marie Gnamien',
  'Souleymane Camara','Béatrice Kacou','Patrice Anoh','Rose Yoboué'
]
const prospects = ['David Aka','Sylvie Tano','Hervé Boli','Nadège Yao']
const contacts = [...tenants,...owners,...prospects].map((name,i) => ({
  id:i+1, name,
  role:i < tenants.length ? 'Locataire' : i < tenants.length+owners.length ? 'Propriétaire' : 'Prospect',
  phone:'+225 ' + ['07','05','01'][i%3] + ' 00 00 00 ' + String(i+1).padStart(2,'0'),
  email:name.normalize('NFD').replace(/[\u0300-\u036f’]/g,'').toLowerCase().replace(' ','.') + '@example.com',
  address:'Abidjan, Côte d’Ivoire'
}))
const properties = [
  ['Les Palmiers A2','Cocody, Riviera 3',3,85,250],
  ['Villa Azur','Bingerville, Feh Kessé',5,210,425,'Villa'],
  ['Résidence Eden B4','Marcory, Résidentiel',2,65,220],
  ['Les Oliviers 12','Yopougon, Maroc',3,80,140],
  ['Studio Ébène','Angré, 8ᵉ tranche',1,32,110,'Studio'],
  ['Les Hibiscus 03','Treichville, Avenue 16',2,60,125],
  ['Villa Harmonie','Songon, Kassemblé',4,130,195,'Villa'],
  ['Riviera Parc A1','Cocody, Riviera Golf',4,128,380],
  ['Résidence Akwaba','Abobo, Belleville',2,55,85],
  ['Les Acacias 05','Koumassi, Remblais',3,78,135],
  ['Villa Horizon','Port-Bouët, Gonzagueville',4,155,215,'Villa'],
  ['Le Jardin B3','Cocody, Mermoz',3,95,275],
  ['Résidence Soleil','Attécoubé, Agban',2,52,90],
  ['Studio Lagune','Plateau, Avenue Chardy',1,42,185,'Studio'],
  ['Les Perles C1','Marcory, Zone 4',3,102,350],
  ['Villa Orchidée','Cocody, Danga',5,240,550,'Villa'],
  ['Résidence Naya','Yopougon, Niangon',3,84,150],
  ['Les Jardins A3','Cocody, Deux Plateaux',3,98,250],
  ['Résidence Ivoire','Bingerville, Akandjé',3,87,180],
  ['Studio Lagon','Marcory, Anoumabo',1,30,80,'Studio'],
  ['Les Flamboyants','Yopougon, Toits Rouges',2,64,105],
  ['Villa Serena','Angré, Château',4,165,300,'Villa'],
  ['Résidence Émeraude','Cocody, Faya',3,90,175],
  ['Studio Olympe','Bingerville, Centre',1,35,75,'Studio'],
  ['Les Alizés B2','Port-Bouët, Vridi',2,65,115],
  ['Maison Akissi','Abobo, Avocatier',3,88,100,'Maison'],
  ['Villa Océane','Port-Bouët, Route de Bassam',5,185,380,'Villa'],
  ['Les Palmiers A3','Cocody, Riviera 3',3,85,250],
  ['Studio Améthyste','Koumassi, Campement',1,27,65,'Studio'],
  ['Galerie Centrale','Plateau, Avenue Noguès',2,74,450,'Commerce'],
  ['Maison Yasmine','Bingerville, Adjamé Bingerville',4,135,225,'Maison'],
  ['Les Acacias 06','Koumassi, Remblais',3,78,135]
].map(([name,address,rooms,area,price,type='Appartement'],i) => ({
  id:i+1, name, address, rooms, area, rent:price*1000, type, city:'Abidjan',
  ownerId:tenants.length+1+(i===27?0:i===31?1:i%owners.length)
}))
const leases = properties.slice(0,tenants.length).map(({id,rent},i) => ({
  id, propertyId:id, tenantId:id, rent, deposit:rent*2, advance:0,
  start:day(-6+Math.max(0,Math.floor((i-12)/2))),
  end:day(i<3?i+1:12,0), dueDay:[5,10,5,15,20][i%5]
}))
const mandates = properties.map(({id}) => ({
  id, propertyId:id, start:day(-6), end:day(18,0), commission:id%3===0?8:10
}))
const payments = []
const methods = ['Wave','Espèces','Orange Money','Virement','MTN Money','Wave','Chèque','Moov Money']
for (let offset=-6; offset<=0; offset++) {
  const month = day(offset).slice(0,7)
  const active = leases.filter(l => l.start <= day(offset)).slice(0,({[-5]:10,[-4]:15,[-3]:12,[-2]:18,[-1]:23,0:20})[offset] ?? leases.length)
  active.forEach((lease,i) => {
    const id = payments.length+1
    const date = day(offset, Math.max(1,Math.min(offset ? 12 : now.getUTCDate(),14) - Math.floor((active.length-1-i)/2)))
    const method = methods[(i-offset)%methods.length]
    const property = properties[lease.propertyId-1]
    const amount = offset===0 && i>=18 ? lease.rent/2 : lease.rent
    payments.push({
      id, leaseId:lease.id, month, amount, date, method, agent:agency[0].agent,
      receipt:'DEMO-'+date.slice(0,4)+'-'+String(id).padStart(4,'0'),
      reference:method==='Espèces'?'':'DEMO-'+id,
      snapshot:{lease, mandate:mandates[lease.id-1], tenant:contacts[lease.tenantId-1], property, owner:contacts[property.ownerId-1], agency:agency[0], balance:lease.rent-amount}
    })
  })
}
const developments = [
  {id:1,name:'Domaine des Manguiers',city:'Bingerville',area:5600,reference:'DEMO-BIN-01',ownerId:27},
  {id:2,name:'Les Coteaux de Modeste',city:'Grand-Bassam',area:7400,reference:'DEMO-GB-02',ownerId:28}
]
const lots = developments.flatMap(({id:developmentId},index) =>
  Array.from({length:8},(_,i) => {
    const id=index*8+i+1
    const area=[400,500,600,450][i%4]
    return {
      id, developmentId, number:(index?'B':'A')+'0'+(i+1), area, price:area*(index?24000:30000),
      status:i===0?'Vendu':i===1?'Réservé':'Disponible',
      ...(i<2?{clientId:35+index*2+i}:{}), reference:'DEMO-LOT-'+id
    }
  })
)
const relativeDay = delta => day(0,now.getUTCDate()+delta)
const agent = agency[0].agent
const visits = [
  [1,1,-4,'09:00',60,'Sortie','Effectuée','Remise des deux clés et relevé des compteurs.'],
  [2,2,-2,'10:30',90,'Sortie','Effectuée','Départ anticipé convenu avec le propriétaire.'],
  [3,3,-1,'15:00',60,'Sortie','Effectuée','Départ anticipé. Prévoir un devis pour le séjour.'],
  [28,35,0,'10:00',45,'Visite commerciale','Planifiée','Rendez-vous devant la résidence, bâtiment A.'],
  [25,25,0,'15:30',60,'Entrée','Planifiée','Vérifier les prises avant la remise des clés.'],
  [4,4,1,'09:30',45,'Pré-état des lieux','Planifiée','Le locataire envisage un départ anticipé.'],
  [27,36,1,'14:00',45,'Visite commerciale','Planifiée','Le client souhaite voir le jardin.'],
  [1,1,2,'08:00',120,'Travaux','Planifiée','Passage du vitrier et du plombier.'],
  [31,37,3,'11:00',30,'Visite commerciale','Annulée','Report demandé par le client.']
].map(([propertyId,clientId,delta,time,duration,type,status,notes],i)=>({
  id:i+1,revision:1,propertyId,clientId,date:relativeDay(delta),time,duration,type,status,notes,agent,
  ...(type==='Visite commerciale'?{}:{leaseId:leases.find(l=>l.propertyId===propertyId).id})
}))

const inventory = [
  ['Entrée','Serrure'],['Séjour','Vitres'],['Cuisine','Robinet'],
  ['Salle d’eau','Miroir'],['Séjour','Prises électriques'],['Séjour','Peinture']
]
const entries = leases.filter(l=>l.id<=4 || l.id===25).map(({id,start})=>({
  id:id===25?5:id,revision:1,leaseId:id,type:'Entrée',date:id===25?relativeDay(0):start,agent,
  water:String(92*id),electricity:String(845*id),keys:2,status:id===25?'Brouillon':'Validé',
  items:inventory.map(([room,label],i)=>({
    room,label,condition:id===25 && i>=4?'À vérifier':i===2?'Usé':'Bon',
    notes:i===2?'Traces de calcaire, aucune fuite.':''
  }))
}))
const defects = [
  {1:['Dégradé','Deux carreaux brisés lors du déménagement.'],2:['Usé','Joint usé, goutte à goutte.']},
  {3:['Manquant','Miroir mural absent.'],4:['Dégradé','Prise descellée près de la baie vitrée.']},
  {5:['Dégradé','Traces de colle et six trous de fixation.']}
]
const exits = entries.slice(0,3).map((entry,i)=>({
  ...entry,id:entries.length+i+1,type:'Sortie',date:visits[i].date,notes:visits[i].notes,
  water:String(Number(entry.water)+48+i),electricity:String(Number(entry.electricity)+720+i*41),
  items:entry.items.map((item,j)=>{
    const change = defects[i][j]
    return change ? {...item,condition:change[0],notes:change[1]} : {...item}
  })
}))
const inspections = [...entries,...exits]
const quotes = [
  [
    {index:1,work:'Remplacer les carreaux cassés',quantity:2,price:17500,payer:'Locataire',reason:'Bris lors du déménagement reconnu par le locataire.'},
    {index:2,work:'Changer le joint du robinet',quantity:1,price:7500,payer:'Propriétaire',reason:'Usure déjà constatée à l’entrée.'}
  ],
  [
    {index:3,work:'Fournir et poser un miroir mural',quantity:1,price:28000,payer:'Locataire',reason:'Miroir emporté par le locataire, qui confirme ne pas pouvoir le restituer.'},
    {index:4,work:'Refixer la prise du séjour',quantity:1,price:8500,payer:'À déterminer',reason:'Attente du diagnostic électrique.'}
  ]
].map((items,i)=>({
  id:i+1,revision:1,leaseId:exits[i].leaseId,date:relativeDay(i-1),agent,status:i?'Brouillon':'Validé',items,
  total:items.reduce((sum,item)=>sum+item.quantity*item.price,0),
  tenantTotal:items.reduce((sum,item)=>sum+(item.payer==='Locataire'?item.quantity*item.price:0),0)
}))
const deposits = leases.slice(0,4).map(({id,start,deposit})=>({
  id,revision:1,leaseId:id,date:start,amount:deposit,method:['Virement','Chèque','Wave','Espèces'][id-1],
  reference:'DEMO-DG-00'+id,agent
}))
export const seed = {
  agency,contacts,properties,leases,mandates,payments,developments,lots,
  visits,inspections,quotes,deposits,settlements:[]
}
