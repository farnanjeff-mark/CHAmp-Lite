/* CHAmp-Lite extra: Farm Operations and Farm Notes. NOT loaded at startup (see LITE_EXTRAS in index.html).
 * Screens, wording and saving are CHAmp's, copied. One difference Jeff approved: a NEW note made with
 * no signal is held on the phone and sent later. Editing and deleting a sent note still need signal. */
(function(){
  'use strict';
  if(Lite.screens.farmNotes) return;
  var D = Lite.data, HEADERS = Lite.HEADERS;
  var H = Lite.escapeHtml;
  function showToast(m){ Lite.toast(m); }
  function api(path, options){ return Lite.api(path, options); }
  function todayLocal(){ var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
  function fmtDate(iso){ if(!iso) return ''; return new Date(iso+'T00:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric'}); }
  var HOME_BTN = '<button class="btn btn-outline btn-full" id="farmHomeBtn" ';
  function wireHome(){ document.getElementById('farmHomeBtn').addEventListener('click', function(){ Lite.show('home'); }); }

  // CHAmp's look for these screens (scoped so no other Lite screen changes)
  var FARM_CSS = '#app #farmOperationsView, #app #farmNotesView{padding-left:4px;padding-right:4px;} #farmOperationsView .section-label{font-size:22px;letter-spacing:.02em;margin:24px 0 12px;}' +
    '#farmNotesView .modal-title, .modal .farm-title{color:#2B2620;}' +
    '#farmNotesSearchBox{font-family:Arial,sans-serif;font-size:16px;color:#2B2620;background:#F7F2E6;border:2px solid #2B2620;border-radius:10px;padding:10px 12px;box-sizing:border-box;min-width:0;}';
  (function(){ var st = document.createElement('style'); st.textContent = FARM_CSS; document.head.appendChild(st); })();

  // ---- Farm Operations menu (only what Lite has so far) ----
  Lite.register('farmOps', function(root){
    Lite.addStyles();
    Lite.setSubtitle('Farm Operations');
    root.innerHTML = '<div class="view" id="farmOperationsView">' +
      HOME_BTN + 'style="padding:14px 16px;font-size:16px;margin-bottom:24px;"><span style="font-size:26px;">🏠</span>&nbsp;&nbsp;Home</button>' +
      '<div class="section-label">Haying &amp; Billing</div>' +
      '<button class="btn btn-nav-tool btn-full" id="homeHayingBtn" style="padding:12px 14px;font-size:15px;margin-bottom:8px;"><span style="font-size:20px;">🌾</span>&nbsp;&nbsp;Haying</button>' +
      '<button class="btn btn-nav-tool btn-full" id="homeBillCustomerBtn" style="padding:12px 14px;font-size:15px;margin-bottom:8px;"><span style="font-size:20px;">🧾</span>&nbsp;&nbsp;Bill Customer</button>' +
      '<button class="btn btn-nav-tool btn-full" id="homeBillHistoryBtn" style="padding:12px 14px;font-size:15px;margin-bottom:12px;"><span style="font-size:20px;">📜</span>&nbsp;&nbsp;Bill History</button>' +
      '<button class="btn btn-nav-tool btn-full" id="homeCustomAIBtn" style="padding:12px 14px;font-size:15px;margin-bottom:8px;"><span style="font-size:20px;">🧪</span>&nbsp;&nbsp;Custom AI</button>' +
      '<button class="btn btn-nav-tool btn-full" id="homeSaleSheetsBtn" style="padding:12px 14px;font-size:15px;margin-bottom:12px;"><span style="font-size:20px;">📋</span>&nbsp;&nbsp;Sale Sheets</button>' +
      '<div class="section-label">Other Tools</div>' +
      '<button class="btn btn-outline btn-full" id="homeEquipmentBtn" style="padding:11px 14px;font-size:14px;margin-bottom:8px;"><span style="font-size:18px;">🔧</span>&nbsp;&nbsp;Equipment Maintenance</button>' +
      '<button class="btn btn-outline btn-full" id="homeFarmNotesBtn" style="padding:11px 14px;font-size:14px;margin-bottom:8px;"><span style="font-size:18px;">📝</span>&nbsp;&nbsp;Farm Notes</button>' +
      '<button class="btn btn-outline btn-full" id="homePaymentsBtn" style="padding:11px 14px;font-size:14px;margin-bottom:8px;"><span style="font-size:18px;">💵</span>&nbsp;&nbsp;Payments</button>' +
      '<button class="btn btn-outline btn-full" id="homeLoanCalcBtn" style="padding:11px 14px;font-size:14px;"><span style="font-size:18px;">💰</span>&nbsp;&nbsp;Loan Calculator</button>'
    '</div>';
    wireHome();
    document.getElementById('homeEquipmentBtn').addEventListener('click', function(){ Lite.show('equipment'); });
    document.getElementById('homeFarmNotesBtn').addEventListener('click', function(){ Lite.show('farmNotes'); });
    document.getElementById('homeHayingBtn').addEventListener('click', function(){ Lite.show('haying'); });
    document.getElementById('homeCustomAIBtn').addEventListener('click', function(){ Lite.show('customAI'); });
    document.getElementById('homeSaleSheetsBtn').addEventListener('click', function(){ Lite.show('saleSheets'); });
    document.getElementById('homeLoanCalcBtn').addEventListener('click', function(){ Lite.show('loanCalc'); });
    function hayingPart(id, label, fn){
      document.getElementById(id).addEventListener('click', function(){
        var view = document.getElementById('farmOperationsView');
        if(!Lite.haying) Lite.toast('Opening ' + label + '\u2026');
        Lite.loadExtra('haying').then(function(){ if(view && view.isConnected && !document.querySelector('.modal-backdrop')) Lite.haying[fn](); })
          .catch(function(){ Lite.toast(label + ' could not be loaded. Check your signal and try again.'); });
      });
    }
    hayingPart('homeBillCustomerBtn', 'Bill Customer', 'billCustomer');
    hayingPart('homeBillHistoryBtn', 'Bill History', 'billHistory');
    hayingPart('homePaymentsBtn', 'Payments', 'payments');
  });

  // ---- Farm Notes ----
  var haveList = false, loadFailed = false;
  var changes = 0;   // goes up after a save or delete, so an older list that arrives late gets read again
  function refresh(){
    var before = changes;
    return Lite.load(['farm_notes']).then(function(r){
      if(changes !== before) return refresh();
      if(r.live.length || r.saved.length) haveList = true; else loadFailed = true;
      renderFarmNotesList();
    });
  }
  function waitingNotes(){
    return Lite.getPending().filter(function(w){ return w.table === 'farm_notes' && w.kind === 'insert'; })
      .map(function(w){ return Object.assign({ id: w.tempId, _pendingSync: true, _localId: w.localId }, w.body); });
  }
  function allNotes(){ return waitingNotes().concat(D.farm_notes || []); }

  function renderFarmNotesList(){
    var listEl = document.getElementById('farmNotesList');
    var emptyEl = document.getElementById('farmNotesEmptyState');
    if(!listEl) return;
    var q = (document.getElementById('farmNotesSearchBox').value||'').trim().toLowerCase();
    var notes = allNotes();
    var filtered = notes
      .filter(function(n){ return !q || (n.note||'').toLowerCase().includes(q); })
      .sort(function(a,b){ return b.note_date.localeCompare(a.note_date); });
    listEl.innerHTML = '';
    emptyEl.textContent = haveList ? 'No farm notes logged yet.' : (loadFailed ? 'Your notes are not saved on this phone yet. Open this again with signal.' : 'Loading farm notes…');
    emptyEl.classList.toggle('hidden', notes.length !== 0);
    filtered.forEach(function(n){
      var div = document.createElement('div');
      div.className = 'record note-entry';
      div.innerHTML =
        '<button class="record-del">&times;</button>' +
        '<button class="record-edit">&#9998;</button>' +
        '<div class="record-date">' + fmtDate(n.note_date) + '</div>' +
        '<div class="record-reason">' + H(n.note) + '</div>' +
        (n._pendingSync ? '<div class="record-notes">Waiting to send</div>' : '');
      div.querySelector('.record-del').addEventListener('click', function(){ deleteFarmNote(n); });
      div.querySelector('.record-edit').addEventListener('click', function(){
        if(n._pendingSync){ showToast('This note is waiting to send. You can edit it after it sends.'); return; }
        farmNoteModal(n);
      });
      listEl.appendChild(div);
    });
  }

  function farmNoteModal(existingRecord){
    var isEdit = !!existingRecord;
    var today = todayLocal();
    var modal = Lite.openModal(
      '<div class="modal-title farm-title">' + (isEdit ? 'Edit' : 'Add') + ' Farm Note</div>' +
      '<div class="field"><label>Date</label><input type="date" id="farmNoteDate" value="' + (isEdit ? existingRecord.note_date : today) + '"/></div>' +
      '<div class="field"><label>Note</label><textarea id="farmNoteText" rows="3">' + (isEdit ? H(existingRecord.note||'') : '') + '</textarea></div>' +
      '<div class="modal-actions"><button class="btn btn-outline" id="cancelFarmNote">Cancel</button><button class="btn btn-blue" id="confirmFarmNote">Save</button></div>');
    modal.querySelector('#cancelFarmNote').addEventListener('click', Lite.closeModal);
    modal.querySelector('#confirmFarmNote').addEventListener('click', async function(){
      var dateVal = modal.querySelector('#farmNoteDate').value;
      var noteText = modal.querySelector('#farmNoteText').value.trim();
      if(!dateVal){ showToast('Date is required'); return; }
      if(!noteText){ showToast('Enter a note'); return; }
      var btn = modal.querySelector('#confirmFarmNote');
      btn.disabled = true;
      var body = { note_date: dateVal, note: noteText };
      function finish(message){
        if(modal.isConnected) Lite.closeModal();
        renderFarmNotesList();
        showToast(message);
      }
      try{
        if(isEdit){
          var updated = await api('/farm_notes?id=eq.' + encodeURIComponent(existingRecord.id), {
            method:'PATCH', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}), body: JSON.stringify(body)
          });
          var idx = (D.farm_notes||[]).findIndex(function(n){ return n.id === existingRecord.id; });
          if(idx !== -1) D.farm_notes[idx] = updated[0];
        } else {
          var inserted = await api('/farm_notes', {
            method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}), body: JSON.stringify(body)
          });
          (D.farm_notes = D.farm_notes || []).push(inserted[0]);
        }
        changes++;
        if(haveList) Lite.saveCopy('farm_notes');
        finish('Saved');
      }catch(e){
        if(e && e.isNetworkFailure && !isEdit){
          Lite.queueWrite({
            localId: Lite.makeLocalId('pw'),
            kind: 'insert', table: 'farm_notes', tempId: Lite.makeLocalId('pending-farmnote'),
            method: 'POST', path: '/farm_notes', body: body
          });
          finish('Saved on this phone — will sync when you have signal');
        } else {
          btn.disabled = false;
          showToast('Could not save — try again');
        }
      }
    });
  }

  async function deleteFarmNote(n){
    if(!confirm('Remove this farm note?')) return;
    if(n._pendingSync){
      var still = Lite.getPending().some(function(w){ return w.localId === n._localId; });
      if(!still || Lite.isSending()){ showToast('This note is being sent. Try again in a moment.'); renderFarmNotesList(); return; }
      Lite.removePending(n._localId);
      renderFarmNotesList();
      return;
    }
    try{
      await api('/farm_notes?id=eq.' + encodeURIComponent(n.id), { method:'DELETE' });
      D.farm_notes = (D.farm_notes||[]).filter(function(x){ return x.id !== n.id; });
      changes++;
      if(haveList) Lite.saveCopy('farm_notes');
      renderFarmNotesList();
    }catch(e){ showToast('Could not remove — try again'); }
  }

  document.addEventListener('lite:synced', function(e){ if(e.detail && e.detail.entry.table === 'farm_notes'){ changes++; renderFarmNotesList(); } });

  Lite.register('farmNotes', function(root){
    Lite.addStyles();
    Lite.setSubtitle('Farm Notes');
    root.innerHTML = '<div class="view" id="farmNotesView">' +
      HOME_BTN + 'style="margin-bottom:16px;">🏠 Home</button>' +
      '<div class="modal-title" style="margin-bottom:14px;">Farm Notes</div>' +
      '<button class="btn btn-nav-tool btn-full" id="addFarmNoteBtn" style="margin-bottom:14px;">+ Add Farm Note</button>' +
      '<input type="text" id="farmNotesSearchBox" placeholder="Search farm notes..." autocomplete="off" style="width:100%;margin-bottom:14px;"/>' +
      '<div id="farmNotesList"></div>' +
      '<div id="farmNotesEmptyState" class="empty hidden">No farm notes logged yet.</div>' +
    '</div>';
    wireHome();
    document.getElementById('addFarmNoteBtn').addEventListener('click', function(){ farmNoteModal(null); });
    document.getElementById('farmNotesSearchBox').addEventListener('input', renderFarmNotesList);
    if(Lite.useSaved(['farm_notes']).length) haveList = true;
    loadFailed = false;
    renderFarmNotesList();
    // send anything waiting first, then read the fresh list
    Lite.flush().then(refresh);
  });
})();
