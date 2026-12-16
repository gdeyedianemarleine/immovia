// Les tarifs ne sont que des propositions. Les montants convenus restent dans chaque contrat.
const bounds = {
  rent:[1,Number.MAX_SAFE_INTEGER],
  depositMonths:[0,2,100],
  advanceMonths:[0,2,100],
  dueDay:[1,28],
  commission:[0,100,100],
  lotPricePerM2:[1,Number.MAX_SAFE_INTEGER]
}
function invalid(message){
  throw Object.assign(new Error(message),{status:422})
}
export function validateTarifs(input) {
  if(!input || Array.isArray(input) || typeof input!=='object')invalid('Barème d’agence invalide.')
  const output={}
  for(const [name,value] of Object.entries(input)){
    if(!Object.hasOwn(bounds,name))invalid('Paramètre de barème inconnu.')
    const [min,max,scale=1]=bounds[name]
    if(!Number.isFinite(value)||value<min||value>max||Math.round(value*scale)/scale!==value)
      invalid('Vérifiez les montants et les plafonds du barème de l’agence.')
    output[name]=value
  }
  return output
}
