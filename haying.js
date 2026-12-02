/* CHAmp-Lite extra: Haying, Bill Customer, Bill History, Haying Fields, Payments and Loan Calculator.
 * NOT loaded at startup (see LITE_EXTRAS in index.html). CHAmp's own code, copied: screens, wording and saving
 * are the same (every save needs signal, nothing is held). The lists are kept on the phone so they can be
 * looked at with no signal. */
(function(){
  'use strict';
  if(Lite.haying) return;
  var S = Lite.records.shared;
  var D = Lite.data, HEADERS = Lite.HEADERS;
  var escapeHtml = Lite.escapeHtml;
  var fmtDate = S.fmtDate, fmtDateShort = S.fmtDateShort, todayLocal = S.todayLocal;
  var fieldWithOther = S.fieldWithOther, wireFieldWithOther = S.wireFieldWithOther, valueOf = S.valueOf;
  function api(path, options){ return Lite.api(path, options); }
  function showToast(m){ Lite.toast(m); }
  function openModal(html){
    var m = Lite.openModal(html); m.style.color = '#2B2620';
    var t = m.querySelector('.modal-title'); if(t) t.style.color = '#2B2620';
    return m;
  }
  function closeModal(){ Lite.closeModal(); }
  function prefillFieldWithOther(modal, id, value, options){
    var select = modal.querySelector('#' + id + 'Select'), other = modal.querySelector('#' + id + 'Other');
    if(!value) return;
    if(options.includes(value)){ select.value = value; }
    else { select.value = '__other__'; other.style.display = 'block'; other.value = value; }
  }

  // ---- the lists (same names as CHAmp's variables) ----
  var TABLES = ['haying_log', 'haying_fields', 'haying_customers', 'haying_bills', 'haying_bill_settings', 'payments'];
  var hayingLog = [], hayingFields = [], hayingCustomers = [], hayingBills = [], hayingBillSettings = null, paymentsList = [];
  function sync(){
    hayingLog = D.haying_log || []; hayingFields = D.haying_fields || []; hayingCustomers = D.haying_customers || [];
    hayingBills = D.haying_bills || []; hayingBillSettings = (D.haying_bill_settings || [])[0] || null; paymentsList = D.payments || [];
  }
  // after a change: put the lists back where Lite keeps them, and keep a copy on the phone
  function persist(){
    D.haying_log = hayingLog; D.haying_fields = hayingFields; D.haying_customers = hayingCustomers; D.haying_bills = hayingBills;
    D.haying_bill_settings = hayingBillSettings ? [hayingBillSettings] : []; D.payments = paymentsList;
    // only keep a copy of a list that was really loaded (never a stand-in blank one)
    TABLES.forEach(function(t){ if(have[t]) Lite.saveCopy(t); });
  }
  var have = {};
  function use(names){
    Lite.need(names); sync();
    Lite.useSaved(names).forEach(function(t){ have[t] = true; }); sync();
    return Lite.load(names).then(function(r){ r.live.concat(r.saved).forEach(function(t){ have[t] = true; }); sync(); return r; });
  }


  // CHAmp's look for these screens
  (function(){ var st = document.createElement('style'); st.textContent = `  .loan-calc{
    --lc-bg:#f7f5f0; --lc-card:#ffffff; --lc-ink:#1f2320; --lc-muted:#6b6f6a;
    --lc-accent:#2f5233; --lc-accent-light:#e8efe9; --lc-border:#dcd8cf;
    font-family:-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    color:var(--lc-ink);
  }
  .loan-calc h1{font-size:1.4rem;margin-bottom:4px;}
  .loan-calc p.sub{color:var(--lc-muted);margin-top:0;margin-bottom:20px;font-size:0.9rem;}
  .loan-calc .card{
    background:var(--lc-card);border:1px solid var(--lc-border);
    border-radius:10px;padding:20px;margin-bottom:16px;
  }
  .loan-calc .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;}
  .loan-calc label{display:block;font-size:0.82rem;color:var(--lc-muted);margin-bottom:4px;}
  .loan-calc input, .loan-calc select{
    width:100%;padding:9px 10px;border:1px solid var(--lc-border);border-radius:6px;
    font-size:1rem;color:var(--lc-ink);background:#fff;box-shadow:none;
  }
  .loan-calc input:focus, .loan-calc select:focus{outline:2px solid var(--lc-accent);outline-offset:1px;}
  .loan-calc .field{margin-bottom:4px;}
  .loan-calc .toggle-row{display:flex;gap:8px;margin-bottom:16px;}
  .loan-calc .toggle-btn{
    flex:1;padding:9px 10px;border:1px solid var(--lc-border);border-radius:6px;
    background:#fff;color:var(--lc-muted);font-size:0.88rem;font-weight:600;
    cursor:pointer;text-align:center;
  }
  .loan-calc .toggle-btn.active{background:var(--lc-accent);border-color:var(--lc-accent);color:#fff;}
  .loan-calc .results{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:4px;}
  .loan-calc .stat{background:var(--lc-accent-light);border-radius:8px;padding:12px;text-align:center;}
  .loan-calc .stat .lc-label{font-size:0.75rem;color:var(--lc-muted);margin-bottom:4px;}
  .loan-calc .stat .lc-value{font-size:1.15rem;font-weight:600;color:var(--lc-accent);}
  .loan-calc table{width:100%;border-collapse:collapse;font-size:0.82rem;}
  .loan-calc th, .loan-calc td{text-align:right;padding:6px 8px;border-bottom:1px solid var(--lc-border);}
  .loan-calc th:first-child, .loan-calc td:first-child{text-align:left;}
  .loan-calc th{color:var(--lc-muted);font-weight:600;position:sticky;top:0;background:var(--lc-card);}
  .loan-calc .table-scroll{max-height:320px;overflow-y:auto;border:1px solid var(--lc-border);border-radius:8px;}
  .loan-calc details summary{cursor:pointer;font-size:0.9rem;color:var(--lc-accent);font-weight:600;margin-bottom:10px;}
#app #hayingView, #app #manageHayingFieldsView{padding-left:4px;padding-right:4px;color:#2B2620;}
#app #hayingView select{font-family:Arial,sans-serif;background:#F7F2E6;border:2px solid #2B2620;color:#2B2620;padding:10px 12px;font-size:16px;border-radius:10px;width:100%;min-width:0;box-sizing:border-box;}
#app #hayingView .modal-title, #app #manageHayingFieldsView .modal-title{font-size:22px;font-weight:700;margin:0 0 16px;font-family:Arial,sans-serif;color:#2B2620;}
#app #manageHayingFieldsView .cow-card{display:flex;justify-content:space-between;align-items:center;padding:14px;margin-bottom:10px;background:#F7F2E6;border:2px solid #2E88C4;border-left:8px solid #455B3D;border-radius:2px;}
#app #manageHayingFieldsView .cow-num{font-size:22px;font-weight:700;font-family:Arial,sans-serif;}
#app #manageHayingFieldsView .banner{font-family:Arial,sans-serif;font-size:12px;background:#fbeecb;border:2px solid #E3A93C;color:#6b4e12;padding:10px 12px;border-radius:2px;margin-bottom:14px;line-height:1.5;}
#app #loanCalculatorView{padding-left:4px;padding-right:4px;}
#app .loan-calc .field label{display:block;font-family:Arial,sans-serif;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:5px;}`; document.head.appendChild(st); })();

  // ===== Haying, bills =====
  function getHayingFieldOptions(){
    return hayingFields.map(f=>f.name);
  }
  async function addHayingFieldIfNew(name){
    if(!name) return;
    if(hayingFields.some(f=>f.name===name)) return;
    try{
      const inserted = await api('/haying_fields', {
        method:'POST',
        headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
        body: JSON.stringify({ name })
      });
      hayingFields.push(inserted[0]);
      hayingFields.sort((a,b)=>a.name.localeCompare(b.name));
    }catch(e){
      console.error('Could not save new haying field name', e);
    }
  }
  function getHayingCustomerOptions(){
    return hayingCustomers.map(c=>c.name);
  }
  async function addHayingCustomerIfNew(name){
    if(!name) return;
    if(hayingCustomers.some(c=>c.name===name)) return;
    try{
      const inserted = await api('/haying_customers', {
        method:'POST',
        headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
        body: JSON.stringify({ name })
      });
      hayingCustomers.push(inserted[0]);
      hayingCustomers.sort((a,b)=>a.name.localeCompare(b.name));
    }catch(e){
      console.error('Could not save new customer name', e);
    }
  }
  function renderHayingList(){
    persist();
    const listEl = document.getElementById('hayingList');
    const emptyEl = document.getElementById('hayingEmptyState');
    const totalEl = document.getElementById('hayingTotalBales');
    const yearFilterEl = document.getElementById('hayingYearFilter');
    if(!listEl) return;

    const years = [...new Set(hayingLog.map(h=>h.entry_date.slice(0,4)))].sort((a,b)=>b.localeCompare(a));
    const prevYearVal = yearFilterEl.value;
    yearFilterEl.innerHTML = '<option value="">All Years</option>' + years.map(y=>`<option value="${y}">${y}</option>`).join('');
    if(years.includes(prevYearVal)) yearFilterEl.value = prevYearVal;
    const yearFilter = yearFilterEl.value;

    const filtered = hayingLog
      .filter(h=> !yearFilter || h.entry_date.startsWith(yearFilter))
      .sort((a,b)=> b.entry_date.localeCompare(a.entry_date));

    listEl.innerHTML = '';
    emptyEl.classList.toggle('hidden', hayingLog.length !== 0);

    let totalBales = 0;
    filtered.forEach(h=>{
      totalBales += h.total_bales || 0;
      const div = document.createElement('div');
      div.className = 'record';
      const tasks = [];
      if(h.mowed) tasks.push('Mowed');
      if(h.raked) tasks.push('Raked');
      if(h.tedded) tasks.push('Tedded');
      div.innerHTML = `
        <button class="record-del" data-id="${h.id}">&times;</button>
        <button class="record-edit" data-id="${h.id}">&#9998;</button>
        <div class="record-date">${fmtDate(h.entry_date)}</div>
        <div class="record-med">${escapeHtml(h.location)}${h.customer ? ' · <span style="color:#3F1D4D;">'+escapeHtml(h.customer)+'</span>' : ''}${h.billed_at ? ' · <span style="color:#455B3D;font-weight:700;">Billed</span>' : ''}</div>
        <div class="record-reason">${[tasks.join(', '), h.total_bales!=null ? h.total_bales + ' bales' : null, h.acres!=null ? h.acres + ' acres' : null].filter(Boolean).join(' · ')}</div>
        ${h.notes ? `<div class="record-notes">${escapeHtml(h.notes)}</div>` : ''}
      `;
      div.querySelector('.record-del').addEventListener('click', ()=> deleteHayingEntry(h.id));
      div.querySelector('.record-edit').addEventListener('click', ()=> hayingModal(h));
      listEl.appendChild(div);
    });
    totalEl.innerHTML = `<span>Total Bales${yearFilter ? ' ('+yearFilter+')' : ''}</span><span>${totalBales}</span>`;
  }
  function hayingModal(existingRecord){
    const isEdit = !!existingRecord;
    const today = todayLocal();
    const modal = openModal(`
      <div class="modal-title">${isEdit ? 'Edit' : 'Add'} Haying Entry</div>
      <div class="field">
        <label>Date</label>
        <input type="date" id="hayDate" value="${isEdit ? existingRecord.entry_date : today}"/>
      </div>
      ${fieldWithOther('hayLocation', 'Location', getHayingFieldOptions(), 'Type location')}
      ${fieldWithOther('hayCustomer', 'Customer (optional, for custom work)', getHayingCustomerOptions(), 'Type customer name')}
      <div class="field">
        <label>Tasks Done</label>
        <div style="display:flex;gap:14px;margin-top:4px;">
          <label style="display:flex;align-items:center;gap:6px;font-family:Arial,sans-serif;font-size:14px;"><input type="checkbox" id="hayMowed" ${isEdit && existingRecord.mowed ? 'checked' : ''} style="width:20px;height:20px;"/> Mowed</label>
          <label style="display:flex;align-items:center;gap:6px;font-family:Arial,sans-serif;font-size:14px;"><input type="checkbox" id="hayRaked" ${isEdit && existingRecord.raked ? 'checked' : ''} style="width:20px;height:20px;"/> Raked</label>
          <label style="display:flex;align-items:center;gap:6px;font-family:Arial,sans-serif;font-size:14px;"><input type="checkbox" id="hayTedded" ${isEdit && existingRecord.tedded ? 'checked' : ''} style="width:20px;height:20px;"/> Tedded</label>
        </div>
      </div>
      <div class="field">
        <label>Total Bales</label>
        <input type="number" id="hayBales" min="0" value="${isEdit && existingRecord.total_bales!=null ? existingRecord.total_bales : ''}"/>
      </div>
      <div class="field">
        <label>Acres</label>
        <input type="number" id="hayAcres" min="0" step="0.1" value="${isEdit && existingRecord.acres!=null ? existingRecord.acres : ''}"/>
      </div>
      <div class="field">
        <label>Notes</label>
        <textarea id="hayNotes" rows="2">${isEdit ? escapeHtml(existingRecord.notes||'') : ''}</textarea>
      </div>
      ${isEdit && existingRecord.billed_at ? '<p style="font-family:Arial,sans-serif;font-size:13px;color:#455B3D;margin:0 0 10px;">This entry has been included on a bill. Editing or deleting it won\'t change that bill\'s record.</p>' : ''}
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelHaying">Cancel</button>
        <button class="btn btn-barn" id="confirmHaying">Save</button>
      </div>
    `);
    wireFieldWithOther(modal, 'hayLocation');
    wireFieldWithOther(modal, 'hayCustomer');
    if(isEdit && existingRecord.location) prefillFieldWithOther(modal, 'hayLocation', existingRecord.location, getHayingFieldOptions());
    if(isEdit && existingRecord.customer) prefillFieldWithOther(modal, 'hayCustomer', existingRecord.customer, getHayingCustomerOptions());
    modal.querySelector('#cancelHaying').addEventListener('click', closeModal);
    modal.querySelector('#confirmHaying').addEventListener('click', async ()=>{
      const dateVal = modal.querySelector('#hayDate').value;
      const location = valueOf(modal, 'hayLocation');
      const customer = valueOf(modal, 'hayCustomer');
      if(!dateVal){ showToast('Date is required'); return; }
      if(!location){ showToast('Location is required'); return; }
      const btn = modal.querySelector('#confirmHaying');
      btn.disabled = true;
      await addHayingFieldIfNew(location);
      if(customer) await addHayingCustomerIfNew(customer);
      const balesRaw = modal.querySelector('#hayBales').value;
      const acresRaw = modal.querySelector('#hayAcres').value;
      const body = {
        entry_date: dateVal,
        location: location,
        customer: customer || null,
        mowed: modal.querySelector('#hayMowed').checked,
        raked: modal.querySelector('#hayRaked').checked,
        tedded: modal.querySelector('#hayTedded').checked,
        total_bales: balesRaw ? parseInt(balesRaw, 10) : null,
        acres: acresRaw ? parseFloat(acresRaw) : null,
        notes: modal.querySelector('#hayNotes').value.trim()||null
      };
      try{
        if(isEdit){
          const updated = await api('/haying_log?id=eq.' + encodeURIComponent(existingRecord.id), {
            method:'PATCH', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}), body: JSON.stringify(body)
          });
          const idx = hayingLog.findIndex(h=>h.id===existingRecord.id);
          if(idx !== -1) hayingLog[idx] = updated[0];
        } else {
          const inserted = await api('/haying_log', {
            method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}), body: JSON.stringify(body)
          });
          hayingLog.push(inserted[0]);
        }
        closeModal();
        renderHayingList();
        showToast('Saved');
      }catch(e){
        btn.disabled = false;
        showToast('Could not save — try again');
      }
    });
  }
  async function deleteHayingEntry(id){
    const record = hayingLog.find(h=>h.id===id);
    const message = record && record.billed_at
      ? 'This entry has already been billed. Deleting it will not change any bill you\'ve already generated, but it will be permanently removed from your haying log. Continue?'
      : 'Remove this haying entry?';
    if(!confirm(message)) return;
    try{
      await api('/haying_log?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      hayingLog = hayingLog.filter(h=>h.id!==id);
      renderHayingList();
    }catch(e){ showToast('Could not remove — try again'); }
  }

  async function saveBillSettings(farmName, street, cityState, zip){
    try{
      const payload = { farm_name: farmName||null, address_street: street||null, address_city_state: cityState||null, address_zip: zip||null };
      if(hayingBillSettings && hayingBillSettings.id){
        const updated = await api('/haying_bill_settings?id=eq.' + encodeURIComponent(hayingBillSettings.id), {
          method:'PATCH', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify(payload)
        });
        hayingBillSettings = updated[0];
      } else {
        const inserted = await api('/haying_bill_settings', {
          method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify(payload)
        });
        hayingBillSettings = inserted[0];
      }
    }catch(e){ console.error('Could not save farm billing info', e); }
  }

  function unbilledCustomers(){
    const set = new Set();
    hayingLog.forEach(h=>{ if(h.customer && !h.billed_at) set.add(h.customer); });
    return [...set].sort((a,b)=>a.localeCompare(b));
  }

  function printHayingBill(bill){
    const li = bill.line_items || [];
    const rowsHtml = li.map(item=>`
      <tr style="border-bottom:0.5px solid #c9bfa4;">
        <td style="padding:8px 4px;">${fmtDateShort(item.date)}</td>
        <td style="padding:8px 4px;">${escapeHtml(item.location||'')}</td>
        <td style="padding:8px 4px;">${escapeHtml(item.tasks||'')}</td>
        <td style="padding:8px 4px;text-align:right;">${item.bales}</td>
        <td style="padding:8px 4px;text-align:right;">${item.acres!=null && item.acres>0 ? item.acres : '—'}</td>
        <td style="padding:8px 4px;text-align:right;">$${Number(item.amount||0).toFixed(2)}</td>
      </tr>
    `).join('');
    const rateLines = [];
    if(Number(bill.rate_per_bale) > 0) rateLines.push(['Baling', bill.rate_per_bale, '/bale']);
    if(Number(bill.mow_rate) > 0) rateLines.push(['Mowing', bill.mow_rate, '/acre']);
    if(Number(bill.rake_rate) > 0) rateLines.push(['Raking', bill.rake_rate, '/acre']);
    if(Number(bill.tedded_rate) > 0) rateLines.push(['Tedding', bill.tedded_rate, '/acre']);
    const rateLinesHtml = rateLines.map(([label, val, unit])=>`
      <div style="display:flex;justify-content:space-between;font-size:13px;color:#6b6350;font-family:Arial,sans-serif;margin-bottom:4px;">
        <span>${label} rate</span><span>$${Number(val).toFixed(2)}${unit}</span>
      </div>
    `).join('');
    const hasSplitAddress = bill.address_street || bill.address_city_state || bill.address_zip;
    document.getElementById('printListOutput').innerHTML = `
      <div style="padding:32px;font-family:Arial,sans-serif;color:#2B2620;max-width:600px;margin:0 auto;">
        <div style="text-align:center;border-bottom:3px solid #2B2620;padding-bottom:16px;margin-bottom:20px;">
          <div style="font-family:Arial,sans-serif;font-size:24px;font-weight:500;color:#3F1D4D;margin:0 0 6px;">${escapeHtml(bill.farm_name||'')}</div>
          ${hasSplitAddress ? `
            ${bill.address_street ? `<div style="font-family:Arial,sans-serif;font-size:18px;font-weight:400;color:#2B2620;">${escapeHtml(bill.address_street)}</div>` : ''}
            ${bill.address_city_state ? `<div style="font-family:Arial,sans-serif;font-size:18px;font-weight:400;color:#2B2620;">${escapeHtml(bill.address_city_state)}</div>` : ''}
            ${bill.address_zip ? `<div style="font-family:Arial,sans-serif;font-size:18px;font-weight:400;color:#2B2620;">${escapeHtml(bill.address_zip)}</div>` : ''}
          ` : (bill.farm_address ? `<div style="font-family:Arial,sans-serif;font-size:18px;font-weight:400;color:#2B2620;">${escapeHtml(bill.farm_address)}</div>` : '')}
          <h2 style="margin:10px 0 0;font-weight:500;font-size:24px;">Haying Bill</h2>
        </div>
        <div style="display:flex;justify-content:space-between;margin-bottom:20px;font-size:14px;">
          <div>
            <div style="color:#6b6350;font-family:Arial,sans-serif;font-size:11px;text-transform:uppercase;letter-spacing:.05em;">Billed to</div>
            <div style="font-size:16px;margin-top:2px;">${escapeHtml(bill.customer)}</div>
          </div>
          <div style="text-align:right;">
            <div style="color:#6b6350;font-family:Arial,sans-serif;font-size:11px;text-transform:uppercase;letter-spacing:.05em;">Bill date</div>
            <div style="font-size:16px;margin-top:2px;">${fmtDate(bill.bill_date)}</div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:16px;">
          <thead>
            <tr style="border-bottom:1.5px solid #2B2620;">
              <th style="text-align:left;padding:6px 4px;font-family:Arial,sans-serif;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#6b6350;font-weight:500;">Date</th>
              <th style="text-align:left;padding:6px 4px;font-family:Arial,sans-serif;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#6b6350;font-weight:500;">Field</th>
              <th style="text-align:left;padding:6px 4px;font-family:Arial,sans-serif;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#6b6350;font-weight:500;">Tasks</th>
              <th style="text-align:right;padding:6px 4px;font-family:Arial,sans-serif;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#6b6350;font-weight:500;">Bales</th>
              <th style="text-align:right;padding:6px 4px;font-family:Arial,sans-serif;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#6b6350;font-weight:500;">Acres</th>
              <th style="text-align:right;padding:6px 4px;font-family:Arial,sans-serif;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#6b6350;font-weight:500;">Amount</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div style="display:flex;justify-content:space-between;font-size:13px;color:#6b6350;font-family:Arial,sans-serif;margin-bottom:6px;">
          <span>Total bales</span><span>${bill.total_bales}</span>
        </div>
        ${rateLinesHtml}
        <div style="margin-bottom:8px;"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;border-top:3px solid #2B2620;padding-top:14px;">
          <span style="font-family:Arial,sans-serif;font-size:15px;text-transform:uppercase;letter-spacing:.05em;">Total due</span>
          <span style="font-size:26px;font-weight:700;">$${Number(bill.total_amount).toFixed(2)}</span>
        </div>
      </div>
    `;
    document.body.classList.add('printing-list');
    requestAnimationFrame(()=> requestAnimationFrame(()=> window.print()));
  }

  function billCustomerModal(){
    const customers = unbilledCustomers();
    const modal = openModal(`
      <div class="modal-title">Bill Customer</div>
      ${customers.length===0 ? '<p class="empty">No unbilled custom haying work found. Add a customer name on a haying entry first.</p>' : `
        <div class="field">
          <label>Customer</label>
          <select id="billCustomerSelect">
            <option value="">Select a customer...</option>
            ${customers.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
          </select>
        </div>
      `}
      <div id="billCustomerBody"></div>
      <div class="modal-actions">
        <button class="btn btn-outline btn-full" id="closeBillCustomerBtn">Close</button>
      </div>
    `);
    modal.querySelector('#closeBillCustomerBtn').addEventListener('click', closeModal);
    if(customers.length===0) return;
    const selectEl = modal.querySelector('#billCustomerSelect');
    const bodyEl = modal.querySelector('#billCustomerBody');

    function renderBillBody(customer){
      if(!customer){ bodyEl.innerHTML = ''; return; }
      const entries = hayingLog
        .filter(h=> h.customer===customer && !h.billed_at)
        .sort((a,b)=> a.entry_date.localeCompare(b.entry_date));
      bodyEl.innerHTML = `
        <div class="field">
          <label>Farm Name</label>
          <input type="text" id="billFarmName" value="${escapeHtml((hayingBillSettings && hayingBillSettings.farm_name) || '')}"/>
        </div>
        <div class="field">
          <label>Street Address (optional)</label>
          <input type="text" id="billFarmStreet" value="${escapeHtml((hayingBillSettings && hayingBillSettings.address_street) || '')}"/>
        </div>
        <div class="field">
          <label>City, State (optional)</label>
          <input type="text" id="billFarmCityState" value="${escapeHtml((hayingBillSettings && hayingBillSettings.address_city_state) || '')}"/>
        </div>
        <div class="field">
          <label>Zip (optional)</label>
          <input type="text" id="billFarmZip" value="${escapeHtml((hayingBillSettings && hayingBillSettings.address_zip) || '')}"/>
        </div>
        <div class="field">
          <label>Rates</label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:4px;">
            <div>
              <label style="font-size:12px;color:#6b6350;">Baling ($/bale)</label>
              <input type="number" id="billBaleRate" min="0" step="0.01" placeholder="0.00"/>
            </div>
            <div>
              <label style="font-size:12px;color:#6b6350;">Mowing ($/acre)</label>
              <input type="number" id="billMowRate" min="0" step="0.01" placeholder="0.00"/>
            </div>
            <div>
              <label style="font-size:12px;color:#6b6350;">Raking ($/acre)</label>
              <input type="number" id="billRakeRate" min="0" step="0.01" placeholder="0.00"/>
            </div>
            <div>
              <label style="font-size:12px;color:#6b6350;">Tedding ($/acre)</label>
              <input type="number" id="billTeddedRate" min="0" step="0.01" placeholder="0.00"/>
            </div>
          </div>
        </div>
        <div class="field">
          <label>Bill Date</label>
          <input type="date" id="billDate" value="${todayLocal()}"/>
        </div>
        <div style="font-family:Arial,sans-serif;font-size:13px;color:#6b6350;margin:10px 0 4px;">Unbilled Work (uncheck to exclude)</div>
        <div id="billLineItems" style="max-height:40vh;overflow-y:auto;margin-bottom:10px;"></div>
        <div style="display:flex;justify-content:space-between;font-family:Arial,sans-serif;font-weight:700;font-size:16px;border-top:2px solid var(--ink);padding-top:10px;margin-bottom:14px;">
          <span>Total</span><span id="billTotalAmount">$0.00</span>
        </div>
        <button class="btn btn-barn btn-full" id="generateBillBtn">Generate Bill</button>
      `;
      const itemsEl = bodyEl.querySelector('#billLineItems');
      itemsEl.innerHTML = entries.map(h=>{
        const tasks = [];
        if(h.mowed) tasks.push('Mowed');
        if(h.raked) tasks.push('Raked');
        if(h.tedded) tasks.push('Tedded');
        return `
          <div class="record" style="padding:10px 14px;display:flex;align-items:center;gap:10px;">
            <input type="checkbox" class="bill-item-check rc-check" data-id="${h.id}" checked style="--rc-color:#3C9142;flex-shrink:0;"/>
            <div style="flex:1;font-family:Arial,sans-serif;font-size:14px;">
              <div>${fmtDate(h.entry_date)} · ${escapeHtml(h.location)}</div>
              <div style="color:#6b6350;font-size:12px;">${[tasks.join(', '), (h.total_bales!=null ? h.total_bales+' bales' : '0 bales'), (h.acres!=null ? h.acres+' acres' : null)].filter(Boolean).join(' · ')}</div>
              ${(h.acres==null && (h.mowed||h.raked||h.tedded)) ? '<div style="color:#6F2E24;font-size:11px;">No acres recorded — mowing/raking/tedding won\'t be charged</div>' : ''}
            </div>
            <div class="bill-item-amount" data-id="${h.id}" style="font-family:Arial,sans-serif;font-size:14px;font-weight:700;min-width:60px;text-align:right;">$0.00</div>
          </div>
        `;
      }).join('');
      function amountFor(rec, baleRate, mowRate, rakeRate, teddedRate){
        const bales = rec.total_bales || 0;
        const acres = rec.acres || 0;
        let amt = bales * baleRate;
        if(rec.mowed) amt += acres * mowRate;
        if(rec.raked) amt += acres * rakeRate;
        if(rec.tedded) amt += acres * teddedRate;
        return amt;
      }
      function recalc(){
        const baleRate = parseFloat(bodyEl.querySelector('#billBaleRate').value) || 0;
        const mowRate = parseFloat(bodyEl.querySelector('#billMowRate').value) || 0;
        const rakeRate = parseFloat(bodyEl.querySelector('#billRakeRate').value) || 0;
        const teddedRate = parseFloat(bodyEl.querySelector('#billTeddedRate').value) || 0;
        let total = 0;
        entries.forEach(rec=>{
          const amt = amountFor(rec, baleRate, mowRate, rakeRate, teddedRate);
          const amtEl = itemsEl.querySelector('.bill-item-amount[data-id="'+rec.id+'"]');
          if(amtEl) amtEl.textContent = '$' + amt.toFixed(2);
        });
        itemsEl.querySelectorAll('.bill-item-check:checked').forEach(cb=>{
          const rec = entries.find(e=>e.id===cb.dataset.id);
          if(rec) total += amountFor(rec, baleRate, mowRate, rakeRate, teddedRate);
        });
        bodyEl.querySelector('#billTotalAmount').textContent = '$' + total.toFixed(2);
      }
      itemsEl.querySelectorAll('.bill-item-check').forEach(cb=> cb.addEventListener('change', recalc));
      ['#billBaleRate','#billMowRate','#billRakeRate','#billTeddedRate'].forEach(sel=>{
        bodyEl.querySelector(sel).addEventListener('input', recalc);
      });
      recalc();

      bodyEl.querySelector('#generateBillBtn').addEventListener('click', async ()=>{
        const baleRate = parseFloat(bodyEl.querySelector('#billBaleRate').value) || 0;
        const mowRate = parseFloat(bodyEl.querySelector('#billMowRate').value) || 0;
        const rakeRate = parseFloat(bodyEl.querySelector('#billRakeRate').value) || 0;
        const teddedRate = parseFloat(bodyEl.querySelector('#billTeddedRate').value) || 0;
        if(baleRate <= 0 && mowRate <= 0 && rakeRate <= 0 && teddedRate <= 0){ showToast('Enter at least one rate'); return; }
        const farmName = bodyEl.querySelector('#billFarmName').value.trim();
        const farmStreet = bodyEl.querySelector('#billFarmStreet').value.trim();
        const farmCityState = bodyEl.querySelector('#billFarmCityState').value.trim();
        const farmZip = bodyEl.querySelector('#billFarmZip').value.trim();
        const billDate = bodyEl.querySelector('#billDate').value;
        if(!billDate){ showToast('Bill date is required'); return; }
        const checkedIds = [...itemsEl.querySelectorAll('.bill-item-check:checked')].map(cb=>cb.dataset.id);
        if(checkedIds.length === 0){ showToast('Select at least one entry to bill'); return; }
        const selectedEntries = entries.filter(e=> checkedIds.includes(e.id));
        const lineItems = selectedEntries.map(e=>{
          const tasks = [];
          if(e.mowed) tasks.push('Mowed');
          if(e.raked) tasks.push('Raked');
          if(e.tedded) tasks.push('Tedded');
          const bales = e.total_bales || 0;
          const acres = e.acres || 0;
          const amount = Math.round(amountFor(e, baleRate, mowRate, rakeRate, teddedRate) * 100) / 100;
          return { date: e.entry_date, location: e.location, tasks: tasks.join(', '), mowed: !!e.mowed, raked: !!e.raked, tedded: !!e.tedded, bales, acres, amount };
        });
        const totalBales = lineItems.reduce((s,li)=> s+li.bales, 0);
        const totalAmount = Math.round(lineItems.reduce((s,li)=> s+li.amount, 0) * 100) / 100;
        const btn = bodyEl.querySelector('#generateBillBtn');
        btn.disabled = true;
        try{
          const inserted = await api('/haying_bills', {
            method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
            body: JSON.stringify({
              customer, bill_date: billDate, farm_name: farmName||null,
              address_street: farmStreet||null, address_city_state: farmCityState||null, address_zip: farmZip||null,
              rate_per_bale: baleRate, mow_rate: mowRate, rake_rate: rakeRate, tedded_rate: teddedRate,
              total_bales: totalBales, total_amount: totalAmount, line_items: lineItems
            })
          });
          const bill = inserted[0];
          hayingBills.unshift(bill);
          await api('/haying_log?id=in.(' + checkedIds.map(id=>encodeURIComponent(id)).join(',') + ')', {
            method:'PATCH', headers: HEADERS, body: JSON.stringify({ billed_at: bill.created_at, bill_id: bill.id })
          });
          checkedIds.forEach(id=>{
            const idx = hayingLog.findIndex(h=>h.id===id);
            if(idx !== -1) hayingLog[idx] = Object.assign({}, hayingLog[idx], { billed_at: bill.created_at, bill_id: bill.id });
          });
          await saveBillSettings(farmName, farmStreet, farmCityState, farmZip);
          renderHayingList();
          closeModal();
          printHayingBill(bill);
        }catch(e){ showToast('Could not generate bill — try again'); btn.disabled = false; }
      });
    }

    selectEl.addEventListener('change', ()=> renderBillBody(selectEl.value));
  }

  function billHistoryModal(){
    const modal = openModal(`
      <div class="modal-title">Bill History</div>
      <div id="billHistoryList" style="max-height:60vh;overflow-y:auto;margin-bottom:14px;"></div>
      <div class="modal-actions">
        <button class="btn btn-barn btn-full" id="closeBillHistoryBtn">Close</button>
      </div>
    `);
    const listEl = modal.querySelector('#billHistoryList');
    function refresh(){
      if(hayingBills.length === 0){
        listEl.innerHTML = '<p class="empty">No bills generated yet.</p>';
        return;
      }
      listEl.innerHTML = hayingBills.map(b=>`
        <div class="record" style="padding:12px 14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <div>
              <div style="font-weight:700;">${escapeHtml(b.customer)}</div>
              <div style="font-family:Arial,sans-serif;font-size:12px;color:#6b6350;">${fmtDate(b.bill_date)} · ${b.total_bales} bales</div>
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <div style="font-weight:700;font-size:16px;">$${Number(b.total_amount).toFixed(2)}</div>
              <button class="btn btn-outline reprint-bill-btn" data-id="${b.id}" style="padding:8px 12px;font-size:13px;">Reprint</button>
              <button class="record-del delete-bill-btn" data-id="${b.id}" title="Delete" style="position:static;">&times;</button>
            </div>
          </div>
        </div>
      `).join('');
      listEl.querySelectorAll('.reprint-bill-btn').forEach(btn=>{
        btn.addEventListener('click', ()=>{
          const bill = hayingBills.find(b=>b.id===btn.dataset.id);
          if(bill){ closeModal(); printHayingBill(bill); }
        });
      });
      listEl.querySelectorAll('.delete-bill-btn').forEach(btn=>{
        btn.addEventListener('click', ()=> deleteHayingBill(btn.dataset.id, refresh));
      });
    }
    refresh();
    modal.querySelector('#closeBillHistoryBtn').addEventListener('click', closeModal);
  }

  async function deleteHayingBill(id, onDone){
    const bill = hayingBills.find(b=>b.id===id);
    if(!bill) return;
    if(!confirm('Delete this bill for ' + bill.customer + '? Its haying entries will go back to being unbilled so you can bill them correctly.')) return;
    try{
      await api('/haying_log?bill_id=eq.' + encodeURIComponent(id), {
        method:'PATCH', headers: HEADERS, body: JSON.stringify({ billed_at: null, bill_id: null })
      });
      await api('/haying_bills?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      hayingLog = hayingLog.map(h=> h.bill_id===id ? Object.assign({}, h, { billed_at:null, bill_id:null }) : h);
      hayingBills = hayingBills.filter(b=>b.id!==id);
      renderHayingList();
      showToast('Bill removed');
      if(onDone) onDone();
    }catch(e){ showToast('Could not remove bill — try again'); }
  }

  // ===== Haying fields =====
  function renderHayingFieldsList(){
    persist();
    const listEl = document.getElementById('manageHayingFieldsList');
    const emptyEl = document.getElementById('manageHayingFieldsEmptyState');
    if(!listEl) return;
    const sorted = [...hayingFields].sort((a,b)=>a.name.localeCompare(b.name));
    emptyEl.classList.toggle('hidden', sorted.length !== 0);
    listEl.innerHTML = sorted.map(f=>`
      <div class="cow-card" style="cursor:default;">
        <div><div class="cow-num" style="font-size:17px;">${escapeHtml(f.name)}</div></div>
        <button class="remove-haying-field-btn" data-id="${escapeHtml(f.id)}" data-name="${escapeHtml(f.name)}" title="Remove field" style="background:none;border:none;color:#a08f6b;font-size:22px;cursor:pointer;padding:4px 8px;">&times;</button>
      </div>
    `).join('');
    listEl.querySelectorAll('.remove-haying-field-btn').forEach(btn=>{
      btn.addEventListener('click', ()=> removeHayingField(btn.dataset.id, btn.dataset.name));
    });
  }
  function addHayingFieldModal(){
    const modal = openModal(`
      <div class="modal-title">Add Field</div>
      <div class="field">
        <label>Field Name</label>
        <input type="text" id="newHayingFieldName" placeholder="e.g. North 40" autofocus/>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelAddHayingField">Cancel</button>
        <button class="btn btn-barn" id="confirmAddHayingField">Add Field</button>
      </div>
    `);
    modal.querySelector('#cancelAddHayingField').addEventListener('click', closeModal);
    modal.querySelector('#confirmAddHayingField').addEventListener('click', async ()=>{
      const name = modal.querySelector('#newHayingFieldName').value.trim();
      if(!name){ showToast('Enter a field name'); return; }
      if(hayingFields.some(f=>f.name.toLowerCase()===name.toLowerCase())){ showToast('That field is already in the list'); return; }
      const btn = modal.querySelector('#confirmAddHayingField');
      btn.disabled = true;
      try{
        const inserted = await api('/haying_fields', {
          method:'POST',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ name })
        });
        hayingFields.push(inserted[0]);
        closeModal();
        renderHayingFieldsList();
        showToast('Field added');
      }catch(e){
        btn.disabled = false;
        showToast('Could not add — try again');
      }
    });
  }
  async function removeHayingField(id, name){
    if(!confirm(`Remove "${name}" from the field list? Past entries that used this name are unaffected.`)) return;
    try{
      await api('/haying_fields?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      hayingFields = hayingFields.filter(f=>f.id!==id);
      renderHayingFieldsList();
      showToast('Field removed');
    }catch(e){
      showToast('Could not remove — try again');
    }
  }

  // ===== Payments =====
  function payMoney(v){
    if(v == null || v === '') return '';
    const n = Number(v);
    return n.toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:(n%1===0?0:2)});
  }
  function payAddYear(iso){
    const d = new Date(iso + 'T12:00:00');
    d.setFullYear(d.getFullYear() + 1);
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  }
  function paymentsWindow(){
    const modal = openModal(`
      <div class="modal-title" style="display:flex;justify-content:space-between;align-items:center;">
        <span>Payments</span>
        <button class="modal-top-close-btn" style="background:none;border:none;font-size:26px;color:#a08f6b;cursor:pointer;line-height:1;padding:0 2px;">&times;</button>
      </div>
      <div style="font-family:Arial,sans-serif;font-size:12px;color:#8a8163;margin-bottom:10px;">Yearly payments, soonest due first. Tap a payment for Mark Paid, Edit or Delete. Mark Paid takes 1 off Payments Left and moves the due date ahead one year.</div>
      <div class="modal-actions"><button class="btn btn-nav-tool btn-full" id="payAddBtn" style="justify-content:center;">+ Add Payment</button></div>
      <div id="payList" style="margin:12px 0;"></div>
      <div id="payEmpty" class="empty hidden">No payments added yet.</div>
      <div class="modal-actions"><button class="btn btn-outline btn-full" id="payCloseBtn">Close</button></div>
    `);
    const listEl = modal.querySelector('#payList');
    const emptyEl = modal.querySelector('#payEmpty');
    const lbl = 'font-family:Arial,sans-serif;font-size:12px;color:#6b6350;';
    function draw(){
      const rows = [...paymentsList].sort((a,b)=> (a.due_date||'').localeCompare(b.due_date||''));
      emptyEl.classList.toggle('hidden', rows.length !== 0);
      listEl.innerHTML = '';
      if(!rows.length) return;
      const grid = 'display:grid;grid-template-columns:54px 1fr 70px;gap:6px;align-items:center;';
      const box = document.createElement('div');
      box.style.cssText = 'background:#fff;border:2px solid #2E88C4;border-radius:8px;padding:6px 10px;font-family:Arial,sans-serif;';
      box.innerHTML = `<div style="${grid}font-size:11px;font-weight:700;color:#0C5A8E;border-bottom:2px solid #2E88C4;padding:4px 0;"><span>Due</span><span>Payment</span><span style="text-align:right;">Amount</span></div>`;
      const today = todayLocal();
      rows.forEach((p,i)=>{
        const left = (p.payments_left == null) ? null : Number(p.payments_left);
        const total = (p.total_payments == null) ? null : Number(p.total_payments);
        const done = (left != null && left <= 0);
        const soon = !done && p.due_date && ((new Date(p.due_date+'T12:00:00') - new Date(today+'T12:00:00'))/86400000) <= 30;
        const dueShort = p.due_date ? new Date(p.due_date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}) : '';
        let bar = '', info = '';
        if(total && left != null){
          const pct = Math.max(0, Math.min(100, Math.round((total-left)/total*100)));
          bar = `<div style="background:#dde6ee;border-radius:4px;height:7px;margin-top:6px;"><div style="background:#3C9142;width:${pct}%;height:7px;border-radius:4px;"></div></div>`;
          info = `${left} left &middot; ${Math.max(0,total-left)} of ${total} paid`;
        }else if(left != null){
          info = `${left} left`;
        }
        const row = document.createElement('div');
        row.style.cssText = 'padding:8px 0;border-bottom:1px solid #dde6ee;cursor:pointer;' + (i%2 ? 'background:#F4F8FC;' : '');
        row.innerHTML = `
          <div style="${grid}font-size:13px;">
            <b style="color:${soon ? '#6F2E24' : (done ? '#3C9142' : 'inherit')};">${done ? 'Paid' : escapeHtml(dueShort)}</b>
            <span><b>${escapeHtml(p.name)}</b><br><span style="font-size:11px;color:#6b6350;">${escapeHtml(p.lender||'')}</span></span>
            <b style="text-align:right;">${escapeHtml(payMoney(p.amount))}</b>
          </div>${bar}
          <div style="font-size:11px;color:#6b6350;margin-top:3px;">${done ? 'Paid off' : info}${p.due_date ? ' &middot; due ' + escapeHtml(fmtDate(p.due_date)) : ''}</div>
          <div class="pay-actions" style="display:none;gap:8px;margin-top:8px;">
            ${done ? '' : '<button class="btn pay-paid" style="flex:1;justify-content:center;background:#3C9142;color:#fff;border-color:#3C9142;">✓ Mark Paid</button>'}
            <button class="btn btn-outline pay-edit" style="flex:1;justify-content:center;">✎ Edit</button>
            <button class="btn btn-barn pay-del" style="flex:1;justify-content:center;">Delete</button>
          </div>`;
        const acts = row.querySelector('.pay-actions');
        row.addEventListener('click', ev=>{
          if(ev.target.closest('button')) return;
          acts.style.display = (acts.style.display === 'none') ? 'flex' : 'none';
        });
        const paid = row.querySelector('.pay-paid');
        if(paid) paid.addEventListener('click', ()=> markPaid(p));
        row.querySelector('.pay-edit').addEventListener('click', ()=> paymentForm(p, draw));
        row.querySelector('.pay-del').addEventListener('click', async ()=>{
          if(!confirm('Delete "' + p.name + '"?')) return;
          try{
            await api('/payments?id=eq.' + encodeURIComponent(p.id), { method:'DELETE' });
            paymentsList = paymentsList.filter(x=> x.id !== p.id);
            persist(); draw();
          }catch(e){ showToast('Could not delete — try again'); }
        });
        box.appendChild(row);
      });
      const lastRow = box.lastElementChild; if(lastRow) lastRow.style.borderBottom = '0';
      listEl.appendChild(box);
    }
    async function markPaid(p){
      const left = Math.max(0, (p.payments_left == null ? 1 : Number(p.payments_left)) - 1);
      const body = { payments_left: left };
      if(left > 0) body.due_date = payAddYear(p.due_date);
      if(!confirm('Mark "' + p.name + '" paid?' + (left > 0 ? '\nNext due ' + fmtDate(body.due_date) + ', ' + left + ' left.' : '\nThat was the last payment.'))) return;
      try{
        const updated = await api('/payments?id=eq.' + encodeURIComponent(p.id), {
          method:'PATCH', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}), body: JSON.stringify(body)
        });
        const i = paymentsList.findIndex(x=> x.id === p.id);
        if(i !== -1) paymentsList[i] = updated[0];
        persist(); draw(); showToast('Marked paid');
      }catch(e){ showToast('Could not save — try again'); }
    }
    modal.querySelector('#payAddBtn').addEventListener('click', ()=> paymentForm(null, draw));
    modal.querySelector('#payCloseBtn').addEventListener('click', closeModal);
    modal.querySelector('.modal-top-close-btn').addEventListener('click', closeModal);
    draw();
  }
  function paymentForm(existing, onDone){
    const isEdit = !!existing;
    const e = existing || {};
    const modal = openModal(`
      <div class="modal-title">${isEdit ? 'Edit' : 'Add'} Payment</div>
      <div class="field"><label>Name</label><input type="text" id="payName" value="${escapeHtml(e.name||'')}" placeholder="e.g. Tractor loan"/></div>
      <div class="field"><label>Lender</label><input type="text" id="payLender" value="${escapeHtml(e.lender||'')}"/></div>
      <div class="field"><label>Date Payment Due</label><input type="date" id="payDue" value="${e.due_date||''}"/></div>
      <div class="field"><label>Amount</label><input type="number" id="payAmount" inputmode="decimal" step="0.01" min="0" value="${e.amount != null ? e.amount : ''}" placeholder="0.00"/></div>
      <div class="field"><label>Payments Left</label><input type="number" id="payLeft" inputmode="numeric" step="1" min="0" value="${e.payments_left != null ? e.payments_left : ''}"/></div>
      <div class="field"><label>Total Payments (for the progress bar)</label><input type="number" id="payTotal" inputmode="numeric" step="1" min="1" value="${e.total_payments != null ? e.total_payments : ''}"/></div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="payCancel">Cancel</button>
        <button class="btn btn-blue" id="paySave">Save</button>
      </div>
    `);
    modal.querySelector('#payCancel').addEventListener('click', closeModal);
    modal.querySelector('#paySave').addEventListener('click', async ()=>{
      const name = modal.querySelector('#payName').value.trim();
      const due = modal.querySelector('#payDue').value;
      const amt = modal.querySelector('#payAmount').value;
      const left = modal.querySelector('#payLeft').value;
      if(!name){ showToast('Enter a name'); return; }
      if(!due){ showToast('Enter the date due'); return; }
      const body = {
        name, lender: modal.querySelector('#payLender').value.trim(), due_date: due,
        amount: amt === '' ? null : Number(amt),
        payments_left: left === '' ? null : parseInt(left, 10),
        total_payments: modal.querySelector('#payTotal').value === '' ? null : parseInt(modal.querySelector('#payTotal').value, 10)
      };
      const btn = modal.querySelector('#paySave');
      btn.disabled = true;
      try{
        if(isEdit){
          const updated = await api('/payments?id=eq.' + encodeURIComponent(e.id), {
            method:'PATCH', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}), body: JSON.stringify(body)
          });
          const i = paymentsList.findIndex(x=> x.id === e.id);
          if(i !== -1) paymentsList[i] = updated[0];
        }else{
          const inserted = await api('/payments', {
            method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}), body: JSON.stringify(body)
          });
          paymentsList.push(inserted[0]);
        }
        persist();
        closeModal();
        if(onDone) onDone();
        showToast('Saved');
      }catch(err){
        btn.disabled = false;
        showToast('Could not save — check your signal and try again');
      }
    });
  }

  // ===== Loan calculator =====
  let loanCalcFrequency = 'monthly'; // 'monthly' or 'yearly'
  function loanCalcFmt(n){
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function loanCalcSetFrequency(freq){
    loanCalcFrequency = freq;
    document.getElementById('lcBtnMonthly').classList.toggle('active', freq === 'monthly');
    document.getElementById('lcBtnYearly').classList.toggle('active', freq === 'yearly');
    document.getElementById('lcPaymentLabel').textContent = freq === 'monthly' ? 'Monthly Payment' : 'Yearly Payment';
    document.getElementById('lcPeriodHeader').textContent = freq === 'monthly' ? 'Month' : 'Year';
    loanCalcRecalculate();
  }

  function loanCalcRecalculate(){
    const principal = parseFloat(document.getElementById('lcPrincipal').value) || 0;
    const annualRate = parseFloat(document.getElementById('lcRate').value) || 0;
    const years = parseFloat(document.getElementById('lcYears').value) || 0;

    const periodsPerYear = loanCalcFrequency === 'monthly' ? 12 : 1;
    const periodRate = annualRate / 100 / periodsPerYear;
    const numPayments = Math.round(years * periodsPerYear);

    let basePayment;
    if(periodRate === 0){
      basePayment = numPayments > 0 ? principal / numPayments : 0;
    } else {
      basePayment = principal * (periodRate * Math.pow(1 + periodRate, numPayments)) /
                    (Math.pow(1 + periodRate, numPayments) - 1);
    }

    let balance = principal;
    let totalInterest = 0;
    let period = 0;
    const rows = [];
    const maxPeriods = loanCalcFrequency === 'monthly' ? 1200 : 100;

    while(balance > 0.005 && period < maxPeriods){
      period++;
      const interestPortion = balance * periodRate;
      let payment = basePayment;
      let principalPortion = payment - interestPortion;

      if(principalPortion > balance){
        principalPortion = balance;
        payment = principalPortion + interestPortion;
      }

      balance -= principalPortion;
      totalInterest += interestPortion;

      rows.push({ period, payment, principalPortion, interestPortion, balance: Math.max(balance, 0) });
    }

    document.getElementById('lcOutPayment').textContent = loanCalcFmt(basePayment);
    document.getElementById('lcOutInterest').textContent = loanCalcFmt(totalInterest);

    if(loanCalcFrequency === 'monthly'){
      const yrs = Math.floor(period / 12);
      const mos = period % 12;
      document.getElementById('lcOutTime').textContent = (yrs > 0 ? yrs + 'y ' : '') + mos + 'mo';
    } else {
      document.getElementById('lcOutTime').textContent = period + 'y';
    }

    const tbody = document.getElementById('lcSchedBody');
    tbody.innerHTML = rows.map(r => `
      <tr>
        <td>${r.period}</td>
        <td>${loanCalcFmt(r.payment)}</td>
        <td>${loanCalcFmt(r.principalPortion)}</td>
        <td>${loanCalcFmt(r.interestPortion)}</td>
        <td>${loanCalcFmt(r.balance)}</td>
      </tr>
    `).join('');
  }

  // ---- screens ----
  function homeBtn(id){ var b = document.getElementById(id); if(b) b.addEventListener('click', function(){ Lite.show('home'); }); }
  Lite.register('haying', function(root){
    Lite.addStyles(); S.addFormStyles();
    Lite.setSubtitle('Haying');
    root.innerHTML = `<div class="view" id="hayingView">
    <button class="btn btn-outline btn-full" id="hayingHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:14px;">Haying</div>
    <button class="btn btn-nav-tool btn-full" id="addHayingBtn" style="margin-bottom:14px;">+ Add Haying Entry</button>
    <div class="toolbar">
      <select id="hayingYearFilter" style="flex:1;"></select>
    </div>
    <div id="hayingList"></div>
    <div id="hayingTotalBales" style="display:flex;justify-content:space-between;padding-top:10px;margin-top:4px;border-top:2px solid var(--ink);font-weight:700;font-size:17px;"></div>
    <div id="hayingEmptyState" class="empty hidden">No haying entries logged yet.</div>
  </div>`;
    homeBtn('hayingHomeBtn');
    document.getElementById('addHayingBtn').addEventListener('click', function(){ hayingModal(null); });
    document.getElementById('hayingYearFilter').addEventListener('change', renderHayingList);
    var view = root.firstElementChild;
    use(['haying_log', 'haying_fields', 'haying_customers']);
    renderHayingList();
    use(['haying_log', 'haying_fields', 'haying_customers']).then(function(){ if(view.isConnected) renderHayingList(); });
  });
  Lite.register('manageHayingFields', function(root){
    Lite.addStyles(); S.addFormStyles();
    Lite.setSubtitle('Manage Haying Fields');
    root.innerHTML = `<div class="view" id="manageHayingFieldsView">
    <button class="btn btn-outline btn-full" id="manageHayingFieldsHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:6px;">Manage Haying Fields</div>
    <div class="banner banner-note" style="display:block;margin-bottom:14px;">Removing a field only takes it off the dropdown going forward — any haying entry that already used the name keeps showing it.</div>
    <button class="btn btn-nav-tool btn-full" id="addHayingFieldBtn" style="margin-bottom:14px;">+ Add Field</button>
    <div id="manageHayingFieldsList"></div>
    <div id="manageHayingFieldsEmptyState" class="empty hidden">No fields in the list yet.</div>
  </div>`;
    homeBtn('manageHayingFieldsHomeBtn');
    document.getElementById('addHayingFieldBtn').addEventListener('click', addHayingFieldModal);
    var view = root.firstElementChild;
    use(['haying_fields']); renderHayingFieldsList();
    use(['haying_fields']).then(function(){ if(view.isConnected) renderHayingFieldsList(); });
  });
  Lite.register('loanCalc', function(root){
    Lite.addStyles(); S.addFormStyles();
    Lite.setSubtitle('Loan Calculator');
    root.innerHTML = `  <div class="view loan-calc" id="loanCalculatorView">
    <button class="btn btn-outline btn-full" id="loanCalcHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <h1>Loan Calculator</h1>
    <p class="sub">Enter loan details to see your payment, total interest, and full payoff schedule.</p>

    <div class="card">
      <div class="toggle-row">
        <button type="button" class="toggle-btn active" id="lcBtnMonthly">Monthly Payments</button>
        <button type="button" class="toggle-btn" id="lcBtnYearly">Yearly Payments</button>
      </div>
      <div class="grid">
        <div class="field">
          <label for="lcPrincipal">Loan Amount ($)</label>
          <input type="number" id="lcPrincipal" value="25000" step="100">
        </div>
        <div class="field">
          <label for="lcRate">Annual Interest Rate (%)</label>
          <input type="number" id="lcRate" value="6.5" step="0.01">
        </div>
        <div class="field">
          <label for="lcYears">Loan Term (years)</label>
          <input type="number" id="lcYears" value="5" step="1">
        </div>
      </div>
    </div>

    <div class="card">
      <div class="results">
        <div class="stat">
          <div class="lc-label" id="lcPaymentLabel">Monthly Payment</div>
          <div class="lc-value" id="lcOutPayment">$0</div>
        </div>
        <div class="stat">
          <div class="lc-label">Total Interest</div>
          <div class="lc-value" id="lcOutInterest">$0</div>
        </div>
        <div class="stat">
          <div class="lc-label">Payoff Time</div>
          <div class="lc-value" id="lcOutTime">0 mo</div>
        </div>
      </div>
    </div>

    <div class="card">
      <details>
        <summary>View amortization schedule</summary>
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th id="lcPeriodHeader">Month</th><th>Payment</th><th>Principal</th><th>Interest</th><th>Balance</th>
              </tr>
            </thead>
            <tbody id="lcSchedBody"></tbody>
          </table>
        </div>
      </details>
    </div>
  </div>`;
    homeBtn('loanCalcHomeBtn');
    document.getElementById('lcBtnMonthly').addEventListener('click', function(){ loanCalcSetFrequency('monthly'); });
    document.getElementById('lcBtnYearly').addEventListener('click', function(){ loanCalcSetFrequency('yearly'); });
    ['lcPrincipal', 'lcRate', 'lcYears'].forEach(function(id){ document.getElementById(id).addEventListener('input', loanCalcRecalculate); });
    loanCalcFrequency = 'monthly';
    loanCalcRecalculate();
  });

  // pop-ups: load the lists first (a saved copy is used with no signal), then open
  function opener(names, run){ return function(){ use(names).then(function(){ if(!document.querySelector('.modal-backdrop')) run(); }); }; }
  Lite.haying = {
    billCustomer: opener(['haying_log', 'haying_bills', 'haying_bill_settings', 'haying_customers'], function(){ Lite.addStyles(); S.addFormStyles(); billCustomerModal(); }),
    billHistory: opener(['haying_log', 'haying_bills'], function(){ Lite.addStyles(); S.addFormStyles(); billHistoryModal(); }),
    payments: opener(['payments'], function(){ Lite.addStyles(); S.addFormStyles(); paymentsWindow(); })
  };
})();
