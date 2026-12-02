/* CHAmp-Lite extra: Add Cow. NOT loaded at startup.
 * The form and the saves are CHAmp's own code, copied: one cow or several at once, with optional location, owner and group.
 * Like CHAmp, one new cow made with no signal is held on this phone and sent later; adding several at once needs signal. */
(function(){
  'use strict';
  if(Lite.addCow) return;
  var S = Lite.records.shared;
  var D = Lite.data, HEADERS = Lite.HEADERS, makeLocalId = Lite.makeLocalId, queuePendingWrite = Lite.queueWrite;
  function api(path, options){ return Lite.api(path, options); }
  function showToast(m){ Lite.toast(m); }
  function closeModal(){ Lite.closeModal(); }
  function isActiveStatus(c){ return !c.status || c.status === 'Active'; }
  var fieldWithOther = S.fieldWithOther, wireFieldWithOther = S.wireFieldWithOther, valueOf = S.valueOf;
  var addLocationIfNew = S.addLocationIfNew, addOwnerIfNew = S.addOwnerIfNew, addGroupIfNew = S.addGroupIfNew;
  var getLocationOptions = S.getLocationOptions, getOwnerOptions = S.getOwnerOptions, getGroupOptions = S.getGroupOptions;
  Lite.need(['cows', 'locations', 'owners', 'cow_groups']);
  function saveOfflineCache(){ Lite.saveCopy('cows'); }
  function redrawHome(){ document.dispatchEvent(new CustomEvent('lite:bulk')); }
  function openModal(html){
    var m = Lite.openModal(html); m.style.color = '#2B2620';
    var t = m.querySelector('.modal-title'); if(t) t.style.color = '#2B2620';
    return m;
  }
  function openProfile(num){ while(document.querySelector('.modal-backdrop')) Lite.closeModal(); Lite.cowBack = null; Lite.show('cow', { num: num }); }

  function addCowModal(){
    const cows = D.cows;
    const modal = openModal(`
      <div class="modal-title">Add Cow</div>
      <div id="singleAddFields">
        <div class="field">
          <label>Cow / Ear Tag Number</label>
          <input type="text" id="newCowNum" placeholder="e.g. 214 or 214A" autofocus/>
        </div>
      </div>
      <div id="bulkAddFields" class="hidden">
        <div class="field">
          <label>Cow / Ear Tag Numbers</label>
          <textarea id="newCowBulkNums" rows="4" placeholder="e.g. 214, 215, 216 or one per line"></textarea>
        </div>
      </div>
      <a href="#" id="toggleBulkMode" style="display:block;font-family:Arial,sans-serif;font-size:12px;color:var(--barn);text-decoration:underline;margin-bottom:14px;">Add multiple cows at once</a>
      ${fieldWithOther('newCowLot', 'Location (optional)', getLocationOptions(), 'Type location')}
      ${fieldWithOther('newCowOwner', 'Owner (optional)', getOwnerOptions(), 'Type owner name')}
      ${fieldWithOther('newCowGroup', 'Group (optional)', getGroupOptions(), 'Type group name')}
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelAddCow">Cancel</button>
        <button class="btn btn-barn" id="confirmAddCow">Add Cow</button>
      </div>
    `);
    wireFieldWithOther(modal, 'newCowLot');
    wireFieldWithOther(modal, 'newCowOwner');
    wireFieldWithOther(modal, 'newCowGroup');
    modal.querySelector('#cancelAddCow').addEventListener('click', closeModal);

    let bulkMode = false;
    const singleFields = modal.querySelector('#singleAddFields');
    const bulkFields = modal.querySelector('#bulkAddFields');
    const toggleLink = modal.querySelector('#toggleBulkMode');
    const confirmBtn = modal.querySelector('#confirmAddCow');
    toggleLink.addEventListener('click', (e)=>{
      e.preventDefault();
      bulkMode = !bulkMode;
      singleFields.classList.toggle('hidden', bulkMode);
      bulkFields.classList.toggle('hidden', !bulkMode);
      toggleLink.textContent = bulkMode ? 'Switch back to adding one cow' : 'Add multiple cows at once';
      confirmBtn.textContent = bulkMode ? 'Add Cows' : 'Add Cow';
    });

    confirmBtn.addEventListener('click', async ()=>{
      const lot = valueOf(modal, 'newCowLot');
      const owner = valueOf(modal, 'newCowOwner');
      const group = valueOf(modal, 'newCowGroup');
      confirmBtn.disabled = true;
      await addLocationIfNew(lot);
      await addOwnerIfNew(owner);
      await addGroupIfNew(group);

      if(!bulkMode){
        const num = modal.querySelector('#newCowNum').value.trim();
        if(!num){ showToast('Enter a cow number'); confirmBtn.disabled = false; return; }
        const dupCow = cows.find(c=>String(c.number).toLowerCase()===num.toLowerCase());
        if(dupCow){ showToast(isActiveStatus(dupCow) ? 'That cow already exists' : `That cow already exists and is marked ${dupCow.status}`); confirmBtn.disabled = false; return; }
        const cowBody = { number: num, lot: lot||null, owner: owner||null, cow_group: group||null };
        try{
          const inserted = await api('/cows', {
            method:'POST',
            headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
            body: JSON.stringify(cowBody)
          });
          cows.push(inserted[0]);
          saveOfflineCache();
          closeModal();
          showToast(`Cow #${num} added`);
          redrawHome();
          openProfile(num);
        }catch(e){
          if(e && e.isNetworkFailure){
            cows.push(Object.assign({ _pendingSync: true }, cowBody));
            queuePendingWrite({
              localId: makeLocalId('pw'),
              kind: 'insert', table: 'cows', cowNumber: num,
              method: 'POST', path: '/cows',
              body: cowBody
            });
            saveOfflineCache();
            closeModal();
            showToast(`#${num} saved on this phone — will sync when you have signal`);
            redrawHome();
            openProfile(num);
          } else {
            confirmBtn.disabled = false;
            showToast('Could not add cow — try again');
          }
        }
        return;
      }

      // Bulk mode: split on commas, newlines, or spaces; dedupe against existing cows.
      const raw = modal.querySelector('#newCowBulkNums').value;
      const entered = [...new Set(raw.split(/[,\n\s]+/).map(s=>s.trim()).filter(Boolean))];
      if(entered.length === 0){ showToast('Enter at least one cow number'); confirmBtn.disabled = false; return; }
      const existingNums = new Set(cows.map(c=>c.number));
      const toAdd = entered.filter(n=>!existingNums.has(n));
      const skipped = entered.length - toAdd.length;
      if(toAdd.length === 0){ showToast('All of those cows already exist'); confirmBtn.disabled = false; return; }

      try{
        const inserted = await api('/cows', {
          method:'POST',
          headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
          body: JSON.stringify(toAdd.map(num=>({ number: num, lot: lot||null, owner: owner||null, cow_group: group||null })))
        });
        cows.push(...inserted);
        saveOfflineCache();
        closeModal();
        redrawHome();
        showToast(`${inserted.length} cow${inserted.length>1?'s':''} added` + (skipped>0 ? ` (${skipped} already existed)` : ''));
      }catch(e){
        confirmBtn.disabled = false;
        showToast('Could not add cows — try again');
      }
    });
  }

  Lite.addCow = {
    open: function(){
      Lite.addStyles(); S.addFormStyles();
      Lite.ensureCowData();
      addCowModal();
    }
  };
})();
