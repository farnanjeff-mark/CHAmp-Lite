/* CHAmp-Lite extra: Bulk Entry. NOT loaded at startup.
 * The menu, forms and saves are CHAmp's own code, copied. Like CHAmp, bulk saves need signal (they are not held).
 * Differences: no Vet Calls box on bulk breeding (as on Lite's breeding form), and if only some cows save,
 * tapping again sends only the rest. Turn Bull In's undo is kept under Lite's own name. */
(function(){
  'use strict';
  if(Lite.bulk) return;
  var S = Lite.records.shared;
  var D = Lite.data, HEADERS = Lite.HEADERS, makeLocalId = Lite.makeLocalId, queuePendingWrite = Lite.queueWrite;
  var escapeHtml = Lite.escapeHtml, cowNumCmp = Lite.cowNumCmp;
  function api(path, options){ return Lite.api(path, options); }
  function showToast(m){ Lite.toast(m); }
  function openModal(html){ return Lite.openModal(html); }
  function closeModal(){ Lite.closeModal(); }
  function isActiveStatus(c){ return !c.status || c.status === 'Active'; }
  function breedingFor(num){ return D.breeding_records.filter(function(b){ return b.cow_number === num; }); }
  var fieldWithOther = S.fieldWithOther;
  var wireFieldWithOther = S.wireFieldWithOther;
  var valueOf = S.valueOf;
  var getMedicineOptions = S.getMedicineOptions;
  var getReasonOptions = S.getReasonOptions;
  var addMedicineIfNew = S.addMedicineIfNew;
  var addReasonIfNew = S.addReasonIfNew;
  var addBullIfNew = S.addBullIfNew;
  var addLocationIfNew = S.addLocationIfNew;
  var addOwnerIfNew = S.addOwnerIfNew;
  var addGroupIfNew = S.addGroupIfNew;
  var getLocationOptions = S.getLocationOptions;
  var getOwnerOptions = S.getOwnerOptions;
  var getGroupOptions = S.getGroupOptions;
  var getBullOptionsWithExtras = S.getBullOptionsWithExtras;
  var computeDueDate = S.computeDueDate;
  var resolveExpectedDueDate = S.resolveExpectedDueDate;
  var methodAfterVetCheck = S.methodAfterVetCheck;
  var clearHeatAfterBreeding = S.clearHeatAfterBreeding;
  var PREGNANCY_METHOD_OPTIONS = S.PREGNANCY_METHOD_OPTIONS;
  var fmtDate = S.fmtDate;
  var fmtDateShort = S.fmtDateShort;
  var todayLocal = S.todayLocal;
  // use the phone's saved lists first. A list the phone has never had starts empty and is not written back as the saved copy.
  var blank = {};
  ['cows', 'calvings', 'treatments', 'general_notes', 'breeding_records', 'locations', 'owners', 'cow_groups', 'medicines', 'med_reasons', 'bulls'].forEach(function(n){ if(!D[n]) Lite.useSaved([n]); if(!D[n]) D[n] = blank[n] = []; });
  function keep(names){ names.forEach(function(n){ if(D[n] !== blank[n]) Lite.saveCopy(n); }); }
  // CHAmp's dark text and titles in these pop-ups
  openModal = function(html){
    const m = Lite.openModal(html); m.style.color = '#2B2620';
    const t = m.querySelector('.modal-title'); if(t) t.style.color = '#2B2620';
    return m;
  };
  var lastFilteredProfileCows = [];
  var matchesLocationGroupFilter = Lite.cowFilters.matches, populateLocationGroupFilter = Lite.cowFilters.populate;
  function addDays(iso, days){ const d = new Date(iso+'T00:00:00'); d.setDate(d.getDate() + Number(days)); return d; }
  function saveOfflineCache(){ keep(['cows','treatments','general_notes','breeding_records']); }
  function redrawHome(){ document.dispatchEvent(new CustomEvent('lite:bulk')); }
  function renderList(){} function renderCalvingList(){} function renderNotesList(){} function renderWeightsList(){} function renderBreedingList(){}
  function renderProfileList(){ saveOfflineCache(); redrawHome(); }
  function afterBulkSave(){ renderProfileList(); window.scrollTo(0,0); }
  // send a few at a time; report which cows saved and which did not
  async function sendToEach(list, send){
    const saved = [], failed = [];
    for(let i=0; i<list.length; i+=8){
      const chunk = list.slice(i, i+8);
      const results = await Promise.allSettled(chunk.map(send));
      results.forEach((r,k)=>{ if(r.status === 'fulfilled') saved.push({ item: chunk[k], row: r.value }); else failed.push(chunk[k]); });
    }
    return { saved, failed };
  }
  function showNotSaved(modal, btn, left, total){
    saveOfflineCache(); redrawHome();
    btn.disabled = false;
    if(left.length === total){ showToast('Nothing was saved. Check your signal and try again.'); return; }
    // some saved: lock the form so the rest get exactly the same entry
    modal.querySelectorAll('input, select, textarea').forEach(x=>{ x.disabled = true; });
    btn.textContent = `Try the ${left.length} Left`;
    let box = modal.querySelector('.bulk-left');
    if(!box){ box = document.createElement('div'); box.className = 'bulk-left'; box.style.cssText = 'font-family:Arial,sans-serif;font-size:13px;font-weight:700;color:#A32D2D;margin-bottom:10px;'; modal.querySelector('.modal-actions').before(box); }
    box.textContent = `Saved ${total - left.length} of ${total}. Not saved yet: ${left.map(c=>'#'+c.number).join(', ')}`;
    showToast(`Saved ${total - left.length} of ${total}. Tap again to send the rest.`);
  }

  // ---- CHAmp's code, copied ----
  function bulkEntryMenuModal(){
    const modal = openModal(`
      <div class="modal-title">Bulk Entry</div>
      <div style="font-family:Arial,sans-serif;font-size:13px;color:#6b6350;margin-bottom:16px;">Choose what to do for a group of cows at once:</div>
      <button class="btn btn-nav-tool btn-full" id="bemEdit" style="margin-bottom:10px;">🔧 Bulk Edit — Owner, Location, Group, Season</button>
      <button class="btn btn-nav-tool btn-full" id="bemMed" style="margin-bottom:10px;">🐄 Med — log for a group</button>
      <button class="btn btn-nav-tool btn-full" id="bemNote" style="margin-bottom:10px;">📝 Note — log for a group</button>
      <button class="btn btn-nav-tool btn-full" id="bemBreeding" style="margin-bottom:10px;">🐂 Breeding — log for a group</button>
      <button class="btn btn-nav-tool btn-full" id="bemTurnIn" style="margin-bottom:16px;">🐂 Turn Bull In — by location / group</button>
      <div class="modal-actions">
        <button class="btn btn-outline btn-full" id="cancelBem">Cancel</button>
      </div>
    `);
    modal.querySelector('#cancelBem').addEventListener('click', closeModal);
    modal.querySelector('#bemEdit').addEventListener('click', ()=>{ closeModal(); bulkEditModal(); });
    modal.querySelector('#bemMed').addEventListener('click', ()=>{ closeModal(); bulkCowPickerModal('Bulk Log Med', bulkMedFormModal); });
    modal.querySelector('#bemNote').addEventListener('click', ()=>{ closeModal(); bulkCowPickerModal('Bulk Log Note', bulkNoteFormModal); });
    modal.querySelector('#bemBreeding').addEventListener('click', ()=>{ closeModal(); bulkCowPickerModal('Bulk Log Breeding', bulkBreedingFormModal); });
    modal.querySelector('#bemTurnIn').addEventListener('click', ()=>{ closeModal(); turnBullInModal(); });
  }
  // Step 1 for Bulk Med / Note / Breeding: choose which cows (active cows only), then open the form
  function bulkCowPickerModal(title, onNext){
    const modal = openModal(`
      <div class="modal-title">${escapeHtml(title)} — Which Cows?</div>
      <div style="font-family:Arial,sans-serif;font-size:13px;color:#6b6350;margin-bottom:14px;">Active cows only. Pick a location, group or owner, search a number, or type specific cow numbers.</div>
      <div class="toolbar">
        <input type="text" id="bcpSearch" placeholder="Search cow #..." autocomplete="off" style="flex:1;"/>
      </div>
      <div class="toolbar" id="bcpFilterRow">
        <select id="bcpFilter" style="flex:1;"><option value="">All Locations / Groups / Owners</option></select>
      </div>
      <div id="bcpCount" style="font-family:Arial,sans-serif;font-size:13px;font-weight:700;color:#0C447C;margin-bottom:10px;"></div>
      <div class="field">
        <label>Or Enter Specific Cow Numbers (overrides search/filter above)</label>
        <textarea id="bcpNums" rows="3" placeholder="e.g. 214, 215, 216 or one per line"></textarea>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelBcp">Cancel</button>
        <button class="btn btn-barn" id="nextBcp">Next</button>
      </div>
    `);
    populateLocationGroupFilter('bcpFilterRow', 'bcpFilter');
    function hasChoice(){
      return !!(modal.querySelector('#bcpNums').value.trim() || modal.querySelector('#bcpSearch').value.trim() || modal.querySelector('#bcpFilter').value);
    }
    function computeTargets(){
      const numsRaw = modal.querySelector('#bcpNums').value.trim();
      if(numsRaw){
        const entered = new Set(numsRaw.split(/[,\n\s]+/).map(x=>x.trim()).filter(Boolean));
        return D.cows.filter(c=> isActiveStatus(c) && entered.has(c.number));
      }
      if(!hasChoice()) return [];
      const q = (modal.querySelector('#bcpSearch').value||'').trim().toLowerCase();
      const filterVal = modal.querySelector('#bcpFilter').value;
      const [filterKind, filterValue] = filterVal ? filterVal.split(/:(.*)/s) : [null, null];
      return D.cows.filter(c=>{
        if(!isActiveStatus(c)) return false;
        if(!matchesLocationGroupFilter(c, filterKind, filterValue)) return false;
        return !q || c.number.toLowerCase().includes(q);
      }).sort((a,b)=> cowNumCmp(a.number, b.number));
    }
    function refreshCount(){
      const el = modal.querySelector('#bcpCount');
      if(!hasChoice()){ el.textContent = ''; return; }
      const n = computeTargets().length;
      el.textContent = `${n} active cow${n!==1?'s':''} selected`;
    }
    ['#bcpSearch','#bcpNums'].forEach(id=> modal.querySelector(id).addEventListener('input', refreshCount));
    modal.querySelector('#bcpFilter').addEventListener('change', refreshCount);
    modal.querySelector('#cancelBcp').addEventListener('click', closeModal);
    modal.querySelector('#nextBcp').addEventListener('click', ()=>{
      if(!hasChoice()){ showToast('Pick a location/group/owner, or type cow numbers'); return; }
      const targets = computeTargets();
      if(targets.length === 0){ showToast('No active cows match'); return; }
      closeModal();
      lastFilteredProfileCows = targets;
      onNext();
    });
  }
  // ===== Turn Bull In: adds a clean-up bull to many cows at once =====
  // Puts the bull in as the natural sire on each cow's most recent breeding (within the last year)
  // and adds a note. The AI breeding itself (date, bull, method) is left as it is.
  const TURNIN_UNDO_KEY = 'champlite_last_turnin_v1';
  function getLastTurnIn(){
    try{
      const v = JSON.parse(localStorage.getItem(TURNIN_UNDO_KEY) || 'null');
      return (v && Array.isArray(v.items) && v.items.length) ? v : null;
    }catch(e){ return null; }
  }
  function saveLastTurnIn(v){
    try{
      if(v) localStorage.setItem(TURNIN_UNDO_KEY, JSON.stringify(v));
      else localStorage.removeItem(TURNIN_UNDO_KEY);
    }catch(e){}
  }
  function turnInTargetFor(num){
    const list = breedingFor(num);
    if(!list.length) return null;
    const latest = [...list].sort((a,b)=> b.breed_date.localeCompare(a.breed_date))[0];
    if(latest._pendingSync) return null;
    const cutoff = addDays(todayLocal(), -365);
    if(new Date(latest.breed_date+'T00:00:00') < cutoff) return null;
    return latest;
  }
  function refreshAfterBreedingChange(){
    saveOfflineCache();
    renderBreedingList();
    renderProfileList();
  }
  async function undoTurnIn(){
    const last = getLastTurnIn();
    if(!last) return;
    let ok = 0, failed = 0;
    const remaining = [];
    for(const it of last.items){
      try{
        const updated = await api('/breeding_records?id=eq.' + encodeURIComponent(it.id), {
          method:'PATCH',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify({ natural_sire: it.prev_sire, notes: it.prev_notes })
        });
        const idx = D.breeding_records.findIndex(b=>b.id===it.id);
        if(idx !== -1 && updated && updated[0]) D.breeding_records[idx] = updated[0];
        ok++;
      }catch(e){ failed++; remaining.push(it); }
    }
    saveLastTurnIn(remaining.length ? Object.assign({}, last, { items: remaining }) : null);
    refreshAfterBreedingChange();
    showToast(failed ? `Undid ${ok}, ${failed} could not be undone — try again` : `Undid turn-in for ${ok} cow${ok!==1?'s':''}`);
  }
  function turnBullInModal(){
    const today = todayLocal();
    const last = getLastTurnIn();
    const locOpts = '<option value="">-- Any location --</option>' + getLocationOptions().map(o=>`<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`).join('');
    const grpOpts = '<option value="">-- Any group --</option>' + getGroupOptions().map(o=>`<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`).join('');
    const modal = openModal(`
      <div class="modal-title">Turn Bull In</div>
      <div style="font-family:Arial,sans-serif;font-size:13px;color:#6b6350;margin-bottom:14px;">Adds the bull as the natural sire on each cow's most recent breeding (within the last year) and adds a note. Her AI breeding stays as it is.</div>
      ${fieldWithOther('tbiBull', 'Bull', getBullOptionsWithExtras(), 'Type bull name or ID')}
      <div class="field">
        <label>Date Turned In</label>
        <input type="date" id="tbiDate" value="${today}"/>
      </div>
      <div class="field">
        <label>Location</label>
        <select id="tbiLoc">${locOpts}</select>
      </div>
      <div class="field">
        <label>Group</label>
        <select id="tbiGrp">${grpOpts}</select>
      </div>
      <div class="field">
        <label>Or Enter Specific Cow Numbers (overrides location/group above)</label>
        <textarea id="tbiNums" rows="3" placeholder="e.g. 214, 215, 216 or one per line"></textarea>
      </div>
      <div id="tbiCount" style="font-family:Arial,sans-serif;font-size:13px;font-weight:700;color:#0C447C;margin-bottom:6px;"></div>
      <div id="tbiList" style="max-height:240px;overflow:auto;border:1px solid #cfe0ee;border-radius:8px;margin-bottom:12px;background:#fff;"></div>
      ${last ? `<button class="btn btn-outline btn-full" id="tbiUndo" style="margin-bottom:10px;border-color:#A32D2D;color:#A32D2D;">Undo last turn-in (${escapeHtml(last.bull)}, ${last.items.length} cow${last.items.length!==1?'s':''}, ${fmtDateShort(last.date)})</button>` : ''}
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelTbi">Cancel</button>
        <button class="btn btn-barn" id="confirmTbi">Turn In</button>
      </div>
    `);
    wireFieldWithOther(modal, 'tbiBull');
    const selected = new Set();
    let eligible = [];
    function refreshList(){
      const loc = modal.querySelector('#tbiLoc').value;
      const grp = modal.querySelector('#tbiGrp').value;
      const numsRaw = modal.querySelector('#tbiNums').value.trim();
      const listEl = modal.querySelector('#tbiList');
      const countEl = modal.querySelector('#tbiCount');
      selected.clear(); eligible = [];
      if(!loc && !grp && !numsRaw){
        listEl.innerHTML = '<div style="padding:12px;font-family:Arial,sans-serif;font-size:13px;color:#6b6350;">Pick a location, a group, or both, or type cow numbers.</div>';
        countEl.textContent = '';
        modal.querySelector('#confirmTbi').textContent = 'Turn In';
        return;
      }
      // items: { num, cow (or null), reason (why skipped, or '') }
      let items;
      if(numsRaw){
        const seen = new Set();
        items = numsRaw.split(/[,\n\s]+/).map(x=>x.trim()).filter(Boolean).filter(n=>{ if(seen.has(n)) return false; seen.add(n); return true; }).map(n=>{
          const cow = D.cows.find(c=> c.number === n);
          if(!cow) return { num: n, cow: null, reason: 'not found — skipped' };
          if(!isActiveStatus(cow)) return { num: n, cow, reason: (cow.status || 'not active') + ' — skipped' };
          return { num: n, cow, reason: '' };
        });
      } else {
        items = D.cows.filter(c=> isActiveStatus(c) && (!loc || c.lot === loc) && (!grp || c.cow_group === grp))
          .sort((a,b)=> cowNumCmp(a.number, b.number))
          .map(c=> ({ num: c.number, cow: c, reason: '' }));
      }
      const rows = items.map(it=>{
        const rec = (it.cow && !it.reason) ? turnInTargetFor(it.num) : null;
        if(rec){ eligible.push(it.num); selected.add(it.num); }
        const info = rec
          ? `bred ${fmtDateShort(rec.breed_date)}${rec.pregnancy_method ? ' ('+escapeHtml(rec.pregnancy_method)+')' : ''}${rec.natural_sire ? ' — sire now: '+escapeHtml(rec.natural_sire) : ''}`
          : (it.reason || 'no breeding in the last year — skipped');
        return `<label style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-top:1px solid #e3e8ee;font-family:Arial,sans-serif;font-size:13px;${rec ? '' : 'opacity:.55;'}">
          <input type="checkbox" class="tbi-check" data-num="${escapeHtml(it.num)}" ${rec ? 'checked' : 'disabled'} style="width:18px;height:18px;accent-color:#0274BA;flex:none;"/>
          <span><b style="color:#0C447C;">#${escapeHtml(it.num)}</b> <span style="color:#6b6350;">${info}</span></span>
        </label>`;
      });
      listEl.innerHTML = rows.length ? rows.join('') : '<div style="padding:12px;font-family:Arial,sans-serif;font-size:13px;color:#6b6350;">No active cows match.</div>';
      listEl.querySelectorAll('.tbi-check').forEach(cb=> cb.addEventListener('change', ()=>{
        if(cb.checked) selected.add(cb.dataset.num); else selected.delete(cb.dataset.num);
        updateCount();
      }));
      updateCount();
    }
    function updateCount(){
      modal.querySelector('#tbiCount').textContent = `${selected.size} of ${eligible.length} cows will get the bull`;
      modal.querySelector('#confirmTbi').textContent = selected.size ? `Turn In for ${selected.size} Cow${selected.size!==1?'s':''}` : 'Turn In';
    }
    modal.querySelector('#tbiLoc').addEventListener('change', refreshList);
    modal.querySelector('#tbiGrp').addEventListener('change', refreshList);
    modal.querySelector('#tbiNums').addEventListener('input', refreshList);
    refreshList();
    modal.querySelector('#cancelTbi').addEventListener('click', closeModal);
    const undoBtn = modal.querySelector('#tbiUndo');
    if(undoBtn) undoBtn.addEventListener('click', async ()=>{
      if(!confirm('Undo the last turn-in? The sire and note on those cows go back the way they were.')) return;
      undoBtn.disabled = true;
      await undoTurnIn();
      closeModal();
    });
    modal.querySelector('#confirmTbi').addEventListener('click', async ()=>{
      const bull = valueOf(modal, 'tbiBull');
      const dateVal = modal.querySelector('#tbiDate').value;
      if(!bull){ showToast('Pick or type the bull'); return; }
      if(!dateVal){ showToast('Date is required'); return; }
      if(selected.size === 0){ showToast('No cows selected'); return; }
      if(!confirm(`Add bull ${bull} to ${selected.size} cow${selected.size!==1?'s':''}?`)) return;
      const btn = modal.querySelector('#confirmTbi');
      btn.disabled = true; btn.textContent = 'Saving…';
      await addBullIfNew(bull);
      const noteText = `Bull ${bull} turned in ${fmtDateShort(dateVal)}`;
      const nums = [...selected];
      const items = [];
      let failed = 0;
      for(let i=0; i<nums.length; i+=8){
        const chunk = nums.slice(i, i+8);
        const results = await Promise.allSettled(chunk.map(async num=>{
          const rec = turnInTargetFor(num);
          if(!rec) throw new Error('no breeding');
          const newNotes = (rec.notes ? rec.notes + '; ' : '') + noteText;
          const updated = await api('/breeding_records?id=eq.' + encodeURIComponent(rec.id), {
            method:'PATCH',
            headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
            body: JSON.stringify({ natural_sire: bull, notes: newNotes })
          });
          const idx = D.breeding_records.findIndex(b=>b.id===rec.id);
          if(idx !== -1 && updated && updated[0]) D.breeding_records[idx] = updated[0];
          items.push({ id: rec.id, cow: num, prev_sire: rec.natural_sire || null, prev_notes: rec.notes || null });
        }));
        results.forEach(r=>{ if(r.status === 'rejected') failed++; });
      }
      if(items.length) saveLastTurnIn({ bull, date: dateVal, items });
      refreshAfterBreedingChange();
      closeModal();
      showToast(failed ? `Saved ${items.length} cow${items.length!==1?'s':''}; ${failed} could not save — try again` : `Bull ${bull} added to ${items.length} cow${items.length!==1?'s':''}`);
    });
  }
  function bulkMedFormModal(){
    const targetCows = lastFilteredProfileCows;
    const count = targetCows.length;
    const today = todayLocal();
    const modal = openModal(`
      <div class="modal-title">Bulk Log Med — ${count} Cows</div>
      <div class="field">
        <label>Date</label>
        <input type="date" id="bulkMedDate" value="${today}"/>
      </div>
      ${fieldWithOther('bulkMed', 'Medicine (optional)', getMedicineOptions(), 'Type medicine name')}
      ${fieldWithOther('bulkReason', 'Reason (optional)', getReasonOptions(), 'Type reason')}
      <div class="field">
        <label>Notes</label>
        <textarea id="bulkMedNotes" rows="2" placeholder="Dosage, observations, or just a general note"></textarea>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelBulkMed">Cancel</button>
        <button class="btn btn-barn" id="confirmBulkMed">Log for ${count} Cows</button>
      </div>
    `);
    wireFieldWithOther(modal, 'bulkMed');
    wireFieldWithOther(modal, 'bulkReason');
    modal.querySelector('#cancelBulkMed').addEventListener('click', closeModal);
    let left = targetCows.slice();
    modal.querySelector('#confirmBulkMed').addEventListener('click', async ()=>{
      const dateVal = modal.querySelector('#bulkMedDate').value;
      const med = valueOf(modal, 'bulkMed');
      const reason = valueOf(modal, 'bulkReason');
      const notes = modal.querySelector('#bulkMedNotes').value.trim();
      if(!dateVal){ showToast('Date is required'); return; }
      if(!med && !reason && !notes){ showToast('Enter at least a medicine/reason or a note'); return; }
      const btn = modal.querySelector('#confirmBulkMed');
      btn.disabled = true;
      await addMedicineIfNew(med);
      await addReasonIfNew(reason);
      const body = { date: dateVal, medicine: med||null, reason: reason||null, notes: notes||null };
      const res = await sendToEach(left, cow=> api('/treatments', {
          method: 'POST',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify(Object.assign({ cow_number: cow.number }, body))
        }));
      res.saved.forEach(x=>{ D.treatments.push(x.row[0]); });
      
      left = res.failed;
      if(left.length){ showNotSaved(modal, btn, left, targetCows.length); return; }
      closeModal();
      afterBulkSave();
      showToast(`Logged for ${targetCows.length} cows`);
    });
  }
  function bulkNoteFormModal(){
    const targetCows = lastFilteredProfileCows;
    const count = targetCows.length;
    const today = todayLocal();
    const modal = openModal(`
      <div class="modal-title">Bulk Log Note — ${count} Cows</div>
      <div class="field">
        <label>Date</label>
        <input type="date" id="bulkNoteDate" value="${today}"/>
      </div>
      <div class="field">
        <label>Note</label>
        <textarea id="bulkNoteText" rows="3" placeholder="General observation or note"></textarea>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelBulkNote">Cancel</button>
        <button class="btn btn-blue" id="confirmBulkNote">Log for ${count} Cows</button>
      </div>
    `);
    modal.querySelector('#cancelBulkNote').addEventListener('click', closeModal);
    let left = targetCows.slice();
    modal.querySelector('#confirmBulkNote').addEventListener('click', async ()=>{
      const dateVal = modal.querySelector('#bulkNoteDate').value;
      const noteText = modal.querySelector('#bulkNoteText').value.trim();
      if(!dateVal){ showToast('Date is required'); return; }
      if(!noteText){ showToast('Enter a note'); return; }
      const btn = modal.querySelector('#confirmBulkNote');
      btn.disabled = true;
      const body = { note_date: dateVal, note: noteText };
      const res = await sendToEach(left, cow=> api('/general_notes', {
          method: 'POST',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify(Object.assign({ cow_number: cow.number }, body))
        }));
      res.saved.forEach(x=>{ D.general_notes.push(x.row[0]); });
      
      left = res.failed;
      if(left.length){ showNotSaved(modal, btn, left, targetCows.length); return; }
      closeModal();
      afterBulkSave();
      showToast(`Logged for ${targetCows.length} cows`);
    });
  }
  function bulkBreedingFormModal(){
    const targetCows = lastFilteredProfileCows;
    const count = targetCows.length;
    const today = todayLocal();
    const modal = openModal(`
      <div class="modal-title">Bulk Log Breeding — ${count} Cows</div>
      <div class="field">
        <label>Date</label>
        <input type="date" id="bulkBrdDate" value="${today}"/>
      </div>
      ${fieldWithOther('bulkBrdBredTo', 'Bred To', getBullOptionsWithExtras(), 'Type bull name or ID')}
      <div class="field">
        <label>Pregnancy Method</label>
        <select id="bulkBrdMethod">
          <option value="">-- Select --</option>
          ${PREGNANCY_METHOD_OPTIONS.map(o=>`<option value="${o}">${o}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Natural Sire</label>
        <input type="text" id="bulkBrdSire" placeholder="Natural sire name or ID (if applicable)"/>
      </div>
      <div class="field">
        <label>Expected Due Date</label>
        <input type="text" id="bulkBrdDueDisplay" value="${fmtDate(computeDueDate(today, ''))}" disabled style="background:#e5ded0;"/>
        <div id="bulkBrdDueNote" style="font-family:Arial,sans-serif;font-size:12px;color:#6b6350;margin-top:4px;"></div>
      </div>
      <div class="field">
        <label>Notes</label>
        <textarea id="bulkBrdNotes" rows="2" placeholder="Any other notes about this breeding"></textarea>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelBulkBrd">Cancel</button>
        <button class="btn btn-barn" id="confirmBulkBrd">Log for ${count} Cows</button>
      </div>
    `);
    function refreshBulkDueDateDisplay(){
      const dateVal = modal.querySelector('#bulkBrdDate').value;
      const vetText = '';
      const methodVal = modal.querySelector('#bulkBrdMethod').value;
      if(!dateVal){ modal.querySelector('#bulkBrdDueDisplay').value = ''; modal.querySelector('#bulkBrdDueNote').textContent = ''; return; }
      const resolved = resolveExpectedDueDate(dateVal, vetText, methodVal);
      modal.querySelector('#bulkBrdDueDisplay').value = fmtDate(resolved.dueDate);
      modal.querySelector('#bulkBrdDueNote').textContent = resolved.usedVetCheck ? `Adjusted from vet call — ${Math.abs(resolved.diffDays)} days off from the breed-date estimate.` : '';
    }
    modal.querySelector('#bulkBrdDate').addEventListener('input', refreshBulkDueDateDisplay);
    modal.querySelector('#bulkBrdMethod').addEventListener('change', refreshBulkDueDateDisplay);
    wireFieldWithOther(modal, 'bulkBrdBredTo');
    modal.querySelector('#cancelBulkBrd').addEventListener('click', closeModal);
    let left = targetCows.slice();
    modal.querySelector('#confirmBulkBrd').addEventListener('click', async ()=>{
      const dateVal = modal.querySelector('#bulkBrdDate').value;
      const bredTo = valueOf(modal, 'bulkBrdBredTo');
      const method = modal.querySelector('#bulkBrdMethod').value;
      const sire = modal.querySelector('#bulkBrdSire').value.trim();
      const vet = '';
      const notes = modal.querySelector('#bulkBrdNotes').value.trim();
      if(!dateVal){ showToast('Date is required'); return; }
      const btn = modal.querySelector('#confirmBulkBrd');
      btn.disabled = true;
      await addBullIfNew(bredTo);
      const resolved = resolveExpectedDueDate(dateVal, vet, method);
      const body = {
        breed_date: dateVal,
        bred_to: bredTo||null,
        pregnancy_method: methodAfterVetCheck(method, dateVal, vet)||null,
        natural_sire: sire||null,
        vet_calls: vet||null,
        expected_due_date: resolved.dueDate,
        notes: notes||null
      };
      const res = await sendToEach(left, cow=> api('/breeding_records', {
          method: 'POST',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify(Object.assign({ cow_number: cow.number }, body))
        }));
      res.saved.forEach(x=>{ D.breeding_records.push(x.row[0]); });
      for(const x of res.saved){ await clearHeatAfterBreeding(x.item.number); }
      left = res.failed;
      if(left.length){ showNotSaved(modal, btn, left, targetCows.length); return; }
      closeModal();
      afterBulkSave();
      showToast(`Logged for ${targetCows.length} cows`);
    });
  }
  function bulkEditModal(){
    const modal = openModal(`
      <div class="modal-title">Bulk Edit</div>
      <div style="font-family:Arial,sans-serif;font-size:13px;color:#6b6350;margin-bottom:16px;">Update Owner, Location, Group, or Herd Season for a group of cows at once.</div>
      <div class="toolbar">
        <input type="text" id="bulkEditSearchBox" placeholder="Search cow #..." autocomplete="off" style="flex:1;"/>
      </div>
      <div class="toolbar" id="bulkEditFilterRow">
        <select id="bulkEditFilterSelect" style="flex:1;"><option value="">All Locations / Groups / Owners</option></select>
      </div>
      <div id="bulkEditMatchCount" style="font-family:Arial,sans-serif;font-size:12px;color:#6b6350;margin-bottom:10px;"></div>
      <div class="field">
        <label>Or Enter Specific Cow Numbers (overrides search/filter above)</label>
        <textarea id="bulkEditNums" rows="3" placeholder="e.g. 214, 215, 216 or one per line"></textarea>
      </div>
      <div class="section-label" style="margin-top:14px;">Set New Values</div>
      ${fieldWithOther('bulkEditLot', 'New Location (optional)', getLocationOptions(), 'Type location')}
      ${fieldWithOther('bulkEditOwner', 'New Owner (optional)', getOwnerOptions(), 'Type owner name')}
      ${fieldWithOther('bulkEditGroup', 'New Group (optional)', getGroupOptions(), 'Type group name')}
      <div class="field">
        <label>New Herd Season (optional)</label>
        <select id="bulkEditHerdSeasonSelect">
          <option value="">-- No Change --</option>
          <option value="Spring">Spring</option>
          <option value="Fall">Fall</option>
          <option value="__clear__">Clear (Not Set)</option>
        </select>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelBulkEdit">Cancel</button>
        <button class="btn btn-barn" id="confirmBulkEdit">Apply</button>
      </div>
    `);
    populateLocationGroupFilter('bulkEditFilterRow', 'bulkEditFilterSelect');
    wireFieldWithOther(modal, 'bulkEditLot');
    wireFieldWithOther(modal, 'bulkEditOwner');
    wireFieldWithOther(modal, 'bulkEditGroup');

    function computeTargetCows(){
      const numsRaw = modal.querySelector('#bulkEditNums').value.trim();
      if(numsRaw){
        const entered = new Set(numsRaw.split(/[,\n\s]+/).map(s=>s.trim()).filter(Boolean));
        return D.cows.filter(c=>entered.has(c.number));
      }
      const q = (modal.querySelector('#bulkEditSearchBox').value||'').trim().toLowerCase();
      const filterVal = modal.querySelector('#bulkEditFilterSelect').value;
      const [filterKind, filterValue] = filterVal ? filterVal.split(/:(.*)/s) : [null, null];
      return D.cows.filter(c=>{
        if(!matchesLocationGroupFilter(c, filterKind, filterValue)) return false;
        return !q || c.number.toLowerCase().includes(q);
      });
    }
    function refreshMatchCount(){
      const numsRaw = modal.querySelector('#bulkEditNums').value.trim();
      const count = computeTargetCows().length;
      const countEl = modal.querySelector('#bulkEditMatchCount');
      countEl.textContent = numsRaw
        ? `${count} cow${count!==1?'s':''} matched from typed numbers`
        : `${count} cow${count!==1?'s':''} match the search/filter above`;
    }
    modal.querySelector('#bulkEditSearchBox').addEventListener('input', refreshMatchCount);
    modal.querySelector('#bulkEditFilterSelect').addEventListener('change', refreshMatchCount);
    modal.querySelector('#bulkEditNums').addEventListener('input', refreshMatchCount);
    refreshMatchCount();

    modal.querySelector('#cancelBulkEdit').addEventListener('click', closeModal);
    let left = null, firstList = null;
    modal.querySelector('#confirmBulkEdit').addEventListener('click', async ()=>{
      const newLot = valueOf(modal, 'bulkEditLot');
      const newOwner = valueOf(modal, 'bulkEditOwner');
      const newGroup = valueOf(modal, 'bulkEditGroup');
      const newHerdSeasonRaw = modal.querySelector('#bulkEditHerdSeasonSelect').value;

      const targetCows = firstList || computeTargetCows();
      if(targetCows.length === 0){ showToast('No matching cows found'); return; }
      if(!newLot && !newOwner && !newGroup && !newHerdSeasonRaw){ showToast('Set at least one new value'); return; }

      const picked = modal.querySelector('#bulkEditNums').value.trim() || modal.querySelector('#bulkEditSearchBox').value.trim() || modal.querySelector('#bulkEditFilterSelect').value;
      if(!firstList && !picked && !confirm(`Nothing is picked, so this will change ALL ${targetCows.length} cows, including sold and other inactive ones. Continue?`)) return;
      const btn = modal.querySelector('#confirmBulkEdit');
      btn.disabled = true;
      await addLocationIfNew(newLot);
      await addOwnerIfNew(newOwner);
      await addGroupIfNew(newGroup);
      const patchBody = {};
      if(newLot) patchBody.lot = newLot;
      if(newOwner) patchBody.owner = newOwner;
      if(newGroup) patchBody.cow_group = newGroup;
      if(newHerdSeasonRaw) patchBody.herd_season = newHerdSeasonRaw === '__clear__' ? null : newHerdSeasonRaw;
      if(!left){ firstList = targetCows; left = targetCows.slice(); }
      const res = await sendToEach(left, cow=> api('/cows?number=eq.' + encodeURIComponent(cow.number), {
          method: 'PATCH',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify(patchBody)
        }));
      res.saved.forEach(x=>{ const idx = D.cows.findIndex(c=>c.number===x.item.number); if(idx !== -1 && x.row && x.row[0]) D.cows[idx] = x.row[0]; });
      
      left = res.failed;
      if(left.length){ showNotSaved(modal, btn, left, targetCows.length); return; }
      closeModal();
      afterBulkSave();
      showToast(`Updated ${targetCows.length} cow${targetCows.length>1?'s':''}`);
    });
  }

  Lite.bulk = {
    open: function(){
      Lite.addStyles(); S.addFormStyles();
      Lite.ensureCowData();
      bulkEntryMenuModal();
    }
  };
})();
