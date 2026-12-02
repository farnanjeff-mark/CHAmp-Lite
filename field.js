/* CHAmp-Lite extra: Utilities menu, Vet Preg Check, Quick Calf Weight, Quick Cow Weight. NOT loaded at startup.
 * Screens and saving are CHAmp's own code, copied. Like CHAmp, these saves are held when there is no signal.
 * One addition: a record that has not been sent yet can't be changed here (the change would be lost). */
(function(){
  'use strict';
  if(Lite.screens.utilities) return;
  var S = Lite.records.shared;
  var D = Lite.data, HEADERS = Lite.HEADERS, makeLocalId = Lite.makeLocalId, queuePendingWrite = Lite.queueWrite;
  var escapeHtml = Lite.escapeHtml, cowNumCmp = Lite.cowNumCmp;
  function api(path, options){ return Lite.api(path, options); }
  function showToast(m){ Lite.toast(m); }
  function openModal(html){ return Lite.openModal(html); }
  function closeModal(){ Lite.closeModal(); }
  function isActiveStatus(c){ return !c.status || c.status === 'Active'; }
  function breedingFor(num){ return D.breeding_records.filter(function(b){ return b.cow_number === num; }); }
  var computeDueDate = S.computeDueDate;
  var resolveExpectedDueDate = S.resolveExpectedDueDate;
  var methodAfterVetCheck = S.methodAfterVetCheck;
  var saveWeaning = S.saveWeaning;
  var weaningProblem = S.weaningProblem;
  var weaningWarning = S.weaningWarning;
  var weaningStats = S.weaningStats;
  var calfSexLabel = S.calfSexLabel;
  var fmtDate = S.fmtDate;
  var fmtDateShort = S.fmtDateShort;
  var todayLocal = S.todayLocal;
  // use the phone's saved lists first. A list the phone has never had starts empty and is not written back as the saved copy.
  Lite.need(['cows', 'calvings', 'weights', 'breeding_records', 'calf_weights']);
  function keep(names){ names.forEach(function(n){ Lite.saveCopy(n); }); }
  function saveOfflineCache(){ keep(['cows','weights','breeding_records','calf_weights','calvings']); }
  function activeCalfFor(num){
    return D.calvings.filter(function(c){ return c.cow_number === num && !c.promoted_to_cow_number && !c.calf_outcome; }).sort(function(a,b){ return b.calving_date.localeCompare(a.calving_date); })[0] || null;
  }
  let vetPregSessionEntries = [];

  // ---- CHAmp's code, copied ----
  function renderVetPregTally(){
    const listEl = document.getElementById('vetPregTallyList');
    const emptyEl = document.getElementById('vetPregEmptyState');
    if(!listEl) return;
    emptyEl.classList.toggle('hidden', vetPregSessionEntries.length !== 0);
    listEl.innerHTML = vetPregSessionEntries.map((e,idx)=>({e,idx})).reverse().map(({e,idx})=>{
      const pendingTag = e.pending ? `<div style="display:inline-flex;align-items:center;gap:4px;background:#FCEBEB;border:1px solid #E24B4A;color:#791F1F;font-family:Arial,sans-serif;font-size:11px;font-weight:700;padding:3px 8px;border-radius:20px;margin-top:4px;">Not synced yet</div>` : '';
      if(e.isOpen){
        return `
          <div class="record" style="padding:10px 14px;border-left-color:#6F2E24;">
            <button class="record-edit vet-preg-edit" data-idx="${idx}">&#9998;</button>
            <div class="record-med" style="font-size:16px;">#${escapeHtml(e.cowNum)} — <span style="color:#6F2E24;">Open</span></div>
            ${pendingTag}
          </div>
        `;
      }
      return `
        <div class="record" style="padding:10px 14px;">
          <button class="record-edit vet-preg-edit" data-idx="${idx}">&#9998;</button>
          <div class="record-med" style="font-size:16px;">#${escapeHtml(e.cowNum)} — ${e.daysAlong} days${e.method ? ' ('+escapeHtml(e.method)+')' : ''}</div>
          <div class="record-reason">Due: ${fmtDate(e.dueDate)}${e.usedVetCheck ? ' (adjusted from vet call)' : ''}</div>
          ${pendingTag}
        </div>
      `;
    }).join('');
    listEl.querySelectorAll('.vet-preg-edit').forEach(btn=>{
      btn.addEventListener('click', ()=> editVetPregEntry(parseInt(btn.dataset.idx,10)));
    });
  }
  function editVetPregEntry(idx){
    const e = vetPregSessionEntries[idx];
    if(!e) return;
    document.getElementById('vetPregCowNum').value = e.cowNum;
    document.getElementById('vetPregDaysAlong').value = e.isOpen ? '' : e.daysAlong;
    setVetPregMethod(e.method || '');
    document.getElementById('vetPregCowNum').focus();
    showToast(`Editing #${e.cowNum} — change and save to update her`);
  }

  // Sets the chosen breeding method (AI / ET / BB, or '' for none) and ticks the matching box.
  function setVetPregMethod(v){
    document.getElementById('vetPregMethod').value = v || '';
    document.querySelectorAll('.vet-preg-method-check').forEach(cb=>{ cb.checked = (cb.dataset.method === (v || '')); });
  }
  function autoFillVetPregDaysAlong(){
    const methodVal = document.getElementById('vetPregMethod').value;
    if(methodVal !== 'AI' && methodVal !== 'ET') return;
    const cowNum = document.getElementById('vetPregCowNum').value.trim();
    if(!cowNum) return;
    const cow = D.cows.find(c=>c.number.toLowerCase()===cowNum.toLowerCase());
    if(!cow) return;
    const latest = [...breedingFor(cow.number)].sort((a,b)=> b.breed_date.localeCompare(a.breed_date))[0];
    if(!latest) return;
    const daysAlong = Math.round((new Date(todayLocal()+'T00:00:00') - new Date(latest.breed_date+'T00:00:00')) / 86400000);
    if(daysAlong >= 0) document.getElementById('vetPregDaysAlong').value = daysAlong;
  }
  // after a save the cursor goes back to the cow number, ready for the next cow
  function vetPregFinish(cowNumInput){ cowNumInput.focus(); }
  async function markVetPregOpenEntry(){
    const cowNumInput = document.getElementById('vetPregCowNum');
    const daysInput = document.getElementById('vetPregDaysAlong');
    const methodSelect = document.getElementById('vetPregMethod');
    const cowNum = cowNumInput.value.trim();
    if(!cowNum){ showToast('Enter a cow number'); return; }
    const cow = D.cows.find(c=>c.number.toLowerCase()===cowNum.toLowerCase());
    if(!cow){ showToast(`No cow #${cowNum} found`); return; }
    const latest = [...breedingFor(cow.number)].sort((a,b)=> b.breed_date.localeCompare(a.breed_date))[0];
    if(!latest){ showToast(`No breeding record for #${cowNum}`); return; }
    if(String(latest.id).startsWith('pending-')){ showToast('Her breeding record has not been sent yet. Get signal first.'); return; }

    const btn = document.getElementById('vetPregOpenBtn');
    btn.disabled = true;
    const body = { pregnancy_status: 'Open', vet_calls: null, expected_due_date: null, open_date: todayLocal(), vet_call_date: todayLocal() };
    try{
      const updated = await api('/breeding_records?id=eq.' + encodeURIComponent(latest.id), {
        method:'PATCH',
        headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
        body: JSON.stringify(body)
      });
      const idx = D.breeding_records.findIndex(b=>b.id===latest.id);
      if(idx !== -1) D.breeding_records[idx] = updated[0];
      saveOfflineCache();

      vetPregSessionEntries.push({ cowNum, isOpen: true });
      renderVetPregTally();
      showToast(`#${cowNum} marked open`);
      cowNumInput.value = '';
      daysInput.value = '';
      setVetPregMethod('');
      vetPregFinish(cowNumInput);
    }catch(e){
      if(e && e.isNetworkFailure){
        const idx = D.breeding_records.findIndex(b=>b.id===latest.id);
        if(idx !== -1) D.breeding_records[idx] = Object.assign({}, D.breeding_records[idx], body, { _pendingSync:true });
        cow._pendingOpenSync = true;
        queuePendingWrite({
          localId: makeLocalId('pw'),
          kind: 'update', table: 'breeding_records', recordId: latest.id,
          method: 'PATCH', path: '/breeding_records?id=eq.' + encodeURIComponent(latest.id),
          body
        });
        saveOfflineCache();
        document.querySelectorAll('[data-pending-open-num="'+CSS.escape(cow.number)+'"]').forEach(el=> el.style.display='block');

        vetPregSessionEntries.push({ cowNum, isOpen: true, pending: true });
        renderVetPregTally();
        showToast(`#${cowNum} saved on this phone — will sync when you have signal`);
        cowNumInput.value = '';
        daysInput.value = '';
        setVetPregMethod('');
        vetPregFinish(cowNumInput);
      } else {
        showToast('Could not save — try again');
      }
    }
    btn.disabled = false;
  }

  async function saveVetPregCheckEntry(){
    const cowNumInput = document.getElementById('vetPregCowNum');
    const daysInput = document.getElementById('vetPregDaysAlong');
    const methodSelect = document.getElementById('vetPregMethod');
    const cowNum = cowNumInput.value.trim();
    const daysAlongVal = daysInput.value.trim();
    const methodVal = methodSelect.value;
    if(!cowNum){ showToast('Enter a cow number'); return; }
    if(daysAlongVal === ''){ showToast('Enter days along'); return; }
    const cow = D.cows.find(c=>c.number.toLowerCase()===cowNum.toLowerCase());
    if(!cow){ showToast(`No cow #${cowNum} found`); return; }
    const latest = [...breedingFor(cow.number)].sort((a,b)=> b.breed_date.localeCompare(a.breed_date))[0];
    if(!latest){ showToast(`No breeding record for #${cowNum}`); return; }
    if(String(latest.id).startsWith('pending-')){ showToast('Her breeding record has not been sent yet. Get signal first.'); return; }

    const btn = document.getElementById('vetPregSaveBtn');
    btn.disabled = true;
    // AI/ET breed dates are exact -- always trust the recorded breed date, skip the vet-days-along override.
    const trustBreedDate = methodVal === 'AI' || methodVal === 'ET';
    const resolved = trustBreedDate
      ? { dueDate: computeDueDate(latest.breed_date, methodVal), usedVetCheck: false, diffDays: 0 }
      : resolveExpectedDueDate(latest.breed_date, daysAlongVal, methodVal);
    const body = { vet_calls: daysAlongVal, expected_due_date: resolved.dueDate, pregnancy_status: 'Bred', vet_call_date: todayLocal() };
    const finalMethod = methodAfterVetCheck(methodVal, latest.breed_date, String(daysAlongVal));
    if(finalMethod) body.pregnancy_method = finalMethod;
    try{
      const updated = await api('/breeding_records?id=eq.' + encodeURIComponent(latest.id), {
        method:'PATCH',
        headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
        body: JSON.stringify(body)
      });
      const idx = D.breeding_records.findIndex(b=>b.id===latest.id);
      if(idx !== -1) D.breeding_records[idx] = updated[0];
      saveOfflineCache();

      vetPregSessionEntries.push({ cowNum, daysAlong: daysAlongVal, dueDate: resolved.dueDate, usedVetCheck: resolved.usedVetCheck, method: methodVal });
      renderVetPregTally();
      showToast(`#${cowNum} updated`);
      cowNumInput.value = '';
      daysInput.value = '';
      setVetPregMethod('');
      vetPregFinish(cowNumInput);
    }catch(e){
      if(e && e.isNetworkFailure){
        const idx = D.breeding_records.findIndex(b=>b.id===latest.id);
        if(idx !== -1) D.breeding_records[idx] = Object.assign({}, D.breeding_records[idx], body, { _pendingSync:true });
        queuePendingWrite({
          localId: makeLocalId('pw'),
          kind: 'update', table: 'breeding_records', recordId: latest.id,
          method: 'PATCH', path: '/breeding_records?id=eq.' + encodeURIComponent(latest.id),
          body
        });
        saveOfflineCache();

        vetPregSessionEntries.push({ cowNum, daysAlong: daysAlongVal, dueDate: resolved.dueDate, usedVetCheck: resolved.usedVetCheck, method: methodVal, pending: true });
        renderVetPregTally();
        showToast(`#${cowNum} saved on this phone — will sync when you have signal`);
        cowNumInput.value = '';
        daysInput.value = '';
        setVetPregMethod('');
        vetPregFinish(cowNumInput);
      } else {
        showToast('Could not save — try again');
      }
    }
    btn.disabled = false;
  }
  let qcwSessionEntries = [];
  function renderQcwTally(){
    const listEl = document.getElementById('qcwTallyList');
    const emptyEl = document.getElementById('qcwEmptyState');
    if(!listEl) return;
    emptyEl.classList.toggle('hidden', qcwSessionEntries.length !== 0);
    listEl.innerHTML = [...qcwSessionEntries].reverse().map(e=> `
      <div class="record" style="padding:10px 14px;">
        <div class="record-med" style="font-size:16px;">#${escapeHtml(e.cowNum)} — ${e.weight} lbs${e.weaning ? ' (weaning)' : ''}</div>
        ${e.weaning && e.line ? `<div style="font-family:Arial,sans-serif;font-size:12px;color:#3C9142;font-weight:700;margin-top:2px;">${escapeHtml(e.line)}</div>` : ''}
        ${e.pending ? `<div style="display:inline-flex;align-items:center;gap:4px;background:#FCEBEB;border:1px solid #E24B4A;color:#791F1F;font-family:Arial,sans-serif;font-size:11px;font-weight:700;padding:3px 8px;border-radius:20px;margin-top:4px;">Not synced yet</div>` : ''}
      </div>
    `).join('');
  }
  async function saveQuickCalfWeightEntry(){
    const cowNumInput = document.getElementById('qcwCowNum');
    const weightInput = document.getElementById('qcwWeight');
    const cowNum = cowNumInput.value.trim();
    const weightVal = weightInput.value.trim();
    if(!cowNum){ showToast('Enter the mother\'s cow number'); return; }
    if(weightVal === ''){ showToast('Enter a weight'); return; }
    const cow = D.cows.find(c=>c.number.toLowerCase()===cowNum.toLowerCase());
    if(!cow){ showToast(`No cow #${cowNum} found`); return; }
    const calving = activeCalfFor(cow.number);
    if(!calving){ showToast(`No active calf on file for #${cowNum}`); return; }
    if(String(calving.id).startsWith('pending-')){ showToast('That calf record has not been sent yet. Get signal first.'); return; }

    const btn = document.getElementById('qcwSaveBtn');
    btn.disabled = true;
    const body = { weigh_date: todayLocal(), weight: parseFloat(weightVal) };
    try{
      const inserted = await api('/calf_weights', {
        method:'POST',
        headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
        body: JSON.stringify(Object.assign({ calving_id: calving.id }, body))
      });
      D.calf_weights.push(inserted[0]);
      saveOfflineCache();
      qcwSessionEntries.push({ cowNum, weight: weightVal, pending:false });
      renderQcwTally();
      showToast(`#${cowNum} — ${weightVal} lbs logged`);
      cowNumInput.value = '';
      weightInput.value = '';
      cowNumInput.focus();
    }catch(e){
      if(e && e.isNetworkFailure){
        const tempId = makeLocalId('pending-calfweight');
        D.calf_weights.push(Object.assign({ id: tempId, calving_id: calving.id, _pendingSync: true }, body));
        queuePendingWrite({
          localId: makeLocalId('pw'),
          kind: 'insert', table: 'calf_weights', tempId,
          method: 'POST', path: '/calf_weights',
          body: Object.assign({ calving_id: calving.id }, body)
        });
        saveOfflineCache();
        qcwSessionEntries.push({ cowNum, weight: weightVal, pending:true });
        renderQcwTally();
        showToast(`#${cowNum} saved on this phone — will sync when you have signal`);
        cowNumInput.value = '';
        weightInput.value = '';
        cowNumInput.focus();
      } else {
        showToast('Could not save — try again');
      }
    }
    btn.disabled = false;
  }
  let qcowWSessionEntries = [];
  function renderQcowWTally(){
    const listEl = document.getElementById('qcowWTallyList');
    const emptyEl = document.getElementById('qcowWEmptyState');
    if(!listEl) return;
    emptyEl.classList.toggle('hidden', qcowWSessionEntries.length !== 0);
    listEl.innerHTML = [...qcowWSessionEntries].reverse().map(e=> `
      <div class="record" style="padding:10px 14px;">
        <div class="record-med" style="font-size:16px;">#${escapeHtml(e.cowNum)} — ${e.weight} lbs</div>
        ${e.pending ? `<div style="display:inline-flex;align-items:center;gap:4px;background:#FCEBEB;border:1px solid #E24B4A;color:#791F1F;font-family:Arial,sans-serif;font-size:11px;font-weight:700;padding:3px 8px;border-radius:20px;margin-top:4px;">Not synced yet</div>` : ''}
      </div>
    `).join('');
  }
  async function saveQuickCowWeightEntry(){
    const cowNumInput = document.getElementById('qcowWCowNum');
    const weightInput = document.getElementById('qcowWWeight');
    const cowNum = cowNumInput.value.trim();
    const weightVal = weightInput.value.trim();
    if(!cowNum){ showToast('Enter the cow number'); return; }
    if(weightVal === ''){ showToast('Enter a weight'); return; }
    const cow = D.cows.find(c=>c.number.toLowerCase()===cowNum.toLowerCase());
    if(!cow){ showToast(`No cow #${cowNum} found`); return; }

    const btn = document.getElementById('qcowWSaveBtn');
    btn.disabled = true;
    const body = { weigh_date: todayLocal(), weight: parseFloat(weightVal) };
    try{
      const inserted = await api('/weights', {
        method:'POST',
        headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
        body: JSON.stringify(Object.assign({ cow_number: cow.number }, body))
      });
      D.weights.push(inserted[0]);
      saveOfflineCache();
      qcowWSessionEntries.push({ cowNum, weight: weightVal, pending:false });
      renderQcowWTally();
      showToast(`#${cowNum} — ${weightVal} lbs logged`);
      cowNumInput.value = '';
      weightInput.value = '';
      cowNumInput.focus();
    }catch(e){
      if(e && e.isNetworkFailure){
        const tempId = makeLocalId('pending-weight');
        D.weights.push(Object.assign({ id: tempId, cow_number: cow.number, _pendingSync: true }, body));
        queuePendingWrite({
          localId: makeLocalId('pw'),
          kind: 'insert', table: 'weights', tempId,
          method: 'POST', path: '/weights',
          body: Object.assign({ cow_number: cow.number }, body)
        });
        saveOfflineCache();
        qcowWSessionEntries.push({ cowNum, weight: weightVal, pending:true });
        renderQcowWTally();
        showToast(`#${cowNum} saved on this phone — will sync when you have signal`);
        cowNumInput.value = '';
        weightInput.value = '';
        cowNumInput.focus();
      } else {
        showToast('Could not save — try again');
      }
    }
    btn.disabled = false;
  }
  // ---- Quick Calf Weight: Weaning day switch ----
  let qcwWeaningOn = false;
  function setQcwWeaning(on){
    qcwWeaningOn = !!on;
    const tg = document.getElementById('qcwWeaningToggle');
    tg.textContent = qcwWeaningOn ? 'Weaning day: ON' : 'Weaning day: OFF';
    tg.setAttribute('aria-pressed', qcwWeaningOn ? 'true' : 'false');
    tg.classList.toggle('btn-profile-tool', qcwWeaningOn);
    tg.classList.toggle('btn-outline', !qcwWeaningOn);
    document.getElementById('qcwWeaningBox').classList.toggle('hidden', !qcwWeaningOn);
    if(qcwWeaningOn){
      const de = document.getElementById('qcwWeaningDate');
      if(!de.value) de.value = todayLocal();
    }
    document.getElementById('qcwSaveBtn').textContent = qcwWeaningOn ? 'Save Weaning & Next' : 'Save & Next';
  }
  // if a cow has more than one current calf (twins), ask which one was weighed
  function chooseCalf(candidates, msg){
    return new Promise(resolve=>{
      const modal = openModal(`
        <div class="modal-title">Which calf?</div>
        <div style="font-family:Arial,sans-serif;font-size:13px;color:#6b6350;margin-bottom:12px;">${escapeHtml(msg || 'This cow has more than one current calf. Pick the one you just weighed.')}</div>
        ${candidates.map((c,i)=>`<button class="btn btn-nav-tool btn-full pick-calf" data-i="${i}" style="margin-bottom:8px;">${escapeHtml(calfSexLabel(c.calf_sex))} calf, born ${escapeHtml(fmtDate(c.calving_date))}${c.birth_weight ? ', ' + escapeHtml(String(c.birth_weight)) + ' lbs' : ''}</button>`).join('')}
        <div class="modal-actions"><button class="btn btn-outline btn-full" id="pickCalfCancel">Cancel</button></div>
      `);
      let done = false;
      const finish = v=>{ if(done) return; done = true; closeModal(); resolve(v); };
      modal.querySelectorAll('.pick-calf').forEach(b=> b.addEventListener('click', ()=> finish(candidates[Number(b.dataset.i)])));
      modal.querySelector('#pickCalfCancel').addEventListener('click', ()=> finish(null));
    });
  }
  async function saveQcwWeaning(){
    const cowNumInput = document.getElementById('qcwCowNum');
    const weightInput = document.getElementById('qcwWeight');
    const dateInput = document.getElementById('qcwWeaningDate');
    const cowNum = cowNumInput.value.trim();
    const weightVal = weightInput.value.trim();
    if(!cowNum){ showToast("Enter the mother's cow number"); return; }
    if(weightVal === ''){ showToast('Enter a weight'); return; }
    const cow = D.cows.find(c=> c.number.toLowerCase() === cowNum.toLowerCase());
    if(!cow){ showToast(`No cow #${cowNum} found`); return; }
    const candidates = D.calvings.filter(c=> c.cow_number === cow.number).filter(c=> !c.promoted_to_cow_number && !c.calf_outcome).sort((a,b)=> b.calving_date.localeCompare(a.calving_date));
    if(candidates.length === 0){ showToast(`No active calf on file for #${cowNum}`); return; }
    let calving = candidates[0];
    if(candidates.length > 1){
      calving = await chooseCalf(candidates);
      if(!calving) return;
    }
    if(String(calving.id).startsWith('pending-')){ showToast('That calf record has not been sent yet. Get signal first.'); return; }
    const weight = parseFloat(weightVal);
    const dateStr = dateInput.value || todayLocal();
    const problem = weaningProblem(calving, dateStr, weight);
    if(problem){ showToast(problem); return; }
    if(calving.weaning_weight != null && !confirm(`#${cowNum}'s calf already has a weaning weight of ${calving.weaning_weight} lbs${calving.weaning_date ? ' (' + fmtDateShort(calving.weaning_date) + ')' : ''}. Replace it with ${weight} lbs?`)) return;
    const warn = weaningWarning(calving, dateStr, weight);
    if(warn && !confirm(warn)) return;
    const btn = document.getElementById('qcwSaveBtn');
    btn.disabled = true;
    const r = await saveWeaning(calving, dateStr, weight);
    btn.disabled = false;
    if(!r.ok){ showToast('Could not save, try again'); return; }
    const st = weaningStats(calving);
    const line = st ? [st.age != null ? st.age + ' days old' : null, st.gain != null ? st.gain.toFixed(1) + ' lbs/day' : null].filter(Boolean).join(' · ') : '';
    qcwSessionEntries.push({ cowNum, weight: weightVal, pending: r.pending, weaning: true, line });
    renderQcwTally();
    showToast(r.pending ? `#${cowNum} saved on this phone, will sync when you have signal` : `#${cowNum}: ${weight} lbs weaning saved`);
    cowNumInput.value = '';
    weightInput.value = '';
    cowNumInput.focus();
  }

  // ---- screens ----
  var CSS_TEXT = `#app #vetPregCheckView, #app #quickCalfWeightView, #app #quickCowWeightView, #app #utilitiesView{padding-left:4px;padding-right:4px;color:#2B2620;}
#vetPregCheckView input, #quickCalfWeightView input, #quickCowWeightView input, #vetPregCheckView select, #quickCalfWeightView select, #quickCowWeightView select{font-family:Arial,sans-serif;background:#F7F2E6;border:2px solid #2B2620;color:#2B2620;padding:10px 12px;font-size:16px;border-radius:10px;width:100%;min-width:0;box-sizing:border-box;}
#vetPregCheckView input[type="checkbox"], #quickCalfWeightView input[type="checkbox"], #quickCowWeightView input[type="checkbox"]{border-radius:3px;}
#vetPregCheckView input.rc-check, #quickCalfWeightView input.rc-check, #quickCowWeightView input.rc-check{width:28px;height:26px;padding:0;border:2px solid var(--rc-color);border-radius:3px;background:#fff;}
#vetPregCheckView input.rc-check:checked, #quickCalfWeightView input.rc-check:checked, #quickCowWeightView input.rc-check:checked{background:var(--rc-color);}
#vetPregCheckView input[type="date"], #quickCalfWeightView input[type="date"], #quickCowWeightView input[type="date"]{padding:10px 6px;}
#vetPregCheckView .field input, #quickCalfWeightView .field input, #quickCowWeightView .field input{min-height:46px;line-height:1.25;}
#vetPregCheckView .field input[type="date"], #quickCalfWeightView .field input[type="date"], #quickCowWeightView .field input[type="date"]{-webkit-appearance:none;appearance:none;display:block;text-align:left;padding:10px 12px;}
#vetPregCheckView .field input.rc-check, #quickCalfWeightView .field input.rc-check, #quickCowWeightView .field input.rc-check{min-height:0;}
#vetPregCheckView .field, #quickCalfWeightView .field, #quickCowWeightView .field{margin-bottom:12px;}
#vetPregCheckView .field label, #quickCalfWeightView .field label, #quickCowWeightView .field label{display:block;font-family:Arial,sans-serif;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:5px;}
#vetPregCheckView .row2, #quickCalfWeightView .row2, #quickCowWeightView .row2{display:flex;gap:10px;}
#vetPregCheckView .row2 > div, #quickCalfWeightView .row2 > div, #quickCowWeightView .row2 > div{flex:1;min-width:0;}
#vetPregCheckView .banner, #quickCalfWeightView .banner, #quickCowWeightView .banner{font-family:Arial,sans-serif;font-size:12px;background:#f4d9d5;border:2px solid var(--barn); color:var(--barn);padding:10px 12px;border-radius:2px;margin-bottom:14px;line-height:1.5;}
#vetPregCheckView .banner-note, #quickCalfWeightView .banner-note, #quickCowWeightView .banner-note{background:#fbeecb;border-color:var(--tag);color:#6b4e12;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
#vetPregCheckView .modal-title, #quickCalfWeightView .modal-title, #quickCowWeightView .modal-title{font-size:22px;font-weight:700;margin:0 0 16px;font-family:Arial,sans-serif;color:#2B2620;}`;
  (function(){ var st = document.createElement('style'); st.textContent = CSS_TEXT; document.head.appendChild(st); })();
  function el(id){ return document.getElementById(id); }
  function home(id){ el(id).addEventListener('click', function(){ Lite.show('home'); }); }
  // show the phone's saved lists right away, then bring in anything older than a minute
  function open(root, title, html){
    Lite.addStyles(); S.addFormStyles();
    Lite.setSubtitle(title);
    root.innerHTML = html;
    Lite.ensureCowData();
  }
  var MENU_HTML = `<div class="view" id="utilitiesView">
    <button class="btn btn-outline btn-full" id="utilitiesHomeBtn" style="padding:14px 16px;font-size:16px;margin-bottom:24px;"><span style="font-size:26px;">🏠</span>&nbsp;&nbsp;Home</button>

    <div class="section-label" style="font-size:22px;letter-spacing:.02em;">Data</div>
    <button class="btn btn-nav-tool btn-full" id="exportEverythingBtn" style="padding:12px 14px;font-size:15px;margin-bottom:8px;"><span style="font-size:20px;">📦</span>&nbsp;&nbsp;Export</button>
    <button class="btn btn-nav-tool btn-full" id="importDataBtn" style="padding:12px 14px;font-size:15px;margin-bottom:8px;"><span style="font-size:20px;">📥</span>&nbsp;&nbsp;Import</button>
    <button class="btn btn-nav-tool btn-full" id="settingsBtn" style="padding:12px 14px;font-size:15px;margin-bottom:8px;"><span style="font-size:20px;">⚙️</span>&nbsp;&nbsp;Settings</button>
    <button class="btn btn-nav-tool btn-full" id="updateEpdBtn" style="padding:12px 14px;font-size:15px;margin-bottom:8px;"><span style="font-size:20px;">🧬</span>&nbsp;&nbsp;Update EPDs</button>

    <div class="section-label" style="font-size:22px;letter-spacing:.02em;">Herd Tools</div>
    <button class="btn btn-nav-tool btn-full" id="vetPregCheckBtn" style="padding:12px 14px;font-size:15px;margin-bottom:8px;"><span style="font-size:20px;">🩺</span>&nbsp;&nbsp;Vet Preg Check</button>
    <button class="btn btn-nav-tool btn-full" id="quickCalfWeightBtn" style="padding:12px 14px;font-size:15px;margin-bottom:8px;"><span style="font-size:20px;">⚖️</span>&nbsp;&nbsp;Quick Calf Weight</button>
    <button class="btn btn-nav-tool btn-full" id="quickCowWeightBtn" style="padding:12px 14px;font-size:15px;margin-bottom:12px;"><span style="font-size:20px;">⚖️</span>&nbsp;&nbsp;Quick Cow Weight</button>

    <div class="section-label" style="font-size:22px;letter-spacing:.02em;">Reference Lists</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">
      <button class="btn" id="manageBullsBtn" style="background:#fff;border:1.5px solid #2E88C4;color:#0C5A8E;display:flex;align-items:center;gap:8px;text-align:left;padding:10px 10px;font-size:12px;"><span style="font-size:20px;">🐂</span>Breed Lists</button>
      <button class="btn" id="manageHayingFieldsBtn" style="background:#fff;border:1.5px solid #2E88C4;color:#0C5A8E;display:flex;align-items:center;gap:8px;text-align:left;padding:10px 10px;font-size:12px;"><span style="font-size:20px;">🌾</span>Haying Fields</button>
      <button class="btn" id="manageMedsBtn" style="background:#fff;border:1.5px solid #2E88C4;color:#0C5A8E;display:flex;align-items:center;gap:8px;text-align:left;padding:10px 10px;font-size:12px;"><span style="font-size:20px;">💊</span>Meds</button>
      <button class="btn" id="manageLocationsBtn" style="background:#fff;border:1.5px solid #2E88C4;color:#0C5A8E;display:flex;align-items:center;gap:8px;text-align:left;padding:10px 10px;font-size:12px;"><span style="font-size:20px;">📍</span>Locations</button>
      <button class="btn" id="manageOwnersBtn" style="background:#fff;border:1.5px solid #2E88C4;color:#0C5A8E;display:flex;align-items:center;gap:8px;text-align:left;padding:10px 10px;font-size:12px;"><span style="font-size:20px;">👤</span>Owners</button>
      <button class="btn" id="manageBuyersBtn" style="background:#fff;border:1.5px solid #2E88C4;color:#0C5A8E;display:flex;align-items:center;gap:8px;text-align:left;padding:10px 10px;font-size:12px;"><span style="font-size:20px;">🤝</span>Buyers</button>
      <button class="btn" id="manageGroupsBtn" style="background:#fff;border:1.5px solid #2E88C4;color:#0C5A8E;display:flex;align-items:center;gap:8px;text-align:left;padding:10px 10px;font-size:12px;"><span style="font-size:20px;">🐮</span>Groups</button>
      <button class="btn" id="manageReasonsBtn" style="background:#fff;border:1.5px solid #2E88C4;color:#0C5A8E;display:flex;align-items:center;gap:8px;text-align:left;padding:10px 10px;font-size:12px;"><span style="font-size:20px;">📋</span>Reasons</button>
      <button class="btn" id="manageCustomAIBtn" style="background:#fff;border:1.5px solid #2E88C4;color:#0C5A8E;display:flex;align-items:center;gap:8px;text-align:left;padding:10px 10px;font-size:12px;"><span style="font-size:20px;">🧪</span>Custom AI</button>
    </div>

    <div class="section-label" style="font-size:22px;letter-spacing:.02em;">Records</div>
    <button class="btn btn-outline btn-full" id="recentlyDeletedBtn" style="text-align:left;display:flex;align-items:center;gap:10px;padding:11px 14px;font-size:14px;margin-bottom:12px;"><span style="font-size:18px;">🗑️</span>Recently Deleted</button>

    <div class="section-label" style="font-size:22px;letter-spacing:.02em;">Help</div>
    <button class="btn btn-outline btn-full" id="textListEntryBtn" style="padding:11px 14px;font-size:14px;margin-bottom:8px;"><span style="font-size:18px;">✉️</span>&nbsp;&nbsp;Text a List</button>
    <button class="btn btn-outline btn-full" id="appInfoBtn" style="padding:11px 14px;font-size:14px;"><span style="font-size:18px;">📄</span>&nbsp;&nbsp;App Info / Handoff Guide</button>
  </div>
`;
  // parts that open a pop-up are fetched when tapped
  function withPart(key, label, run){
    var view = el('utilitiesView');
    if(!Lite[key]) showToast('Opening ' + label + '\u2026');
    Lite.loadExtra(key).then(function(){ if(view.isConnected && !document.querySelector('.modal-backdrop')) run(Lite[key]); })
      .catch(function(){ showToast(label + ' could not be loaded. Check your signal and try again.'); });
  }
  Lite.register('utilities', function(root){
    Lite.addStyles(); S.addFormStyles();
    Lite.setSubtitle('Utilities');
    root.innerHTML = MENU_HTML;
    home('utilitiesHomeBtn');
    var on = function(id, run){ el(id).addEventListener('click', run); };
    [['vetPregCheckBtn','vetPreg'],['quickCalfWeightBtn','qcWeight'],['quickCowWeightBtn','qcowWeight'],['importDataBtn','importData'],
     ['manageBullsBtn','manageBulls'],['manageMedsBtn','manageMeds'],['manageLocationsBtn','manageLocations'],['manageOwnersBtn','manageOwners'],
     ['manageGroupsBtn','manageGroups'],['manageHayingFieldsBtn','manageHayingFields'],['manageCustomAIBtn','manageCustomAI'],['appInfoBtn','appInfo'],['manageReasonsBtn','manageReasons'],['recentlyDeletedBtn','recentlyDeleted']
    ].forEach(function(p){ on(p[0], function(){ Lite.show(p[1]); }); });
    on('exportEverythingBtn', function(){ withPart('tools', 'Export', function(t){ t.exportAll(); }); });
    on('updateEpdBtn', function(){ withPart('tools', 'Update EPDs', function(t){ t.epd(); }); });
    on('textListEntryBtn', function(){ withPart('tools', 'Text a List', function(t){ t.textList(); }); });
    on('settingsBtn', function(){ withPart('settings', 'Settings', function(t){ t.open(); }); });
    on('manageBuyersBtn', function(){ withPart('lists', 'Buyers', function(l){ l.buyers(); }); });
  });
  Lite.register('vetPreg', function(root){
    open(root, 'Vet Preg Check', `<div class="view" id="vetPregCheckView">
    <button class="btn btn-outline btn-full" id="vetPregCheckHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:6px;">Vet Preg Check</div>
    <div class="banner banner-note" style="display:block;margin-bottom:14px;">Updates each cow's most recent breeding record. Only overrides her due date if the vet's number points to a date more than 10 days off.</div>
    <div class="row2">
      <div class="field">
        <label>Cow #</label>
        <input type="text" id="vetPregCowNum" placeholder="e.g. 214" autocomplete="off"/>
      </div>
      <div class="field">
        <label>Days Along</label>
        <input type="number" id="vetPregDaysAlong" min="0" placeholder="e.g. 60"/>
      </div>
    </div>
    <div class="field" style="margin-bottom:14px;">
      <label>Method (optional)</label>
      <input type="hidden" id="vetPregMethod" value=""/>
      <div style="display:flex;gap:22px;flex-wrap:wrap;align-items:center;">
        <label style="display:flex;align-items:center;gap:8px;font-family:Arial,sans-serif;font-size:14px;color:#0C5A8E;font-weight:700;cursor:pointer;"><input type="checkbox" class="rc-check vet-preg-method-check" data-method="AI" style="--rc-color:#0274BA;"/>AI</label>
        <label style="display:flex;align-items:center;gap:8px;font-family:Arial,sans-serif;font-size:14px;color:#0C5A8E;font-weight:700;cursor:pointer;"><input type="checkbox" class="rc-check vet-preg-method-check" data-method="ET" style="--rc-color:#0274BA;"/>ET</label>
        <label style="display:flex;align-items:center;gap:8px;font-family:Arial,sans-serif;font-size:14px;color:#0C5A8E;font-weight:700;cursor:pointer;"><input type="checkbox" class="rc-check vet-preg-method-check" data-method="BB" style="--rc-color:#0274BA;"/>BB (Bull Bred)</label>
      </div>
      <div style="font-family:Arial,sans-serif;font-size:11px;color:#8a8163;margin-top:4px;">If AI or ET, Days Along fills in automatically from the recorded breed date — the breed date is trusted as exact either way.</div>
    </div>
    <div style="display:flex;gap:8px;margin-bottom:20px;">
      <button class="btn btn-barn" id="vetPregSaveBtn" style="flex:1;">Save &amp; Next</button>
      <button class="btn btn-outline" id="vetPregOpenBtn" style="flex:1;border-color:#3F1D4D;color:#3F1D4D;">Mark Open</button>
    </div>
    <div class="section-label" style="margin-top:0;">This Session</div>
    <div id="vetPregTallyList"></div>
    <div id="vetPregEmptyState" class="empty hidden">No entries logged yet this session.</div>
  </div>
`);
    home('vetPregCheckHomeBtn');
    setVetPregMethod('');
    vetPregSessionEntries = [];
    renderVetPregTally();
    el('vetPregSaveBtn').addEventListener('click', saveVetPregCheckEntry);
    document.querySelectorAll('.vet-preg-method-check').forEach(function(cb){
      cb.addEventListener('change', function(){ setVetPregMethod(cb.checked ? cb.dataset.method : ''); autoFillVetPregDaysAlong(); });
    });
    el('vetPregCowNum').addEventListener('blur', autoFillVetPregDaysAlong);
    el('vetPregOpenBtn').addEventListener('click', markVetPregOpenEntry);
    el('vetPregDaysAlong').addEventListener('keydown', function(e){ if(e.key === 'Enter') saveVetPregCheckEntry(); });
  });
  Lite.register('qcWeight', function(root){
    open(root, 'Quick Calf Weight', `<div class="view" id="quickCalfWeightView">
    <button class="btn btn-outline btn-full" id="quickCalfWeightHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:6px;">Quick Calf Weight</div>
    <div class="banner banner-note" style="display:block;margin-bottom:14px;">Adds a weight to that calf's record using her mother's number — no need to open her profile.</div>
    <button class="btn btn-outline btn-full" id="qcwWeaningToggle" aria-pressed="false" style="height:46px;margin-bottom:10px;">Weaning day: OFF</button>
    <div id="qcwWeaningBox" class="hidden" style="margin-bottom:10px;">
      <div class="banner banner-note" style="display:block;margin-bottom:10px;">Weaning day is on. Each weight goes into that calf's weaning weight and date, not the regular weight list.</div>
      <div class="field">
        <label>Weaning date</label>
        <input type="date" id="qcwWeaningDate"/>
      </div>
    </div>
    <div class="row2">
      <div class="field">
        <label>Cow # (mother)</label>
        <input type="text" id="qcwCowNum" placeholder="e.g. 214" autocomplete="off"/>
      </div>
      <div class="field">
        <label>Weight (lbs)</label>
        <input type="number" id="qcwWeight" step="0.1" min="0" placeholder="e.g. 550"/>
      </div>
    </div>
    <div style="margin-bottom:20px;">
      <button class="btn btn-barn btn-full" id="qcwSaveBtn">Save &amp; Next</button>
    </div>
    <div class="section-label" style="margin-top:0;">This Session</div>
    <div id="qcwTallyList"></div>
    <div id="qcwEmptyState" class="empty hidden">No entries logged yet this session.</div>
  </div>
`);
    home('quickCalfWeightHomeBtn');
    qcwSessionEntries = [];
    renderQcwTally();
    setQcwWeaning(false);   // always starts OFF, so a weight is never saved as a weaning weight by accident
    el('qcwSaveBtn').addEventListener('click', function(){ if(qcwWeaningOn) saveQcwWeaning(); else saveQuickCalfWeightEntry(); });
    el('qcwWeaningToggle').addEventListener('click', function(){ setQcwWeaning(!qcwWeaningOn); });
  });
  Lite.register('qcowWeight', function(root){
    open(root, 'Quick Cow Weight', `<div class="view" id="quickCowWeightView">
    <button class="btn btn-outline btn-full" id="quickCowWeightHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:6px;">Quick Cow Weight</div>
    <div class="banner banner-note" style="display:block;margin-bottom:14px;">Adds a weight straight to her own record — no need to open her profile.</div>
    <div class="row2">
      <div class="field">
        <label>Cow #</label>
        <input type="text" id="qcowWCowNum" placeholder="e.g. 214" autocomplete="off"/>
      </div>
      <div class="field">
        <label>Weight (lbs)</label>
        <input type="number" id="qcowWWeight" step="0.1" min="0" placeholder="e.g. 1150"/>
      </div>
    </div>
    <div style="margin-bottom:20px;">
      <button class="btn btn-barn btn-full" id="qcowWSaveBtn">Save &amp; Next</button>
    </div>
    <div class="section-label" style="margin-top:0;">This Session</div>
    <div id="qcowWTallyList"></div>
    <div id="qcowWEmptyState" class="empty hidden">No entries logged yet this session.</div>
  </div>
`);
    home('quickCowWeightHomeBtn');
    qcowWSessionEntries = [];
    renderQcowWTally();
    el('qcowWSaveBtn').addEventListener('click', saveQuickCowWeightEntry);
  });
})();
