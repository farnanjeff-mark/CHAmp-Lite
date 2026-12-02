/* CHAmp-Lite extra: Equipment Maintenance. NOT loaded at startup (see LITE_EXTRAS in index.html).
 * Screens, wording and saving are CHAmp's, copied. One difference Jeff approved: a NEW maintenance entry made
 * with no signal is held on the phone and sent later. Adding or removing a machine, and editing or deleting
 * a sent entry, still need signal. Removing a machine also removes its history (the database does that). */
(function(){
  'use strict';
  if(Lite.screens.equipment) return;
  var D = Lite.data, HEADERS = Lite.HEADERS, H = Lite.escapeHtml;
  var TABLES = ['equipment', 'equipment_maintenance'];
  function showToast(m){ Lite.toast(m); }
  function api(path, options){ return Lite.api(path, options); }
  function send(path, method, body){
    return api(path, { method: method, headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}), body: JSON.stringify(body) });
  }
  function todayLocal(){ var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
  function fmtDate(iso){ if(!iso) return ''; return new Date(iso+'T00:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric'}); }

  // CHAmp's look (scoped to these screens)
  var CSS = '#app #equipmentListView, #app #equipmentDetailView{padding-left:4px;padding-right:4px;} #equipmentListView .modal-title{color:#2B2620;} .modal .farm-title{color:#2B2620;}' +
    '#equipmentList .cow-card{display:flex;justify-content:space-between;align-items:center;padding:14px;margin-bottom:10px;background:#F7F2E6;border:2px solid #2E88C4;border-left:8px solid #455B3D;border-radius:2px;cursor:pointer;color:#2B2620;}' +
    '#equipmentList .cow-num{font-size:22px;font-weight:700;font-family:Arial,sans-serif;} #equipmentList .cow-meta{font-family:Arial,sans-serif;font-size:13px;color:#6b6350;margin-top:2px;} #equipmentList .chev{font-size:20px;color:#2B2620;opacity:.4;}' +
    '#equipmentDetailView .detail-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #2B2620;padding-bottom:14px;margin-bottom:16px;color:#2B2620;}' +
    '#equipmentDetailView .detail-num{font-size:34px;font-weight:700;font-family:Arial,sans-serif;line-height:1;} #equipmentDetailView .detail-sub{font-family:Arial,sans-serif;font-size:13px;color:#6b6350;margin-top:4px;}' +
    '#equipmentDetailView .record{color:#2B2620;}' +
    '#equipmentDetailHomeBtn, #equipmentBackBtn{min-height:0 !important;height:43px;box-sizing:border-box;}' +
    '#equipmentBackBtn{white-space:nowrap;justify-content:center;padding-left:6px;padding-right:6px;letter-spacing:.02em;}' +
    '#equipmentSearchBox{flex:1;font-family:Arial,sans-serif;font-size:16px;color:#2B2620;background:#F7F2E6;border:2px solid #2B2620;border-radius:10px;padding:10px 12px;box-sizing:border-box;min-width:0;width:100%;}' +
    '#liteFabEquip{position:fixed;bottom:24px;left:50%;transform:translateX(calc(-50% + (min(480px,100vw) - 40px)/2 - 26px));width:56px;height:56px;border-radius:50%;background:#3F1D4D;color:#EFE8D8;border:none;font-size:28px;line-height:1;cursor:pointer;box-shadow:0 4px 10px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;}';
  (function(){ var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); })();

  var haveList = false, loadFailed = false, changes = 0, current = null, searchText = '';
  function save(){ changes++; if(haveList) TABLES.forEach(function(t){ Lite.saveCopy(t); }); }
  function list(){ return D.equipment || []; }
  function waiting(){
    return Lite.getPending().filter(function(w){ return w.table === 'equipment_maintenance' && w.kind === 'insert'; })
      .map(function(w){ return Object.assign({ id: w.tempId, _pendingSync: true, _localId: w.localId }, w.body); });
  }
  function entriesFor(name){
    return waiting().concat(D.equipment_maintenance || []).filter(function(m){ return m.equipment_name === name; })
      .sort(function(a,b){ return b.maint_date.localeCompare(a.maint_date); });
  }
  function emptyMessage(none){ return haveList ? none : (loadFailed ? 'Your equipment is not saved on this phone yet. Open this again with signal.' : 'Loading equipment…'); }

  function renderEquipmentList(){
    var listEl = document.getElementById('equipmentList');
    var emptyEl = document.getElementById('equipmentEmptyState');
    if(!listEl) return;
    var q = (document.getElementById('equipmentSearchBox').value||'').trim().toLowerCase();
    var filtered = list().filter(function(e){ return !q || e.name.toLowerCase().includes(q); })
      .sort(function(a,b){ return a.name.localeCompare(b.name); });
    listEl.innerHTML = '';
    emptyEl.innerHTML = haveList ? 'No equipment logged yet.<br/>Tap the + button to add your first piece of equipment.' : H(emptyMessage(''));
    emptyEl.classList.toggle('hidden', list().length !== 0);
    filtered.forEach(function(eq){
      var repairs = entriesFor(eq.name);
      var meta = repairs.length === 0 ? 'No maintenance logged' : repairs.length + ' entr' + (repairs.length>1?'ies':'y') + ' logged';
      if(repairs.length>0) meta += ' · last ' + fmtDate(repairs[0].maint_date);
      var card = document.createElement('div');
      card.className = 'cow-card';
      card.innerHTML = '<div><div class="cow-num">' + H(eq.name) + '</div><div class="cow-meta">' + meta + '</div></div><span class="chev">&rsaquo;</span>';
      card.addEventListener('click', function(){ Lite.show('equipment', { name: eq.name }); });
      listEl.appendChild(card);
    });
  }
  function renderEquipmentDetail(){
    var listEl = document.getElementById('equipmentRepairList');
    if(!listEl) return;
    var records = entriesFor(current);
    document.getElementById('equipmentDetailSub').textContent = records.length === 0 ? '0 repairs logged' : records.length + ' repair' + (records.length>1?'s':'') + ' logged';
    var none = document.getElementById('noEquipmentRepairs');
    listEl.innerHTML = '';
    none.textContent = emptyMessage('No repairs logged for this equipment yet.');
    none.classList.toggle('hidden', records.length !== 0);
    records.forEach(function(r){
      var div = document.createElement('div');
      div.className = 'record';
      div.innerHTML = '<button class="record-del">&times;</button><button class="record-edit">&#9998;</button>' +
        '<div class="record-date">' + fmtDate(r.maint_date) + '</div>' +
        (r.notes ? '<div class="record-reason">' + H(r.notes) + '</div>' : '') +
        (r._pendingSync ? '<div class="record-notes">Waiting to send</div>' : '');
      div.querySelector('.record-del').addEventListener('click', function(){ deleteEntry(r); });
      div.querySelector('.record-edit').addEventListener('click', function(){
        if(r._pendingSync){ showToast('This entry is waiting to send. You can edit it after it sends.'); return; }
        equipmentModal(r);
      });
      listEl.appendChild(div);
    });
  }
  function redraw(){ renderEquipmentList(); renderEquipmentDetail(); }
  function refresh(){
    var before = changes;
    return Lite.load(TABLES).then(function(r){
      if(changes !== before) return refresh();
      if(r.missing.length === 0) haveList = true; else if(!haveList) loadFailed = true;
      redraw();
    });
  }

  function addEquipmentModal(){
    var modal = Lite.openModal('<div class="modal-title farm-title">Add Equipment</div>' +
      '<div class="field"><label>Equipment Name</label><input type="text" id="newEquipName" placeholder="e.g. John Deere 4020" autofocus/></div>' +
      '<div class="modal-actions"><button class="btn btn-outline" id="cancelAddEquip">Cancel</button><button class="btn btn-barn" id="confirmAddEquip">Add Equipment</button></div>');
    modal.querySelector('#cancelAddEquip').addEventListener('click', Lite.closeModal);
    modal.querySelector('#confirmAddEquip').addEventListener('click', async function(){
      var name = modal.querySelector('#newEquipName').value.trim();
      if(!name){ showToast('Enter an equipment name'); return; }
      if(list().some(function(e){ return e.name === name; })){ showToast('That equipment already exists'); return; }
      var btn = modal.querySelector('#confirmAddEquip');
      btn.disabled = true;
      try{
        var inserted = await send('/equipment', 'POST', { name: name });
        (D.equipment = D.equipment || []).push(inserted[0]);
        save();
        if(modal.isConnected) Lite.closeModal();
        showToast('Equipment added');
        Lite.show('equipment', { name: name });
      }catch(e){ btn.disabled = false; showToast('Could not add — try again'); }
    });
  }
  function equipmentModal(existingRecord){
    var isEdit = !!existingRecord, name = current;
    var modal = Lite.openModal('<div class="modal-title farm-title">' + (isEdit ? 'Edit' : 'Log') + ' Maintenance</div>' +
      '<div class="field"><label>Date</label><input type="date" id="equipDate" value="' + (isEdit ? existingRecord.maint_date : todayLocal()) + '"/></div>' +
      '<div class="field"><label>Notes</label><textarea id="equipNotes" rows="3" placeholder="What was serviced/repaired">' + (isEdit ? H(existingRecord.notes||'') : '') + '</textarea></div>' +
      '<div class="modal-actions"><button class="btn btn-outline" id="cancelEquip">Cancel</button><button class="btn btn-barn" id="confirmEquip">Save</button></div>');
    modal.querySelector('#cancelEquip').addEventListener('click', Lite.closeModal);
    modal.querySelector('#confirmEquip').addEventListener('click', async function(){
      var dateVal = modal.querySelector('#equipDate').value;
      if(!dateVal){ showToast('Date is required'); return; }
      var btn = modal.querySelector('#confirmEquip');
      btn.disabled = true;
      var body = { equipment_name: name, maint_date: dateVal, notes: modal.querySelector('#equipNotes').value.trim()||null };
      function finish(message){ if(modal.isConnected) Lite.closeModal(); redraw(); showToast(message); }
      try{
        if(isEdit){
          var updated = await send('/equipment_maintenance?id=eq.' + encodeURIComponent(existingRecord.id), 'PATCH', body);
          var idx = (D.equipment_maintenance||[]).findIndex(function(m){ return m.id === existingRecord.id; });
          if(idx !== -1) D.equipment_maintenance[idx] = updated[0];
        } else {
          var inserted = await send('/equipment_maintenance', 'POST', body);
          (D.equipment_maintenance = D.equipment_maintenance || []).push(inserted[0]);
        }
        save();
        finish('Saved');
      }catch(e){
        if(e && e.isNetworkFailure && !isEdit){
          Lite.queueWrite({
            localId: Lite.makeLocalId('pw'),
            kind: 'insert', table: 'equipment_maintenance', tempId: Lite.makeLocalId('pending-equipment'),
            method: 'POST', path: '/equipment_maintenance', body: body
          });
          finish('Saved on this phone — will sync when you have signal');
        } else {
          btn.disabled = false;
          showToast('Could not save — try again');
        }
      }
    });
  }
  async function deleteEntry(r){
    if(!confirm('Remove this maintenance entry?')) return;
    if(r._pendingSync){
      var still = Lite.getPending().some(function(w){ return w.localId === r._localId; });
      if(!still || Lite.isSending()){ showToast('This entry is being sent. Try again in a moment.'); redraw(); return; }
      Lite.removePending(r._localId);
      redraw();
      return;
    }
    try{
      await api('/equipment_maintenance?id=eq.' + encodeURIComponent(r.id), { method:'DELETE' });
      D.equipment_maintenance = D.equipment_maintenance.filter(function(m){ return m.id !== r.id; });
      save();
      redraw();
    }catch(e){ showToast('Could not remove — try again'); }
  }
  async function removeEquipment(){
    var name = current;
    if(!name) return;
    if(!confirm('Remove "' + name + '" and all its maintenance history? This can\'t be undone.')) return;
    if(Lite.isSending()){ showToast('A save is being sent. Try again in a moment.'); return; }
    try{
      await api('/equipment?name=eq.' + encodeURIComponent(name), { method:'DELETE' });
      D.equipment = list().filter(function(e){ return e.name !== name; });
      D.equipment_maintenance = (D.equipment_maintenance||[]).filter(function(m){ return m.equipment_name !== name; });
      // anything still waiting to send for this machine goes with it
      waiting().forEach(function(w){ if(w.equipment_name === name) Lite.removePending(w._localId); });
      save();
      Lite.show('equipment');
      showToast('Equipment removed');
    }catch(e){ showToast('Could not remove — try again'); }
  }

  document.addEventListener('lite:synced', function(e){ if(e.detail && e.detail.entry.table === 'equipment_maintenance'){ changes++; redraw(); } });

  // the list, or one machine when a name is given
  Lite.register('equipment', function(root, args){
    Lite.addStyles();
    Lite.setSubtitle('Equipment Maintenance');
    current = args.name || null;
    if(current){
      root.innerHTML = '<div class="view" id="equipmentDetailView">' +
        '<div style="display:flex;gap:8px;margin-bottom:16px;"><button class="btn btn-outline" id="equipmentDetailHomeBtn" style="flex:1;">🏠 Home</button><button class="back" id="equipmentBackBtn" style="margin-bottom:0;flex:1;">&larr; All Equipment</button></div>' +
        '<div class="detail-head"><div><div class="detail-num" id="equipmentDetailName"></div><div class="detail-sub" id="equipmentDetailSub">0 repairs logged</div></div></div>' +
        '<button class="btn btn-nav-tool btn-full" id="addEquipmentRepairBtn" style="margin-bottom:12px;">+ Log Maintenance</button>' +
        '<div id="equipmentRepairList"></div><div id="noEquipmentRepairs" class="empty hidden"></div>' +
        '<div class="section-label">Manage Equipment</div><button class="btn btn-profile-tool btn-full" id="removeEquipmentBtn">Remove Equipment</button></div>';
      document.getElementById('equipmentDetailName').textContent = current;
      document.getElementById('equipmentDetailHomeBtn').addEventListener('click', function(){ Lite.show('home'); });
      document.getElementById('equipmentBackBtn').addEventListener('click', function(){ searchText = ''; Lite.show('equipment'); });
      document.getElementById('addEquipmentRepairBtn').addEventListener('click', function(){ equipmentModal(null); });
      document.getElementById('removeEquipmentBtn').addEventListener('click', removeEquipment);
    } else {
      root.innerHTML = '<div class="view" id="equipmentListView">' +
        '<button class="btn btn-outline btn-full" id="equipmentListHomeBtn" style="margin-bottom:14px;">🏠 Home</button>' +
        '<div class="modal-title" style="margin-bottom:14px;">Equipment Maintenance</div>' +
        '<div class="toolbar"><input type="text" id="equipmentSearchBox" placeholder="Search equipment..." autocomplete="off"/></div>' +
        '<div id="equipmentList"></div><div id="equipmentEmptyState" class="empty hidden"></div>' +
        '<button id="liteFabEquip" title="Add equipment">+</button></div>';
      document.getElementById('equipmentListHomeBtn').addEventListener('click', function(){ Lite.show('home'); });
      document.getElementById('equipmentSearchBox').addEventListener('input', renderEquipmentList);
      document.getElementById('liteFabEquip').addEventListener('click', addEquipmentModal);
    }
    if(Lite.useSaved(TABLES).length === TABLES.length) haveList = true;
    loadFailed = false;
    redraw();
    Lite.flush().then(refresh);   // send anything waiting first, then read the fresh lists
  });
})();
