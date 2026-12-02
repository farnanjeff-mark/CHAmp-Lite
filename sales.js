/* CHAmp-Lite extra: Sale Sheets. NOT loaded at startup (see LITE_EXTRAS in index.html).
 * CHAmp's own code, copied: the list, New / Edit / Delete, the photo of the paper sheet (tap to zoom), and
 * marking animals and calves Sold. Every save needs signal and nothing is held (same as CHAmp). The list is
 * kept on the phone so it can be looked at with no signal. The photo code only comes down with this part. */
(function(){
  'use strict';
  if(Lite.sales) return;
  var S = Lite.records.shared;
  var D = Lite.data, HEADERS = Lite.HEADERS;
  var escapeHtml = Lite.escapeHtml;
  var fmtDate = S.fmtDate, fmtDateShort = S.fmtDateShort, todayLocal = S.todayLocal, calfSexLabel = S.calfSexLabel;
  var SUPABASE_URL = 'https://nuutfigyhjyqhtxotuln.supabase.co';
  var SUPABASE_KEY = HEADERS.apikey;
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

  // CHAmp's look for this screen (scoped so no other Lite screen changes)
  (function(){ var st = document.createElement('style'); st.textContent = '#app #saleSheetsView{padding-left:4px;padding-right:4px;color:#2B2620;}'; document.head.appendChild(st); })();

  // ---- the lists ----
  var NAMES = ['sale_sheets', 'cows', 'calvings'];
  var have = {};
  function sheets(){ return D.sale_sheets || (D.sale_sheets = Lite.blankList()); }
  function cowsL(){ return D.cows || []; }
  function calvingsL(){ return D.calvings || []; }
  function calvingsFor(num){ return calvingsL().filter(function(c){ return c.cow_number === num; }); }
  function keep(){ ['sale_sheets', 'cows', 'calvings'].forEach(function(t){ if(have[t] || t !== 'sale_sheets') Lite.saveCopy(t); }); }
  function use(names){
    Lite.need(names);
    Lite.useSaved(names.filter(function(n){ return !D[n] || D[n].isBlank; })).forEach(function(t){ have[t] = true; });
    return Lite.load(names).then(function(r){ r.live.concat(r.saved).forEach(function(t){ have[t] = true; }); return r; });
  }
  function sortSheets(){
    var a = D.sale_sheets; if(!a) return;
    a.sort(function(x, y){ return (y.sale_date || '').localeCompare(x.sale_date || '') || (y.created_at || '').localeCompare(x.created_at || ''); });
  }
  function money(v){ var n = Number(v); return n.toLocaleString('en-US', { style:'currency', currency:'USD', minimumFractionDigits: (n % 1 === 0 ? 0 : 2) }); }

  function compressImageFile(file, maxDim, quality){
    maxDim = maxDim || 1600;
    quality = quality || 0.8;
    return new Promise(function(resolve, reject){
      var reader = new FileReader();
      reader.onload = function(e){
        var img = new Image();
        img.onload = function(){
          var w = img.width, h = img.height;
          if(w > h && w > maxDim){ h = Math.round(h * (maxDim / w)); w = maxDim; }
          else if(h >= w && h > maxDim){ w = Math.round(w * (maxDim / h)); h = maxDim; }
          var canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          canvas.toBlob(function(blob){
            if(blob) resolve(blob); else reject(new Error('Compression failed'));
          }, 'image/jpeg', quality);
        };
        img.onerror = reject;
        img.src = e.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  function storageHeaders(extra){ return Object.assign({ 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY }, extra || {}); }
  function uploadSheetPhoto(file){
    return compressImageFile(file).then(function(blob){
      var storagePath = 'sale-sheets/' + Date.now() + '.jpg';
      return fetch(SUPABASE_URL + '/storage/v1/object/cow-photos/' + storagePath, { method:'POST', headers: storageHeaders({ 'Content-Type': 'image/jpeg' }), body: blob }).then(function(up){
        if(!up.ok) throw new Error('Photo upload failed');
        return { storagePath: storagePath, photoUrl: SUPABASE_URL + '/storage/v1/object/public/cow-photos/' + storagePath };
      });
    });
  }
  function deleteStored(path){ return fetch(SUPABASE_URL + '/storage/v1/object/cow-photos/' + path, { method:'DELETE', headers: storageHeaders() }); }

  // if a cow has more than one current calf (twins), ask which one sold
  function chooseCalf(candidates, msg){
    return new Promise(function(resolve){
      var modal = openModal(`
        <div class="modal-title">Which calf?</div>
        <div style="font-family:Arial,sans-serif;font-size:13px;color:#6b6350;margin-bottom:12px;">${escapeHtml(msg || 'This cow has more than one current calf. Pick the one that sold.')}</div>
        ${candidates.map(function(c, i){ return `<button class="btn btn-nav-tool btn-full pick-calf" data-i="${i}" style="margin-bottom:8px;">${escapeHtml(calfSexLabel(c.calf_sex))} calf, born ${escapeHtml(fmtDate(c.calving_date))}${c.birth_weight ? ', ' + escapeHtml(String(c.birth_weight)) + ' lbs' : ''}</button>`; }).join('')}
        <div class="modal-actions"><button class="btn btn-outline btn-full" id="pickCalfCancel">Cancel</button></div>
      `);
      var done = false;
      function finish(v){ if(done) return; done = true; closeModal(); resolve(v); }
      modal.querySelectorAll('.pick-calf').forEach(function(b){ b.addEventListener('click', function(){ finish(candidates[Number(b.dataset.i)]); }); });
      modal.querySelector('#pickCalfCancel').addEventListener('click', function(){ finish(null); });
    });
  }

  // ===== Sale Sheets (CHAmp's code) =====
  function saleSheetInfoLines(sh){
    const count = [sh.animal_numbers, sh.cow_numbers].filter(Boolean).join(',').split(',').map(x=>x.trim()).filter(Boolean).length;
    const lines = [];
    if(sh.buyer) lines.push('Buyer: ' + sh.buyer);
    if(sh.sale_barn) lines.push('Sale barn: ' + sh.sale_barn);
    if(sh.total_price != null){
      lines.push('Sale total: ' + money(sh.total_price) + (count ? ' (' + count + ' animal' + (count === 1 ? '' : 's') + ')' : ''));
    }
    if(sh.notes) lines.push(sh.notes);
    return lines;
  }
  function showSaleSheetPhoto(sh){
    if(!sh.photo_url){
      const lines = saleSheetInfoLines(sh);
      const modal = openModal(`
        <div class="modal-title">Sale Sheet · ${escapeHtml(fmtDate(sh.sale_date))}</div>
        ${lines.length ? lines.map(l=>`<div style="font-family:Arial,sans-serif;font-size:15px;margin-bottom:8px;">${escapeHtml(l)}</div>`).join('') : '<p class="empty">No details were saved for this sale.</p>'}
        <div style="font-family:Arial,sans-serif;font-size:12px;color:#6b6350;margin-bottom:12px;">No photo was saved with this sale.</div>
        <div class="modal-actions"><button class="btn btn-outline btn-full" id="saleSheetCardClose">Close</button></div>
      `);
      modal.querySelector('#saleSheetCardClose').addEventListener('click', closeModal);
      return;
    }
    const ov = document.createElement('div');
    ov.id = 'saleSheetZoom';
    ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.94);display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:none;';
    ov.innerHTML = `
      <img id="ssZoomImg" src="${escapeHtml(sh.photo_url)}" alt="Sale sheet" draggable="false" style="max-width:100vw;max-height:100vh;object-fit:contain;transform-origin:center center;user-select:none;-webkit-user-select:none;will-change:transform;"/>
      <div style="position:absolute;top:0;left:0;right:0;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px;background:linear-gradient(rgba(0,0,0,.6),rgba(0,0,0,0));">
        <span style="color:#fff;font-family:Arial,sans-serif;font-size:14px;font-weight:700;">Sale Sheet · ${escapeHtml(fmtDate(sh.sale_date))}</span>
        <button id="ssZoomClose" class="btn btn-nav-tool btn-sm" style="padding:10px 18px;">Close</button>
      </div>
      ${saleSheetInfoLines(sh).length ? `<div style="position:absolute;bottom:40px;left:12px;right:12px;padding:10px 12px;border-radius:10px;background:rgba(0,0,0,.65);color:#fff;font-family:Arial,sans-serif;font-size:13px;line-height:1.4;pointer-events:none;">${saleSheetInfoLines(sh).map(escapeHtml).join('<br>')}</div>` : ''}
      <div style="position:absolute;bottom:14px;left:0;right:0;text-align:center;color:#fff;font-family:Arial,sans-serif;font-size:12px;opacity:.8;pointer-events:none;">Pinch to zoom · drag to move · double-tap to zoom</div>`;
    document.body.appendChild(ov);
    const img = ov.querySelector('#ssZoomImg');
    let scale = 1, tx = 0, ty = 0;
    const MAX = 6;
    function clampPan(){
      const w = img.clientWidth * scale, h = img.clientHeight * scale;
      const maxX = Math.max(0, (w - window.innerWidth) / 2);
      const maxY = Math.max(0, (h - window.innerHeight) / 2);
      tx = Math.min(maxX, Math.max(-maxX, tx));
      ty = Math.min(maxY, Math.max(-maxY, ty));
    }
    function apply(){
      if(scale <= 1){ scale = 1; tx = 0; ty = 0; }
      clampPan();
      img.style.transform = `translate(${tx}px,${ty}px) scale(${scale})`;
    }
    const dist = (a,b)=> Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY);
    let pinch = null, drag = null, lastTap = 0;
    ov.addEventListener('touchstart', (e)=>{
      if(e.target.closest('#ssZoomClose')) return;
      e.preventDefault();
      if(e.touches.length === 2){
        pinch = { d0: dist(e.touches[0], e.touches[1]), s0: scale };
        drag = null;
      } else if(e.touches.length === 1){
        const t = e.touches[0];
        const now = Date.now();
        if(now - lastTap < 300){
          scale = scale > 1 ? 1 : 2.5; tx = 0; ty = 0; apply(); lastTap = 0; return;
        }
        lastTap = now;
        drag = { x: t.clientX, y: t.clientY, tx, ty };
      }
    }, { passive:false });
    ov.addEventListener('touchmove', (e)=>{
      e.preventDefault();
      if(pinch && e.touches.length === 2){
        scale = Math.min(MAX, Math.max(1, pinch.s0 * dist(e.touches[0], e.touches[1]) / pinch.d0));
        apply();
      } else if(drag && e.touches.length === 1 && scale > 1){
        const t = e.touches[0];
        tx = drag.tx + (t.clientX - drag.x);
        ty = drag.ty + (t.clientY - drag.y);
        apply();
      }
    }, { passive:false });
    ov.addEventListener('touchend', (e)=>{
      if(e.touches.length < 2) pinch = null;
      if(e.touches.length === 0) drag = null;
      else if(e.touches.length === 1){ const t = e.touches[0]; drag = { x: t.clientX, y: t.clientY, tx, ty }; }
    });
    ov.addEventListener('wheel', (e)=>{
      e.preventDefault();
      scale = Math.min(MAX, Math.max(1, scale * (e.deltaY < 0 ? 1.15 : 0.87)));
      apply();
    }, { passive:false });
    ov.querySelector('#ssZoomClose').addEventListener('click', ()=> ov.remove());
  }
  function renderSaleSheetsList(){
    const el = document.getElementById('saleSheetsList');
    if(!el) return;
    const list = sheets();
    if(list.length === 0){
      el.innerHTML = '<p class="empty" style="padding:10px 0;">No sale sheets yet. Tap New Sale Sheet to add one.</p>';
      return;
    }
    el.innerHTML = list.map(sh=>{
      const info = [sh.sale_barn, sh.buyer ? 'Buyer: ' + sh.buyer : ''].filter(Boolean).map(escapeHtml).join(' · ');
      return `<div class="record">
        <button class="record-del sale-sheet-del" data-id="${escapeHtml(sh.id)}">&times;</button>
        <button class="record-edit sale-sheet-edit" data-id="${escapeHtml(sh.id)}">&#9998;</button>
        <div class="record-date">${escapeHtml(fmtDate(sh.sale_date))}</div>
        ${info ? `<div class="record-med">${info}</div>` : ''}
        ${sh.total_price != null ? `<div class="record-med" style="color:#3C9142;">Total: ${escapeHtml(money(sh.total_price))}</div>` : ''}
        ${sh.notes ? `<div class="record-notes">${escapeHtml(sh.notes)}</div>` : ''}
        ${sh.animal_numbers ? `<div class="record-reason">Animals sold: ${escapeHtml(sh.animal_numbers)}</div>` : ''}
        ${sh.cow_numbers ? `<div class="record-reason">Mother cows (calves sold): ${escapeHtml(sh.cow_numbers)}</div>` : ''}
        ${sh.photo_url ? `<img class="sale-sheet-thumb" data-id="${escapeHtml(sh.id)}" src="${escapeHtml(sh.photo_url)}" alt="Sale sheet" style="width:100%;max-height:220px;object-fit:cover;border-radius:10px;border:2px solid var(--ink);margin-top:10px;cursor:pointer;"/>` : ''}
      </div>`;
    }).join('');
    el.querySelectorAll('.sale-sheet-thumb').forEach(img=> img.addEventListener('click', ()=>{
      const sh = sheets().find(x=>x.id === img.dataset.id);
      if(sh) showSaleSheetPhoto(sh);
    }));
    el.querySelectorAll('.sale-sheet-del').forEach(b=> b.addEventListener('click', ()=> deleteSaleSheet(b.dataset.id)));
    el.querySelectorAll('.sale-sheet-edit').forEach(b=> b.addEventListener('click', ()=> editSaleSheetModal(b.dataset.id)));
  }
  async function deleteSaleSheet(id){
    const sh = sheets().find(x=>x.id === id);
    if(!sh) return;
    if(!confirm('Delete this sale sheet and its photo? Calves already marked Sold will stay marked Sold.')) return;
    try{
      if(sh.storage_path){ await deleteStored(sh.storage_path); }
      await api('/sale_sheets?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      D.sale_sheets = sheets().filter(x=>x.id !== id);
      D.calvings = calvingsL().map(c=> c.sale_sheet_id === id ? Object.assign({}, c, { sale_sheet_id: null }) : c);
      keep();
      renderSaleSheetsList();
      showToast('Sale sheet deleted');
    }catch(e){
      console.error(e);
      showToast('Could not delete — check your signal and try again');
    }
  }
  function parseNumberList(raw){
    const seen = new Set();
    return String(raw || '').split(/[\s,;]+/).map(n=>n.trim()).filter(Boolean).filter(n=>{ const k = n.toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true; });
  }
  function editSaleSheetModal(id){
    const sh = sheets().find(x=>x.id === id);
    if(!sh) return;
    const modal = openModal(`
      <div class="modal-title">Edit Sale Sheet</div>
      <div class="field"><label>Sale Date</label><input type="date" id="esDate" value="${escapeHtml(sh.sale_date || '')}"/></div>
      <div class="field"><label>Sale Barn (optional)</label><input type="text" id="esBarn" value="${escapeHtml(sh.sale_barn || '')}"/></div>
      <div class="field"><label>Buyer (optional)</label><input type="text" id="esBuyer" value="${escapeHtml(sh.buyer || '')}"/></div>
      <div class="field"><label>What Was Sold (note)</label><textarea id="esNotes" rows="3">${escapeHtml(sh.notes || '')}</textarea></div>
      <div class="field"><label>Total Price for This Sale ($)</label><input type="number" id="esPrice" inputmode="decimal" step="0.01" min="0" value="${sh.total_price != null ? escapeHtml(String(sh.total_price)) : ''}"/></div>
      <div class="field"><label>Photo of Sale Sheet</label>
        <input type="file" id="esPhoto" accept="image/*" style="display:none;"/>
        <button type="button" class="btn btn-nav-tool btn-full" id="esPhotoBtn" style="padding:12px 14px;font-size:15px;">📷 ${sh.photo_url ? 'Retake' : 'Take Photo'}</button>
        <img id="esPhotoPreview" alt="Sale sheet" ${sh.photo_url ? `src="${escapeHtml(sh.photo_url)}"` : ''} style="display:${sh.photo_url ? 'block' : 'none'};width:100%;max-height:220px;object-fit:cover;border-radius:10px;border:2px solid var(--ink);margin-top:10px;"/>
      </div>
      <div class="field"><label>Animals Sold by Their Own Number (heifers, cows, bulls)</label>
        <textarea id="esAnimals" rows="2">${escapeHtml(sh.animal_numbers || '')}</textarea>
      </div>
      <div class="field"><label>Mother Cow Numbers Whose Calves Sold</label>
        <textarea id="esMothers" rows="3">${escapeHtml(sh.cow_numbers || '')}</textarea>
      </div>
      <div style="font-family:Arial,sans-serif;font-size:12px;color:#6b6350;margin-bottom:12px;">Changing the date or buyer also updates every animal and calf on this sale. Taking a number off the list asks what to do with that animal. You need phone signal to save.</div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="esCancel">Cancel</button>
        <button class="btn btn-pasture" id="esSave">Save</button>
      </div>
    `, { confirmBeforeClose:true, confirmMessage:'Discard your changes?' });
    modal.querySelector('#esCancel').addEventListener('click', closeModal);
    const photoInput = modal.querySelector('#esPhoto');
    const photoBtn = modal.querySelector('#esPhotoBtn');
    const photoPrev = modal.querySelector('#esPhotoPreview');
    photoBtn.addEventListener('click', ()=> photoInput.click());
    photoInput.addEventListener('change', ()=>{
      const f = photoInput.files[0];
      if(!f) return;
      photoPrev.src = URL.createObjectURL(f);
      photoPrev.style.display = 'block';
      photoBtn.innerHTML = '📷 Retake';
    });
    modal.querySelector('#esSave').addEventListener('click', async ()=>{
      const date = modal.querySelector('#esDate').value;
      const barn = modal.querySelector('#esBarn').value.trim();
      const buyer = modal.querySelector('#esBuyer').value.trim();
      const notes = modal.querySelector('#esNotes').value.trim();
      const pr = modal.querySelector('#esPrice').value.trim();
      const price = pr === '' ? null : Number(pr);
      const newFile = photoInput.files[0];
      if(!date){ showToast('Pick the sale date'); return; }
      if(price !== null && (isNaN(price) || price < 0)){ showToast('Enter the price as a number'); return; }
      const lc = v=> String(v).toLowerCase();
      const cows = cowsL(), calvings = calvingsL();
      const animalNums = parseNumberList(modal.querySelector('#esAnimals').value);
      const motherNums = parseNumberList(modal.querySelector('#esMothers').value);

      // 1. Check every number first
      const animalCows = [], missingA = [];
      animalNums.forEach(n=>{ const c = cows.find(x=> lc(x.number) === lc(n)); if(c) animalCows.push(c); else missingA.push(n); });
      const motherCows = [], missingM = [];
      motherNums.forEach(n=>{ const c = cows.find(x=> lc(x.number) === lc(n)); if(c) motherCows.push(c); else missingM.push(n); });
      if(missingA.length || missingM.length){
        alert('These numbers are not in your herd: ' + missingA.concat(missingM).join(', ') + '\n\nNothing was saved. Fix the numbers and tap Save again.');
        return;
      }

      // 2. Work out what was added and what was removed
      const linkedAnimals = cows.filter(c=> c.sale_sheet_id === id);
      const linkedCalves = calvings.filter(c=> c.sale_sheet_id === id);
      const keptAnimalNums = new Set(animalCows.map(c=>lc(c.number)));
      const keptMotherNums = new Set(motherCows.map(c=>lc(c.number)));
      const removedAnimals = linkedAnimals.filter(c=> !keptAnimalNums.has(lc(c.number)));
      const removedCalves = linkedCalves.filter(c=> !keptMotherNums.has(lc(c.cow_number)));
      const addedAnimals = animalCows.filter(c=> c.sale_sheet_id !== id);
      const addedMothers = motherCows.filter(c=> !linkedCalves.some(cv=> lc(cv.cow_number) === lc(c.number)));

      for(const a of addedAnimals){
        if(a.status === 'Sold' && !confirm(`#${a.number} is already marked Sold. Update it with this sale?`)) return;
        if(a.status === 'Deceased' && !confirm(`#${a.number} is marked Deceased. Change it to Sold?`)) return;
      }
      const addedCalfPlan = [];
      for(const cow of addedMothers){
        const all = calvingsFor(cow.number).filter(c=>!c.promoted_to_cow_number).sort((x,y)=> y.calving_date.localeCompare(x.calving_date));
        const active = all.filter(c=>!c.calf_outcome);
        if(all.length === 0){ alert(`#${cow.number} has no calf on file.\n\nNothing was saved. Remove that number and tap Save again.`); return; }
        let calving = null;
        if(active.length === 1) calving = active[0];
        else if(active.length > 1){
          calving = await chooseCalf(active, `#${cow.number} has more than one current calf. Pick the one that sold.`);
          if(!calving) return;
        } else {
          const last = all[0];
          const what = last.calf_outcome === 'sold' ? 'already marked Sold' : last.calf_outcome === 'died' ? 'marked Died' : `marked "${last.calf_outcome}"`;
          if(!confirm(`#${cow.number}'s calf is ${what}. Change it to Sold on ${fmtDateShort(date)}?`)) return;
          calving = last;
        }
        addedCalfPlan.push(calving);
      }
      const revertAnimals = {}, revertCalves = {};
      for(const a of removedAnimals) revertAnimals[a.number] = confirm(`Taking #${a.number} off this sale.\n\nPut #${a.number} back to Active? (OK = yes, Cancel = leave it marked Sold)`);
      for(const cv of removedCalves) revertCalves[cv.id] = confirm(`Taking #${cv.cow_number}'s calf off this sale.\n\nPut that calf back to Still Active? (OK = yes, Cancel = leave it marked Sold)`);

      const btn = modal.querySelector('#esSave');
      btn.disabled = true;
      btn.textContent = 'Saving…';
      try{
        const hdr = Object.assign({}, HEADERS, {'Prefer':'return=representation'});
        const patch = (path, body)=> api(path, { method:'PATCH', headers: hdr, body: JSON.stringify(body) });
        // 3. New photo
        let storagePath = sh.storage_path, photoUrl = sh.photo_url, oldPath = null;
        if(newFile){
          const up = await uploadSheetPhoto(newFile);
          storagePath = up.storagePath; photoUrl = up.photoUrl;
          oldPath = sh.storage_path;
        }
        // 4. Save the sheet
        const upd = await patch('/sale_sheets?id=eq.' + encodeURIComponent(id), {
          sale_date: date, sale_barn: barn || null, buyer: buyer || null, notes: notes || null, total_price: price,
          storage_path: storagePath, photo_url: photoUrl,
          animal_numbers: animalCows.map(c=>c.number).join(', ') || null,
          cow_numbers: motherCows.map(c=>c.number).join(', ') || null
        });
        const si = sheets().findIndex(x=>x.id === id);
        if(si !== -1 && upd && upd[0]) sheets()[si] = upd[0];
        const failed = [];
        const setCow = u=>{ const k = cowsL().findIndex(c=>c.number === u.number); if(k !== -1) cowsL()[k] = u; };
        const setCalf = u=>{ const k = calvingsL().findIndex(c=>c.id === u.id); if(k !== -1) calvingsL()[k] = u; };
        // 5. Removed
        for(const a of removedAnimals){
          try{
            const body = revertAnimals[a.number] ? { status:'Active', sold_date:null, sold_to:null, sale_sheet_id:null } : { sale_sheet_id:null };
            const u = await patch('/cows?number=eq.' + encodeURIComponent(a.number), body);
            if(u && u[0]) setCow(u[0]);
          }catch(e){ failed.push(a.number); }
        }
        for(const cv of removedCalves){
          try{
            const body = revertCalves[cv.id] ? { calf_outcome:null, sold_date:null, sold_to:null, sale_sheet_id:null } : { sale_sheet_id:null };
            const u = await patch('/calvings?id=eq.' + encodeURIComponent(cv.id), body);
            if(u && u[0]) setCalf(u[0]);
          }catch(e){ failed.push(cv.cow_number); }
        }
        // 6. Added
        for(const a of addedAnimals){
          try{
            const u = await patch('/cows?number=eq.' + encodeURIComponent(a.number), { status:'Sold', sold_date:date, sold_to: buyer || null, sale_sheet_id:id });
            if(u && u[0]) setCow(u[0]);
          }catch(e){ failed.push(a.number); }
        }
        for(const cv of addedCalfPlan){
          try{
            const u = await patch('/calvings?id=eq.' + encodeURIComponent(cv.id), { calf_outcome:'sold', to_sell:false, held_over:false, sold_date:date, sold_to: buyer || null, sale_sheet_id:id });
            if(u && u[0]) setCalf(u[0]);
          }catch(e){ failed.push(cv.cow_number); }
        }
        // 7. Date and buyer on everything still on this sale
        const common = { sold_date:date, sold_to: buyer || null };
        try{ (await patch('/calvings?sale_sheet_id=eq.' + encodeURIComponent(id), common) || []).forEach(setCalf); }catch(e){ failed.push('dates'); }
        try{ (await patch('/cows?sale_sheet_id=eq.' + encodeURIComponent(id), common) || []).forEach(setCow); }catch(e){ failed.push('dates'); }
        // 8. Old photo goes away
        if(oldPath){ try{ await deleteStored(oldPath); }catch(e){} }
        sortSheets();
        keep();
        closeModal();
        renderSaleSheetsList();
        if(failed.length) alert('The sale sheet was saved, but these could not be updated: ' + failed.join(', ') + '\n\nCheck your signal, then open Edit and save again.');
        else showToast('Sale sheet updated');
      }catch(e){
        console.error(e);
        btn.disabled = false;
        btn.textContent = 'Save';
        showToast('Could not save — check your signal and try again');
      }
    });
  }
  function saleSheetModal(){
    const modal = openModal(`
      <div class="modal-title">New Sale Sheet</div>
      <div class="field"><label>Sale Date</label><input type="date" id="ssDate" value="${todayLocal()}"/></div>
      <div class="field"><label>Sale Barn (optional)</label><input type="text" id="ssBarn" placeholder="Sale barn name"/></div>
      <div class="field"><label>Buyer (optional)</label><input type="text" id="ssBuyer" placeholder="Who bought them"/></div>
      <div class="field"><label>What Was Sold (note)</label><textarea id="ssNotes" rows="3" placeholder="Example: 4 bred heifers"></textarea></div>
      <div class="field"><label>Total Price for This Sale ($)</label><input type="number" id="ssPrice" inputmode="decimal" step="0.01" min="0" placeholder="Example: 18000"/></div>
      <div class="field"><label>Photo of Sale Sheet</label>
        <input type="file" id="ssPhoto" accept="image/*" style="display:none;"/>
        <button type="button" class="btn btn-nav-tool btn-full" id="ssPhotoBtn" style="padding:12px 14px;font-size:15px;">📷 Take Photo</button>
        <img id="ssPhotoPreview" alt="Sale sheet preview" style="display:none;width:100%;max-height:220px;object-fit:cover;border-radius:10px;border:2px solid var(--ink);margin-top:10px;"/>
      </div>
      <div class="field"><label>Animals Sold by Their Own Number (heifers, cows, bulls)</label>
        <textarea id="ssAnimals" rows="2" placeholder="Example: 301, 302, 303"></textarea>
      </div>
      <div class="field"><label>Mother Cow Numbers Whose Calves Sold</label>
        <textarea id="ssNumbers" rows="3" placeholder="Example: 214, 215, 216"></textarea>
      </div>
      <div style="font-family:Arial,sans-serif;font-size:12px;color:#6b6350;margin-bottom:12px;">Animals listed are marked Sold. Each mother cow listed has her calf marked Sold on her profile. You need phone signal to save.</div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="ssCancel">Cancel</button>
        <button class="btn btn-pasture" id="ssSave">Save</button>
      </div>
    `, { confirmBeforeClose:true, confirmMessage:'Discard this sale sheet?' });
    modal.querySelector('#ssCancel').addEventListener('click', closeModal);
    const ssPhotoInput = modal.querySelector('#ssPhoto');
    const ssPhotoBtn = modal.querySelector('#ssPhotoBtn');
    const ssPhotoPreview = modal.querySelector('#ssPhotoPreview');
    ssPhotoBtn.addEventListener('click', ()=> ssPhotoInput.click());
    ssPhotoInput.addEventListener('change', ()=>{
      const f = ssPhotoInput.files[0];
      if(!f) return;
      ssPhotoPreview.src = URL.createObjectURL(f);
      ssPhotoPreview.style.display = 'block';
      ssPhotoBtn.innerHTML = '📷 Retake';
    });
    modal.querySelector('#ssSave').addEventListener('click', ()=> saveSaleSheet(modal));
  }
  async function saveSaleSheet(modal){
    const date = modal.querySelector('#ssDate').value;
    const barn = modal.querySelector('#ssBarn').value.trim();
    const buyer = modal.querySelector('#ssBuyer').value.trim();
    const file = modal.querySelector('#ssPhoto').files[0];
    const notes = modal.querySelector('#ssNotes').value.trim();
    const priceRaw = modal.querySelector('#ssPrice').value.trim();
    const price = priceRaw === '' ? null : Number(priceRaw);
    if(price !== null && (isNaN(price) || price < 0)){ showToast('Enter the price as a number'); return; }
    const raw = modal.querySelector('#ssNumbers').value;
    if(!date){ showToast('Pick the sale date'); return; }
    const cows = cowsL();
    const nums = parseNumberList(raw);
    const animalNums = parseNumberList(modal.querySelector('#ssAnimals').value);
    if(!file && nums.length === 0 && animalNums.length === 0){ showToast('Add a photo or at least one number'); return; }
    const animals = [];
    const missingA = [];
    animalNums.forEach(n=>{
      const cow = cows.find(c=> String(c.number).toLowerCase() === n.toLowerCase());
      if(cow) animals.push(cow); else missingA.push(n);
    });
    if(missingA.length){
      alert('These animal numbers are not in your herd: ' + missingA.join(', ') + '\n\nNothing was saved. Fix the numbers and tap Save again.');
      return;
    }
    for(const a of animals){
      if(a.status === 'Sold' && !confirm(`#${a.number} is already marked Sold. Update it with this sale (${fmtDateShort(date)}${buyer ? ' to ' + buyer : ''})?`)) return;
      if(a.status === 'Deceased' && !confirm(`#${a.number} is marked Deceased. Change it to Sold?`)) return;
    }

    // 1. Check every number BEFORE saving anything
    const found = [];
    const missing = [];
    nums.forEach(n=>{
      const cow = cows.find(c=> String(c.number).toLowerCase() === n.toLowerCase());
      if(cow) found.push(cow); else missing.push(n);
    });
    if(missing.length){
      alert('These numbers are not in your herd: ' + missing.join(', ') + '\n\nNothing was saved. Fix the numbers and tap Save again.');
      return;
    }

    // 2. Decide which calf for each cow (asking when needed)
    const plan = [];
    const problems = [];
    for(const cow of found){
      const all = calvingsFor(cow.number).filter(c=>!c.promoted_to_cow_number).sort((a,b)=> b.calving_date.localeCompare(a.calving_date));
      const active = all.filter(c=>!c.calf_outcome);
      if(all.length === 0){ problems.push(`#${cow.number} has no calf on file`); continue; }
      let calving = null;
      if(active.length === 1) calving = active[0];
      else if(active.length > 1){
        calving = await chooseCalf(active, `#${cow.number} has more than one current calf. Pick the one that sold.`);
        if(!calving) return; // cancelled — nothing saved
      } else {
        const last = all[0];
        const what = last.calf_outcome === 'sold' ? 'already marked Sold' : last.calf_outcome === 'died' ? 'marked Died' : `marked "${last.calf_outcome}"`;
        if(!confirm(`#${cow.number}'s calf is ${what}. Change it to Sold on ${fmtDateShort(date)}?`)) return;
        calving = last;
      }
      plan.push({ cow, calving });
    }
    if(problems.length){
      alert('Cannot save yet:\n' + problems.join('\n') + '\n\nNothing was saved. Remove those numbers and tap Save again.');
      return;
    }

    const btn = modal.querySelector('#ssSave');
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try{
      // 3. Upload photo
      let storagePath = null, photoUrl = null;
      if(file){
        const up = await uploadSheetPhoto(file);
        storagePath = up.storagePath; photoUrl = up.photoUrl;
      }
      // 4. Save the sheet
      const inserted = await api('/sale_sheets', {
        method:'POST',
        headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
        body: JSON.stringify({
          sale_date: date, sale_barn: barn || null, buyer: buyer || null,
          storage_path: storagePath, photo_url: photoUrl,
          cow_numbers: found.map(c=>c.number).join(', ') || null,
          animal_numbers: animals.map(c=>c.number).join(', ') || null,
          total_price: price,
          notes: notes || null
        })
      });
      const sheet = inserted[0];
      sheets().unshift(sheet);
      sortSheets();
      // 5. Mark each calf sold
      const failed = [];
      for(const item of plan){
        try{
          const body = { calf_outcome:'sold', to_sell:false, held_over:false, sold_date:date, sold_to: buyer || null, sale_sheet_id: sheet.id };
          const upd = await api('/calvings?id=eq.' + encodeURIComponent(item.calving.id), {
            method:'PATCH',
            headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
            body: JSON.stringify(body)
          });
          const idx = calvingsL().findIndex(c=>c.id === item.calving.id);
          if(idx !== -1 && upd && upd[0]) calvingsL()[idx] = upd[0];
        }catch(err){ failed.push(item.cow.number); }
      }
      for(const a of animals){
        try{
          const body = { status:'Sold', sold_date:date, sold_to: buyer || null, sale_sheet_id: sheet.id };
          const upd = await api('/cows?number=eq.' + encodeURIComponent(a.number), {
            method:'PATCH',
            headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
            body: JSON.stringify(body)
          });
          const idx = cowsL().findIndex(c=>c.number === a.number);
          if(idx !== -1 && upd && upd[0]) cowsL()[idx] = upd[0];
        }catch(err){ failed.push(a.number); }
      }
      keep();
      closeModal();
      renderSaleSheetsList();
      if(failed.length) alert('The sale sheet was saved, but these were NOT marked sold: ' + failed.join(', ') + '\n\nCheck your signal, then mark them Sold from their profiles.');
      else showToast(`Saved — ${plan.length + animals.length} marked Sold`);
    }catch(e){
      console.error(e);
      btn.disabled = false;
      btn.textContent = 'Save';
      showToast('Could not save — check your signal and try again');
    }
  }

  // ---- the screen ----
  Lite.register('saleSheets', function(root){
    Lite.addStyles(); S.addFormStyles();
    Lite.setSubtitle('Sale Sheets');
    root.innerHTML = `<div class="view" id="saleSheetsView">
    <button class="btn btn-outline btn-full" id="saleSheetsHomeBtn" style="padding:14px 16px;font-size:16px;margin-bottom:16px;"><span style="font-size:26px;">🏠</span>&nbsp;&nbsp;Home</button>
    <button class="btn btn-nav-tool btn-full" id="newSaleSheetBtn" style="padding:12px 14px;font-size:15px;margin-bottom:16px;"><span style="font-size:20px;">＋</span>&nbsp;&nbsp;New Sale Sheet</button>
    <div id="saleSheetsList"></div>
  </div>`;
    document.getElementById('saleSheetsHomeBtn').addEventListener('click', function(){ Lite.show('home'); });
    document.getElementById('newSaleSheetBtn').addEventListener('click', function(){
      use(NAMES).then(function(r){
        if(r.live.indexOf('sale_sheets') === -1 && !Lite.data.sale_sheets.length && r.saved.indexOf('sale_sheets') === -1){ showToast('Could not load your sale sheets. Check your signal and try again.'); return; }
        saleSheetModal();
      });
    });
    var view = root.firstElementChild;
    use(NAMES); renderSaleSheetsList();
    use(NAMES).then(function(){ if(view.isConnected) renderSaleSheetsList(); });
  });
  // "View Sale Sheet" button on a sold calf: load the sheets, then show the photo
  Lite.sales = {
    view: function(id){
      use(['sale_sheets']).then(function(){
        var sh = sheets().find(function(x){ return x.id === id; });
        if(sh) showSaleSheetPhoto(sh); else showToast('That sale sheet could not be loaded. Check your signal and try again.');
      });
    }
  };
})();
