/* CHAmp-Lite extra: Custom AI (jobs, bills, customers, straws, drugs and supplies, arm service rate).
 * NOT loaded at startup (see LITE_EXTRAS in index.html). CHAmp's own code, copied: screens, wording and saving
 * are the same (every save needs signal, nothing is held). The lists are kept on the phone so they can be
 * looked at with no signal. */
(function(){
  'use strict';
  if(Lite.customAI) return;
  var S = Lite.records.shared;
  var D = Lite.data, HEADERS = Lite.HEADERS;
  var escapeHtml = Lite.escapeHtml;
  var fmtDate = S.fmtDate, todayLocal = S.todayLocal;
  function api(path, options){ return Lite.api(path, options); }
  function showToast(m){ Lite.toast(m); }
  function closeModal(){ Lite.closeModal(); }
  // CHAmp asks "Discard?" when you tap outside a form. Lite's pop-up does not, so it is added here for these forms.
  function openModal(html, options){
    var m = Lite.openModal(html); m.style.color = '#2B2620';
    var t = m.querySelector('.modal-title'); if(t) t.style.color = '#2B2620';
    if(options && options.confirmBeforeClose){
      var back = m.parentNode;
      back.addEventListener('click', function(e){
        if(e.target === back){ e.stopImmediatePropagation(); if(confirm(options.confirmMessage || 'Discard unsaved changes?')) closeModal(); }
      }, true);
    }
    return m;
  }

  // ---- the lists (same names as CHAmp's variables) ----
  var TABLES = ['custom_ai_straws', 'custom_ai_supplies', 'custom_ai_settings', 'custom_ai_customers', 'custom_ai_jobs', 'custom_ai_job_straw_entries', 'custom_ai_job_supply_entries', 'haying_bill_settings'];
  let customAIStraws = [], customAISupplies = [], customAISettings = null, customAICustomers = [], customAIJobs = [], customAIJobStrawEntries = [], customAIJobSupplyEntries = [], hayingBillSettings = null;
  function sync(){
    customAIStraws = D.custom_ai_straws || []; customAISupplies = D.custom_ai_supplies || []; customAISettings = (D.custom_ai_settings || [])[0] || null;
    customAICustomers = D.custom_ai_customers || []; customAIJobs = D.custom_ai_jobs || [];
    customAIJobStrawEntries = D.custom_ai_job_straw_entries || []; customAIJobSupplyEntries = D.custom_ai_job_supply_entries || [];
    hayingBillSettings = (D.haying_bill_settings || [])[0] || null;
  }
  // after a change: put the lists back where Lite keeps them, and keep a copy on the phone
  function persist(){
    D.custom_ai_straws = customAIStraws; D.custom_ai_supplies = customAISupplies; D.custom_ai_settings = customAISettings ? [customAISettings] : [];
    D.custom_ai_customers = customAICustomers; D.custom_ai_jobs = customAIJobs;
    D.custom_ai_job_straw_entries = customAIJobStrawEntries; D.custom_ai_job_supply_entries = customAIJobSupplyEntries;
    // only keep a copy of a list that was really loaded (never a stand-in blank one)
    TABLES.forEach(function(t){ if(have[t] && t !== 'haying_bill_settings') Lite.saveCopy(t); });
  }
  var have = {};
  function use(names){
    Lite.need(names); sync();
    Lite.useSaved(names).forEach(function(t){ have[t] = true; }); sync();
    return Lite.load(names).then(function(r){ r.live.concat(r.saved).forEach(function(t){ have[t] = true; }); sync(); return r; });
  }

  // ---- CHAmp's code ----
  function renderCustomAIStrawsList(){
    persist();
    const listEl = document.getElementById('manageCustomAIStrawsList');
    const emptyEl = document.getElementById('manageCustomAIStrawsEmptyState');
    if(!listEl) return;
    const sorted = [...customAIStraws].sort((a,b)=>a.name.localeCompare(b.name));
    emptyEl.classList.toggle('hidden', sorted.length !== 0);
    listEl.innerHTML = sorted.map(s=>`
      <div class="cow-card" style="cursor:default;">
        <div><div class="cow-num" style="font-size:17px;">${escapeHtml(s.name)}</div><div class="cow-meta">$${Number(s.price).toFixed(2)} per straw</div></div>
        <div style="display:flex;align-items:center;gap:2px;">
          <button class="edit-custom-ai-straw-btn" data-id="${escapeHtml(s.id)}" title="Edit straw" style="background:none;border:none;color:#0C5A8E;font-size:18px;cursor:pointer;padding:4px 8px;">✏️</button>
          <button class="remove-custom-ai-straw-btn" data-id="${escapeHtml(s.id)}" data-name="${escapeHtml(s.name)}" title="Remove straw" style="background:none;border:none;color:#a08f6b;font-size:22px;cursor:pointer;padding:4px 8px;">&times;</button>
        </div>
      </div>
    `).join('');
    listEl.querySelectorAll('.edit-custom-ai-straw-btn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const straw = customAIStraws.find(s=>s.id===btn.dataset.id);
        if(straw) editCustomAIStrawModal(straw);
      });
    });
    listEl.querySelectorAll('.remove-custom-ai-straw-btn').forEach(btn=>{
      btn.addEventListener('click', ()=> removeCustomAIStraw(btn.dataset.id, btn.dataset.name));
    });
  }

  function addCustomAIStrawModal(){
    const modal = openModal(`
      <div class="modal-title">Add Straw</div>
      <div class="field">
        <label>Straw Name</label>
        <input type="text" id="newStrawName" placeholder="e.g. Angus Elite 42" autofocus/>
      </div>
      <div class="field">
        <label>Price per Straw</label>
        <input type="number" step="0.01" min="0" id="newStrawPrice" placeholder="e.g. 18.00"/>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelAddStraw">Cancel</button>
        <button class="btn btn-profile-tool" id="confirmAddStraw">Add Straw</button>
      </div>
    `);
    modal.querySelector('#cancelAddStraw').addEventListener('click', closeModal);
    modal.querySelector('#confirmAddStraw').addEventListener('click', async ()=>{
      const name = modal.querySelector('#newStrawName').value.trim();
      const price = parseFloat(modal.querySelector('#newStrawPrice').value);
      if(!name){ showToast('Enter a straw name'); return; }
      if(isNaN(price) || price < 0){ showToast('Enter a valid price'); return; }
      const btn = modal.querySelector('#confirmAddStraw');
      btn.disabled = true;
      try{
        const inserted = await api('/custom_ai_straws', {
          method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ name, price })
        });
        customAIStraws.push(inserted[0]);
        closeModal();
        renderCustomAIStrawsList();
        showToast('Straw added');
      }catch(e){ btn.disabled = false; showToast('Could not add — try again'); }
    });
  }

  function editCustomAIStrawModal(straw){
    const modal = openModal(`
      <div class="modal-title">Edit Straw</div>
      <div class="field">
        <label>Straw Name</label>
        <input type="text" id="editStrawName" value="${escapeHtml(straw.name)}" autofocus/>
      </div>
      <div class="field">
        <label>Price per Straw</label>
        <input type="number" step="0.01" min="0" id="editStrawPrice" value="${Number(straw.price)}"/>
      </div>
      <div class="banner banner-note" style="display:block;margin-bottom:14px;">Changing this price only affects new jobs going forward — past bills keep the price they were charged.</div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelEditStraw">Cancel</button>
        <button class="btn btn-profile-tool" id="confirmEditStraw">Save Changes</button>
      </div>
    `);
    modal.querySelector('#cancelEditStraw').addEventListener('click', closeModal);
    modal.querySelector('#confirmEditStraw').addEventListener('click', async ()=>{
      const name = modal.querySelector('#editStrawName').value.trim();
      const price = parseFloat(modal.querySelector('#editStrawPrice').value);
      if(!name){ showToast('Enter a straw name'); return; }
      if(isNaN(price) || price < 0){ showToast('Enter a valid price'); return; }
      const btn = modal.querySelector('#confirmEditStraw');
      btn.disabled = true;
      try{
        const updated = await api('/custom_ai_straws?id=eq.' + encodeURIComponent(straw.id), {
          method:'PATCH', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ name, price })
        });
        const idx = customAIStraws.findIndex(s=>s.id===straw.id);
        if(idx!==-1) customAIStraws[idx] = updated[0];
        closeModal();
        renderCustomAIStrawsList();
        showToast('Straw updated');
      }catch(e){ btn.disabled = false; showToast('Could not save — try again'); }
    });
  }

  async function removeCustomAIStraw(id, name){
    if(!confirm(`Remove "${name}" from the straw list? Past jobs that used this straw keep their locked-in price.`)) return;
    try{
      await api('/custom_ai_straws?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      customAIStraws = customAIStraws.filter(s=>s.id!==id);
      renderCustomAIStrawsList();
      showToast('Straw removed');
    }catch(e){ showToast('Could not remove — try again'); }
  }

  function renderCustomAISuppliesList(){
    persist();
    const listEl = document.getElementById('manageCustomAISuppliesList');
    const emptyEl = document.getElementById('manageCustomAISuppliesEmptyState');
    if(!listEl) return;
    const sorted = [...customAISupplies].sort((a,b)=>a.name.localeCompare(b.name));
    emptyEl.classList.toggle('hidden', sorted.length !== 0);
    listEl.innerHTML = sorted.map(s=>`
      <div class="cow-card" style="cursor:default;">
        <div><div class="cow-num" style="font-size:17px;">${escapeHtml(s.name)}</div><div class="cow-meta">$${Number(s.price).toFixed(2)} each</div></div>
        <div style="display:flex;align-items:center;gap:2px;">
          <button class="edit-custom-ai-supply-btn" data-id="${escapeHtml(s.id)}" title="Edit item" style="background:none;border:none;color:#0C5A8E;font-size:18px;cursor:pointer;padding:4px 8px;">✏️</button>
          <button class="remove-custom-ai-supply-btn" data-id="${escapeHtml(s.id)}" data-name="${escapeHtml(s.name)}" title="Remove item" style="background:none;border:none;color:#a08f6b;font-size:22px;cursor:pointer;padding:4px 8px;">&times;</button>
        </div>
      </div>
    `).join('');
    listEl.querySelectorAll('.edit-custom-ai-supply-btn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const supply = customAISupplies.find(s=>s.id===btn.dataset.id);
        if(supply) editCustomAISupplyModal(supply);
      });
    });
    listEl.querySelectorAll('.remove-custom-ai-supply-btn').forEach(btn=>{
      btn.addEventListener('click', ()=> removeCustomAISupply(btn.dataset.id, btn.dataset.name));
    });
  }

  function addCustomAISupplyModal(){
    const modal = openModal(`
      <div class="modal-title">Add Drug or Supply</div>
      <div class="field">
        <label>Item Name</label>
        <input type="text" id="newSupplyName" placeholder="e.g. Cystrolen" autofocus/>
      </div>
      <div class="field">
        <label>Price Each</label>
        <input type="number" step="0.01" min="0" id="newSupplyPrice" placeholder="e.g. 10.00"/>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelAddSupply">Cancel</button>
        <button class="btn btn-profile-tool" id="confirmAddSupply">Add Item</button>
      </div>
    `);
    modal.querySelector('#cancelAddSupply').addEventListener('click', closeModal);
    modal.querySelector('#confirmAddSupply').addEventListener('click', async ()=>{
      const name = modal.querySelector('#newSupplyName').value.trim();
      const price = parseFloat(modal.querySelector('#newSupplyPrice').value);
      if(!name){ showToast('Enter an item name'); return; }
      if(isNaN(price) || price < 0){ showToast('Enter a valid price'); return; }
      const btn = modal.querySelector('#confirmAddSupply');
      btn.disabled = true;
      try{
        const inserted = await api('/custom_ai_supplies', {
          method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ name, price })
        });
        customAISupplies.push(inserted[0]);
        closeModal();
        renderCustomAISuppliesList();
        showToast('Item added');
      }catch(e){ btn.disabled = false; showToast('Could not add — try again'); }
    });
  }

  function editCustomAISupplyModal(supply){
    const modal = openModal(`
      <div class="modal-title">Edit Drug or Supply</div>
      <div class="field">
        <label>Item Name</label>
        <input type="text" id="editSupplyName" value="${escapeHtml(supply.name)}" autofocus/>
      </div>
      <div class="field">
        <label>Price Each</label>
        <input type="number" step="0.01" min="0" id="editSupplyPrice" value="${Number(supply.price)}"/>
      </div>
      <div class="banner banner-note" style="display:block;margin-bottom:14px;">Changing this price only affects new jobs going forward — past bills keep the price they were charged.</div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelEditSupply">Cancel</button>
        <button class="btn btn-profile-tool" id="confirmEditSupply">Save Changes</button>
      </div>
    `);
    modal.querySelector('#cancelEditSupply').addEventListener('click', closeModal);
    modal.querySelector('#confirmEditSupply').addEventListener('click', async ()=>{
      const name = modal.querySelector('#editSupplyName').value.trim();
      const price = parseFloat(modal.querySelector('#editSupplyPrice').value);
      if(!name){ showToast('Enter an item name'); return; }
      if(isNaN(price) || price < 0){ showToast('Enter a valid price'); return; }
      const btn = modal.querySelector('#confirmEditSupply');
      btn.disabled = true;
      try{
        const updated = await api('/custom_ai_supplies?id=eq.' + encodeURIComponent(supply.id), {
          method:'PATCH', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ name, price })
        });
        const idx = customAISupplies.findIndex(s=>s.id===supply.id);
        if(idx!==-1) customAISupplies[idx] = updated[0];
        closeModal();
        renderCustomAISuppliesList();
        showToast('Item updated');
      }catch(e){ btn.disabled = false; showToast('Could not save — try again'); }
    });
  }

  async function removeCustomAISupply(id, name){
    if(!confirm(`Remove "${name}" from the drugs/supplies list? Past jobs that used it keep their locked-in price.`)) return;
    try{
      await api('/custom_ai_supplies?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      customAISupplies = customAISupplies.filter(s=>s.id!==id);
      renderCustomAISuppliesList();
      showToast('Item removed');
    }catch(e){ showToast('Could not remove — try again'); }
  }

  async function saveArmServiceRate(){
    const input = document.getElementById('armServiceRateInput');
    const rate = parseFloat(input.value);
    if(isNaN(rate) || rate < 0){ showToast('Enter a valid rate'); return; }
    const btn = document.getElementById('saveArmServiceRateBtn');
    btn.disabled = true;
    try{
      if(customAISettings && customAISettings.id){
        const updated = await api('/custom_ai_settings?id=eq.' + encodeURIComponent(customAISettings.id), {
          method:'PATCH', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ arm_service_rate: rate, updated_at: new Date().toISOString() })
        });
        customAISettings = updated[0];
      } else {
        const inserted = await api('/custom_ai_settings', {
          method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ arm_service_rate: rate })
        });
        customAISettings = inserted[0];
      }
      persist();
      showToast('Arm service rate saved');
    }catch(e){ showToast('Could not save — try again'); }
    btn.disabled = false;
  }

  function manageCustomAICustomersModal(){
    const modal = openModal(`
      <div class="modal-title">Custom AI Customers</div>
      <button class="btn btn-profile-tool btn-full" id="addCustomAICustomerBtn" style="margin-bottom:14px;">+ Add Customer</button>
      <div id="customAICustomersList"></div>
      <div class="modal-actions">
        <button class="btn btn-outline btn-full" id="closeCustomAICustomersBtn">Close</button>
      </div>
    `);
    modal.querySelector('#closeCustomAICustomersBtn').addEventListener('click', closeModal);
    function refresh(){
      persist();
      const listEl = modal.querySelector('#customAICustomersList');
      const sorted = [...customAICustomers].sort((a,b)=>a.name.localeCompare(b.name));
      if(sorted.length===0){ listEl.innerHTML = '<p class="empty">No customers added yet.</p>'; return; }
      listEl.innerHTML = sorted.map(c=>`
        <div class="cow-card" style="cursor:default;">
          <div>
            <div class="cow-num" style="font-size:17px;">${escapeHtml(c.name)}</div>
            <div class="cow-meta">${escapeHtml(c.email||'')}${c.email && c.phone ? ' · ' : ''}${escapeHtml(c.phone||'')}</div>
          </div>
          <button class="remove-custom-ai-customer-btn" data-id="${escapeHtml(c.id)}" data-name="${escapeHtml(c.name)}" title="Remove customer" style="background:none;border:none;color:#a08f6b;font-size:22px;cursor:pointer;padding:4px 8px;">&times;</button>
        </div>
      `).join('');
      listEl.querySelectorAll('.remove-custom-ai-customer-btn').forEach(btn=>{
        btn.addEventListener('click', async ()=>{
          if(!confirm(`Remove "${btn.dataset.name}" from Custom AI customers? Past jobs keep this customer's name, email, and phone as they were.`)) return;
          try{
            await api('/custom_ai_customers?id=eq.' + encodeURIComponent(btn.dataset.id), { method:'DELETE' });
            customAICustomers = customAICustomers.filter(c=>c.id!==btn.dataset.id);
            refresh();
            showToast('Customer removed');
          }catch(e){ showToast('Could not remove — try again'); }
        });
      });
    }
    modal.querySelector('#addCustomAICustomerBtn').addEventListener('click', ()=>{
      const inner = openModal(`
        <div class="modal-title">Add Customer</div>
        <div class="field">
          <label>Name</label>
          <input type="text" id="newCustomerName" placeholder="e.g. Farmer Smith" autofocus/>
        </div>
        <div class="field">
          <label>Email (optional)</label>
          <input type="email" id="newCustomerEmail" placeholder="name@example.com"/>
        </div>
        <div class="field">
          <label>Phone (optional)</label>
          <input type="tel" id="newCustomerPhone" placeholder="(816) 555-0134"/>
        </div>
        <div class="modal-actions">
          <button class="btn btn-outline" id="cancelAddCustomer">Cancel</button>
          <button class="btn btn-profile-tool" id="confirmAddCustomer">Add Customer</button>
        </div>
      `);
      inner.querySelector('#cancelAddCustomer').addEventListener('click', closeModal);
      inner.querySelector('#confirmAddCustomer').addEventListener('click', async ()=>{
        const name = inner.querySelector('#newCustomerName').value.trim();
        const email = inner.querySelector('#newCustomerEmail').value.trim();
        const phone = inner.querySelector('#newCustomerPhone').value.trim();
        if(!name){ showToast('Enter a customer name'); return; }
        const btn = inner.querySelector('#confirmAddCustomer');
        btn.disabled = true;
        try{
          const inserted = await api('/custom_ai_customers', {
            method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
            body: JSON.stringify({ name, email: email||null, phone: phone||null })
          });
          customAICustomers.push(inserted[0]);
          closeModal();
          refresh();
          showToast('Customer added');
        }catch(e){ btn.disabled = false; showToast('Could not add — try again'); }
      });
    });
    refresh();
  }

  function customAIStrawPrice(name, snapshot){
    if(snapshot && snapshot.straws && snapshot.straws[name] != null) return Number(snapshot.straws[name]);
    const s = customAIStraws.find(x=>x.name===name);
    return s ? Number(s.price) : 0;
  }
  function customAISupplyPrice(name, snapshot){
    if(snapshot && snapshot.supplies && snapshot.supplies[name] != null) return Number(snapshot.supplies[name]);
    const s = customAISupplies.find(x=>x.name===name);
    return s ? Number(s.price) : 0;
  }

  function customAIJobModal(existingJob){
    const isEdit = !!existingJob;
    const snapshot = isEdit ? (existingJob.price_snapshot || {}) : {
      straws: Object.fromEntries(customAIStraws.map(s=>[s.name, Number(s.price)])),
      supplies: Object.fromEntries(customAISupplies.map(s=>[s.name, Number(s.price)])),
      arm_service_rate: customAISettings ? Number(customAISettings.arm_service_rate) : 0
    };
    const armRate = isEdit ? Number(existingJob.arm_service_rate_locked) : Number(snapshot.arm_service_rate || 0);
    const existingStrawRows = isEdit ? customAIJobStrawEntries.filter(e=>e.job_id===existingJob.id) : [];
    const existingSupplyRows = isEdit ? customAIJobSupplyEntries.filter(e=>e.job_id===existingJob.id) : [];

    if(!isEdit && customAICustomers.length===0){
      openModal(`
        <div class="modal-title">New Job</div>
        <p class="empty">No Custom AI customers yet. Add one first from Manage Customers.</p>
        <div class="modal-actions">
          <button class="btn btn-outline btn-full" id="closeNoCustomerModal">Close</button>
        </div>
      `).querySelector('#closeNoCustomerModal').addEventListener('click', closeModal);
      return;
    }

    const modal = openModal(`
      <div class="modal-title">${isEdit ? 'Edit Job' : 'New Custom AI Job'}</div>
      <div class="field" style="background:#2E88C4;border-radius:6px;padding:10px 12px;">
        <label style="color:#fff;">Customer</label>
        <select id="jobCustomerSelect">
          <option value="">Select customer...</option>
          ${customAICustomers.map(c=>`<option value="${escapeHtml(c.id)}" ${isEdit && existingJob.customer_id===c.id ? 'selected':''}>${escapeHtml(c.name)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Date</label>
        <input type="date" id="jobDateInput" value="${isEdit ? existingJob.job_date : todayLocal()}"/>
      </div>

      <div class="section-label" style="margin-top:16px;display:flex;justify-content:space-between;align-items:baseline;">
        <span>Straws Used</span>
        <span style="font-family:Arial,sans-serif;font-size:11px;color:#6F2E24;font-weight:400;text-transform:none;letter-spacing:0;">Arm service $${armRate.toFixed(2)}/head auto-added</span>
      </div>
      <div id="jobStrawRows"></div>
      <button class="btn btn-profile-tool btn-full" id="addJobStrawRowBtn" style="margin-bottom:16px;">+ Add straw type</button>

      <div class="section-label">Drugs &amp; Supplies Used</div>
      <div id="jobSupplyRows"></div>
      <button class="btn btn-profile-tool btn-full" id="addJobSupplyRowBtn" style="margin-bottom:16px;">+ Add drug or supply</button>

      <div style="border-top:2px solid var(--ink);padding-top:10px;margin-bottom:6px;">
        <div style="display:flex;justify-content:space-between;font-size:14px;color:#6b6350;margin-bottom:4px;"><span>Straw charges</span><span id="jobStrawSub">$0.00</span></div>
        <div style="display:flex;justify-content:space-between;font-size:14px;color:#6b6350;margin-bottom:4px;"><span>Arm service (<span id="jobHeadCount">0</span> head)</span><span id="jobArmSub">$0.00</span></div>
        <div style="display:flex;justify-content:space-between;font-size:14px;color:#6b6350;margin-bottom:10px;"><span>Drugs and supplies</span><span id="jobSupplySub">$0.00</span></div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;border-top:2px solid var(--ink);padding-top:10px;margin-bottom:16px;">
        <span style="font-family:Arial,sans-serif;font-size:13px;text-transform:uppercase;letter-spacing:.05em;">Job total</span>
        <span id="jobTotal" style="font-size:24px;font-weight:700;">$0.00</span>
      </div>

      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelJobBtn">Cancel</button>
        <button class="btn btn-barn" id="saveJobBtn">Save and finish job</button>
      </div>
    `, { confirmBeforeClose: true, confirmMessage: (isEdit ? 'Discard these changes?' : 'Discard this job?') + ' Any entries you\'ve added will be lost.' });

    const strawRowsEl = modal.querySelector('#jobStrawRows');
    const supplyRowsEl = modal.querySelector('#jobSupplyRows');

    function strawRow(existingEntry){
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;margin-bottom:8px;align-items:center;';
      const options = customAIStraws.map(s=>s.name)
        .concat(existingEntry && !customAIStraws.some(s=>s.name===existingEntry.straw_name) ? [existingEntry.straw_name] : [])
        .map(n=>`<option value="${escapeHtml(n)}" ${existingEntry && existingEntry.straw_name===n ? 'selected':''}>${escapeHtml(n)}</option>`).join('');
      row.innerHTML = `
        <select style="flex:2;" data-role="straw-name"><option value="">Straw...</option>${options}</select>
        <input type="number" min="1" step="1" placeholder="Qty" style="flex:1;" data-role="straw-qty" value="${existingEntry ? existingEntry.quantity : ''}"/>
        <span data-role="remove" style="color:#6F2E24;font-family:Arial,sans-serif;font-weight:700;font-size:20px;cursor:pointer;padding:0 6px;">&times;</span>
      `;
      row.querySelector('[data-role="remove"]').addEventListener('click', ()=>{ row.remove(); recalc(); });
      row.querySelector('[data-role="straw-name"]').addEventListener('change', recalc);
      row.querySelector('[data-role="straw-qty"]').addEventListener('input', recalc);
      return row;
    }
    function supplyRow(existingEntry){
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;margin-bottom:8px;align-items:center;';
      const options = customAISupplies.map(s=>s.name)
        .concat(existingEntry && !customAISupplies.some(s=>s.name===existingEntry.item_name) ? [existingEntry.item_name] : [])
        .map(n=>`<option value="${escapeHtml(n)}" ${existingEntry && existingEntry.item_name===n ? 'selected':''}>${escapeHtml(n)}</option>`).join('');
      row.innerHTML = `
        <select style="flex:2;" data-role="supply-name"><option value="">Select...</option>${options}</select>
        <input type="number" min="1" step="1" placeholder="Qty" style="flex:1;" data-role="supply-qty" value="${existingEntry ? existingEntry.quantity : ''}"/>
        <span data-role="remove" style="color:#6F2E24;font-family:Arial,sans-serif;font-weight:700;font-size:20px;cursor:pointer;padding:0 6px;">&times;</span>
      `;
      row.querySelector('[data-role="remove"]').addEventListener('click', ()=>{ row.remove(); recalc(); });
      row.querySelector('[data-role="supply-name"]').addEventListener('change', recalc);
      row.querySelector('[data-role="supply-qty"]').addEventListener('input', recalc);
      return row;
    }

    function recalc(){
      let strawTotal = 0, head = 0;
      strawRowsEl.querySelectorAll('div').forEach(row=>{
        const nameSel = row.querySelector('[data-role="straw-name"]');
        const qtyInput = row.querySelector('[data-role="straw-qty"]');
        if(!nameSel || !qtyInput) return;
        const qty = parseInt(qtyInput.value) || 0;
        if(nameSel.value && qty > 0){
          strawTotal += customAIStrawPrice(nameSel.value, snapshot) * qty;
          head += qty;
        }
      });
      let supplyTotal = 0;
      supplyRowsEl.querySelectorAll('div').forEach(row=>{
        const nameSel = row.querySelector('[data-role="supply-name"]');
        const qtyInput = row.querySelector('[data-role="supply-qty"]');
        if(!nameSel || !qtyInput) return;
        const qty = parseInt(qtyInput.value) || 0;
        if(nameSel.value && qty > 0){
          supplyTotal += customAISupplyPrice(nameSel.value, snapshot) * qty;
        }
      });
      const armTotal = head * armRate;
      modal.querySelector('#jobStrawSub').textContent = '$' + strawTotal.toFixed(2);
      modal.querySelector('#jobArmSub').textContent = '$' + armTotal.toFixed(2);
      modal.querySelector('#jobSupplySub').textContent = '$' + supplyTotal.toFixed(2);
      modal.querySelector('#jobHeadCount').textContent = head;
      modal.querySelector('#jobTotal').textContent = '$' + (strawTotal + armTotal + supplyTotal).toFixed(2);
    }

    modal.querySelector('#addJobStrawRowBtn').addEventListener('click', ()=>{ strawRowsEl.appendChild(strawRow(null)); });
    modal.querySelector('#addJobSupplyRowBtn').addEventListener('click', ()=>{ supplyRowsEl.appendChild(supplyRow(null)); });

    if(existingStrawRows.length){
      existingStrawRows.forEach(e=> strawRowsEl.appendChild(strawRow(e)));
    } else {
      strawRowsEl.appendChild(strawRow(null));
    }
    if(existingSupplyRows.length){
      existingSupplyRows.forEach(e=> supplyRowsEl.appendChild(supplyRow(e)));
    } else {
      supplyRowsEl.appendChild(supplyRow(null));
    }
    recalc();

    modal.querySelector('#cancelJobBtn').addEventListener('click', ()=>{
      const hasStraw = [...strawRowsEl.querySelectorAll('[data-role="straw-name"]')].some(el=>el.value);
      const hasSupply = [...supplyRowsEl.querySelectorAll('[data-role="supply-name"]')].some(el=>el.value);
      if((hasStraw || hasSupply) && !confirm('Discard this job? Any entries you\'ve added will be lost.')) return;
      closeModal();
    });
    modal.querySelector('#saveJobBtn').addEventListener('click', async ()=>{
      const customerId = modal.querySelector('#jobCustomerSelect').value;
      const jobDate = modal.querySelector('#jobDateInput').value;
      if(!customerId){ showToast('Select a customer'); return; }
      if(!jobDate){ showToast('Date is required'); return; }

      const strawLines = [];
      strawRowsEl.querySelectorAll('div').forEach(row=>{
        const nameSel = row.querySelector('[data-role="straw-name"]');
        const qtyInput = row.querySelector('[data-role="straw-qty"]');
        if(!nameSel || !qtyInput) return;
        const qty = parseInt(qtyInput.value) || 0;
        if(nameSel.value && qty > 0) strawLines.push({ straw_name: nameSel.value, price_locked: customAIStrawPrice(nameSel.value, snapshot), quantity: qty });
      });
      const supplyLines = [];
      supplyRowsEl.querySelectorAll('div').forEach(row=>{
        const nameSel = row.querySelector('[data-role="supply-name"]');
        const qtyInput = row.querySelector('[data-role="supply-qty"]');
        if(!nameSel || !qtyInput) return;
        const qty = parseInt(qtyInput.value) || 0;
        if(nameSel.value && qty > 0) supplyLines.push({ item_name: nameSel.value, price_locked: customAISupplyPrice(nameSel.value, snapshot), quantity: qty });
      });
      if(strawLines.length === 0 && supplyLines.length === 0){ showToast('Add at least one straw or supply'); return; }

      const strawTotal = strawLines.reduce((s,l)=> s + l.price_locked * l.quantity, 0);
      const head = strawLines.reduce((s,l)=> s + l.quantity, 0);
      const armTotal = head * armRate;
      const supplyTotal = supplyLines.reduce((s,l)=> s + l.price_locked * l.quantity, 0);
      const jobTotal = strawTotal + armTotal + supplyTotal;
      const customer = customAICustomers.find(c=>c.id===customerId);

      const btn = modal.querySelector('#saveJobBtn');
      btn.disabled = true;
      try{
        let job;
        if(isEdit){
          const updated = await api('/custom_ai_jobs?id=eq.' + encodeURIComponent(existingJob.id), {
            method:'PATCH', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
            body: JSON.stringify({
              customer_id: customerId, job_date: jobDate,
              straw_charges_total: strawTotal, arm_service_total: armTotal, supplies_total: supplyTotal, job_total: jobTotal,
              customer_name_cache: customer ? customer.name : existingJob.customer_name_cache,
              customer_email_cache: customer ? customer.email : existingJob.customer_email_cache,
              customer_phone_cache: customer ? customer.phone : existingJob.customer_phone_cache,
              updated_at: new Date().toISOString()
            })
          });
          job = updated[0];
          await api('/custom_ai_job_straw_entries?job_id=eq.' + encodeURIComponent(existingJob.id), { method:'DELETE' });
          await api('/custom_ai_job_supply_entries?job_id=eq.' + encodeURIComponent(existingJob.id), { method:'DELETE' });
          customAIJobStrawEntries = customAIJobStrawEntries.filter(e=>e.job_id!==existingJob.id);
          customAIJobSupplyEntries = customAIJobSupplyEntries.filter(e=>e.job_id!==existingJob.id);
          const idx = customAIJobs.findIndex(j=>j.id===job.id);
          if(idx!==-1) customAIJobs[idx] = job;
        } else {
          const inserted = await api('/custom_ai_jobs', {
            method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
            body: JSON.stringify({
              customer_id: customerId, job_date: jobDate, arm_service_rate_locked: armRate,
              straw_charges_total: strawTotal, arm_service_total: armTotal, supplies_total: supplyTotal, job_total: jobTotal,
              price_snapshot: snapshot,
              customer_name_cache: customer ? customer.name : null,
              customer_email_cache: customer ? customer.email : null,
              customer_phone_cache: customer ? customer.phone : null
            })
          });
          job = inserted[0];
          customAIJobs.unshift(job);
        }
        if(strawLines.length){
          const insertedStraws = await api('/custom_ai_job_straw_entries', {
            method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
            body: JSON.stringify(strawLines.map(l=> Object.assign({ job_id: job.id }, l)))
          });
          customAIJobStrawEntries.push(...insertedStraws);
        }
        if(supplyLines.length){
          const insertedSupplies = await api('/custom_ai_job_supply_entries', {
            method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
            body: JSON.stringify(supplyLines.map(l=> Object.assign({ job_id: job.id }, l)))
          });
          customAIJobSupplyEntries.push(...insertedSupplies);
        }
        renderCustomAIJobsList();
        closeModal();
        showToast('Job saved');
        printCustomAIBill(job);
      }catch(e){ btn.disabled = false; showToast('Could not save job — try again'); }
    });
  }

  function renderCustomAIJobsList(){
    persist();
    const listEl = document.getElementById('customAIJobsList');
    const emptyEl = document.getElementById('customAIJobsEmptyState');
    if(!listEl) return;
    const sorted = [...customAIJobs].sort((a,b)=> b.job_date.localeCompare(a.job_date));
    emptyEl.classList.toggle('hidden', sorted.length !== 0);
    listEl.innerHTML = sorted.map(j=>`
      <div class="record" style="padding:12px 14px;${j.paid ? '' : 'border-left:4px solid #6F2E24;'}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px;">
          <div>
            <div style="font-weight:700;">${escapeHtml(j.customer_name_cache||'')}</div>
            <div class="cow-meta">${fmtDate(j.job_date)}</div>
          </div>
          <div style="font-weight:700;font-size:16px;">$${Number(j.job_total).toFixed(2)}</div>
        </div>
        <label style="display:flex;align-items:center;gap:6px;margin-bottom:10px;font-family:Arial,sans-serif;font-size:13px;font-weight:700;color:${j.paid ? '#3C9142' : '#6F2E24'};cursor:pointer;">
          <input type="checkbox" class="paid-checkbox" data-id="${j.id}" ${j.paid ? 'checked' : ''} style="width:18px;height:18px;accent-color:${j.paid ? '#3C9142' : '#6F2E24'};"/>
          ${j.paid ? 'Paid' : 'Unpaid'}
        </label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-outline print-job-btn" data-id="${j.id}" style="flex:1;min-width:70px;padding:8px 6px;font-size:12px;">Print</button>
          <button class="btn btn-outline email-job-btn" data-id="${j.id}" style="flex:1;min-width:70px;padding:8px 6px;font-size:12px;">Email</button>
          <button class="btn btn-outline text-job-btn" data-id="${j.id}" style="flex:1;min-width:70px;padding:8px 6px;font-size:12px;">Text</button>
          <button class="btn btn-outline edit-job-btn" data-id="${j.id}" style="flex:1;min-width:70px;padding:8px 6px;font-size:12px;">Edit</button>
          <button class="record-del delete-job-btn" data-id="${j.id}" title="Delete" style="position:static;">&times;</button>
        </div>
      </div>
    `).join('');
    listEl.querySelectorAll('.paid-checkbox').forEach(cb=> cb.addEventListener('change', ()=> toggleCustomAIJobPaid(cb.dataset.id, cb.checked)));
    listEl.querySelectorAll('.print-job-btn').forEach(btn=> btn.addEventListener('click', ()=>{
      const job = customAIJobs.find(j=>j.id===btn.dataset.id); if(job) printCustomAIBill(job);
    }));
    listEl.querySelectorAll('.email-job-btn').forEach(btn=> btn.addEventListener('click', ()=>{
      const job = customAIJobs.find(j=>j.id===btn.dataset.id); if(job) emailCustomAIBill(job);
    }));
    listEl.querySelectorAll('.text-job-btn').forEach(btn=> btn.addEventListener('click', ()=>{
      const job = customAIJobs.find(j=>j.id===btn.dataset.id); if(job) textCustomAIBill(job);
    }));
    listEl.querySelectorAll('.edit-job-btn').forEach(btn=> btn.addEventListener('click', ()=>{
      const job = customAIJobs.find(j=>j.id===btn.dataset.id); if(job) customAIJobModal(job);
    }));
    listEl.querySelectorAll('.delete-job-btn').forEach(btn=> btn.addEventListener('click', ()=> deleteCustomAIJob(btn.dataset.id)));
  }

  async function toggleCustomAIJobPaid(id, paid){
    const idx = customAIJobs.findIndex(j=>j.id===id);
    if(idx===-1) return;
    const previous = customAIJobs[idx].paid;
    customAIJobs[idx].paid = paid; // optimistic update
    renderCustomAIJobsList();
    try{
      await api('/custom_ai_jobs?id=eq.' + encodeURIComponent(id), {
        method:'PATCH', headers: HEADERS,
        body: JSON.stringify({ paid })
      });
      showToast(paid ? 'Marked paid' : 'Marked unpaid');
    }catch(e){
      customAIJobs[idx].paid = previous; // revert on failure
      renderCustomAIJobsList();
      showToast('Could not save — try again');
    }
  }

  async function deleteCustomAIJob(id){
    const job = customAIJobs.find(j=>j.id===id);
    if(!job) return;
    if(!confirm(`Delete this job for ${job.customer_name_cache}? This cannot be undone.`)) return;
    try{
      await api('/custom_ai_jobs?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      customAIJobs = customAIJobs.filter(j=>j.id!==id);
      customAIJobStrawEntries = customAIJobStrawEntries.filter(e=>e.job_id!==id);
      customAIJobSupplyEntries = customAIJobSupplyEntries.filter(e=>e.job_id!==id);
      renderCustomAIJobsList();
      showToast('Job deleted');
    }catch(e){ showToast('Could not delete — try again'); }
  }

  function customAIBillHtml(job){
    const strawLines = customAIJobStrawEntries.filter(e=>e.job_id===job.id);
    const supplyLines = customAIJobSupplyEntries.filter(e=>e.job_id===job.id);
    const COLS = 'flex:0 0 46%;|flex:0 0 14%;text-align:right;|flex:0 0 20%;text-align:right;|flex:0 0 20%;text-align:right;'.split('|');
    function lineItemRow(name, qty, price){
      return `
      <div style="display:flex;border-bottom:0.5px solid #c9bfa4;padding:6px 4px;font-size:13px;">
        <div style="${COLS[0]}">${escapeHtml(name)}</div>
        <div style="${COLS[1]}">${qty}</div>
        <div style="${COLS[2]}">$${Number(price).toFixed(2)}</div>
        <div style="${COLS[3]}">$${(qty*price).toFixed(2)}</div>
      </div>`;
    }
    function headerRow(nameLabel){
      return `
      <div style="display:flex;border-bottom:1.5px solid #2B2620;padding-bottom:5px;margin-bottom:2px;font-family:Arial,sans-serif;font-size:10px;text-transform:uppercase;color:#6b6350;">
        <div style="${COLS[0]}">${nameLabel}</div>
        <div style="${COLS[1]}">Qty</div>
        <div style="${COLS[2]}">Each</div>
        <div style="${COLS[3]}">Total</div>
      </div>`;
    }
    const strawRows = strawLines.map(l=> lineItemRow(l.straw_name, l.quantity, l.price_locked)).join('');
    const supplyRows = supplyLines.map(l=> lineItemRow(l.item_name, l.quantity, l.price_locked)).join('');
    const farmName = (hayingBillSettings && hayingBillSettings.farm_name) || '';
    const farmStreet = (hayingBillSettings && hayingBillSettings.address_street) || '';
    const farmCityState = (hayingBillSettings && hayingBillSettings.address_city_state) || '';
    const farmZip = (hayingBillSettings && hayingBillSettings.address_zip) || '';
    const headCount = strawLines.reduce((s,l)=>s+l.quantity,0);
    return `
      <div style="padding:32px;font-family:Arial,sans-serif;color:#2B2620;max-width:600px;margin:0 auto;">
        <div style="text-align:center;border-bottom:3px solid #2B2620;padding-bottom:16px;margin-bottom:20px;">
          <div style="font-family:Arial,sans-serif;font-size:22px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#3F1D4D;margin:0 0 6px;">${escapeHtml(farmName)}</div>
          ${farmStreet ? `<div style="font-family:Arial,sans-serif;font-size:14px;color:#6b6350;">${escapeHtml(farmStreet)}</div>` : ''}
          ${(farmCityState||farmZip) ? `<div style="font-family:Arial,sans-serif;font-size:14px;color:#6b6350;">${escapeHtml(farmCityState)}${farmCityState&&farmZip?' ':''}${escapeHtml(farmZip)}</div>` : ''}
          <h2 style="margin:10px 0 0;font-weight:500;font-size:20px;color:#0C5A8E;text-transform:uppercase;letter-spacing:.05em;">Custom A.I. Service Bill</h2>
        </div>
        <div style="display:flex;justify-content:space-between;margin-bottom:16px;font-size:14px;">
          <div><div style="color:#6b6350;font-family:Arial,sans-serif;font-size:11px;text-transform:uppercase;letter-spacing:.05em;">Billed to</div><div style="font-size:16px;margin-top:2px;">${escapeHtml(job.customer_name_cache||'')}</div></div>
          <div style="text-align:right;"><div style="color:#6b6350;font-family:Arial,sans-serif;font-size:11px;text-transform:uppercase;letter-spacing:.05em;">Date</div><div style="font-size:16px;margin-top:2px;">${fmtDate(job.job_date)}</div></div>
        </div>
        ${strawRows ? `
        <div style="font-family:Arial,sans-serif;font-weight:700;font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#0C5A8E;margin-bottom:4px;">Straws</div>
        <div style="margin-bottom:14px;">
          ${headerRow('Straw')}
          ${strawRows}
        </div>` : ''}
        ${supplyRows ? `
        <div style="font-family:Arial,sans-serif;font-weight:700;font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#0C5A8E;margin-bottom:4px;">Drugs and supplies</div>
        <div style="margin-bottom:14px;">
          ${headerRow('Item')}
          ${supplyRows}
        </div>` : ''}
        <div style="display:flex;justify-content:space-between;font-size:13px;color:#6b6350;font-family:Arial,sans-serif;margin-bottom:4px;"><span>Straw charges (${headCount} head)</span><span>$${Number(job.straw_charges_total).toFixed(2)}</span></div>
        <div style="display:flex;justify-content:space-between;font-size:13px;color:#6b6350;font-family:Arial,sans-serif;margin-bottom:4px;"><span>Arm service (${headCount} head &times; $${Number(job.arm_service_rate_locked).toFixed(2)})</span><span>$${Number(job.arm_service_total).toFixed(2)}</span></div>
        <div style="display:flex;justify-content:space-between;font-size:13px;color:#6b6350;font-family:Arial,sans-serif;margin-bottom:10px;"><span>Drugs and supplies</span><span>$${Number(job.supplies_total).toFixed(2)}</span></div>
        <div style="display:flex;justify-content:space-between;align-items:center;border-top:3px solid #2B2620;padding-top:14px;">
          <span style="font-family:Arial,sans-serif;font-size:15px;text-transform:uppercase;letter-spacing:.05em;">Total due</span>
          <span style="font-size:26px;font-weight:700;color:#3F1D4D;">$${Number(job.job_total).toFixed(2)}</span>
        </div>
      </div>
    `;
  }

  function printCustomAIBill(job){
    document.getElementById('printListOutput').innerHTML = customAIBillHtml(job);
    document.body.classList.add('printing-list');
    requestAnimationFrame(()=> requestAnimationFrame(()=> window.print()));
  }

  function customAIBillPlainText(job){
    const strawLines = customAIJobStrawEntries.filter(e=>e.job_id===job.id);
    const supplyLines = customAIJobSupplyEntries.filter(e=>e.job_id===job.id);
    const headCount = strawLines.reduce((s,l)=>s+l.quantity,0);
    let lines = [];
    lines.push('Custom A.I. Service Bill');
    lines.push('Billed to: ' + (job.customer_name_cache||''));
    lines.push('Date: ' + fmtDate(job.job_date));
    lines.push('');
    strawLines.forEach(l=> lines.push(`${l.straw_name} x${l.quantity} @ $${Number(l.price_locked).toFixed(2)} = $${(l.quantity*l.price_locked).toFixed(2)}`));
    supplyLines.forEach(l=> lines.push(`${l.item_name} x${l.quantity} @ $${Number(l.price_locked).toFixed(2)} = $${(l.quantity*l.price_locked).toFixed(2)}`));
    lines.push('');
    lines.push(`Straw charges (${headCount} head): $${Number(job.straw_charges_total).toFixed(2)}`);
    lines.push(`Arm service (${headCount} head x $${Number(job.arm_service_rate_locked).toFixed(2)}): $${Number(job.arm_service_total).toFixed(2)}`);
    lines.push(`Drugs and supplies: $${Number(job.supplies_total).toFixed(2)}`);
    lines.push(`Total due: $${Number(job.job_total).toFixed(2)}`);
    return lines.join('\n');
  }

  function emailCustomAIBill(job){
    if(!job.customer_email_cache){ showToast('No email on file for this customer'); return; }
    const subject = encodeURIComponent('Custom A.I. Service Bill — ' + fmtDate(job.job_date));
    const body = encodeURIComponent(customAIBillPlainText(job));
    window.location.href = `mailto:${encodeURIComponent(job.customer_email_cache)}?subject=${subject}&body=${body}`;
  }

  function textCustomAIBill(job){
    if(!job.customer_phone_cache){ showToast('No phone number on file for this customer'); return; }
    const body = encodeURIComponent(customAIBillPlainText(job));
    const digits = job.customer_phone_cache.replace(/[^0-9+]/g,'');
    window.location.href = `sms:${digits}?body=${body}`;
  }

  // ---- screens ----
  function homeBtn(id){ var b = document.getElementById(id); if(b) b.addEventListener('click', function(){ Lite.show('home'); }); }
  (function(){ var st = document.createElement('style'); st.textContent = '#app #customAIView, #app #manageCustomAIView{padding-left:4px;padding-right:4px;color:#2B2620;} #app #customAIView .modal-title, #app #manageCustomAIView .modal-title{font-size:22px;font-weight:700;font-family:Arial,sans-serif;color:#2B2620;}' +
    '#app #manageCustomAIView .modal-title{margin:0 0 6px;}' +
    '#app #manageCustomAIView input{font-family:Arial,sans-serif;background:#F7F2E6;border:2px solid #2B2620;color:#2B2620;padding:10px 12px;font-size:16px;border-radius:10px;width:100%;min-width:0;box-sizing:border-box;min-height:46px;line-height:1.25;}' +
    '#app #manageCustomAIView .field{margin-bottom:12px;} #app #manageCustomAIView .field label{display:block;font-family:Arial,sans-serif;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#6b6350;margin-bottom:5px;}' +
    '#app #manageCustomAIView .banner{font-family:Arial,sans-serif;font-size:12px;background:#fbeecb;border:2px solid #E3A93C;color:#6b4e12;padding:10px 12px;border-radius:2px;margin-bottom:14px;line-height:1.5;}' +
    '#app #manageCustomAIView .cow-card, .modal:has(#customAICustomersList) .cow-card{display:flex;justify-content:space-between;align-items:center;padding:14px;margin-bottom:10px;background:#F7F2E6;border:2px solid #2E88C4;border-left:8px solid #455B3D;border-radius:2px;}' +
    '#app #manageCustomAIView .cow-num, .modal:has(#customAICustomersList) .cow-num{font-size:22px;font-weight:700;font-family:Arial,sans-serif;}' +
    '#app #manageCustomAIView .cow-meta, #app #customAIView .cow-meta, .modal:has(#customAICustomersList) .cow-meta{font-family:Arial,sans-serif;font-size:13px;color:#6b6350;margin-top:2px;}'; document.head.appendChild(st); })();
  Lite.register('customAI', function(root){
    Lite.addStyles(); S.addFormStyles();
    Lite.setSubtitle('Custom AI');
    root.innerHTML = `<div class="view" id="customAIView">
    <button class="btn btn-outline btn-full" id="customAIHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:14px;">Custom AI</div>
    <button class="btn btn-nav-tool btn-full" id="addCustomAIJobBtn" style="margin-bottom:8px;"><span style="font-size:20px;">➕</span>&nbsp;&nbsp;New Job</button>
    <button class="btn btn-outline btn-full" id="manageCustomAICustomersBtn" style="margin-bottom:14px;"><span style="font-size:18px;">👤</span>&nbsp;&nbsp;Manage Customers</button>
    <div class="section-label" style="margin-top:0;">Job History</div>
    <div id="customAIJobsList"></div>
    <div id="customAIJobsEmptyState" class="empty hidden">No custom AI jobs logged yet.</div>
  </div>`;
    homeBtn('customAIHomeBtn');
    document.getElementById('addCustomAIJobBtn').addEventListener('click', function(){ customAIJobModal(null); });
    document.getElementById('manageCustomAICustomersBtn').addEventListener('click', manageCustomAICustomersModal);
    var view = root.firstElementChild, names = TABLES;
    use(names); renderCustomAIJobsList();
    use(names).then(function(){ if(view.isConnected) renderCustomAIJobsList(); });
  });
  Lite.register('manageCustomAI', function(root){
    Lite.addStyles(); S.addFormStyles();
    Lite.setSubtitle('Manage Custom AI');
    root.innerHTML = `<div class="view" id="manageCustomAIView">
    <button class="btn btn-outline btn-full" id="manageCustomAIHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:6px;">Manage Custom AI</div>
    <div class="banner banner-note" style="display:block;margin-bottom:14px;">Removing a straw or supply only takes it off the dropdown going forward — any job already using it keeps its locked-in price.</div>

    <div class="section-label" style="margin-top:0;">Arm Service Rate</div>
    <div class="field" style="display:flex;gap:10px;align-items:flex-end;">
      <div style="flex:1;">
        <label>$ per head</label>
        <input type="number" step="0.01" min="0" id="armServiceRateInput" placeholder="e.g. 9.00"/>
      </div>
      <button class="btn btn-profile-tool" id="saveArmServiceRateBtn" style="margin-bottom:12px;">Save</button>
    </div>

    <div class="section-label">Straws</div>
    <button class="btn btn-profile-tool btn-full" id="addCustomAIStrawBtn" style="margin-bottom:14px;">+ Add Straw</button>
    <div id="manageCustomAIStrawsList"></div>
    <div id="manageCustomAIStrawsEmptyState" class="empty hidden">No straws in the list yet.</div>

    <div class="section-label">Drugs &amp; Supplies</div>
    <button class="btn btn-profile-tool btn-full" id="addCustomAISupplyBtn" style="margin-bottom:14px;">+ Add Drug or Supply</button>
    <div id="manageCustomAISuppliesList"></div>
    <div id="manageCustomAISuppliesEmptyState" class="empty hidden">No drugs or supplies in the list yet.</div>
  </div>`;
    homeBtn('manageCustomAIHomeBtn');
    document.getElementById('addCustomAIStrawBtn').addEventListener('click', addCustomAIStrawModal);
    document.getElementById('addCustomAISupplyBtn').addEventListener('click', addCustomAISupplyModal);
    document.getElementById('saveArmServiceRateBtn').addEventListener('click', saveArmServiceRate);
    var view = root.firstElementChild, names = TABLES;
    function fill(){
      var rateInput = document.getElementById('armServiceRateInput');
      if(rateInput && !rateInput.value) rateInput.value = customAISettings ? customAISettings.arm_service_rate : '';
      renderCustomAIStrawsList(); renderCustomAISuppliesList();
    }
    use(names); fill();
    use(names).then(function(){ if(view.isConnected) fill(); });
  });
  Lite.customAI = {};
})();
