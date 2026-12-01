/* CHAmp-Lite extra: the Utilities reference lists, Buyers, and Recently Deleted. NOT loaded at startup.
 * Screens and saving are CHAmp's own code, copied. Changing a list needs signal. */
(function(){
  'use strict';
  if(Lite.lists) return;
  var S = Lite.records.shared;
  var D = Lite.data, HEADERS = Lite.HEADERS;
  var escapeHtml = Lite.escapeHtml, cowNumCmp = Lite.cowNumCmp;
  function api(path, options){ return Lite.api(path, options); }
  function showToast(m){ Lite.toast(m); }
  // CHAmp's dark text and titles in pop-ups
  function openModal(html){
    const m = Lite.openModal(html); m.style.color = '#2B2620';
    const t = m.querySelector('.modal-title'); if(t) t.style.color = '#2B2620';
    return m;
  }
  function closeModal(){ Lite.closeModal(); }
  function el(id){ return document.getElementById(id); }
  function useLists(names){ Lite.need(names); }
  function keep(names){ names.forEach(function(n){ Lite.saveCopy(n); }); }
  var calfSexLabel = S.calfSexLabel;
  var fmtDate = S.fmtDate;
  var fmtDateShort = S.fmtDateShort;
  var localDateFromTimestamp = function(ts){
    if(!ts) return '';
    const d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  };
  const BULL_CATEGORIES = ['Sires','Embryos','Herd bulls'];
  function bullCategoryOf(b){ return BULL_CATEGORIES.includes(b.category) ? b.category : 'Sires'; }
  var buyersList = [];
  function saveOfflineCache(){ keep(['cows','calvings']); }
  var deletedRecords = [];

  // ---- CHAmp's code, copied ----
  function ownerColor(owner){
    if(owner === 'JF') return '#D46A8C';
    if(owner === 'FCC') return '#D4B93C';
    if(owner === 'Kellan') return '#000000';
    if(owner === 'Clint') return '#FFFFFF';
    if(owner === 'LA') return '#4A7A3D';
    return null;
  }
  function renderBullsList(){
    keep(['bulls']);
    const listEl = document.getElementById('manageBullsList');
    const emptyEl = document.getElementById('manageBullsEmptyState');
    if(!listEl) return;
    if(emptyEl) emptyEl.classList.add('hidden');
    listEl.innerHTML = BULL_CATEGORIES.map(cat=>{
      const items = D.bulls.filter(b=>bullCategoryOf(b)===cat).sort((a,b)=>a.name.localeCompare(b.name));
      const cards = items.length ? items.map(b=>`
        <div class="cow-card" style="cursor:default;">
          <div><div class="cow-num" style="font-size:17px;">${escapeHtml(b.name)}${b.code ? ` <span style="font-size:14px;color:#6b6350;font-weight:400;">— ${escapeHtml(b.code)}</span>` : ''}</div></div>
          <div style="display:flex;align-items:center;">
            <button class="edit-bull-btn" data-id="${escapeHtml(b.id)}" data-name="${escapeHtml(b.name)}" data-code="${escapeHtml(b.code||'')}" data-cat="${escapeHtml(bullCategoryOf(b))}" title="Edit" style="background:none;border:none;color:#a08f6b;font-size:20px;cursor:pointer;padding:4px 8px;">&#9998;</button>
            <button class="remove-bull-btn" data-id="${escapeHtml(b.id)}" data-name="${escapeHtml(b.name)}" title="Remove" style="background:none;border:none;color:#a08f6b;font-size:22px;cursor:pointer;padding:4px 8px;">&times;</button>
          </div>
        </div>
      `).join('') : `<div class="empty" style="margin-bottom:14px;">No ${cat.toLowerCase()} yet.</div>`;
      return `<button class="btn btn-nav-tool btn-full add-bull-btn" data-cat="${cat}" style="margin-bottom:8px;justify-content:space-between;"><span>${cat}</span><span>+ Add</span></button>${cards}<div style="height:12px;"></div>`;
    }).join('');
    listEl.querySelectorAll('.add-bull-btn').forEach(btn=>{
      btn.addEventListener('click', ()=> addBullModal(btn.dataset.cat));
    });
    listEl.querySelectorAll('.remove-bull-btn').forEach(btn=>{
      btn.addEventListener('click', ()=> removeBull(btn.dataset.id, btn.dataset.name));
    });
    listEl.querySelectorAll('.edit-bull-btn').forEach(btn=>{
      btn.addEventListener('click', ()=> editBullCodeModal(btn.dataset.id, btn.dataset.name, btn.dataset.code, btn.dataset.cat));
    });
  }
  function editBullCodeModal(id, name, currentCode, currentCat){
    const modal = openModal(`
      <div class="modal-title">${escapeHtml(name)}</div>
      <div class="field">
        <label>Code</label>
        <input type="text" id="editBullCodeInput" placeholder="e.g. registration or tag number" value="${escapeHtml(currentCode||'')}" autofocus/>
      </div>
      <div class="field">
        <label>List</label>
        <select id="editBullCatSelect">
          ${BULL_CATEGORIES.map(c=>`<option value="${escapeHtml(c)}" ${c===currentCat ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
        </select>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelEditBullCode">Cancel</button>
        <button class="btn btn-barn" id="confirmEditBullCode">Save</button>
      </div>
    `);
    modal.querySelector('#cancelEditBullCode').addEventListener('click', closeModal);
    modal.querySelector('#confirmEditBullCode').addEventListener('click', async ()=>{
      const code = modal.querySelector('#editBullCodeInput').value.trim();
      const category = modal.querySelector('#editBullCatSelect').value;
      const btn = modal.querySelector('#confirmEditBullCode');
      btn.disabled = true;
      try{
        const updated = await api('/bulls?id=eq.' + encodeURIComponent(id), {
          method:'PATCH',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ code: code||null, category })
        });
        const idx = D.bulls.findIndex(b=>b.id===id);
        if(idx !== -1) D.bulls[idx] = updated[0];
        closeModal();
        renderBullsList();
        showToast('Saved');
      }catch(e){
        btn.disabled = false;
        showToast('Could not save — try again');
      }
    });
  }
  function addBullModal(category){
    const cat = BULL_CATEGORIES.includes(category) ? category : 'Sires';
    const singular = cat === 'Sires' ? 'Sire' : (cat === 'Embryos' ? 'Embryo' : 'Herd Bull');
    const modal = openModal(`
      <div class="modal-title">Add ${singular}</div>
      <div class="field">
        <label>${singular} Name</label>
        <input type="text" id="newBullName" placeholder="Type name or ID" autofocus/>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelAddBull">Cancel</button>
        <button class="btn btn-barn" id="confirmAddBull">Add ${singular}</button>
      </div>
    `);
    modal.querySelector('#cancelAddBull').addEventListener('click', closeModal);
    modal.querySelector('#confirmAddBull').addEventListener('click', async ()=>{
      const name = modal.querySelector('#newBullName').value.trim();
      if(!name){ showToast('Enter a name'); return; }
      if(D.bulls.some(b=>b.name.toLowerCase()===name.toLowerCase())){ showToast('That name is already in a list'); return; }
      const btn = modal.querySelector('#confirmAddBull');
      btn.disabled = true;
      try{
        const inserted = await api('/bulls', {
          method:'POST',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ name, category: cat })
        });
        D.bulls.push(inserted[0]);
        closeModal();
        renderBullsList();
        showToast(singular + ' added');
      }catch(e){
        btn.disabled = false;
        showToast('Could not add — try again');
      }
    });
  }
  async function removeBull(id, name){
    if(!confirm(`Remove "${name}" from the list? Past records that used this name are unaffected.`)) return;
    try{
      await api('/bulls?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      D.bulls = D.bulls.filter(b=>b.id!==id);
      renderBullsList();
      showToast('Removed');
    }catch(e){
      showToast('Could not remove — try again');
    }
  }
  function renderMedicinesList(){
    keep(['medicines']);
    const listEl = document.getElementById('manageMedsList');
    const emptyEl = document.getElementById('manageMedsEmptyState');
    if(!listEl) return;
    const sorted = [...D.medicines].sort((a,b)=>a.name.localeCompare(b.name));
    emptyEl.classList.toggle('hidden', sorted.length !== 0);
    listEl.innerHTML = sorted.map(m=>`
      <div class="cow-card" style="cursor:default;">
        <div><div class="cow-num" style="font-size:17px;">${escapeHtml(m.name)}</div></div>
        <button class="remove-med-btn" data-id="${escapeHtml(m.id)}" data-name="${escapeHtml(m.name)}" title="Remove medicine" style="background:none;border:none;color:#a08f6b;font-size:22px;cursor:pointer;padding:4px 8px;">&times;</button>
      </div>
    `).join('');
    listEl.querySelectorAll('.remove-med-btn').forEach(btn=>{
      btn.addEventListener('click', ()=> removeMedicine(btn.dataset.id, btn.dataset.name));
    });
  }
  function addMedicineModal(){
    const modal = openModal(`
      <div class="modal-title">Add Medicine</div>
      <div class="field">
        <label>Medicine Name</label>
        <input type="text" id="newMedName" placeholder="e.g. LA-200" autofocus/>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelAddMed">Cancel</button>
        <button class="btn btn-barn" id="confirmAddMed">Add Medicine</button>
      </div>
    `);
    modal.querySelector('#cancelAddMed').addEventListener('click', closeModal);
    modal.querySelector('#confirmAddMed').addEventListener('click', async ()=>{
      const name = modal.querySelector('#newMedName').value.trim();
      if(!name){ showToast('Enter a medicine name'); return; }
      if(D.medicines.some(m=>m.name.toLowerCase()===name.toLowerCase())){ showToast('That medicine is already in the list'); return; }
      const btn = modal.querySelector('#confirmAddMed');
      btn.disabled = true;
      try{
        const inserted = await api('/medicines', {
          method:'POST',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ name })
        });
        D.medicines.push(inserted[0]);
        closeModal();
        renderMedicinesList();
        showToast('Medicine added');
      }catch(e){
        btn.disabled = false;
        showToast('Could not add — try again');
      }
    });
  }
  async function removeMedicine(id, name){
    if(!confirm(`Remove "${name}" from the medicine list? Past records that used this name are unaffected.`)) return;
    try{
      await api('/medicines?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      D.medicines = D.medicines.filter(m=>m.id!==id);
      renderMedicinesList();
      showToast('Medicine removed');
    }catch(e){
      showToast('Could not remove — try again');
    }
  }
  function renderLocationsList(){
    keep(['locations']);
    const listEl = document.getElementById('manageLocationsList');
    const emptyEl = document.getElementById('manageLocationsEmptyState');
    if(!listEl) return;
    const sorted = [...D.locations].sort((a,b)=>a.name.localeCompare(b.name));
    emptyEl.classList.toggle('hidden', sorted.length !== 0);
    listEl.innerHTML = sorted.map(l=>`
      <div class="cow-card" style="cursor:default;">
        <div><div class="cow-num" style="font-size:17px;">${escapeHtml(l.name)}</div></div>
        <button class="remove-location-btn" data-id="${escapeHtml(l.id)}" data-name="${escapeHtml(l.name)}" title="Remove location" style="background:none;border:none;color:#a08f6b;font-size:22px;cursor:pointer;padding:4px 8px;">&times;</button>
      </div>
    `).join('');
    listEl.querySelectorAll('.remove-location-btn').forEach(btn=>{
      btn.addEventListener('click', ()=> removeLocation(btn.dataset.id, btn.dataset.name));
    });
  }
  function addLocationModal(){
    const modal = openModal(`
      <div class="modal-title">Add Location</div>
      <div class="field">
        <label>Location Name</label>
        <input type="text" id="newLocationName" placeholder="e.g. Home" autofocus/>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelAddLocation">Cancel</button>
        <button class="btn btn-barn" id="confirmAddLocation">Add Location</button>
      </div>
    `);
    modal.querySelector('#cancelAddLocation').addEventListener('click', closeModal);
    modal.querySelector('#confirmAddLocation').addEventListener('click', async ()=>{
      const name = modal.querySelector('#newLocationName').value.trim();
      if(!name){ showToast('Enter a location name'); return; }
      if(D.locations.some(l=>l.name.toLowerCase()===name.toLowerCase())){ showToast('That location is already in the list'); return; }
      const btn = modal.querySelector('#confirmAddLocation');
      btn.disabled = true;
      try{
        const inserted = await api('/locations', {
          method:'POST',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ name })
        });
        D.locations.push(inserted[0]);
        closeModal();
        renderLocationsList();
        showToast('Location added');
      }catch(e){
        btn.disabled = false;
        showToast('Could not add — try again');
      }
    });
  }
  async function removeLocation(id, name){
    if(!confirm(`Remove "${name}" from the location list? Cows already set to this location are unaffected.`)) return;
    try{
      await api('/locations?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      D.locations = D.locations.filter(l=>l.id!==id);
      renderLocationsList();
      showToast('Location removed');
    }catch(e){
      showToast('Could not remove — try again');
    }
  }
  function renderOwnersList(){
    keep(['owners']);
    const listEl = document.getElementById('manageOwnersList');
    const emptyEl = document.getElementById('manageOwnersEmptyState');
    if(!listEl) return;
    const sorted = [...D.owners].sort((a,b)=>a.name.localeCompare(b.name));
    emptyEl.classList.toggle('hidden', sorted.length !== 0);
    listEl.innerHTML = sorted.map(o=>{
      const oColor = ownerColor(o.name);
      const colorStyle = oColor ? `color:${oColor};${oColor==='#FFFFFF' ? 'text-shadow:0 0 2px #000,0 0 1px #000;' : ''}` : '';
      return `
      <div class="cow-card" style="cursor:default;">
        <div><div class="cow-num" style="font-size:17px;${colorStyle}">${escapeHtml(o.name)}</div></div>
        <button class="remove-owner-btn" data-id="${escapeHtml(o.id)}" data-name="${escapeHtml(o.name)}" title="Remove owner" style="background:none;border:none;color:#a08f6b;font-size:22px;cursor:pointer;padding:4px 8px;">&times;</button>
      </div>
    `;
    }).join('');
    listEl.querySelectorAll('.remove-owner-btn').forEach(btn=>{
      btn.addEventListener('click', ()=> removeOwner(btn.dataset.id, btn.dataset.name));
    });
  }
  function addOwnerModal(){
    const modal = openModal(`
      <div class="modal-title">Add Owner</div>
      <div class="field">
        <label>Owner Name</label>
        <input type="text" id="newOwnerName" placeholder="e.g. JF" autofocus/>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelAddOwner">Cancel</button>
        <button class="btn btn-barn" id="confirmAddOwner">Add Owner</button>
      </div>
    `);
    modal.querySelector('#cancelAddOwner').addEventListener('click', closeModal);
    modal.querySelector('#confirmAddOwner').addEventListener('click', async ()=>{
      const name = modal.querySelector('#newOwnerName').value.trim();
      if(!name){ showToast('Enter an owner name'); return; }
      if(D.owners.some(o=>o.name.toLowerCase()===name.toLowerCase())){ showToast('That owner is already in the list'); return; }
      const btn = modal.querySelector('#confirmAddOwner');
      btn.disabled = true;
      try{
        const inserted = await api('/owners', {
          method:'POST',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ name })
        });
        D.owners.push(inserted[0]);
        closeModal();
        renderOwnersList();
        showToast('Owner added');
      }catch(e){
        btn.disabled = false;
        showToast('Could not add — try again');
      }
    });
  }
  async function removeOwner(id, name){
    if(!confirm(`Remove "${name}" from the owner list? Cows already set to this owner are unaffected.`)) return;
    try{
      await api('/owners?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      D.owners = D.owners.filter(o=>o.id!==id);
      renderOwnersList();
      showToast('Owner removed');
    }catch(e){
      showToast('Could not remove — try again');
    }
  }
  function renderGroupsList(){
    keep(['cow_groups']);
    const listEl = document.getElementById('manageGroupsList');
    const emptyEl = document.getElementById('manageGroupsEmptyState');
    if(!listEl) return;
    const sorted = [...D.cow_groups].sort((a,b)=>a.name.localeCompare(b.name));
    emptyEl.classList.toggle('hidden', sorted.length !== 0);
    listEl.innerHTML = sorted.map(g=>`
      <div class="cow-card" style="cursor:default;">
        <div><div class="cow-num" style="font-size:17px;">${escapeHtml(g.name)}</div></div>
        <button class="remove-group-btn" data-id="${escapeHtml(g.id)}" data-name="${escapeHtml(g.name)}" title="Remove group" style="background:none;border:none;color:#a08f6b;font-size:22px;cursor:pointer;padding:4px 8px;">&times;</button>
      </div>
    `).join('');
    listEl.querySelectorAll('.remove-group-btn').forEach(btn=>{
      btn.addEventListener('click', ()=> removeGroup(btn.dataset.id, btn.dataset.name));
    });
  }
  function addGroupModal(){
    const modal = openModal(`
      <div class="modal-title">Add Group</div>
      <div class="field">
        <label>Group Name</label>
        <input type="text" id="newGroupName" placeholder="e.g. 2026 Fall Heifers" autofocus/>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelAddGroup">Cancel</button>
        <button class="btn btn-barn" id="confirmAddGroup">Add Group</button>
      </div>
    `);
    modal.querySelector('#cancelAddGroup').addEventListener('click', closeModal);
    modal.querySelector('#confirmAddGroup').addEventListener('click', async ()=>{
      const name = modal.querySelector('#newGroupName').value.trim();
      if(!name){ showToast('Enter a group name'); return; }
      if(D.cow_groups.some(g=>g.name.toLowerCase()===name.toLowerCase())){ showToast('That group is already in the list'); return; }
      const btn = modal.querySelector('#confirmAddGroup');
      btn.disabled = true;
      try{
        const inserted = await api('/cow_groups', {
          method:'POST',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ name })
        });
        D.cow_groups.push(inserted[0]);
        closeModal();
        renderGroupsList();
        showToast('Group added');
      }catch(e){
        btn.disabled = false;
        showToast('Could not add — try again');
      }
    });
  }
  async function removeGroup(id, name){
    if(!confirm(`Remove "${name}" from the group list? Cows already set to this group are unaffected.`)) return;
    try{
      await api('/cow_groups?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      D.cow_groups = D.cow_groups.filter(g=>g.id!==id);
      renderGroupsList();
      showToast('Group removed');
    }catch(e){
      showToast('Could not remove — try again');
    }
  }
  function renderReasonsList(){
    keep(['med_reasons']);
    const listEl = document.getElementById('manageReasonsList');
    const emptyEl = document.getElementById('manageReasonsEmptyState');
    if(!listEl) return;
    const sorted = [...D.med_reasons].sort((a,b)=>a.name.localeCompare(b.name));
    emptyEl.classList.toggle('hidden', sorted.length !== 0);
    listEl.innerHTML = sorted.map(r=>`
      <div class="cow-card" style="cursor:default;">
        <div><div class="cow-num" style="font-size:17px;">${escapeHtml(r.name)}</div></div>
        <button class="remove-reason-btn" data-id="${escapeHtml(r.id)}" data-name="${escapeHtml(r.name)}" title="Remove reason" style="background:none;border:none;color:#a08f6b;font-size:22px;cursor:pointer;padding:4px 8px;">&times;</button>
      </div>
    `).join('');
    listEl.querySelectorAll('.remove-reason-btn').forEach(btn=>{
      btn.addEventListener('click', ()=> removeReason(btn.dataset.id, btn.dataset.name));
    });
  }
  function addReasonModal(){
    const modal = openModal(`
      <div class="modal-title">Add Reason</div>
      <div class="field">
        <label>Reason</label>
        <input type="text" id="newReasonName" placeholder="e.g. Foot rot" autofocus/>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelAddReason">Cancel</button>
        <button class="btn btn-barn" id="confirmAddReason">Add Reason</button>
      </div>
    `);
    modal.querySelector('#cancelAddReason').addEventListener('click', closeModal);
    modal.querySelector('#confirmAddReason').addEventListener('click', async ()=>{
      const name = modal.querySelector('#newReasonName').value.trim();
      if(!name){ showToast('Enter a reason'); return; }
      if(D.med_reasons.some(r=>r.name.toLowerCase()===name.toLowerCase())){ showToast('That reason is already in the list'); return; }
      const btn = modal.querySelector('#confirmAddReason');
      btn.disabled = true;
      try{
        const inserted = await api('/med_reasons', {
          method:'POST',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ name })
        });
        D.med_reasons.push(inserted[0]);
        closeModal();
        renderReasonsList();
        showToast('Reason added');
      }catch(e){
        btn.disabled = false;
        showToast('Could not add — try again');
      }
    });
  }
  async function removeReason(id, name){
    if(!confirm(`Remove "${name}" from the reason list? Past records that used this reason are unaffected.`)) return;
    try{
      await api('/med_reasons?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      D.med_reasons = D.med_reasons.filter(r=>r.id!==id);
      renderReasonsList();
      showToast('Reason removed');
    }catch(e){
      showToast('Could not remove — try again');
    }
  }
  async function buyersModal(){
    try{ buyersList = await api('/buyers?select=*&order=name.asc', { method:'GET' }) || []; }
    catch(e){ showToast('Need signal to open the buyer list'); return; }
    if(document.querySelector('.modal-backdrop')) return;
    const modal = openModal(`
      <div class="modal-title">Buyers</div>
      <div id="buyersListBox"></div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="closeBuyers">Close</button>
        <button class="btn btn-barn" id="addBuyerBtn">Add Buyer</button>
      </div>
    `);
    const box = modal.querySelector('#buyersListBox');
    function line2(b){
      const place = [b.city, [b.state, b.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
      return [place, b.phone].filter(Boolean).join(' · ');
    }
    function addrLine(b){
      return b.address || '';
    }
    function draw(){
      S.resetBuyers();   // the Sold pop-up reads the list again next time
      const sorted = [...buyersList].sort((a,b)=>a.name.localeCompare(b.name));
      box.innerHTML = sorted.length ? sorted.map(b=>`
        <div class="cow-card buyer-row" data-id="${escapeHtml(b.id)}" style="cursor:pointer;">
          <div>
            <div class="cow-num" style="font-size:17px;">${escapeHtml(b.name)}</div>
            ${addrLine(b) ? `<div style="font-family:Arial,sans-serif;font-size:13px;color:#44627F;margin-top:2px;">${escapeHtml(addrLine(b))}</div>` : ''}
            ${line2(b) ? `<div style="font-family:Arial,sans-serif;font-size:13px;color:#44627F;margin-top:2px;">${escapeHtml(line2(b))}</div>` : ''}
          </div>
          <div title="Edit" style="color:#2E88C4;font-size:20px;">&#9998;</div>
        </div>`).join('') : '<div class="empty">No buyers in the list yet.</div>';
      box.querySelectorAll('.buyer-row').forEach(row=>{
        row.addEventListener('click', ()=> buyerForm(buyersList.find(b=>b.id === row.dataset.id)));
      });
    }
    draw();
    modal.querySelector('#closeBuyers').addEventListener('click', closeModal);
    modal.querySelector('#addBuyerBtn').addEventListener('click', ()=> buyerForm(null));
    function buyerForm(existing){
      const e = existing || {};
      const f = openModal(`
        <div class="modal-title">${existing ? 'Edit Buyer' : 'Add Buyer'}</div>
        <div class="field"><label>Name</label><input type="text" id="buyerName" value="${escapeHtml(e.name || '')}" placeholder="e.g. Clarinda Livestock"/></div>
        <div class="field"><label>Address</label><input type="text" id="buyerAddress" value="${escapeHtml(e.address || '')}"/></div>
        <div class="field"><label>City</label><input type="text" id="buyerCity" value="${escapeHtml(e.city || '')}"/></div>
        <div style="display:flex;gap:10px;">
          <div class="field" style="flex:1;"><label>State</label><input type="text" id="buyerState" maxlength="2" autocapitalize="characters" value="${escapeHtml(e.state || '')}" placeholder="MO"/></div>
          <div class="field" style="flex:1.4;"><label>Zip</label><input type="text" id="buyerZip" inputmode="numeric" maxlength="10" value="${escapeHtml(e.zip || '')}"/></div>
        </div>
        <div class="field"><label>Phone</label><input type="tel" id="buyerPhone" value="${escapeHtml(e.phone || '')}" placeholder="(660) 555-0123"/></div>
        <div class="modal-actions">
          ${existing ? '<button class="btn btn-outline" id="buyerRemoveBtn">Remove</button>' : '<button class="btn btn-outline" id="buyerCancelBtn">Cancel</button>'}
          <button class="btn btn-barn" id="buyerSaveBtn">Save</button>
        </div>
      `);
      const cancel = f.querySelector('#buyerCancelBtn');
      if(cancel) cancel.addEventListener('click', closeModal);
      const rm = f.querySelector('#buyerRemoveBtn');
      if(rm) rm.addEventListener('click', async ()=>{
        if(!confirm(`Remove "${e.name}" from the buyer list? Sales already saved with this buyer keep the name.`)) return;
        try{
          await api('/buyers?id=eq.' + encodeURIComponent(e.id), { method:'DELETE' });
          buyersList = buyersList.filter(b=>b.id !== e.id);
          closeModal(); draw(); showToast('Buyer removed');
        }catch(err){ showToast('Could not remove — try again'); }
      });
      f.querySelector('#buyerSaveBtn').addEventListener('click', async ()=>{
        const get = id => f.querySelector('#' + id).value.trim();
        const name = get('buyerName');
        if(!name){ showToast('Enter a buyer name'); return; }
        if(buyersList.some(b=>b.id !== e.id && b.name.toLowerCase() === name.toLowerCase())){ showToast('That buyer is already in the list'); return; }
        const body = { name, address: get('buyerAddress') || null, city: get('buyerCity') || null, state: get('buyerState').toUpperCase() || null, zip: get('buyerZip') || null, phone: get('buyerPhone') || null };
        const btn = f.querySelector('#buyerSaveBtn'); btn.disabled = true;
        try{
          if(existing){
            const upd = await api('/buyers?id=eq.' + encodeURIComponent(e.id), { method:'PATCH', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}), body: JSON.stringify(body) });
            const idx = buyersList.findIndex(b=>b.id === e.id);
            if(idx !== -1 && upd && upd[0]) buyersList[idx] = upd[0];
            // keep the name on past sales in step if the buyer was renamed
            if(e.name !== name){
              try{
                await api('/cows?sold_to=eq.' + encodeURIComponent(e.name), { method:'PATCH', body: JSON.stringify({ sold_to: name }) });
                await api('/calvings?sold_to=eq.' + encodeURIComponent(e.name), { method:'PATCH', body: JSON.stringify({ sold_to: name }) });
                D.cows.forEach(c=>{ if(c.sold_to === e.name) c.sold_to = name; });
                D.calvings.forEach(c=>{ if(c.sold_to === e.name) c.sold_to = name; });
                saveOfflineCache();
              }catch(err){ /* names on old sales stay as they were */ }
            }
          } else {
            const ins = await api('/buyers', { method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}), body: JSON.stringify(body) });
            if(ins && ins[0]) buyersList.push(ins[0]);
          }
          closeModal(); draw(); showToast('Buyer saved');
        }catch(err){ btn.disabled = false; showToast('Could not save — try again'); }
      });
    }
  }
  function renderRecentlyDeleted(){
    const listEl = document.getElementById('recentlyDeletedList');
    if(deletedRecords.length === 0){
      listEl.innerHTML = '<p class="empty">Nothing deleted in the last 30 days.</p>';
      return;
    }
    const tableLabels = { treatments:'Med', calvings:'Calving', general_notes:'Note', weights:'Weight', breeding_records:'Breeding' };
    listEl.innerHTML = `
      <div style="overflow-x:auto;">
        <table style="width:100%;border-collapse:collapse;font-family:Arial,sans-serif;font-size:13px;">
          <thead><tr style="background:#EFE8D8;"><th style="text-align:left;padding:8px;">Deleted</th><th style="text-align:left;padding:8px;">Type</th><th style="text-align:left;padding:8px;">Cow #</th><th style="text-align:left;padding:8px;">Details</th></tr></thead>
          <tbody>
            ${deletedRecords.map((d,i)=>{
              const data = d.record_data || {};
              let details = '';
              if(d.table_name === 'treatments') details = data.medicine ? `${data.medicine}${data.reason ? ' / '+data.reason : ''}` : (data.notes||'');
              else if(d.table_name === 'calvings') details = `${calfSexLabel(data.calf_sex)} calf`;
              else if(d.table_name === 'general_notes') details = data.note||'';
              else if(d.table_name === 'weights') details = data.weight!=null ? data.weight+' lbs' : '';
              else if(d.table_name === 'breeding_records') details = data.bred_to||'';
              return `<tr style="background:${i%2===0?'#fff':'#F7F2E6'};"><td style="padding:8px;">${fmtDateShort(localDateFromTimestamp(d.deleted_at))}</td><td style="padding:8px;">${tableLabels[d.table_name]||d.table_name}</td><td style="padding:8px;">#${escapeHtml(d.cow_number||'')}</td><td style="padding:8px;">${escapeHtml(details)}</td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // ---- screens ----
  (function(){ var st = document.createElement('style'); st.textContent = `#app #manageBullsView, #app #manageMedsView, #app #manageLocationsView, #app #manageOwnersView, #app #manageGroupsView, #app #manageReasonsView, #app #recentlyDeletedView{padding-left:4px;padding-right:4px;color:#2B2620;}
#app #manageBullsView input, #app #manageMedsView input, #app #manageLocationsView input, #app #manageOwnersView input, #app #manageGroupsView input, #app #manageReasonsView input, #app #recentlyDeletedView input, #app #manageBullsView select, #app #manageMedsView select, #app #manageLocationsView select, #app #manageOwnersView select, #app #manageGroupsView select, #app #manageReasonsView select, #app #recentlyDeletedView select, #app #manageBullsView textarea, #app #manageMedsView textarea, #app #manageLocationsView textarea, #app #manageOwnersView textarea, #app #manageGroupsView textarea, #app #manageReasonsView textarea, #app #recentlyDeletedView textarea{font-family:Arial,sans-serif;background:#F7F2E6;border:2px solid #2B2620;color:#2B2620;padding:10px 12px;font-size:16px;border-radius:10px;width:100%;min-width:0;box-sizing:border-box;}
#app #manageBullsView textarea, #app #manageMedsView textarea, #app #manageLocationsView textarea, #app #manageOwnersView textarea, #app #manageGroupsView textarea, #app #manageReasonsView textarea, #app #recentlyDeletedView textarea{resize:vertical;}
#app #manageBullsView .field, #app #manageMedsView .field, #app #manageLocationsView .field, #app #manageOwnersView .field, #app #manageGroupsView .field, #app #manageReasonsView .field, #app #recentlyDeletedView .field{margin-bottom:12px;}
#app #manageBullsView .field label, #app #manageMedsView .field label, #app #manageLocationsView .field label, #app #manageOwnersView .field label, #app #manageGroupsView .field label, #app #manageReasonsView .field label, #app #recentlyDeletedView .field label{display:block;font-family:Arial,sans-serif;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:5px;}
#app #manageBullsView .banner, #app #manageMedsView .banner, #app #manageLocationsView .banner, #app #manageOwnersView .banner, #app #manageGroupsView .banner, #app #manageReasonsView .banner, #app #recentlyDeletedView .banner{font-family:Arial,sans-serif;font-size:12px;background:#f4d9d5;border:2px solid var(--barn); color:var(--barn);padding:10px 12px;border-radius:2px;margin-bottom:14px;line-height:1.5;}
#app #manageBullsView .banner-note, #app #manageMedsView .banner-note, #app #manageLocationsView .banner-note, #app #manageOwnersView .banner-note, #app #manageGroupsView .banner-note, #app #manageReasonsView .banner-note, #app #recentlyDeletedView .banner-note{background:#fbeecb;border-color:var(--tag);color:#6b4e12;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
#app #manageBullsView .modal-title, #app #manageMedsView .modal-title, #app #manageLocationsView .modal-title, #app #manageOwnersView .modal-title, #app #manageGroupsView .modal-title, #app #manageReasonsView .modal-title, #app #recentlyDeletedView .modal-title{font-size:22px;font-weight:700;margin:0 0 16px;font-family:Arial,sans-serif;color:#2B2620;}
#app #manageBullsView .cow-card, #app #manageMedsView .cow-card, #app #manageLocationsView .cow-card, #app #manageOwnersView .cow-card, #app #manageGroupsView .cow-card, #app #manageReasonsView .cow-card, #app #recentlyDeletedView .cow-card{display:flex;justify-content:space-between;align-items:center;padding:14px 14px;margin-bottom:10px; background:var(--paper-raised);border:2px solid #2E88C4;border-left:8px solid var(--pasture); border-radius:2px;cursor:pointer;}
#app #manageBullsView .cow-num, #app #manageMedsView .cow-num, #app #manageLocationsView .cow-num, #app #manageOwnersView .cow-num, #app #manageGroupsView .cow-num, #app #manageReasonsView .cow-num, #app #recentlyDeletedView .cow-num{font-size:22px;font-weight:700;font-family:Arial,sans-serif;}
#app #manageBullsView .cow-meta, #app #manageMedsView .cow-meta, #app #manageLocationsView .cow-meta, #app #manageOwnersView .cow-meta, #app #manageGroupsView .cow-meta, #app #manageReasonsView .cow-meta, #app #recentlyDeletedView .cow-meta{font-family:Arial,sans-serif;font-size:13px;color:var(--muted);margin-top:2px;}
#app #manageBullsView .btn-pasture, #app #manageMedsView .btn-pasture, #app #manageLocationsView .btn-pasture, #app #manageOwnersView .btn-pasture, #app #manageGroupsView .btn-pasture, #app #manageReasonsView .btn-pasture, #app #recentlyDeletedView .btn-pasture{background:var(--pasture);color:var(--paper);border-color:var(--pasture);}`; document.head.appendChild(st); })();
  (function(){ var st = document.createElement('style'); st.textContent = `.modal-backdrop .cow-card{display:flex;justify-content:space-between;align-items:center;padding:14px 14px;margin-bottom:10px;background:var(--paper-raised);border:2px solid #2E88C4;border-left:8px solid var(--pasture);border-radius:2px;cursor:pointer;}
.modal-backdrop .cow-num{font-size:22px;font-weight:700;font-family:Arial,sans-serif;}`; document.head.appendChild(st); })();
  function listScreen(screen, title, table, render, homeId, addId, add, html){
    Lite.register(screen, function(root){
      Lite.addStyles(); S.addFormStyles();
      Lite.setSubtitle(title);
      root.innerHTML = html;
      el(homeId).addEventListener('click', function(){ Lite.show('home'); });
      if(addId) el(addId).addEventListener('click', add);
      useLists([table]);
      var view = root.firstElementChild;
      render();
      if(!Lite.liveAt[table] || Date.now() - Lite.liveAt[table] > 60000) Lite.load([table]).then(function(){ if(view.isConnected) render(); });
    });
  }
  listScreen('manageBulls', 'Manage Bulls', 'bulls', renderBullsList, 'manageBullsHomeBtn', null, null, `<div class="view" id="manageBullsView">
    <button class="btn btn-outline btn-full" id="manageBullsHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:6px;">Manage Breed Lists</div>
    <div class="banner banner-note" style="display:block;margin-bottom:14px;">Tap + Add on a blue box to add a name to that list. Removing a name only takes it off the list going forward — any calving or breeding record that already used it keeps showing it.</div>
    <div id="manageBullsList"></div>
    <div id="manageBullsEmptyState" class="empty hidden">No names in the lists yet.</div>
  </div>
`);
  listScreen('manageMeds', 'Manage Meds', 'medicines', renderMedicinesList, 'manageMedsHomeBtn', 'addMedBtn', addMedicineModal, `<div class="view" id="manageMedsView">
    <button class="btn btn-outline btn-full" id="manageMedsHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:6px;">Manage Meds</div>
    <div class="banner banner-note" style="display:block;margin-bottom:14px;">Removing a medicine only takes it off the dropdown going forward — any treatment record that already used the name keeps showing it.</div>
    <button class="btn btn-nav-tool btn-full" id="addMedBtn" style="margin-bottom:14px;">+ Add Medicine</button>
    <div id="manageMedsList"></div>
    <div id="manageMedsEmptyState" class="empty hidden">No medicines in the list yet.</div>
  </div>
`);
  listScreen('manageLocations', 'Manage Locations', 'locations', renderLocationsList, 'manageLocationsHomeBtn', 'addLocationBtn', addLocationModal, `<div class="view" id="manageLocationsView">
    <button class="btn btn-outline btn-full" id="manageLocationsHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:6px;">Manage Locations</div>
    <div class="banner banner-note" style="display:block;margin-bottom:14px;">Removing a location only takes it off the dropdown going forward — any cow already set to that location keeps showing it.</div>
    <button class="btn btn-nav-tool btn-full" id="addLocationBtn" style="margin-bottom:14px;">+ Add Location</button>
    <div id="manageLocationsList"></div>
    <div id="manageLocationsEmptyState" class="empty hidden">No locations in the list yet.</div>
  </div>
`);
  listScreen('manageOwners', 'Manage Owners', 'owners', renderOwnersList, 'manageOwnersHomeBtn', 'addOwnerBtn', addOwnerModal, `<div class="view" id="manageOwnersView">
    <button class="btn btn-outline btn-full" id="manageOwnersHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:6px;">Manage Owners</div>
    <div class="banner banner-note" style="display:block;margin-bottom:14px;">Removing an owner only takes it off the dropdown going forward — any cow already set to that owner keeps showing it. Note: JF, FCC, Kellan, Clint, and LA have special colored text on cow cards; a new owner name won't get a special color automatically.</div>
    <button class="btn btn-nav-tool btn-full" id="addOwnerBtn" style="margin-bottom:14px;">+ Add Owner</button>
    <div id="manageOwnersList"></div>
    <div id="manageOwnersEmptyState" class="empty hidden">No owners in the list yet.</div>
  </div>
`);
  listScreen('manageGroups', 'Manage Groups', 'cow_groups', renderGroupsList, 'manageGroupsHomeBtn', 'addGroupBtn', addGroupModal, `<div class="view" id="manageGroupsView">
    <button class="btn btn-outline btn-full" id="manageGroupsHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:6px;">Manage Groups</div>
    <div class="banner banner-note" style="display:block;margin-bottom:14px;">Removing a group only takes it off the dropdown going forward — any cow already set to that group keeps showing it.</div>
    <button class="btn btn-nav-tool btn-full" id="addGroupBtn" style="margin-bottom:14px;">+ Add Group</button>
    <div id="manageGroupsList"></div>
    <div id="manageGroupsEmptyState" class="empty hidden">No groups in the list yet.</div>
  </div>
`);
  listScreen('manageReasons', 'Manage Reasons', 'med_reasons', renderReasonsList, 'manageReasonsHomeBtn', 'addReasonBtn', addReasonModal, `<div class="view" id="manageReasonsView">
    <button class="btn btn-outline btn-full" id="manageReasonsHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:6px;">Manage Reasons</div>
    <div class="banner banner-note" style="display:block;margin-bottom:14px;">Removing a reason only takes it off the dropdown going forward — any treatment record that already used it keeps showing it.</div>
    <button class="btn btn-nav-tool btn-full" id="addReasonBtn" style="margin-bottom:14px;">+ Add Reason</button>
    <div id="manageReasonsList"></div>
    <div id="manageReasonsEmptyState" class="empty hidden">No reasons in the list yet.</div>
  </div>
`);
  Lite.register('recentlyDeleted', function(root){
    Lite.addStyles(); S.addFormStyles();
    Lite.setSubtitle('Recently Deleted');
    root.innerHTML = `<div class="view" id="recentlyDeletedView">
    <button class="btn btn-outline btn-full" id="recentlyDeletedHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:6px;">Recently Deleted</div>
    <div class="banner banner-note" style="display:block;margin-bottom:14px;">Covers individual entries (meds, calvings, notes, weights, breeding) from the last 30 days. Whole-cow removals aren't recoverable here.</div>
    <div id="recentlyDeletedList"></div>
  </div>

`;
    el('recentlyDeletedHomeBtn').addEventListener('click', function(){ Lite.show('home'); });
    var view = root.firstElementChild, list = el('recentlyDeletedList');
    list.innerHTML = '<p class="empty">Loading\u2026</p>';
    const thirtyDaysAgo = new Date(Date.now() - 30*86400000).toISOString();
    api('/deleted_records?select=*&deleted_at=gte.' + encodeURIComponent(thirtyDaysAgo) + '&order=deleted_at.desc', { method:'GET' })
      .then(function(rows){ if(!view.isConnected) return; deletedRecords = rows || []; renderRecentlyDeleted(); })
      .catch(function(){ if(view.isConnected) list.innerHTML = '<p class="empty">Need signal to show this list.</p>'; });
  });
  Lite.lists = { buyers: function(){ Lite.addStyles(); S.addFormStyles(); useLists(['cows','calvings']); return buyersModal(); } };
})();
