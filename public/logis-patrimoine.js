/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — Module Patrimoine & Carte Interactive
   - Vues Grille, Tableau et Carte SVG 100% locale (Abidjan & Côte d'Ivoire)
   - Statuts dynamiques (Occupé, Disponible, Travaux)
   - Dossier complet d'un bien (5 onglets)
   ========================================================================== */
;(() => {
  const PROPERTY_TYPES = ['Appartement', 'Villa', 'Studio', 'Commerce', 'Maison', 'Immeuble']
  const STATUS_FILTERS = ['Tous', 'Occupe', 'Disponible', 'Travaux']

  // Zones cartographiques (10 communes d'Abidjan + 3 villes intérieures + Autres)
  const MAP_ZONES = [
    // Interieur Côte d'Ivoire (bandeau supérieur de la carte)
    { id: 'Bouake', label: 'Bouake', region: 'Interieur', x: 148, y: 54, keywords: ['bouake', 'gbeke'] },
    { id: 'Yamoussoukro', label: 'Yamoussoukro', region: 'Interieur', x: 300, y: 54, keywords: ['yamoussoukro', 'yakro'] },
    { id: 'San-Pedro', label: 'San-Pedro', region: 'Interieur', x: 452, y: 54, keywords: ['san-pedro', 'san pedro', 'sanpedro'] },
    { id: 'Autres', label: 'Autres', region: 'Autres', x: 584, y: 54, keywords: [] },

    // Grand Abidjan — Nord de la lagune Ébrié
    { id: 'Yopougon', label: 'Yopougon', region: 'Abidjan', x: 118, y: 204, keywords: ['yopougon', 'niangon', 'maroc', 'selmer', 'andokoi', 'wassakara'] },
    { id: 'Abobo', label: 'Abobo', region: 'Abidjan', x: 256, y: 146, keywords: ['abobo', 'anyama', 'dokui', 'avocatier'] },
    { id: 'Plateau', label: 'Plateau', region: 'Abidjan', x: 258, y: 236, keywords: ['plateau', 'adjame', 'attecoube'] },
    { id: 'Cocody', label: 'Cocody', region: 'Abidjan', x: 356, y: 186, keywords: ['cocody', 'angre', 'deux plateaux', '2 plateaux', 'vallon', 'ambassade', 'danga', 'blockhauss', 'mermoz'] },
    { id: 'Riviera', label: 'Riviera', region: 'Abidjan', x: 472, y: 196, keywords: ['riviera', 'palmeraie', 'bonoumin', 'faya', 'abatta', 'm\'badon', 'mbadon', 'golf', 'anono'] },
    { id: 'Bingerville', label: 'Bingerville', region: 'Abidjan', x: 582, y: 176, keywords: ['bingerville', 'feh kesse'] },

    // Grand Abidjan — Sud de la lagune Ébrié
    { id: 'Treichville', label: 'Treichville', region: 'Abidjan', x: 264, y: 312, keywords: ['treichville'] },
    { id: 'Marcory', label: 'Marcory', region: 'Abidjan', x: 364, y: 316, keywords: ['marcory', 'zone 4', 'zone4', 'bietry', 'anoumabo', 'remblais'] },
    { id: 'Koumassi', label: 'Koumassi', region: 'Abidjan', x: 468, y: 326, keywords: ['koumassi', 'grand campement', 'prodomo'] },
    { id: 'Port-Bouet', label: 'Port-Bouet', region: 'Abidjan', x: 416, y: 392, keywords: ['port-bouet', 'port bouet', 'portbouet', 'vridi', 'gonzagueville', 'aeroport', 'bassam', 'grand-bassam'] },

    // Commune de Grand-Lahou (Sud-Comoé, Côte d'Ivoire)
    { id: 'Grand-Lahou', label: 'Grand-Lahou', region: 'Interieur', x: 120, y: 380, keywords: ['grand-lahou', 'grand lahou', 'gl', 'agbagnan-blida', 'agba-gnandon', 'agoudam', 'dioulabougou', 'gnigbenou', 'grosso', 'nzida-centre', 'nzida-ceg', 'nzida-gnigbenou-extension', 'nzida-sud', 'nzida-sud-1ere-extension', 'nzida-sud-2e-extension', 'nzida-sud-3e-extension', 'nzida-village', 'palmici-yocoboue'] },
  ]

  // Palettes visuelles par type de bien
  const TYPE_THEMES = {
    Appartement: { from: '#064E3B', to: '#0D9488', accent: '#A7F3D0', icon: 'building' },
    Villa: { from: '#0F172A', to: '#065F46', accent: '#FDE68A', icon: 'home' },
    Studio: { from: '#1E3A8A', to: '#0284C7', accent: '#BAE6FD', icon: 'door' },
    Commerce: { from: '#78350F', to: '#B45309', accent: '#FDE68A', icon: 'brief' },
    Maison: { from: '#065F46', to: '#10B981', accent: '#D1FAE5', icon: 'home' },
    Immeuble: { from: '#1E293B', to: '#334155', accent: '#CBD5E1', icon: 'building' }
  }

  let viewMode = 'grille' // 'grille' | 'tableau' | 'carte'
  let searchQuery = ''
  let typeFilter = ''
  let statusFilter = 'Tous'
  let selectedZone = null
  let activeDossierTab = 'general'
  let activeDossierId = null

  const fold = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const safeDate = s => (s ? fmtDate(s) : '—')

  function injectStyles() {
    if (document.getElementById('lp-patrimoine-styles')) return
    const style = document.createElement('style')
    style.id = 'lp-patrimoine-styles'
    style.textContent = `
      .lp-pat-controls { display:flex; flex-wrap:wrap; gap:10px; align-items:center; flex:1; }
      .lp-pat-search { position:relative; flex:1; min-width:210px; max-width:340px; }
      .lp-pat-search input { width:100%; padding-left:36px; min-height:40px; border-radius:10px; }
      .lp-pat-search svg { position:absolute; left:11px; top:50%; transform:translateY(-50%); color:var(--logis-muted); pointer-events:none; }
      .lp-pat-select { min-height:40px; border-radius:10px; padding:0 12px; }
      .lp-pat-view-switch { display:inline-flex; background:var(--logis-surface-alt); border:1px solid var(--logis-border); border-radius:11px; padding:3px; gap:3px; }
      .lp-pat-view-btn { display:inline-flex; align-items:center; gap:6px; padding:6px 12px; border-radius:8px; border:none; background:transparent; color:var(--logis-muted); font-size:13px; font-weight:600; cursor:pointer; min-height:34px; }
      .lp-pat-view-btn.active { background:var(--logis-primary); color:#FFFFFF; box-shadow:0 2px 8px rgba(6,78,59,0.22); }
      .lp-pat-card { padding:0; overflow:hidden; display:flex; flex-direction:column; transition:transform .18s ease, box-shadow .18s ease, border-color .18s ease; }
      .lp-pat-card:hover { transform:translateY(-2px); box-shadow:var(--shadow-md); border-color:var(--logis-emerald); }
      .lp-pat-banner { position:relative; height:112px; padding:14px 16px; color:#FFFFFF; display:flex; flex-direction:column; justify-content:space-between; overflow:hidden; }
      .lp-pat-banner svg.lp-pat-bg { position:absolute; right:-10px; bottom:-14px; width:140px; height:110px; opacity:.18; pointer-events:none; }
      .lp-pat-banner-top { position:relative; z-index:1; display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap; }
      .lp-pat-type-tag { display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:99px; background:rgba(255,255,255,0.18); backdrop-filter:blur(4px); color:#FFFFFF; font-size:11.5px; font-weight:600; }
      .lp-pat-banner-rent { position:relative; z-index:1; display:flex; align-items:baseline; justify-content:space-between; gap:8px; }
      .lp-pat-banner-rent strong { font-size:18px; font-family:var(--font-display); letter-spacing:-0.4px; }
      .lp-pat-banner-rent small { font-size:11px; opacity:.85; }
      .lp-pat-body { padding:16px; display:flex; flex-direction:column; gap:10px; flex:1; }
      .lp-pat-title { margin:0; font-size:16px; font-weight:700; color:var(--logis-ink); line-height:1.3; }
      .lp-pat-loc { display:flex; align-items:center; gap:5px; font-size:12.5px; color:var(--logis-muted); }
      .lp-pat-meta { display:flex; flex-wrap:wrap; gap:8px; padding:8px 10px; border-radius:10px; background:var(--logis-surface-alt); font-size:12.5px; color:var(--logis-ink); }
      .lp-pat-meta span { display:inline-flex; align-items:center; gap:4px; }
      .lp-pat-owner { font-size:12.5px; color:var(--logis-muted); display:flex; flex-direction:column; gap:2px; }
      .lp-pat-owner b { color:var(--logis-ink); font-weight:600; }
      .lp-pat-actions { margin-top:auto; padding-top:10px; border-top:1px solid var(--logis-border); display:flex; gap:8px; }
      .lp-pat-actions .btn { flex:1; justify-content:center; min-height:36px; padding:6px 10px; font-size:12.5px; }
      .lp-pat-map-layout { display:grid; grid-template-columns:minmax(0, 1.45fr) minmax(300px, 1fr); gap:18px; align-items:start; }
      @media (max-width: 1024px) { .lp-pat-map-layout { grid-template-columns:1fr; } }
      .lp-pat-map-box { background:var(--logis-surface); border:1px solid var(--logis-border); border-radius:var(--radius-lg); padding:16px; box-shadow:var(--shadow-sm); }
      .lp-pat-svg-wrap { width:100%; border-radius:14px; overflow:hidden; border:1px solid var(--logis-border); background:linear-gradient(180deg, #ECFDF5 0%, #E0F2FE 55%, #DBEAFE 100%); }
      [data-theme="dark"] .lp-pat-svg-wrap { background:linear-gradient(180deg, #0F1F1B 0%, #0F172A 55%, #111C2E 100%); }
      .lp-pat-marker { cursor:pointer; transition:transform .15s ease; }
      .lp-pat-marker:hover circle.lp-mk-core { filter:brightness(1.12); }
      .lp-pat-zone-chips { display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; }
      .lp-pat-zone-chip { padding:5px 10px; border-radius:99px; border:1px solid var(--logis-border); background:var(--logis-surface-alt); color:var(--logis-ink); font-size:12px; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:5px; }
      .lp-pat-zone-chip.active { background:var(--logis-primary); border-color:var(--logis-primary); color:#FFFFFF; }
      .lp-pat-zone-chip .cnt { background:rgba(15,23,42,0.12); padding:1px 6px; border-radius:99px; font-size:11px; }
      .lp-pat-zone-chip.active .cnt { background:rgba(255,255,255,0.22); }
      .lp-pat-side-item { padding:12px; border:1px solid var(--logis-border); border-radius:12px; background:var(--logis-surface-alt); display:flex; flex-direction:column; gap:6px; cursor:pointer; transition:border-color .15s ease; }
      .lp-pat-side-item:hover { border-color:var(--logis-emerald); }
      .lp-dossier-head { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:12px; padding:14px 16px; border-radius:14px; background:linear-gradient(135deg, var(--logis-primary) 0%, #0B6B50 100%); color:#FFFFFF; margin-bottom:14px; }
      .lp-dossier-head h3 { margin:0; font-size:18px; color:#FFFFFF; }
      .lp-dossier-head small { color:rgba(255,255,255,0.82); font-size:12.5px; }
      .lp-dossier-kv { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:10px; }
      @media (max-width: 640px) { .lp-dossier-kv { grid-template-columns:1fr; } }
      .lp-dossier-kv-item { padding:10px 12px; border-radius:10px; background:var(--logis-surface-alt); border:1px solid var(--logis-border); }
      .lp-dossier-kv-item span { display:block; font-size:11.5px; color:var(--logis-muted); margin-bottom:3px; }
      .lp-dossier-kv-item strong { font-size:14px; color:var(--logis-ink); }
      .lp-empty { text-align:center; padding:36px 20px; color:var(--logis-muted); }
    `
    document.head.appendChild(style)
  }

  function getPropertyMeta(p) {
    const now = today()
    const leases = (state.leases || []).filter(l => l.propertyId === p.id)
    const activeLease = leases.find(l => l.start <= now && now <= l.end) || null
    const tickets = (state.tickets || []).filter(t => t.propertyId === p.id)
    const openTravauxTickets = tickets.filter(t =>
      ['Ouvert', 'Assigne', 'En cours'].includes(t.status) &&
      (t.priority === 'Urgente' || t.status === 'En cours')
    )
    const isOccupied = Boolean(activeLease)
    const hasTravaux = openTravauxTickets.length > 0
    const primaryStatus = isOccupied ? 'Occupe' : hasTravaux ? 'Travaux' : 'Disponible'
    const owner = (state.contacts || []).find(c => c.id === p.ownerId) || null
    const tenant = activeLease ? ((state.contacts || []).find(c => c.id === activeLease.tenantId) || null) : null
    const zone = resolveZone(p)
    return {
      property: p,
      leases,
      activeLease,
      tickets,
      openTravauxTickets,
      isOccupied,
      hasTravaux,
      primaryStatus,
      owner,
      tenant,
      zone
    }
  }

  function resolveZone(p) {
    const text = fold([p.city, p.address, p.name].join(' '))
    // Check Riviera before Cocody so "Cocody Riviera" resolves to Riviera
    const priorityOrder = [
      'Riviera', 'Bingerville', 'Cocody', 'Plateau', 'Marcory', 'Yopougon',
      'Treichville', 'Koumassi', 'Port-Bouet', 'Abobo',
      'Yamoussoukro', 'San-Pedro', 'Bouake'
    ]
    for (const zid of priorityOrder) {
      const z = MAP_ZONES.find(m => m.id === zid)
      if (z && z.keywords.some(kw => text.includes(kw))) return z.id
    }
    return 'Autres'
  }

  function renderStatusBadges(meta) {
    const pills = []
    if (meta.isOccupied) {
      pills.push('<span class="lp-pill ok">Occupe</span>')
    } else if (!meta.hasTravaux) {
      pills.push('<span class="lp-pill info">Disponible</span>')
    }
    if (meta.hasTravaux) {
      const hasUrgent = meta.openTravauxTickets.some(t => t.priority === 'Urgente')
      pills.push(`<span class="lp-pill ${hasUrgent ? 'urgent' : 'warn'}">Travaux</span>`)
    }
    return pills.join(' ')
  }

  function filterMetas(allMetas) {
    const q = fold(searchQuery.trim())
    return allMetas.filter(m => {
      const p = m.property
      if (typeFilter && p.type !== typeFilter) return false
      if (statusFilter === 'Occupe' && !m.isOccupied) return false
      if (statusFilter === 'Disponible' && (m.isOccupied || m.hasTravaux)) return false
      if (statusFilter === 'Travaux' && !m.hasTravaux) return false
      if (q) {
        const hay = fold([p.name, p.type, p.city, p.address, m.owner?.name, m.tenant?.name, m.zone].join(' '))
        if (!hay.includes(q)) return false
      }
      return true
    })
  }

  function bannerPatternSvg(type) {
    if (type === 'Villa' || type === 'Maison') {
      return '<svg class="lp-pat-bg" viewBox="0 0 140 110" fill="none" aria-hidden="true"><path d="M15 58L70 18L125 58V104H15V58Z" stroke="currentColor" stroke-width="5"/><rect x="52" y="64" width="36" height="40" stroke="currentColor" stroke-width="4"/><circle cx="110" cy="24" r="10" fill="currentColor"/></svg>'
    }
    if (type === 'Commerce') {
      return '<svg class="lp-pat-bg" viewBox="0 0 140 110" fill="none" aria-hidden="true"><rect x="16" y="34" width="108" height="70" rx="6" stroke="currentColor" stroke-width="5"/><path d="M12 34L26 14H114L128 34" stroke="currentColor" stroke-width="5"/><path d="M44 104V64H96V104" stroke="currentColor" stroke-width="4"/></svg>'
    }
    return '<svg class="lp-pat-bg" viewBox="0 0 140 110" fill="none" aria-hidden="true"><rect x="22" y="16" width="56" height="88" rx="4" stroke="currentColor" stroke-width="5"/><rect x="78" y="38" width="42" height="66" rx="4" stroke="currentColor" stroke-width="5"/><path d="M36 34H64M36 50H64M36 66H64M90 54H108M90 70H108" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>'
  }

  function renderGridView(metas) {
    if (!metas.length) {
      return `<div class="panel lp-empty">
        <p style="margin-bottom:10px;font-weight:600">Aucun bien ne correspond aux filtres sélectionnés.</p>
        ${canWrite() && !(state.properties || []).length ? `<button type="button" class="btn primary" onclick="editRecord('properties')">${icon('plus', 17)} Ajouter un bien</button>` : ''}
      </div>`
    }
    return `<div class="lp-grid-3">
      ${metas.map(m => {
        const p = m.property
        const theme = TYPE_THEMES[p.type] || TYPE_THEMES.Appartement
        return `<article class="lp-card lp-pat-card">
          <div class="lp-pat-banner" style="background:linear-gradient(135deg, ${theme.from} 0%, ${theme.to} 100%)">
            ${bannerPatternSvg(p.type)}
            <div class="lp-pat-banner-top">
              <span class="lp-pat-type-tag">${icon(theme.icon, 14)} ${esc(p.type || 'Bien')}</span>
              <div style="display:flex;gap:4px;flex-wrap:wrap">${renderStatusBadges(m)}</div>
            </div>
            <div class="lp-pat-banner-rent">
              <strong>${money(p.rent || 0)}</strong>
              <small>/ mois</small>
            </div>
          </div>
          <div class="lp-pat-body">
            <div>
              <h3 class="lp-pat-title">${esc(p.name)}</h3>
              <div class="lp-pat-loc">${icon('pin', 14)} <span>${esc([p.city, p.address].filter(Boolean).join(' · ') || 'Localisation non renseignée')}</span></div>
            </div>
            <div class="lp-pat-meta">
              <span>${icon('door', 14)} <b>${esc(p.rooms || 0)}</b> pièce${(p.rooms || 0) > 1 ? 's' : ''}</span>
              ${p.area ? `<span>· <b>${esc(p.area)}</b> m²</span>` : ''}
              <span>· ${icon('map', 13)} ${esc(m.zone)}</span>
            </div>
            <div class="lp-pat-owner">
              <span>Propriétaire : <b>${esc(m.owner?.name || 'Non attribué')}</b></span>
              ${m.tenant ? `<span>Locataire : <b style="color:var(--logis-primary)">${esc(m.tenant.name)}</b></span>` : '<span>Locataire : <i>Aucun occupant actif</i></span>'}
            </div>
            <div class="lp-pat-actions">
              <button type="button" class="btn primary" onclick="openPropertyDossier(${p.id})">${icon('eye', 15)} Fiche complète</button>
              ${canWrite() ? `<button type="button" class="btn" onclick="editRecord('properties', ${p.id})">${icon('edit', 15)} Modifier</button>` : ''}
            </div>
          </div>
        </article>`
      }).join('')}
    </div>`
  }

  function renderTableView(metas) {
    return `<section class="panel" style="padding:16px">
      <div class="lp-table-wrap">
        <table class="lp-table">
          <thead>
            <tr>
              <th>Bien & Adresse</th>
              <th>Type</th>
              <th>Zone / Commune</th>
              <th>Caractéristiques</th>
              <th>Propriétaire</th>
              <th>Occupant</th>
              <th>Loyer mensuel</th>
              <th>Statut</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${metas.map(m => {
              const p = m.property
              return `<tr>
                <td>
                  <b style="cursor:pointer;color:var(--logis-primary)" onclick="openPropertyDossier(${p.id})">${esc(p.name)}</b>
                  <small style="display:block;color:var(--logis-muted)">${esc(p.address || '—')}</small>
                </td>
                <td>${esc(p.type || '—')}</td>
                <td><b>${esc(p.city || m.zone)}</b><small style="display:block;color:var(--logis-muted)">Zone : ${esc(m.zone)}</small></td>
                <td>${esc(p.rooms || 0)} p.${p.area ? ` · ${esc(p.area)} m²` : ''}</td>
                <td>${esc(m.owner?.name || '—')}</td>
                <td>${m.tenant ? `<b>${esc(m.tenant.name)}</b>` : '<span style="color:var(--logis-muted)">Libre</span>'}</td>
                <td><b>${money(p.rent || 0)}</b></td>
                <td><div style="display:flex;gap:4px;flex-wrap:wrap">${renderStatusBadges(m)}</div></td>
                <td>
                  <div style="display:flex;gap:6px">
                    <button type="button" class="btn" style="min-height:32px;padding:4px 10px;font-size:12px" onclick="openPropertyDossier(${p.id})">${icon('eye', 14)} Fiche</button>
                    ${canWrite() ? `<button type="button" class="icon-btn" title="Modifier" onclick="editRecord('properties', ${p.id})">${icon('edit', 16)}</button>` : ''}
                  </div>
                </td>
              </tr>`
            }).join('') || '<tr><td colspan="9" class="lp-empty">Aucun bien trouvé pour ces critères.</td></tr>'}
          </tbody>
        </table>
      </div>
    </section>`
  }

  function renderMapView(metas) {
    const groups = new Map()
    for (const z of MAP_ZONES) groups.set(z.id, [])
    for (const m of metas) {
      if (!groups.has(m.zone)) groups.set('Autres', [...(groups.get('Autres') || []), m])
      else groups.get(m.zone).push(m)
    }

    if (!selectedZone || !groups.has(selectedZone)) {
      let best = 'Cocody'
      let bestCount = -1
      for (const [zid, list] of groups.entries()) {
        if (list.length > bestCount) { bestCount = list.length; best = zid }
      }
      selectedZone = best
    }

    const activeList = groups.get(selectedZone) || []
    const activeOcc = activeList.filter(m => m.isOccupied).length
    const activeRate = activeList.length ? Math.round((activeOcc / activeList.length) * 100) : 0
    const activeRent = activeList.reduce((s, m) => s + (Number(m.property.rent) || 0), 0)

    // Build property markers with OSM lat/lon based on zone coordinates
    const propertyMarkers = (state.properties || []).filter(p => {
      const meta = (state.properties || []).find(x => x.id === p.id)
      return meta && meta.zone
    }).map(p => {
      const meta = (state.properties || []).find(x => x.id === p.id)
      const zone = meta ? MAP_ZONES.find(z => z.id === meta.zone) : null
      const x = zone ? zone.x : 350
      const y = zone ? zone.y : 220
      // Convert SVG-like coordinates to approximate lat/lon for OSM
      // SVG: x=0..660, y=0..440 maps roughly to lat 5.3..7.8, lon -5.5..3.0 for Abidjan/Côte d'Ivoire
      const lat = 6.8 - (y / 440) * 1.5  // roughly Abidjan lat range
      const lon = -5.5 + (x / 660) * 8.5  // roughly Abidjan lon range
      return { id: p.id, lat, lon, name: p.name, rent: p.rent, type: p.type, zone: meta?.zone || 'Autres' }
    })

    const markersSvg = MAP_ZONES.map(z => {
      const list = groups.get(z.id) || []
      const count = list.length
      const occ = list.filter(m => m.isOccupied).length
      const travaux = list.filter(m => m.hasTravaux).length
      const rate = count ? Math.round((occ / count) * 100) : 0
      const isSelected = selectedZone === z.id

      let fill = '#94A3B8'
      if (count > 0) {
        if (travaux > 0 && occ === 0) fill = '#F59E0B'
        else if (occ === count) fill = '#064E3B'
        else if (occ > 0) fill = '#10B981'
        else fill = '#2563EB'
      }
      const r = count > 0 ? Math.min(24, 15 + Math.min(count, 9)) : 12

      return `<g class="lp-pat-marker" data-zone="${esc(z.id)}" tabindex="0" role="button" aria-label="${esc(z.label)} : ${count} bien(s)" onclick="window.__lpSelectZone('${z.id.replace(/'/g, "\\'")}')">
        ${isSelected ? `<circle cx="${z.x}" cy="${z.y}" r="${r + 7}" fill="${fill}" fill-opacity="0.22" stroke="#D4AF37" stroke-width="2.5" stroke-dasharray="4 3"/>` : ''}
        <circle class="lp-mk-core" cx="${z.x}" cy="${z.y}" r="${r}" fill="${fill}" stroke="#FFFFFF" stroke-width="2.5"/>
        <text x="${z.x}" y="${z.y + 4}" text-anchor="middle" fill="#FFFFFF" font-size="11.5" font-weight="700" font-family="Inter, sans-serif">${count}</text>
        <rect x="${z.x - 42}" y="${z.y + r + 4}" width="84" height="17" rx="8" fill="rgba(15,23,42,0.82)"/>
        <text x="${z.x}" y="${z.y + r + 15.5}" text-anchor="middle" fill="#FFFFFF" font-size="9.5" font-weight="600" font-family="Inter, sans-serif">${esc(z.label)}</text>
        ${count > 0 ? `<rect x="${z.x + r - 6}" y="${z.y - r - 6}" width="32" height="14" rx="7" fill="${travaux > 0 ? '#FEF3C7' : '#ECFDF5'}" stroke="${travaux > 0 ? '#F59E0B' : '#10B981'}" stroke-width="1"/><text x="${z.x + r + 10}" y="${z.y - r + 4}" text-anchor="middle" fill="${travaux > 0 ? '#92400E' : '#065F46'}" font-size="8.5" font-weight="700" font-family="Inter, sans-serif">${rate}%</text>` : ''}
      </g>`
    }).join('')

    // Build property marker HTML for OSM overlay
    const propertyMarkerHtml = propertyMarkers.map(m => {
      const color = m.type === 'Commerce' ? '#B45309' : m.type === 'Immeuble' ? '#CBD5E1' : m.type === 'Villa' || m.type === 'Maison' ? '#FDE68A' : '#A7F3D0'
      return `<div class="lp-pat-osm-marker" style="
        position:absolute;left:${Math.round(m.lon * 20)}px;top:${Math.round(-m.lat * 20 + 220)}px;width:12px;height:12px;
        background:${color};border:2px solid #fff;border-radius:50%;cursor:pointer;
        box-shadow:0 0 6px rgba(0,0,0,0.3);" data-property-id="${m.id}" title="${esc(m.name)} - ${esc(m.type)}"></div>`
    }).join('')

    return `<div class="lp-pat-map-layout">
      <div class="lp-pat-map-box">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
          <div>
            <h3 style="margin:0;font-size:15.5px">Carte du Patrimoine · Grand Abidjan & Côte d'Ivoire</h3>
            <small style="color:var(--logis-muted)">OpenStreetMap · Cliquez sur une commune ou une ville pour explorer les biens</small>
          </div>
          <div style="display:flex;gap:10px;font-size:11.5px;color:var(--logis-muted);flex-wrap:wrap">
            <span><b style="color:#064E3B">●</b> 100% Occupé</span>
            <span><b style="color:#10B981">●</b> Partiel</span>
            <span><b style="color:#2563EB">●</b> Disponible</span>
            <span><b style="color:#F59E0B">●</b> Travaux</span>
          </div>
        </div>
        <div class="lp-pat-osm-wrapper">
          <div style="position:relative;width:100%;height:420px;">
            <div id="lp-osm-map" style="position:absolute;top:0;left:0;width:100%;height:100%;background:#0698a5;"></div>
            ${propertyMarkerHtml}
            <div style="position:absolute;bottom:12px;left:12px;width:auto;z-index:100">
              <a href="https://www.openstreetmap.org/copyright" target="_blank">
                <img src="https://www.openstreetmap.org/images/osm_88x38.png" alt="OSM logo" style="width:88px;height:38px;border:0;"></a>
            </div>
            <div style="position:absolute;top:12px;left:12px;z-index:100">
              <select id="lp-osm-zoom" style="padding:6px 12px;font-size:12px;border-radius:6px;border:1px solid var(--logis-border);background:var(--logis-surface-alt);color:var(--logis-ink);">
                <option value="12">12</option>
                <option value="13">13</option>
                <option value="14">14</option>
                <option value="15">15</option>
                <option value="16">16</option>
                <option value="17">17</option>
                <option value="18">18</option>
                <option value="19">19</option>
                <option value="20">20</option>
              </select>
            </div>
            <div style="position:absolute;top:12px;right:12px;z-index:100">
              <button id="lp-osm-satellite" title="Satellite" style="padding:6px 12px;font-size:12px;border-radius:6px;border:1px solid var(--logis-border);background:var(--logis-surface-alt);color:var(--logis-ink);">Sat</button>
              <button id="lp-osm-standard" title="Standard" style="padding:6px 12px;font-size:12px;border-radius:6px;border:1px solid var(--logis-primary);background:var(--logis-primary);color:#fff;margin-left:4px;">Std</button>
            </div>
          </div>
          <!-- OSM CSS -->
          <style>
            .lp-pat-osm-controls button { font-size:12px; padding:4px 8px; }
            .lp-pat-osm-zoom select { padding:2px 6px; }
            .lp-pat-osm-marker { width:12px; height:12px; position:absolute; left:0; top:0; border-radius:50%; border:2px solid #fff; box-shadow:0 0 6px rgba(0,0,0,0.3); cursor:pointer; }
          </style>
        </div>
        <div class="lp-pat-zone-chips" aria-label="Sélection rapide de zone">
          ${MAP_ZONES.map(z => {
            const cnt = (groups.get(z.id) || []).length
            return `<button type="button" class="lp-pat-zone-chip ${selectedZone === z.id ? 'active' : ''}" onclick="window.__lpSelectZone('${z.id.replace(/'/g, "\\'")}')">
              <span>${esc(z.label)}</span>
              <span class="cnt">${cnt}</span>
            </button>`
          }).join('')}
        </div>
      </div>

      <aside class="lp-card" style="display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
          <div>
            <span style="font-size:11.5px;text-transform:uppercase;letter-spacing:0.8px;color:var(--logis-muted);font-weight:700">Zone sélectionnée</span>
            <h3 style="margin:2px 0 0;font-size:19px">${esc(selectedZone)}</h3>
          </div>
          <span class="lp-pill ${activeList.length ? 'ok' : 'muted'}">${activeList.length} bien${activeList.length > 1 ? 's' : ''}</span>
        </div>

        <div class="lp-sim-result" style="margin-top:0">
          <div class="lp-sim-row"><span>Taux d'occupation</span><strong>${activeRate}% (${activeOcc}/${activeList.length})</strong></div>
          <div class="lp-bar-track"><div class="lp-bar-fill" style="width:${activeRate}%"></div></div>
          <div class="lp-sim-row"><span>Potentiel locatif mensuel</span><strong>${money(activeRent)}</strong></div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;max-height:420px;overflow-y:auto;padding-right:2px">
          ${activeList.map(m => {
            const p = m.property
            return `<div class="lp-pat-side-item" onclick="openPropertyDossier(${p.id})">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
                <div>
                  <strong style="font-size:14px">${esc(p.name)}</strong>
                  <div style="font-size:12px;color:var(--logis-muted)">${esc(p.type)} · ${esc(p.rooms || 0)} p.${p.area ? ` · ${esc(p.area)} m²` : ''}</div>
                </div>
                <div style="display:flex;gap:4px;flex-wrap:wrap">${renderStatusBadges(m)}</div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px">
                <span style="color:var(--logis-muted)">${esc(p.address || p.city || '—')}</span>
                <strong style="color:var(--logis-primary)">${money(p.rent || 0)}</strong>
              </div>
            </div>`
          }).join('') || `<div class="lp-empty" style="padding:24px 10px">
            <p style="margin:0 0 10px">Aucun bien enregistré dans la zone <b>${esc(selectedZone)}</b>.</p>
            ${canWrite() ? `<button type="button" class="btn primary" onclick="editRecord('properties')">${icon('plus', 16)} Ajouter un bien</button>` : ''}
          </div>`}
        </div>
      </aside>
    </div>`
  }

  window.__lpSelectZone = z => {
    selectedZone = z
    renderPatrimoinePro()
  }

  window.__lpSetPatView = mode => {
    viewMode = mode
    renderPatrimoinePro()
  }

  window.__lpSetPatStatus = st => {
    statusFilter = st
    renderPatrimoinePro()
  }

  window.__lpSetPatType = tp => {
    typeFilter = tp
    renderPatrimoinePro()
  }

  window.__lpSetPatSearch = val => {
    searchQuery = val
    renderPatrimoineBodyOnly()
  }

  function renderPatrimoineBodyOnly() {
    const body = el('lp-pat-body')
    if (!body) return renderPatrimoinePro()
    const allMetas = (state.properties || []).map(getPropertyMeta).reverse()
    const filtered = filterMetas(allMetas)
    const countEl = el('lp-pat-count')
    if (countEl) countEl.textContent = `${filtered.length} bien${filtered.length > 1 ? 's' : ''} affiché${filtered.length > 1 ? 's' : ''}`
    body.innerHTML = viewMode === 'grille'
      ? renderGridView(filtered)
      : viewMode === 'tableau'
        ? renderTableView(filtered)
        : renderMapView(filtered)
  }

  window.renderPatrimoinePro = function renderPatrimoinePro() {
    injectStyles()
    const allMetas = (state.properties || []).map(getPropertyMeta).reverse()
    const filtered = filterMetas(allMetas)

    const total = allMetas.length
    const occupied = allMetas.filter(m => m.isOccupied).length
    const travaux = allMetas.filter(m => m.hasTravaux).length
    const available = allMetas.filter(m => !m.isOccupied && !m.hasTravaux).length
    const occRate = total ? Math.round((occupied / total) * 100) : 0
    const totalRentPotential = allMetas.reduce((s, m) => s + (Number(m.property.rent) || 0), 0)

    el('content').innerHTML = `
      <div class="lp-kpis">
        <div class="lp-kpi accent">
          <span>Patrimoine total</span>
          <strong>${total} bien${total > 1 ? 's' : ''}</strong>
          <small>Potentiel : ${money(totalRentPotential)} / mois</small>
        </div>
        <div class="lp-kpi">
          <span>Taux d'occupation</span>
          <strong style="color:var(--logis-emerald)">${occRate} %</strong>
          <small>${occupied} occupé${occupied > 1 ? 's' : ''} sur ${total}</small>
        </div>
        <div class="lp-kpi">
          <span>Biens disponibles</span>
          <strong style="color:var(--logis-info)">${available}</strong>
          <small>Prêts à la mise en location</small>
        </div>
        <div class="lp-kpi">
          <span>Travaux / Urgences</span>
          <strong style="color:${travaux ? 'var(--logis-warning)' : 'var(--logis-muted)'}">${travaux}</strong>
          <small>Ticket urgent ou en cours</small>
        </div>
      </div>

      <section class="panel" style="padding:16px;margin-bottom:18px">
        <div class="lp-toolbar" style="margin-bottom:12px">
          <div class="lp-pat-controls">
            <div class="lp-pat-search">
              ${icon('search', 16)}
              <input type="search" aria-label="Rechercher un bien" placeholder="Nom, commune, adresse, propriétaire…" value="${esc(searchQuery)}" oninput="window.__lpSetPatSearch(this.value)">
            </div>
            <select class="lp-pat-select" aria-label="Filtrer par type de bien" onchange="window.__lpSetPatType(this.value)">
              <option value="">Tous les types</option>
              ${PROPERTY_TYPES.map(t => `<option value="${esc(t)}" ${typeFilter === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
            </select>
          </div>

          <div class="lp-pat-view-switch" role="tablist" aria-label="Mode d'affichage">
            <button type="button" class="lp-pat-view-btn ${viewMode === 'grille' ? 'active' : ''}" onclick="window.__lpSetPatView('grille')">${icon('dashboard', 15)} Grille</button>
            <button type="button" class="lp-pat-view-btn ${viewMode === 'tableau' ? 'active' : ''}" onclick="window.__lpSetPatView('tableau')">${icon('clipboard', 15)} Tableau</button>
            <button type="button" class="lp-pat-view-btn ${viewMode === 'carte' ? 'active' : ''}" onclick="window.__lpSetPatView('carte')">${icon('map', 15)} Carte</button>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
          <div class="lp-tabs">
            ${STATUS_FILTERS.map(st =>
              `<button type="button" class="lp-tab ${statusFilter === st ? 'active' : ''}" onclick="window.__lpSetPatStatus('${st}')">${st}</button>`
            ).join('')}
          </div>
          <small id="lp-pat-count" style="color:var(--logis-muted);font-weight:600">${filtered.length} bien${filtered.length > 1 ? 's' : ''} affiché${filtered.length > 1 ? 's' : ''}</small>
        </div>
      </section>

      <div id="lp-pat-body">
        ${viewMode === 'grille'
          ? renderGridView(filtered)
          : viewMode === 'tableau'
            ? renderTableView(filtered)
            : renderMapView(filtered)}
      </div>
    `
  }

  // =========================================================================
  // DOSSIER COMPLET D'UN BIEN (MODAL 780px · 5 ONGLETS)
  // =========================================================================
  function getPropertyFinancials(p, leases) {
    const leaseIds = new Set(leases.map(l => l.id))
    const payments = (state.payments || []).filter(pay =>
      leaseIds.has(pay.leaseId) || pay.snapshot?.property?.id === p.id
    ).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))

    const expenses = (state.expenses || []).filter(e => e.propertyId === p.id)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))

    const tickets = (state.tickets || []).filter(t => t.propertyId === p.id)
      .sort((a, b) => b.id - a.id)

    const totalCollected = payments.reduce((s, pay) => s + (Number(pay.amount) || 0), 0)
    const totalExpenses = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0)
    const totalMaintenanceCost = tickets.reduce((s, t) => s + (Number(t.actualCost || t.estimatedCost) || 0), 0)
    const netIncome = totalCollected - totalExpenses

    return { payments, expenses, tickets, totalCollected, totalExpenses, totalMaintenanceCost, netIncome }
  }

  function renderDossierTabContent(meta, fin, tab) {
    const p = meta.property
    const now = today()
    const contacts = new Map((state.contacts || []).map(c => [c.id, c]))
    const mandates = (state.mandates || []).filter(m => m.propertyId === p.id)
    const activeMandate = mandates.find(m => m.start <= now && now <= m.end) || mandates[0] || null

    if (tab === 'general') {
      const pricePerSqm = p.area ? Math.round((Number(p.rent) || 0) / Number(p.area)) : null
      return `
        <div class="stack">
          <div class="lp-dossier-kv">
            <div class="lp-dossier-kv-item"><span>Désignation</span><strong>${esc(p.name)}</strong></div>
            <div class="lp-dossier-kv-item"><span>Type de bien</span><strong>${esc(p.type || '—')}</strong></div>
            <div class="lp-dossier-kv-item"><span>Commune / Ville</span><strong>${esc(p.city || '—')} (${esc(meta.zone)})</strong></div>
            <div class="lp-dossier-kv-item"><span>Adresse précise</span><strong>${esc(p.address || '—')}</strong></div>
            <div class="lp-dossier-kv-item"><span>Pièces & Surface</span><strong>${esc(p.rooms || 0)} pièce${(p.rooms || 0) > 1 ? 's' : ''}${p.area ? ` · ${esc(p.area)} m²` : ''}</strong></div>
          </div>

          <div class="lp-card" style="padding:14px">
            <h4 style="margin:0 0 10px;font-size:14px">Propriétaire & Mandat de gestion</h4>
            <div class="lp-dossier-kv">
              <div class="lp-dossier-kv-item">
                <span>Propriétaire</span>
                <strong>${esc(meta.owner?.name || 'Non attribué')}</strong>
                ${meta.owner?.phone ? `<small style="display:block;color:var(--logis-muted)">${esc(meta.owner.phone)}${meta.owner.email ? ' · ' + esc(meta.owner.email) : ''}</small>` : ''}
              </div>
              <div class="lp-dossier-kv-item">
                <span>Mandat de gestion</span>
                ${activeMandate
                  ? `<strong>Commission ${esc(activeMandate.commission)} %</strong><small style="display:block;color:var(--logis-muted)">Du ${safeDate(activeMandate.start)} au ${safeDate(activeMandate.end)}</small>`
                  : '<strong>Aucun mandat enregistré</strong>'}
              </div>
            </div>
          </div>
        </div>
      `
    }

    if (tab === 'baux') {
      const sortedLeases = meta.leases.slice().sort((a, b) => String(b.start || '').localeCompare(String(a.start || '')))
      return `
        <div class="stack">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <small style="color:var(--logis-muted)">${sortedLeases.length} bail(x) enregistré(s) pour ce bien</small>
            ${canWrite() ? `<button type="button" class="btn primary" style="min-height:34px;padding:4px 12px;font-size:12.5px" onclick="closeModal();editRecord('leases')">${icon('plus', 15)} Nouveau bail</button>` : ''}
          </div>
          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead>
                <tr><th>Locataire</th><th>Période</th><th>Loyer</th><th>Statut</th><th>Actions</th></tr>
              </thead>
              <tbody>
                ${sortedLeases.map(l => {
                  const t = contacts.get(l.tenantId)
                  const isAct = l.start <= now && now <= l.end
                  const statusLabel = isAct ? 'En cours' : l.start > now ? 'À venir' : 'Échu'
                  const statusCls = isAct ? 'ok' : l.start > now ? 'info' : 'muted'
                  return `<tr>
                    <td><b>${esc(t?.name || 'Locataire #' + l.tenantId)}</b>${t?.phone ? `<small style="display:block;color:var(--logis-muted)">${esc(t.phone)}</small>` : ''}</td>
                    <td>${safeDate(l.start)} → ${safeDate(l.end)}</td>
                    <td><b>${money(l.rent || 0)}</b>${l.deposit ? `<small style="display:block;color:var(--logis-muted)">Caution : ${money(l.deposit)}</small>` : ''}</td>
                    <td><span class="lp-pill ${statusCls}">${statusLabel}</span></td>
                    <td>
                      <div style="display:flex;gap:6px">
                        ${typeof printContract === 'function' ? `<button type="button" class="icon-btn" title="Imprimer le bail" onclick="printContract('leases', ${l.id})">${icon('print', 16)}</button>` : ''}
                        ${typeof openDeposit === 'function' ? `<button type="button" class="icon-btn" title="Caution & départ" onclick="openDeposit(${l.id})">${icon('shield', 16)}</button>` : ''}
                      </div>
                    </td>
                  </tr>`
                }).join('') || '<tr><td colspan="5" class="lp-empty">Aucun bail enregistré pour ce bien.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `
    }

    if (tab === 'finances') {
      return `
        <div class="stack">
          <div class="lp-grid-3">
            <div class="lp-kpi" style="padding:14px">
              <span>Loyers encaissés</span>
              <strong style="font-size:19px;color:var(--logis-emerald)">${money(fin.totalCollected)}</strong>
              <small>${fin.payments.length} reçu(s)</small>
            </div>
            <div class="lp-kpi" style="padding:14px">
              <span>Dépenses sur le bien</span>
              <strong style="font-size:19px;color:var(--logis-danger)">${money(fin.totalExpenses)}</strong>
              <small>${fin.expenses.length} dépense(s)</small>
            </div>
            <div class="lp-kpi" style="padding:14px">
              <span>Revenu net cumulé</span>
              <strong style="font-size:19px;color:${fin.netIncome >= 0 ? 'var(--logis-primary)' : 'var(--logis-danger)'}">${fin.netIncome < 0 ? '−' + money(Math.abs(fin.netIncome)) : money(fin.netIncome)}</strong>
              <small>Travaux estimés : ${money(fin.totalMaintenanceCost)}</small>
            </div>
          </div>

          <div>
            <h4 style="margin:0 0 8px;font-size:14px">Derniers encaissements (${fin.payments.length})</h4>
            <div class="lp-table-wrap">
              <table class="lp-table">
                <thead><tr><th>Date</th><th>Reçu</th><th>Mois</th><th>Mode</th><th>Montant</th></tr></thead>
                <tbody>
                  ${fin.payments.slice(0, 8).map(pay => `<tr>
                    <td>${safeDate(pay.date)}</td>
                    <td>${typeof showReceipt === 'function' ? `<button type="button" class="btn" style="min-height:28px;padding:2px 8px;font-size:12px" onclick="showReceipt(${pay.id})">${esc(pay.receipt || '#' + pay.id)}</button>` : esc(pay.receipt || '#' + pay.id)}</td>
                    <td>${pay.month ? fmtMonth(pay.month) : '—'}</td>
                    <td>${esc(pay.method || '—')}</td>
                    <td><b>${money(pay.amount || 0)}</b></td>
                  </tr>`).join('') || '<tr><td colspan="5" class="lp-empty">Aucun encaissement enregistré.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 style="margin:0 0 8px;font-size:14px">Dépenses imputées au bien (${fin.expenses.length})</h4>
            <div class="lp-table-wrap">
              <table class="lp-table">
                <thead><tr><th>Date</th><th>Catégorie</th><th>Fournisseur / Motif</th><th>Imputation</th><th>Montant</th></tr></thead>
                <tbody>
                  ${fin.expenses.slice(0, 8).map(e => `<tr>
                    <td>${safeDate(e.date)}</td>
                    <td>${esc(e.category || '—')}</td>
                    <td><b>${esc(e.vendor || '—')}</b>${e.notes ? `<small style="display:block;color:var(--logis-muted)">${esc(e.notes)}</small>` : ''}</td>
                    <td>${esc(e.imputer || '—')}</td>
                    <td><b>${money(e.amount || 0)}</b></td>
                  </tr>`).join('') || '<tr><td colspan="5" class="lp-empty">Aucune dépense enregistrée sur ce bien.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `
    }

    if (tab === 'maintenance') {
      const prMap = { Urgente: 'urgent', Haute: 'warn', Normale: 'info', Basse: 'muted' }
      const stMap = { Ouvert: 'open', Assigne: 'info', 'En cours': 'progress', Terminé: 'done', Annulé: 'archived' }
      return `
        <div class="stack">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <small style="color:var(--logis-muted)">${fin.tickets.length} ticket(s) · Coût cumulé : <b>${money(fin.totalMaintenanceCost)}</b></small>
            ${canWrite() && typeof openTicketForm === 'function' ? `<button type="button" class="btn primary" style="min-height:36px;padding:6px 12px" onclick="openTicketForm()">${icon('tools', 15)} Nouveau ticket</button>` : ''}
          </div>
          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead><tr><th>Réf.</th><th>Incident / Travaux</th><th>Priorité</th><th>Statut</th><th>Technicien</th><th>Coût</th></tr></thead>
              <tbody>
                ${fin.tickets.map(t => `<tr>
                  <td><b>${esc(t.reference || '#' + t.id)}</b><small style="display:block;color:var(--logis-muted)">${safeDate(t.date)}</small></td>
                  <td><b>${esc(t.title)}</b><small style="display:block;color:var(--logis-muted)">${esc(t.category || '—')}</small></td>
                  <td><span class="lp-pill ${prMap[t.priority] || 'muted'}">${esc(t.priority || 'Normale')}</span></td>
                  <td><span class="lp-pill ${stMap[t.status] || 'muted'}">${esc(t.status || 'Ouvert')}</span></td>
                  <td>${esc(t.technician || 'Non assigné')}</td>
                  <td><b>${money(t.actualCost || t.estimatedCost || 0)}</b></td>
                </tr>`).join('') || '<tr><td colspan="6" class="lp-empty">Aucun ticket de maintenance sur ce bien.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `
    }

    // Tab 5: Documents & Actions
    const visits = (state.visits || []).filter(v => v.propertyId === p.id)
    return `
      <div class="stack">
        <div class="lp-grid-2">
          <div class="lp-card" style="padding:16px;display:flex;flex-direction:column;gap:10px">
            <h4 style="margin:0">Documents & Impressions</h4>
            <button type="button" class="btn primary" onclick="window.__lpPrintPropertySummary(${p.id})">${icon('print', 16)} Imprimer la fiche récapitulative</button>
            ${meta.activeLease && typeof printContract === 'function'
              ? `<button type="button" class="btn" onclick="printContract('leases', ${meta.activeLease.id})">${icon('file', 16)} Contrat de bail actif</button>`
              : '<button type="button" class="btn" disabled>Aucun bail actif à imprimer</button>'}
            ${activeMandate && typeof printContract === 'function'
              ? `<button type="button" class="btn" onclick="printContract('mandates', ${activeMandate.id})">${icon('sign', 16)} Mandat de gestion</button>`
              : ''}
          </div>

          <div class="lp-card" style="padding:16px;display:flex;flex-direction:column;gap:10px">
            <h4 style="margin:0">Actions rapides</h4>
            ${canWrite() ? `<button type="button" class="btn" onclick="closeModal();editRecord('properties', ${p.id})">${icon('edit', 16)} Modifier la fiche du bien</button>` : ''}
            ${canWrite() && typeof openTicketForm === 'function' ? `<button type="button" class="btn" onclick="openTicketForm()">${icon('tools', 16)} Déclarer un incident / travaux</button>` : ''}
            ${canWrite() && meta.activeLease && typeof collect === 'function' ? `<button type="button" class="btn" onclick="closeModal();collect(${meta.activeLease.id})">${icon('wallet', 16)} Encaisser un loyer</button>` : ''}
            ${canDelete() ? `<button type="button" class="btn danger" onclick="window.__lpDeleteProperty(${p.id})">${icon('trash', 16)} Supprimer ce bien</button>` : ''}
          </div>
        </div>

        <div class="lp-card" style="padding:14px">
          <h4 style="margin:0 0 8px;font-size:14px">Visites & États des lieux associés (${visits.length})</h4>
          ${visits.length
            ? `<div style="display:flex;flex-direction:column;gap:6px">${visits.slice(0, 6).map(v =>
                `<div class="lp-sim-row" style="padding:6px 10px;border-radius:8px;background:var(--logis-surface-alt)">
                  <span><b>${esc(v.type || 'Visite')}</b> · ${safeDate(v.date)}</span>
                  <span class="lp-pill info">${esc(v.status || 'Planifiée')}</span>
                </div>`
              ).join('')}</div>`
            : '<small style="color:var(--logis-muted)">Aucune visite enregistrée pour ce bien.</small>'}
        </div>
      </div>
    `
  }

  window.__lpSwitchDossierTab = tab => {
    activeDossierTab = tab
    if (activeDossierId != null) renderPropertyDossierModal(activeDossierId)
  }

  window.__lpDeleteProperty = async id => {
    if (!canDelete()) return toast('Droits insuffisants.', 'error')
    if (!confirm('Supprimer définitivement ce bien immobilier ?')) return
    try {
      await removeRow('properties', id)
      closeModal()
      toast('Bien supprimé')
    } catch (e) {
      toast(e.message || 'Suppression impossible', 'error')
    }
  }

  window.__lpPrintPropertySummary = id => {
    const p = (state.properties || []).find(x => x.id === id)
    if (!p) return toast('Bien introuvable.', 'error')
    const meta = getPropertyMeta(p)
    const fin = getPropertyFinancials(p, meta.leases)
    const agency = state.agency?.[0] || { name: 'LOGIS PRO AFRICA' }
    const win = window.open('', '_blank', 'width=840,height=900')
    if (!win) {
      window.print()
      return
    }
    win.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche Bien · ${esc(p.name)}</title>
      <style>
        body{font-family:Inter,Segoe UI,sans-serif;color:#0F172A;padding:28px;max-width:780px;margin:0 auto;font-size:13.5px;line-height:1.5}
        .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #064E3B;padding-bottom:12px;margin-bottom:18px}
        h1{margin:0;font-size:20px;color:#064E3B}
        h2{font-size:14px;text-transform:uppercase;letter-spacing:.6px;color:#064E3B;border-bottom:1px solid #E2E8F0;padding-bottom:4px;margin:18px 0 10px}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .box{background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:10px}
        .box small{display:block;color:#64748B;font-size:11px}
        table{width:100%;border-collapse:collapse;font-size:12.5px}
        th,td{border-bottom:1px solid #E2E8F0;padding:7px 8px;text-align:left}
        th{background:#F1F5F9;color:#475569}
        @media print{body{padding:0}}
      </style></head><body>
      <div class="head">
        <div><h1>${esc(p.name)}</h1><div>${esc(p.type)} · ${esc(p.city || meta.zone)} · ${esc(p.address || '')}</div></div>
        <div style="text-align:right"><b>${esc(agency.name)}</b><br><small>Édité le ${safeDate(today())}</small></div>
      </div>
      <h2>Informations générales</h2>
      <div class="grid">
        <div class="box"><small>Statut</small><strong>${esc(meta.primaryStatus)}${meta.hasTravaux && meta.isOccupied ? ' (Travaux en cours)' : ''}</strong></div>
        <div class="box"><small>Loyer mensuel</small><strong>${money(p.rent || 0)}</strong></div>
        <div class="box"><small>Caractéristiques</strong>${esc(p.rooms || 0)} pièces${p.area ? ' · ' + esc(p.area) + ' m²' : ''}</strong></div>
        <div class="box"><small>Propriétaire</small><strong>${esc(meta.owner?.name || '—')}</strong>${meta.owner?.phone ? ' · ' + esc(meta.owner.phone) : ''}</div>
      </div>
      <h2>Synthèse financière</h2>
      <div class="grid">
        <div class="box"><small>Total encaissé (${fin.payments.length} reçus)</small><strong>${money(fin.totalCollected)}</strong></div>
        <div class="box"><small>Dépenses imputées (${fin.expenses.length})</small><strong>${money(fin.totalExpenses)}</strong></div>
        <div class="box"><small>Revenu net cumulé</small><strong>${money(fin.netIncome)}</strong></div>
        <div class="box"><small>Maintenance (${fin.tickets.length} tickets)</small><strong>${money(fin.totalMaintenanceCost)}</strong></div>
      </div>
      <h2>Baux (${meta.leases.length})</h2>
      <table><thead><tr><th>Locataire</th><th>Début</th><th>Fin</th><th>Loyer</th></tr></thead><tbody>
        ${meta.leases.map(l => {
          const t = (state.contacts || []).find(c => c.id === l.tenantId)
          return `<tr><td>${esc(t?.name || '—')}</td><td>${safeDate(l.start)}</td><td>${safeDate(l.end)}</td><td>${money(l.rent || 0)}</td></tr>`
        }).join('') || '<tr><td colspan="4">Aucun bail</td></tr>'}
      </tbody></table>
      <script>window.onload=()=>window.print()<\/script>
    </body></html>`)
    win.document.close()
  }

  function renderPropertyDossierModal(propertyId) {
    const p = (state.properties || []).find(x => x.id === propertyId)
    if (!p) return toast('Bien immobilier introuvable.', 'error')
    injectStyles()
    const meta = getPropertyMeta(p)
    const fin = getPropertyFinancials(p, meta.leases)

    const tabs = [
      ['general', 'Général'],
      ['baux', `Baux & Occupants (${meta.leases.length})`],
      ['finances', 'Finances'],
      ['maintenance', `Maintenance (${fin.tickets.length})`],
      ['documents', 'Documents & Actions']
    ]

    modal(`Dossier du bien · ${p.name}`, `
      <div class="lp-dossier-head">
        <div>
          <h3>${esc(p.name)}</h3>
          <small>${esc(p.type || 'Bien')} · ${esc([p.city, p.address].filter(Boolean).join(' · ') || meta.zone)}</small>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          ${renderStatusBadges(meta)}
          <strong style="font-size:17px;font-family:var(--font-display)">${money(p.rent || 0)} / mois</strong>
        </div>
      </div>

      <div class="lp-tabs" style="margin-bottom:16px" role="tablist">
        ${tabs.map(([key, label]) =>
          `<button type="button" class="lp-tab ${activeDossierTab === key ? 'active' : ''}" onclick="window.__lpSwitchDossierTab('${key}')">${label}</button>`
        ).join('')}
      </div>

      <div id="lp-dossier-pane">
        ${renderDossierTabContent(meta, fin, activeDossierTab)}
      </div>
    `, 780)
  }

  window.openPropertyDossier = function openPropertyDossier(propertyId) {
    activeDossierId = Number(propertyId)
    activeDossierTab = 'general'
    renderPropertyDossierModal(activeDossierId)
  }
})()