;(() => {
  const settings={
    rent:['Loyer mensuel proposé (FCFA)',1],
    dueDay:['Jour d’échéance',1,28,1,5],
    depositMonths:['Dépôt de garantie (mois)',0,2,0.01,0],
    advanceMonths:['Avance de loyer (mois)',0,2,0.01,0],
    commission:['Commission de gestion (%)',0,100,0.01],
    lotPricePerM2:['Prix des terrains (FCFA/m²)',1]
  }
  function formValues(form){
    const tarifs={}
    for(const input of form.querySelectorAll('[data-tarif]')){
      if(input.value!=='')tarifs[input.dataset.tarif]=input.valueAsNumber
    }
    return tarifs
  }
  window.agencyPayload=form=>({...Object.fromEntries(new FormData(form)),tarifs:formValues(form)})
  const estimate=(value,rate,percent=false)=>{
    const amount=Math.round(value*Math.round(rate*100)/(percent?10000:100))
    return Number.isSafeInteger(amount)?amount:''
  }
  window.renderTarifs=(form,tarifs={})=>{
    form.querySelector('button').insertAdjacentHTML('beforebegin',`
      <section class="tarifs">
        <h2>Montants et échéances</h2>
        <p>Ces valeurs préremplissent les nouvelles fiches de votre agence. Elles restent modifiables à la création. Les contrats et les paiements existants sont conservés.</p>
        <div class="tarifs-grid">
        ${Object.entries(settings).map(([key,[label,min,max=Number.MAX_SAFE_INTEGER,step=1,def]])=>`
          <label>${label}<input type="number" inputmode="${step===1?'numeric':'decimal'}" min="${min}" max="${max}" step="${step}" data-tarif="${key}" value="${esc(tarifs[key]??def??'')}" ${def===undefined?'placeholder="Facultatif"':'required'}></label>
        `).join('')}
        </div>
        <small>Échéance du 1 au 28. Pour l’habitation, avance et dépôt sont plafonnés séparément à deux mois. Saisissez 0 si aucun montant n’est prévu. Les calculs sont arrondis au franc CFA.</small>
        <div class="tarifs-simulation" aria-live="polite"></div>
      </section>`)
    const preview=form.querySelector('.tarifs-simulation')
    function update(){
      const {rent,depositMonths,advanceMonths,commission}=formValues(form)
      const show=Boolean(rent)&&[...form.querySelectorAll('[data-tarif]')].every(i=>i.validity.valid)
      preview.hidden=!show
      if(!show)return
      const figures=[['Dépôt',depositMonths],['Avance',advanceMonths],['Commission sur un mois encaissé',commission,true]]
      preview.innerHTML='<strong>Simulation pour '+money(rent)+' de loyer</strong>'+figures.map(([label,rate,percent])=>{
        const amount=estimate(rent,rate,percent)
        return amount===''?'':'<div><span>'+label+'</span><b>'+money(amount)+'</b></div>'
      }).join('')
    }
    form.querySelector('.tarifs').addEventListener('input',update)
    update()
  }

  window.tarifsFiche=(kind,tarifs={})=>{
    if(kind==='properties')return {rent:tarifs.rent}
    if(kind==='mandates')return {commission:tarifs.commission}
    if(kind==='leases')return {dueDay:tarifs.dueDay??5,deposit:0,advance:0}
    return {}
  }
  window.bindTarifs=(form,kind,tarifs={})=>{
    const controls=form.elements
    // Conserver les montants ajustés manuellement lors des changements de loyer ou de surface.
    function suggest(base,target,rate){
      if(rate===undefined)return
      let automatic=true
      const recalc=()=>{
        if(!automatic)return
        target.value=base.valueAsNumber>0?estimate(base.valueAsNumber,rate):''
      }
      target.addEventListener('input',()=>{automatic=target.value===''})
      base.addEventListener('input',recalc)
    }
    if(kind==='leases'){
      suggest(controls.rent,controls.deposit,tarifs.depositMonths)
      suggest(controls.rent,controls.advance,tarifs.advanceMonths)
    }
    if(kind==='lots')suggest(controls.area,controls.price,tarifs.lotPricePerM2)
  }
})()
