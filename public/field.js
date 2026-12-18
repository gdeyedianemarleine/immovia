// Les pièces d'un même bail restent accessibles depuis chaque étape.
function dossier(leaseId){
 const lease=state.leases.find(l=>l.id===Number(leaseId))
 if(!lease)return {}
 const property=state.properties.find(p=>p.id===lease.propertyId)
 const contact=id=>state.contacts.find(c=>c.id===id)
 const item=(key,type)=>state[key]?.find(r=>r.leaseId===lease.id&&(!type||r.type===type))
 return {lease,property,tenant:contact(lease.tenantId),owner:property?contact(property.ownerId):null,agency:state.agency[0],
 entry:item('inspections','Entrée'),exit:item('inspections','Sortie'),quote:item('quotes'),deposit:item('deposits'),settlement:item('settlements')}
}
function printSheet(title,html){
 const frame=document.createElement('iframe')
 frame.className='printFrame'
 frame.title=title
 document.body.append(frame)
 frame.onload=async()=>{
  const win=frame.contentWindow
  await win.document.fonts.ready
  win.onafterprint=()=>setTimeout(()=>frame.remove(),1000)
  win.focus()
  win.print()
 }
 frame.srcdoc=`<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><title>${esc(title)}</title>
 <style>@page{size:A4;margin:16mm}*{box-sizing:border-box}body{margin:0;color:#18273a;font:10pt/1.5 Arial,sans-serif;overflow-wrap:anywhere}h1,h2,h3{break-after:avoid;color:#00664e}h1{font-size:18pt;letter-spacing:-.5pt}h2{font-size:13pt}h3{font-size:11pt}p{margin:6pt 0}table{width:100%;border-collapse:collapse;font-size:9pt;margin:10pt 0 16pt}th,td{text-align:left;padding:6pt 4pt;border-bottom:1px solid #dce5e7;vertical-align:top;max-width:65mm}th{background:#edf7f3;color:#14523e}img{max-width:45mm;max-height:42mm;object-fit:contain}tr,footer,figure{break-inside:avoid}footer{margin-top:20pt;padding-top:12pt;border-top:1px solid #ccd9dc}small{color:#586977}.ins-report{line-height:1.22}.ins-report h2{font-size:11pt;margin:8pt 0 4pt}.ins-report table{margin:4pt 0}.ins-report :is(th,td){padding:3pt 4pt}.ins-report p{margin:4pt 0}*{print-color-adjust:exact}</style>
 <body>${state.agency[0].license==='DÉMO'?'<small>SPÉCIMEN · DONNÉES DE DÉMONSTRATION</small>':''}${html}</body></html>`
}
const fieldPages={
 visits:['Visites','visit','Planifier une visite','Organisez les rendez-vous et consignez les comptes rendus.','renderVisits','editVisit'],
 inspections:['États des lieux','clipboard','Nouvel état des lieux','Comparez les équipements et leur état à l’entrée et à la sortie.','renderInspections','editInspection'],
 quotes:['Devis de réparation','tools','Nouveau devis','Chiffrez les travaux et répartissez les frais par responsable.','renderQuotes','editQuote'],
 deposits:['Cautions et départs','shield','Gérer une caution','Suivez les dépôts versés, les retenues justifiées et les soldes de sortie.','renderDeposits','openDeposit']
}
function runField(index){window[fieldPages[page][index]]()}
function agendaRows(){
 return (state.visits||[]).filter(v=>v.status==='Planifiée').sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
}
function fieldAlerts(){
 const visits=agendaRows()
 const ready=state.leases.map(l=>dossier(l.id)).filter(d=>d.exit?.status==='Validé'&&!d.settlement)
 return `<h3>Visites planifiées · ${visits.length}</h3>${visits.slice(0,4).map(v=>`<button class="match" onclick="openVisit(${v.id})">${icon('visit')}${esc(state.properties.find(p=>p.id===v.propertyId)?.name)}<small>${fmtDate(v.date)} · ${esc(v.time)}</small></button>`).join('')||'Aucun rendez-vous.'}
 <h3>Départs à traiter · ${ready.length}</h3>${ready.slice(0,5).map(d=>`<button class="match" onclick="openDeposit(${d.lease.id})">${icon('shield')}${esc(d.tenant.name)}<small>${d.quote?.status==='Validé'?'Décompte à préparer':'Devis à préparer'}</small></button>`).join('')||'Aucun décompte en attente.'}`
}
