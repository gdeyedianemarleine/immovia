;(() => {
  const blank = label => `<span role="textbox" aria-label="${label}" contenteditable="plaintext-only" data-field="${label}">[${label}]</span>`
  const value = (v, label) => v ? esc(v) : blank(label)
  const party = (title, person) => `<p><b>${title} · ${esc(person.name)}</b><br>
    Domicile ou siège social — ${value(person.address, 'adresse')} · Tél. ${esc(person.phone)}<br>
    Pièce d’identité ou immatriculation — ${value(person.identity, 'référence')}</p>`
  const clause = (title, body) => `<section><h3>${title}</h3><p>${body}</p></section>`

  function residential(lease) {
    return clause('Usage et durée', `Le bailleur donne le logement désigné ci-dessus en location au locataire pour son habitation, du <b>${fmtDate(lease.start)}</b> au <b>${fmtDate(lease.end)}</b>. Les parties établissent ensemble un état des lieux à l’entrée et à la sortie et consignent la remise des clés.`) +
      clause('Loyer et charges', `Le loyer mensuel de <b>${money(lease.rent)}</b> est payable le ${lease.dueDay} de chaque mois auprès de ${blank('bénéficiaire et mode de règlement')}. Charges et modalités de régularisation — ${blank('détail ou néant')}. Chaque paiement donne lieu à un justificatif. Un reçu partiel indique le solde dû. La révision du loyer reste soumise aux conditions et délais légaux.`) +
      clause('Avance et garantie', `Avance de loyer convenue — <b>${money(lease.advance || 0)}</b>${lease.advance ? ', à imputer sur ' + blank('périodes concernées') : ''}. Dépôt de garantie convenu — <b>${money(lease.deposit || 0)}</b>. Le bailleur restitue le dépôt dans le délai légal après la sortie, déduction faite des retenues justifiées. Cette clause ne constate aucun versement.`) +
      clause('Entretien et jouissance', 'Le bailleur délivre un logement habitable, garantit une jouissance paisible et assure les réparations à sa charge. Le locataire paie le loyer et les charges convenues, entretient les lieux, prévient le bailleur des désordres et répond des dégradations qui lui sont imputables.') +
      clause('Congé et restitution', 'Le renouvellement, le congé et la résiliation suivent les procédures, motifs et préavis applicables en Côte d’Ivoire. À la sortie, les parties arrêtent les comptes sur justificatifs et signent un procès-verbal de restitution des clés.')
  }

  function management(mandate) {
    const rate = Number(mandate.commission).toLocaleString('fr-FR',{maximumFractionDigits:5})
    return clause('Mission et durée', `Le mandant confie au mandataire la gestion locative du bien, du <b>${fmtDate(mandate.start)}</b> au <b>${fmtDate(mandate.end)}</b>. Le mandant remet ses justificatifs de propriété et les pièces nécessaires à la gestion. Exclusivité — ${blank('conditions ou néant')}.`) +
      clause('Pouvoirs et limites', 'Le mandataire suit les échéances, encaisse les loyers pour le compte du mandant, délivre les justificatifs, assure les relances amiables et signale les incidents. La vente, la signature d’un bail au nom du mandant, les travaux et les actions judiciaires exigent des pouvoirs écrits distincts, sous réserve des obligations légales.') +
      clause('Reddition des comptes', `Le mandataire adresse chaque mois au mandant un état des sommes encaissées, des soldes dus, des dépenses autorisées et des honoraires avec justificatifs. Il reverse les fonds nets selon les modalités suivantes — ${blank('date limite et moyen de versement')}.`) +
      clause('Honoraires', `La commission de gestion à la charge du mandant est de <b>${rate} %</b> des loyers effectivement encaissés hors charges et dépôts de garantie. Traitement des taxes — ${blank('préciser HT ou TTC et taxes applicables')}. Les dépenses pour le compte du mandant sont justifiées séparément.`) +
      clause('Fin de mission', `Modalités de révocation, renonciation et préavis — ${blank('conditions')}, sous réserve du droit applicable. En fin de mission, le mandataire rend les comptes, reverse les sommes dues et remet au mandant les dossiers, clés et pièces contre décharge.`)
  }

  window.printContract = (resource, id) => {
    const lease = resource === 'leases'
    if (!lease && resource !== 'mandates') return
    const record = state[resource].find(item => item.id === Number(id))
    const property = state.properties.find(item => item.id === record?.propertyId)
    const owner = state.contacts.find(item => item.id === property?.ownerId)
    const tenant = state.contacts.find(item => item.id === record?.tenantId)
    const agency = state.agency[0]
    if (!record || !property || !owner || !agency || (lease && !tenant)) {
      return toast('Complétez les fiches du bien et des parties avant de générer le contrat.', 'error')
    }
    if (lease && property.type === 'Commerce') {
      return modal('Bail professionnel', '<p>Le modèle d’habitation ne convient pas à ce commerce. Faites préparer un bail à usage professionnel adapté au droit OHADA.</p>')
    }
    const title = lease ? 'Bail à usage d’habitation' : 'Mandat de gestion locative'
    const ref = (lease ? 'BAIL-' : 'MANDAT-') + String(record.id).padStart(4,'0')
    const agencyInfo = `<b>${esc(agency.name)}</b> · ${esc(agency.address)} · ${esc(agency.phone)}`
    const draft = `<article class="contract-page">
      <div class="contract-meta"><span>République de Côte d’Ivoire</span><span>Projet · ${ref}</span></div>
      <h2>${title}</h2>
      ${party(lease ? 'Bailleur' : 'Mandant', owner)}
      ${lease ? party('Locataire', tenant) + '<p>Agence de suivi — ' + agencyInfo + '</p>'
        : `<p>Mandataire · ${agencyInfo}<br>Agrément — ${value(agency.license, 'numéro')} · RCCM — ${blank('immatriculation')}<br>Représentant habilité — ${blank('nom et qualité')}</p>`}
      ${clause('Désignation du bien', `<b>${esc(property.name)}</b> · ${esc(property.type)} · ${esc(property.address)}, ${esc(property.city)}${property.rooms ? ' · '+esc(property.rooms)+' pièce(s)' : ''}${property.area ? ' · '+esc(property.area)+' m²' : ''}. Références et dépendances — ${blank('précisions')}.`)}
      ${lease ? residential(record) : management(record)}
      ${clause('Conditions particulières et annexes', value(record.notes, 'clauses ou néant') + '<br>Pièces jointes — ' + blank('liste des annexes'))}
      <section class="contract-end"><p>Fait à ${blank('ville')}, le ${blank('date')}, en ${blank('nombre')} exemplaires originaux.</p>
      <div><b>${lease ? 'Le bailleur' : 'Le mandant'}</b><b>${lease ? 'Le locataire' : 'Le mandataire'}</b></div></section>
    </article>`
    const body = modal('Aperçu du contrat', `<div class="contract-tools">
      <button type="button" class="btn primary" disabled>${icon('print')} Imprimer / PDF</button>
      <p>Complétez les champs surlignés pour cette impression. Ces saisies sont temporaires. Faites vérifier le projet et les formalités d’enregistrement avant signature.</p></div>
      ${draft}<iframe hidden title="Impression du contrat"></iframe>`, 820)
    const frame = body.querySelector('iframe')
    const print = body.querySelector('.contract-tools button')
    frame.onload = () => { print.disabled = false }
    frame.srcdoc = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${ref}</title><link rel="stylesheet" href="/contracts.css"><body></body></html>`
    body.querySelectorAll('[data-field]').forEach(field => {
      field.addEventListener('focus', () => {
        if (field.textContent === '['+field.dataset.field+']') field.textContent = ''
      })
      field.addEventListener('blur', () => {
        if (!field.textContent.trim()) field.textContent = '['+field.dataset.field+']'
      })
    })
    print.onclick = () => {
      const clone = body.querySelector('.contract-page').cloneNode(true)
      clone.querySelectorAll('[data-field]').forEach(el => el.replaceWith(el.textContent.trim() || '['+el.dataset.field+']'))
      frame.contentDocument.body.replaceChildren(clone)
      frame.contentWindow.print()
    }
  }
})()
