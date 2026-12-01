/* CHAmp-Lite extra: Export, Import, Update EPDs and Text a List. NOT loaded at startup.
 * CHAmp's own code, copied. Differences: Export reads everything fresh and makes no file if any list fails;
 * Text a List has no Tag Needed choice and keeps its phone numbers under Lite's own name. */
(function(){
  'use strict';
  if(Lite.tools) return;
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
  var todayLocal = S.todayLocal;
  var computeDueDate = S.computeDueDate;
  const RECIPIENTS_STORAGE_KEY = 'champlite_text_recipients';
  function saveOfflineCache(){ keep(['cows']); }
  function isActiveStatus(c){ return !c.status || c.status === 'Active'; }

  // ---- Export (CHAmp's code, copied) ----
  // the Excel tool is downloaded only the first time Export is tapped
  var scripts = {};
  function loadScript(src, ready){
    if(ready()) return Promise.resolve();
    if(!scripts[src]) scripts[src] = new Promise(function(resolve, reject){
      const sc = document.createElement('script'); sc.src = src;
      sc.onload = function(){ resolve(); };
      sc.onerror = function(){ sc.remove(); delete scripts[src]; reject(new Error('load')); };
      document.head.appendChild(sc);
    });
    return scripts[src];
  }
  var exporting = false;
  async function exportEverything(){
    if(exporting) return;
    if(Lite.pendingCount()){ await Lite.flush(); if(Lite.pendingCount()){ showToast('Some saves are still waiting for signal. Export after they are sent.'); return; } }
    exporting = true;
    showToast('Building your export\u2026');
    try{
      try{ await loadScript('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js', function(){ return !!window.ExcelJS; }); }
      catch(e){ showToast('Could not load spreadsheet library \u2014 check your connection and try again'); return; }
      await makeExport();
    } finally { exporting = false; }
  }
  async function makeExport(){
    // every list is read fresh; if any one fails there is no file, so an export is never missing part of the herd
    let cows, treatments, calvings, generalNotes, weights, breedingRecords, calfTreatments, calfWeights, herdTally, hayingLog, hayingBills, equipmentMaintenance, farmNotes, todos, bulls, locationsList, ownersList, groupsList, medicines, reasonsList, hayingFields, hayingCustomers;
    let capped = false;
    try{
      const got = await Promise.all(['/cows?select=*&order=number.asc', '/treatments?select=*', '/calvings?select=*', '/general_notes?select=*', '/weights?select=*', '/breeding_records?select=*', '/calf_treatments?select=*', '/calf_weights?select=*', '/herd_tally?select=*', '/haying_log?select=*', '/haying_bills?select=*&order=created_at.desc', '/equipment_maintenance?select=*', '/farm_notes?select=*', '/todos?select=*&order=created_at.asc', '/bulls?select=*&order=name.asc', '/locations?select=*&order=name.asc', '/owners?select=*&order=name.asc', '/cow_groups?select=*&order=name.asc', '/medicines?select=*&order=name.asc', '/med_reasons?select=*&order=name.asc', '/haying_fields?select=*&order=name.asc', '/haying_customers?select=*&order=name.asc'].map(p=> api(p, { method:'GET' })));
      capped = got.some(r=> r && r.length === 1000);
      [cows, treatments, calvings, generalNotes, weights, breedingRecords, calfTreatments, calfWeights, herdTally, hayingLog, hayingBills, equipmentMaintenance, farmNotes, todos, bulls, locationsList, ownersList, groupsList, medicines, reasonsList, hayingFields, hayingCustomers] = got.map(r=> r || []);
    }catch(e){ showToast('Export needs a good signal. Try again.'); return; }
    const isActiveStatus = c=> !c.status || c.status === 'Active';
    const calfSexLabel = S.calfSexLabel, todayLocal = S.todayLocal;
  function buildCowsRows(){
    const header = ['Cow Number','Location','Owner','Group','Status','Flagged','Tag Needed','Calved','Herd Season'];
    const rows = cows.map(c=> [c.number, c.lot||'', c.owner||'', c.cow_group||'', c.status||'Active', c.needs_entry?'Yes':'', c.tag_needed?'Yes':'', c.calved?'Yes':'', c.herd_season||'']);
    return { header, rows };
  }
  function buildMedsRows(){
    const header = ['Cow Number','Location','Owner','Date','Medicine','Reason','Notes'];
    const rows = [...treatments].sort((a,b)=> cowNumCmp(a.cow_number, b.cow_number) || b.date.localeCompare(a.date)).map(t=>{
      const cow = cows.find(c=>c.number===t.cow_number) || {};
      return [t.cow_number, cow.lot||'', cow.owner||'', t.date, t.medicine||'', t.reason||'', t.notes||''];
    });
    return { header, rows };
  }
  function buildCalvingRows(){
    const header = ['Cow Number','Location','Owner','Calving Date','Calf Sex','Birth Weight','Sire','Birth Assist','Outcome','Notes'];
    const rows = [...calvings].sort((a,b)=> cowNumCmp(a.cow_number, b.cow_number) || b.calving_date.localeCompare(a.calving_date)).map(c=>{
      const cow = cows.find(x=>x.number===c.cow_number) || {};
      const outcome = c.promoted_to_cow_number ? `Kept (#${c.promoted_to_cow_number})` : (c.calf_outcome || 'Active');
      return [c.cow_number, cow.lot||'', cow.owner||'', c.calving_date, calfSexLabel(c.calf_sex), c.birth_weight!=null?c.birth_weight:'', c.sire||'', c.birth_assist||'', outcome, c.notes||''];
    });
    return { header, rows };
  }
  function buildCalfTreatmentsRows(){
    const header = ['Cow Number','Calving Date','Date','Medicine','Reason','Notes'];
    const rows = [...calfTreatments].map(t=>{
      const cv = calvings.find(c=>c.id===t.calving_id) || {};
      return { cowNum: cv.cow_number||'', row: [cv.cow_number||'', cv.calving_date||'', t.date, t.medicine||'', t.reason||'', t.notes||''] };
    }).sort((a,b)=> cowNumCmp(a.cowNum, b.cowNum) || b.row[2].localeCompare(a.row[2])).map(x=>x.row);
    return { header, rows };
  }
  function buildCalfWeightsRows(){
    const header = ['Cow Number','Calving Date','Date','Weight (lbs)','Notes'];
    const rows = [...calfWeights].map(w=>{
      const cv = calvings.find(c=>c.id===w.calving_id) || {};
      return { cowNum: cv.cow_number||'', row: [cv.cow_number||'', cv.calving_date||'', w.weigh_date, w.weight!=null?w.weight:'', w.notes||''] };
    }).sort((a,b)=> cowNumCmp(a.cowNum, b.cowNum) || b.row[2].localeCompare(a.row[2])).map(x=>x.row);
    return { header, rows };
  }
  function buildNotesRows(){
    const header = ['Cow Number','Location','Owner','Date','Note'];
    const rows = [...generalNotes].sort((a,b)=> cowNumCmp(a.cow_number, b.cow_number) || b.note_date.localeCompare(a.note_date)).map(n=>{
      const cow = cows.find(c=>c.number===n.cow_number) || {};
      return [n.cow_number, cow.lot||'', cow.owner||'', n.note_date, n.note||''];
    });
    return { header, rows };
  }
  function buildWeightsRows(){
    const header = ['Cow Number','Location','Owner','Date','Weight (lbs)','Notes'];
    const rows = [...weights].sort((a,b)=> cowNumCmp(a.cow_number, b.cow_number) || b.weigh_date.localeCompare(a.weigh_date)).map(w=>{
      const cow = cows.find(c=>c.number===w.cow_number) || {};
      return [w.cow_number, cow.lot||'', cow.owner||'', w.weigh_date, w.weight!=null?w.weight:'', w.notes||''];
    });
    return { header, rows };
  }
  function buildBreedingRows(){
    const header = ['Cow Number','Location','Owner','Date','Bred To','Method','Natural Sire','Vet Calls','Due Date','Status','Open Date','Notes'];
    const rows = [...breedingRecords].sort((a,b)=> cowNumCmp(a.cow_number, b.cow_number) || b.breed_date.localeCompare(a.breed_date)).map(b=>{
      const cow = cows.find(c=>c.number===b.cow_number) || {};
      return [b.cow_number, cow.lot||'', cow.owner||'', b.breed_date, b.bred_to||'', b.pregnancy_method||'', b.natural_sire||'', b.vet_calls||'', b.expected_due_date||'', b.pregnancy_status||'', b.open_date||'', b.notes||''];
    });
    return { header, rows };
  }
  function buildHayingRows(){
    const header = ['Date','Location','Customer','Mowed','Raked','Tedded','Total Bales','Acres','Billed','Notes'];
    const rows = [...hayingLog].sort((a,b)=> b.entry_date.localeCompare(a.entry_date)).map(h=> [h.entry_date, h.location, h.customer||'', h.mowed?'Yes':'', h.raked?'Yes':'', h.tedded?'Yes':'', h.total_bales!=null?h.total_bales:'', h.acres!=null?h.acres:'', h.billed_at?'Yes':'', h.notes||'']);
    return { header, rows };
  }
  function buildHayingBillsRows(){
    const header = ['Customer','Bill Date','Farm Name','Street','City/State','Zip','Baling Rate','Mow Rate','Rake Rate','Tedded Rate','Total Bales','Total Amount'];
    const rows = [...hayingBills].sort((a,b)=> b.bill_date.localeCompare(a.bill_date)).map(b=> [
      b.customer||'', b.bill_date||'', b.farm_name||'', b.address_street||'', b.address_city_state||'', b.address_zip||'',
      b.rate_per_bale!=null?b.rate_per_bale:'', b.mow_rate!=null?b.mow_rate:'', b.rake_rate!=null?b.rake_rate:'', b.tedded_rate!=null?b.tedded_rate:'',
      b.total_bales!=null?b.total_bales:'', b.total_amount!=null?b.total_amount:''
    ]);
    return { header, rows };
  }
  function buildEquipmentRows(){
    const header = ['Equipment','Date','Notes'];
    const rows = [...equipmentMaintenance].sort((a,b)=> a.equipment_name.localeCompare(b.equipment_name) || b.maint_date.localeCompare(a.maint_date)).map(m=> [m.equipment_name, m.maint_date, m.notes||'']);
    return { header, rows };
  }
  function buildFarmNotesRows(){
    const header = ['Date','Note'];
    const rows = [...farmNotes].sort((a,b)=> b.note_date.localeCompare(a.note_date)).map(n=> [n.note_date, n.note||'']);
    return { header, rows };
  }
  function buildTodosRows(){
    const header = ['Item','Completed','Created'];
    const rows = [...todos].sort((a,b)=> (a.created_at||'').localeCompare(b.created_at||'')).map(t=> [t.text||'', t.completed?'Yes':'', t.created_at ? t.created_at.slice(0,10) : '']);
    return { header, rows };
  }
  function buildHerdTallyRows(){
    const header = ['Location','Cows','Calves','Bulls'];
    const rows = [...herdTally].sort((a,b)=> (a.location||'').localeCompare(b.location||'')).map(h=> [h.location||'', h.cows!=null?h.cows:'', h.calves!=null?h.calves:'', h.bulls!=null?h.bulls:'']);
    return { header, rows };
  }
  function buildReferenceListsRows(){
    const header = ['Bulls','Locations','Owners','Groups','Medicines','Med Reasons','Haying Fields','Haying Customers'];
    const lists = [bulls, locationsList, ownersList, groupsList, medicines, reasonsList, hayingFields, hayingCustomers];
    const maxLen = Math.max(0, ...lists.map(l=>l.length));
    const rows = [];
    for(let i=0; i<maxLen; i++){
      rows.push(lists.map(l=> (l[i] && l[i].name) || ''));
    }
    return { header, rows };
  }
  function recordsFor(num){
    return treatments.filter(t=>t.cow_number===num);
  }
  function calvingsFor(num){
    return calvings.filter(c=>c.cow_number===num);
  }
  function generalNotesFor(num){
    return generalNotes.filter(n=>n.cow_number===num);
  }
  function weightsFor(num){
    return weights.filter(w=>w.cow_number===num);
  }
  function breedingFor(num){
    return breedingRecords.filter(b=>b.cow_number===num);
  }
  async function exportWorkbook(){
    try{
      const wb = new ExcelJS.Workbook();

      // Shared writer: stripes rows in alternating groups, and blanks a
      // repeated grouping value (e.g. Cow Number) on rows after the first
      // one in that group, so a cow with several entries only shows her
      // tag number once. Pass groupCol=null for sheets with no grouping
      // key (Haying, Equipment) to get simple alternating row striping.
      function addSheet(name, builder, groupCol){
        const { header, rows } = builder();
        if(rows.length === 0) return; // Skip empty categories
        const ws = wb.addWorksheet(name);
        ws.addRow(header);
        ws.getRow(1).font = { bold:true };
        ws.getRow(1).eachCell({ includeEmpty:true }, cell=>{
          cell.fill = { type:'pattern', pattern:'solid', fgColor:{ argb:'FFEFE8D8' } };
        });
        ws.getColumn(1).numFmt = '@';
        let stripe = true;
        let prevGroupVal;
        rows.forEach(r=>{
          let displayRow = r;
          if(groupCol != null){
            const groupVal = r[groupCol];
            if(groupVal === prevGroupVal){
              displayRow = [...r];
              displayRow[groupCol] = '';
            } else {
              stripe = !stripe;
              prevGroupVal = groupVal;
            }
          } else {
            stripe = !stripe;
          }
          const addedRow = ws.addRow(displayRow);
          if(stripe){
            addedRow.eachCell({ includeEmpty:true }, cell=>{
              cell.fill = { type:'pattern', pattern:'solid', fgColor:{ argb:'FFDCEBF7' } };
            });
          }
        });
        ws.columns.forEach(col=>{ col.width = 16; });
      }

      // All Info — every dated entry for every cow (not just the latest),
      // grouped by cow so a cow with several breedings, meds, etc. shows
      // each one as its own row together. Placed first since it's the
      // most useful "everything about this cow" view.
      const allInfoRows = [];
      const sortedCowsForAllInfo = cows.filter(isActiveStatus).sort((a,b)=> cowNumCmp(a.number, b.number));
      sortedCowsForAllInfo.forEach(cow=>{
        const entries = [];
        recordsFor(cow.number).forEach(r=>{
          const desc = r.medicine ? `${r.medicine}${r.reason ? ' / '+r.reason : ''}${r.notes ? ' — '+r.notes : ''}` : (r.notes||'');
          entries.push({ date: r.date, type: 'Med', details: desc });
        });
        calvingsFor(cow.number).forEach(c=>{
          const details = [`${calfSexLabel(c.calf_sex)} calf`];
          if(c.birth_weight!=null) details.push(`${c.birth_weight} lbs`);
          if(c.sire) details.push(`Sire: ${c.sire}`);
          if(c.notes) details.push(c.notes);
          entries.push({ date: c.calving_date, type: 'Calving', details: details.join(' — ') });
        });
        generalNotesFor(cow.number).forEach(n=>{
          entries.push({ date: n.note_date, type: 'Note', details: n.note||'' });
        });
        weightsFor(cow.number).forEach(w=>{
          entries.push({ date: w.weigh_date, type: 'Weight', details: w.weight!=null ? w.weight+' lbs' : '' });
        });
        breedingFor(cow.number).forEach(b=>{
          const details = [];
          if(b.bred_to) details.push('Bred to: '+b.bred_to);
          if(b.pregnancy_method) details.push(b.pregnancy_method);
          if(b.expected_due_date) details.push('Due: '+b.expected_due_date);
          if(b.notes) details.push(b.notes);
          entries.push({ date: b.breed_date, type: 'Breeding', details: details.join(' — ') });
        });
        entries.sort((a,b)=> b.date.localeCompare(a.date));
        entries.forEach(e=>{
          allInfoRows.push([cow.number, cow.lot||'', cow.owner||'', e.date, e.type, e.details]);
        });
      });
      addSheet('All Info', ()=> ({ header: ['Cow Number','Location','Owner','Date','Type','Details'], rows: allInfoRows }), 0);

      addSheet('Cows', buildCowsRows, null);
      addSheet('Meds', buildMedsRows, 0);
      addSheet('Calving', buildCalvingRows, 0);
      addSheet('Calf Meds', buildCalfTreatmentsRows, 0);
      addSheet('Calf Weights', buildCalfWeightsRows, 0);
      addSheet('Notes', buildNotesRows, 0);
      addSheet('Weights', buildWeightsRows, 0);
      addSheet('Breeding', buildBreedingRows, 0);
      addSheet('Haying', buildHayingRows, null);
      addSheet('Haying Bills', buildHayingBillsRows, 0);
      addSheet('Equipment', buildEquipmentRows, 0);
      addSheet('Farm Notes', buildFarmNotesRows, null);
      addSheet('To-Do List', buildTodosRows, null);
      addSheet('Herd Tally', buildHerdTallyRows, null);
      addSheet('Reference Lists', buildReferenceListsRows, null);

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'herd-ledger-export-' + todayLocal() + '.xlsx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Everything exported');
    }catch(e){
      console.error(e);
      showToast('Export failed — try again');
    }
  }
    await exportWorkbook();
    if(capped) alert('Heads up: one list came back with exactly 1,000 rows, the most the database sends at once. The export may be missing rows.');
  }

  // ---- Import (CHAmp's code, copied) ----
  let importType = 'meds';
  let importParsedRows = [];
  const IMPORT_CONFIG = {
    meds: {
      label: 'Meds & Notes',
      hint: 'One entry per line: Cow Number, Date, Medicine, Reason, Notes (medicine/reason optional if it\'s just a note)',
      minFields: 2
    },
    calving: {
      label: 'Calving',
      hint: 'One entry per line: Cow Number, Calving Date, Calf Sex (B/H), Birth Weight, Sire, Notes',
      minFields: 2
    },
    notes: {
      label: 'Notes',
      hint: 'One entry per line: Cow Number, Date, Note',
      minFields: 3
    },
    weights: {
      label: 'Weights',
      hint: 'One entry per line: Cow Number, Date, Weight, Notes',
      minFields: 3
    },
    breeding: {
      label: 'Breeding',
      hint: 'One entry per line: Cow Number, Date, Bred To, Method, Notes',
      minFields: 3
    }
  };
  function parseDateFlexible(str){
    if(!str) return null;
    str = str.trim();
    const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s].*)?$/);
    if(isoMatch) return isoMatch[1];
    const m = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s.*)?$/);
    if(m){
      let [, mo, da, yr] = m;
      if(yr.length === 2) yr = (parseInt(yr,10) < 50 ? '20' : '19') + yr;
      mo = mo.padStart(2,'0'); da = da.padStart(2,'0');
      const iso = `${yr}-${mo}-${da}`;
      const d = new Date(iso+'T00:00:00');
      if(isNaN(d.getTime())) return null;
      return iso;
    }
    return null;
  }
  function splitImportRow(line){
    return (line.includes('\t') ? line.split('\t') : line.split(',')).map(s=>s.trim());
  }
  function setImportType(type){
    importType = type;
    document.querySelectorAll('#importTypeMeds, #importTypeCalving, #importTypeNotes, #importTypeWeights, #importTypeBreeding').forEach(btn=>{
      btn.className = 'btn btn-outline';
    });
    const btnMap = { meds:'importTypeMeds', calving:'importTypeCalving', notes:'importTypeNotes', weights:'importTypeWeights', breeding:'importTypeBreeding' };
    document.getElementById(btnMap[type]).className = 'btn btn-pasture';
    document.getElementById('importFormatHint').textContent = IMPORT_CONFIG[type].hint;
    document.getElementById('importTextarea').value = '';
    document.getElementById('importPreviewWrap').classList.add('hidden');
    importParsedRows = [];
  }
  function parseAndPreviewImport(){
    const raw = document.getElementById('importTextarea').value;
    const lines = raw.split('\n').map(l=>l.trim()).filter(Boolean);
    if(lines.length === 0){ showToast('Paste some rows first'); return; }

    const parsed = lines.map(line=>{
      const fields = splitImportRow(line);
      let record = null;
      let error = null;

      if(importType === 'meds'){
        const [num, dateRaw, medicine, reason, ...noteParts] = fields;
        const date = parseDateFlexible(dateRaw);
        if(!num) error = 'Missing cow number';
        else if(!date) error = 'Invalid date';
        else record = { cow_number: num, date, medicine: medicine||null, reason: reason||null, notes: noteParts.join(', ')||null };
      } else if(importType === 'calving'){
        const [num, dateRaw, sexRaw, weightRaw, sire, ...noteParts] = fields;
        const date = parseDateFlexible(dateRaw);
        const sex = (sexRaw||'').toUpperCase().startsWith('B') ? 'B' : (sexRaw||'').toUpperCase().startsWith('H') ? 'H' : null;
        if(!num) error = 'Missing cow number';
        else if(!date) error = 'Invalid date';
        else record = { cow_number: num, calving_date: date, calf_sex: sex, birth_weight: weightRaw ? parseFloat(weightRaw) : null, sire: sire||null, notes: noteParts.join(', ')||null };
      } else if(importType === 'notes'){
        const [num, dateRaw, ...noteParts] = fields;
        const date = parseDateFlexible(dateRaw);
        if(!num) error = 'Missing cow number';
        else if(!date) error = 'Invalid date';
        else if(noteParts.join(', ').trim() === '') error = 'Missing note text';
        else record = { cow_number: num, note_date: date, note: noteParts.join(', ') };
      } else if(importType === 'weights'){
        const [num, dateRaw, weightRaw, ...noteParts] = fields;
        const date = parseDateFlexible(dateRaw);
        if(!num) error = 'Missing cow number';
        else if(!date) error = 'Invalid date';
        else if(!weightRaw) error = 'Missing weight';
        else record = { cow_number: num, weigh_date: date, weight: parseFloat(weightRaw), notes: noteParts.join(', ')||null };
      } else if(importType === 'breeding'){
        const [num, dateRaw, bredTo, method, ...noteParts] = fields;
        const date = parseDateFlexible(dateRaw);
        if(!num) error = 'Missing cow number';
        else if(!date) error = 'Invalid date';
        else record = { cow_number: num, breed_date: date, bred_to: bredTo||null, pregnancy_method: method||null, notes: noteParts.join(', ')||null, expected_due_date: computeDueDate(date, (method||'').trim().toUpperCase()) };
      }

      const cowExists = record ? D.cows.some(c=>c.number===record.cow_number) : false;
      if(record && !cowExists) error = `Cow #${record.cow_number} doesn't exist yet`;

      return { line, record, error };
    });

    importParsedRows = parsed;
    const validCount = parsed.filter(p=>!p.error).length;
    const errorCount = parsed.length - validCount;
    document.getElementById('importPreviewSummary').textContent = `${validCount} valid row${validCount!==1?'s':''}${errorCount>0 ? `, ${errorCount} with errors` : ''}`;
    document.getElementById('importPreviewList').innerHTML = parsed.map(p=>`
      <div style="padding:8px 10px;border-bottom:1px solid var(--line);font-family:Arial,sans-serif;font-size:12px;${p.error ? 'color:var(--barn);' : ''}">
        ${escapeHtml(p.line)}${p.error ? ` — ⚠️ ${escapeHtml(p.error)}` : ' ✓'}
      </div>
    `).join('');
    document.getElementById('importPreviewWrap').classList.remove('hidden');
  }
  async function confirmImport(){
    const validRows = importParsedRows.filter(p=>!p.error).map(p=>p.record);
    if(validRows.length === 0){ showToast('No valid rows to import'); return; }
    const btn = document.getElementById('importConfirmBtn');
    btn.disabled = true;
    const tableMap = { meds:'treatments', calving:'calvings', notes:'general_notes', weights:'weights', breeding:'breeding_records' };
    const arrayMap = { meds: D.treatments, calving: D.calvings, notes: D.general_notes, weights: D.weights, breeding: D.breeding_records };
    try{
      const inserted = await api('/' + tableMap[importType], {
        method:'POST',
        headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
        body: JSON.stringify(validRows)
      });
      arrayMap[importType].push(...inserted);
      showToast(`Imported ${inserted.length} row${inserted.length!==1?'s':''}`);
      document.getElementById('importTextarea').value = '';
      document.getElementById('importPreviewWrap').classList.add('hidden');
      importParsedRows = [];
      keep(['treatments','calvings','general_notes','weights','breeding_records']);
    }catch(e){
      showToast('Import failed — check your rows and try again');
    }
    btn.disabled = false;
  }

  // ---- Update EPDs (CHAmp's code, copied) ----
  const EPD_ORDER = ['CED','BW','WW','YW','RADG','DMI','YH','SC','Doc','Claw','Angle','PAP','HS','HP','CEM','Milk','Teat','UDDR','FL','MW','MH','$EN','CW','Marb','RE','Fat','$M','$W','$F','$G','$B','$C'];
  function loadSheetJs(){
    if(window.XLSX) return Promise.resolve();
    return new Promise((resolve, reject)=>{
      const sc = document.createElement('script');
      sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
      sc.onload = ()=> resolve();
      sc.onerror = ()=> reject(new Error('load'));
      document.head.appendChild(sc);
    });
  }
  function parseEpdWorkbook(buf){
    const wb = XLSX.read(buf, {type:'array'});
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, {header:1, defval:''});
    if(!rows.length) return null;
    const head = rows[0].map(h=>String(h).trim());
    const col = name => head.indexOf(name);
    const dollarCol = k => head.findIndex(h=> h.replace(/\s+/g,'').endsWith('(' + k + ')'));
    const regI = col('Reg No.'), sireI = col('Sire Name'), damI = col('Dam Name');
    if(regI < 0 || col('CED') < 0 || col('WW') < 0) return null;
    const idx = EPD_ORDER.map(k=> k.charAt(0) === '$' && k !== '$EN' ? dollarCol(k) : col(k));
    const out = {};
    rows.slice(1).forEach(r=>{
      const reg = String(r[regI]).trim();
      if(!reg) return;
      out[reg] = {
        epd: idx.map(i=>{ if(i < 0) return null; const v = r[i]; return (v === '' || v === null || isNaN(Number(v))) ? null : Number(v); }),
        sire: String(r[sireI] || '').trim() || null,
        dam: String(r[damI] || '').trim() || null
      };
    });
    return out;
  }
  function openEpdUpdateModal(){
    const step = (n, title, text)=> `<div style="display:flex;gap:10px;margin-bottom:12px;"><div style="flex-shrink:0;width:26px;height:26px;border-radius:50%;background:#1F4E8C;color:#fff;font-family:Arial,sans-serif;font-size:14px;font-weight:700;display:flex;align-items:center;justify-content:center;">${n}</div><div style="font-family:Arial,sans-serif;font-size:14px;color:#2B2620;line-height:1.45;"><b>${title}</b><br>${text}</div></div>`;
    const modal = openModal(`
      <div class="modal-title">Update EPDs</div>
      <div style="font-family:Arial,sans-serif;font-size:13px;color:#6b6350;margin-bottom:12px;">Get the newest EPD file from the Angus member site, then pick it here. Every cow with a registration number is updated.</div>
      ${step(1, 'Open the Angus member site', 'Tap the blue button below. A new tab opens. Sign in with your Angus account if it asks. Come back to this screen when you have the file.')}
      <button class="btn btn-nav-tool btn-full" id="epdOpenSite" style="margin-bottom:14px;justify-content:center;">Open Angus member site</button>
      ${step(2, 'Go to the EPD report', 'On the site, open <b>Reports</b>, then <b>EPD Reports</b>, then <b>EPD/$Values - Owned Animals</b>.')}
      ${step(3, 'Set up the report', 'Under owners, pick your own ranch account so every animal you own is included. Set the birth date range wide, from 01/01/2000 to today, so no animal is left out.')}
      ${step(4, 'Ask for the Excel file', 'Check the box that says <b>Excel</b>, then tap <b>Search</b>. The file downloads to your Downloads folder. It is named something like <b>regEpd_</b> followed by numbers.')}
      ${step(5, 'Pick the file here', 'Tap the button below, choose that Excel file, and the app shows you what it found before it changes anything.')}
      <input type="file" id="epdFile" accept=".xlsx,.xls" style="display:none;"/>
      <button class="btn btn-nav-tool btn-full" id="epdPickFile" style="margin-bottom:10px;justify-content:center;">Choose Excel file</button>
      <div id="epdUpdMsg" style="font-family:Arial,sans-serif;font-size:14px;color:#2B2620;min-height:20px;margin-bottom:8px;line-height:1.5;"></div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="epdUpdClose">Close</button>
        <button class="btn btn-barn hidden" id="epdUpdGo">Update cows</button>
      </div>
    `);
    const msg = modal.querySelector('#epdUpdMsg'), go = modal.querySelector('#epdUpdGo'), fileIn = modal.querySelector('#epdFile');
    let plan = null;
    modal.querySelector('#epdUpdClose').addEventListener('click', closeModal);
    modal.querySelector('#epdOpenSite').addEventListener('click', ()=> window.open('https://www.angusonline.org/', '_blank', 'noopener'));
    modal.querySelector('#epdPickFile').addEventListener('click', ()=> fileIn.click());
    fileIn.addEventListener('change', async ()=>{
      const f = fileIn.files && fileIn.files[0];
      if(!f) return;
      go.classList.add('hidden'); plan = null;
      msg.style.color = '#2B2620'; msg.textContent = 'Reading the file…';
      try{
        await loadSheetJs();
      }catch(e){
        msg.style.color = '#6F2E24'; msg.textContent = 'Could not load the tool that reads Excel files. Check your internet and try again.'; return;
      }
      let data = null;
      try{ data = parseEpdWorkbook(await f.arrayBuffer()); }catch(e){ data = null; }
      if(!data){
        msg.style.color = '#6F2E24'; msg.textContent = 'That does not look like the EPD report. Make sure you chose the EPD/$Values - Owned Animals Excel file.'; return;
      }
      const mine = D.cows.filter(c=> c.reg_number && isActiveStatus(c));
      const toUpdate = mine.filter(c=> data[c.reg_number]);
      const missing = mine.filter(c=> !data[c.reg_number]);
      const inApp = new Set(D.cows.filter(c=>c.reg_number).map(c=>c.reg_number));
      const notInApp = Object.keys(data).filter(r=> !inApp.has(r)).length;
      plan = toUpdate.map(c=> ({ cow:c, d:data[c.reg_number] }));
      msg.style.color = '#2B2620';
      msg.innerHTML = `<b>${toUpdate.length}</b> cows will be updated.` +
        (missing.length ? `<br><b>${missing.length}</b> cows are not in the file: #${missing.slice(0,15).map(c=>escapeHtml(c.number)).join(', #')}${missing.length > 15 ? '…' : ''}` : '') +
        `<br><b>${notInApp}</b> animals in the file are not in the app and will be skipped.`;
      if(toUpdate.length) go.classList.remove('hidden');
    });
    go.addEventListener('click', async ()=>{
      if(!plan || !plan.length) return;
      go.classList.add('hidden');
      const d = new Date();
      const today = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
      let done = 0;
      for(const item of plan){
        msg.textContent = 'Updating… ' + done + ' of ' + plan.length;
        const body = { epd: item.d.epd, epd_sire: item.d.sire, epd_dam: item.d.dam, epd_updated: today };
        try{
          const updated = await api('/cows?number=eq.' + encodeURIComponent(item.cow.number), {
            method:'PATCH',
            headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
            body: JSON.stringify(body)
          });
          const i = D.cows.findIndex(c=>c.number===item.cow.number);
          if(i !== -1 && updated && updated[0]) D.cows[i] = updated[0];
          done++;
        }catch(e){
          saveOfflineCache();
          msg.style.color = '#6F2E24';
          msg.textContent = 'Stopped after ' + done + ' of ' + plan.length + ' cows because the connection dropped. Check your internet and run it again.';
          return;
        }
      }
      saveOfflineCache();
      msg.style.color = '#2B2620';
      msg.innerHTML = '<b>Done.</b> ' + done + ' cows updated.';
      showToast('EPDs updated');
    });
  }

  // ---- Text a List (CHAmp's code, copied) ----
  function daysAgo(iso){
    const d = new Date(iso+'T00:00:00');
    const now = new Date(); now.setHours(0,0,0,0);
    return Math.round((now-d)/86400000);
  }
  function computeTextListEntries(category, days){
    let title = '';
    let entries = []; // [{id, line}]
    if(category === 'calving'){
      title = 'Calving Records';
      const list = D.calvings.filter(c=> daysAgo(c.calving_date) <= days && daysAgo(c.calving_date) >= 0).sort((a,b)=>b.calving_date.localeCompare(a.calving_date));
      entries = list.map(c=> ({ id: c.id, line: `#${c.cow_number} — ${fmtDateShort(c.calving_date)} — ${calfSexLabel(c.calf_sex)} calf${c.birth_weight!=null ? ', '+c.birth_weight+' lbs' : ''}${c.sire ? ', sire '+c.sire : ''}` }));
    } else if(category === 'meds'){
      title = 'Meds & Notes';
      const list = D.treatments.filter(t=> daysAgo(t.date) <= days && daysAgo(t.date) >= 0).sort((a,b)=>b.date.localeCompare(a.date));
      entries = list.map(t=>{
        const desc = t.medicine ? `${t.medicine}${t.reason ? ' / '+t.reason : ''}` : (t.notes||'note');
        return { id: t.id, line: `#${t.cow_number} — ${fmtDateShort(t.date)} — ${desc}` };
      });
    } else if(category === 'notes'){
      title = 'General Notes';
      const list = D.general_notes.filter(n=> daysAgo(n.note_date) <= days && daysAgo(n.note_date) >= 0).sort((a,b)=>b.note_date.localeCompare(a.note_date));
      entries = list.map(n=> ({ id: n.id, line: `#${n.cow_number} — ${fmtDateShort(n.note_date)} — ${n.note||''}` }));
    } else if(category === 'tagneeded'){
      title = 'Tag Needed';
      const list = D.cows.filter(c=>c.tag_needed).sort((a,b)=>cowNumCmp(a.number, b.number));
      entries = list.map(c=> ({ id: c.number, line: `#${c.number}${c.lot ? ' — '+c.lot : ''}` }));
    } else if(category === 'calved'){
      title = 'Calved';
      const list = D.cows.filter(c=>c.calved).sort((a,b)=>cowNumCmp(a.number, b.number));
      entries = list.map(c=> ({ id: c.number, line: `#${c.number}${c.lot ? ' — '+c.lot : ''}` }));
    }
    return { title, entries };
  }
  function textCategoryPickerModal(){
    const modal = openModal(`
      <div class="modal-title">Text a List</div>
      <div class="field">
        <label>Category</label>
        <select id="textCategorySelect">
          <option value="calving">Calving Records</option>
          <option value="meds">Meds &amp; Notes</option>
          <option value="notes">General Notes</option>
          <option value="calved">Calved</option>
        </select>
      </div>
      <div class="field" id="textTimeframeField">
        <label>Time Frame</label>
        <select id="textTimeframeSelect">
          <option value="0" selected>Today</option>
          <option value="7">1 Week</option>
          <option value="30">1 Month</option>
          <option value="99999">All</option>
        </select>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelTextCategory">Cancel</button>
        <button class="btn btn-barn" id="confirmTextCategory">Build List</button>
      </div>
    `);
    const categorySelect = modal.querySelector('#textCategorySelect');
    const timeframeField = modal.querySelector('#textTimeframeField');
    function toggleTimeframeVisibility(){
      timeframeField.classList.toggle('hidden', categorySelect.value === 'tagneeded' || categorySelect.value === 'calved');
    }
    categorySelect.addEventListener('change', toggleTimeframeVisibility);
    toggleTimeframeVisibility();
    modal.querySelector('#cancelTextCategory').addEventListener('click', closeModal);
    modal.querySelector('#confirmTextCategory').addEventListener('click', ()=>{
      const category = categorySelect.value;
      const days = parseInt(modal.querySelector('#textTimeframeSelect').value, 10);
      closeModal();
      textListSelectionModal(category, days);
    });
  }
  function getRecipients(){
    try{
      const raw = localStorage.getItem(RECIPIENTS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    }catch(e){ return []; }
  }
  function saveRecipientsList(list){
    localStorage.setItem(RECIPIENTS_STORAGE_KEY, JSON.stringify(list));
  }
  function manageRecipientsModal(onDone){
    const modal = openModal(`
      <div class="modal-title">Manage Recipients</div>
      <div id="recipientsListWrap" style="margin-bottom:16px;"></div>
      <div class="section-label" style="margin-top:0;">Add Recipient</div>
      <div class="field">
        <label>Name</label>
        <input type="text" id="newRecipName" placeholder="e.g. Mark"/>
      </div>
      <div class="field">
        <label>Phone Number</label>
        <input type="tel" id="newRecipPhone" placeholder="e.g. 555-123-4567"/>
      </div>
      <button class="btn btn-nav-tool btn-full" id="addRecipientBtn" style="margin-bottom:16px;">+ Add Recipient</button>
      <div class="modal-actions">
        <button class="btn btn-barn btn-full" id="doneRecipientsBtn">Done</button>
      </div>
    `);
    function refreshList(){
      const recipients = getRecipients();
      const wrap = modal.querySelector('#recipientsListWrap');
      wrap.innerHTML = recipients.length === 0
        ? '<p class="empty" style="padding:10px 0;">No saved recipients yet — add one below.</p>'
        : recipients.map((r,i)=>`
            <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 4px;border-bottom:1px solid var(--line);font-family:Arial,sans-serif;">
              <span>${escapeHtml(r.name)} <span style="color:#6b6350;font-size:12px;">${escapeHtml(r.phone)}</span></span>
              <button class="remove-recipient-btn" data-idx="${i}" style="background:none;border:none;color:#a08f6b;font-size:16px;cursor:pointer;padding:4px 8px;">&times;</button>
            </div>
          `).join('');
      wrap.querySelectorAll('.remove-recipient-btn').forEach(btn=>{
        btn.addEventListener('click', ()=>{
          const list = getRecipients();
          list.splice(parseInt(btn.dataset.idx, 10), 1);
          saveRecipientsList(list);
          refreshList();
        });
      });
    }
    refreshList();
    modal.querySelector('#addRecipientBtn').addEventListener('click', ()=>{
      const name = modal.querySelector('#newRecipName').value.trim();
      const phone = modal.querySelector('#newRecipPhone').value.trim();
      if(!name || !phone){ showToast('Enter a name and phone number'); return; }
      const list = getRecipients();
      list.push({ name, phone });
      saveRecipientsList(list);
      modal.querySelector('#newRecipName').value = '';
      modal.querySelector('#newRecipPhone').value = '';
      refreshList();
    });
    modal.querySelector('#doneRecipientsBtn').addEventListener('click', ()=>{
      closeModal();
      if(onDone) onDone();
    });
  }
  function sendTextListModal(title, entries, reopenFn){
    if(entries.length === 0){ showToast('Nothing to send for that selection'); return; }
    const recipients = getRecipients();
    const recipOptionsHtml = recipients.map((r,i)=>`
      <label style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line);font-family:Arial,sans-serif;font-size:13px;">
        <input type="checkbox" class="recipCheck" data-idx="${i}" style="width:18px;height:18px;flex-shrink:0;"/>
        <span>${escapeHtml(r.name)} <span style="color:#6b6350;font-size:12px;">${escapeHtml(r.phone)}</span></span>
      </label>
    `).join('') || '<p class="empty" style="padding:10px 0;">No saved recipients yet — add one below, or send with no number and pick the contact right in Messages.</p>';
    const modal = openModal(`
      <div class="modal-title">${title}</div>
      <div class="section-label" style="margin-top:0;">Entries to Include</div>
      <div id="textListEntryChecklist" style="max-height:40vh;overflow-y:auto;margin-bottom:14px;">
        ${entries.map(e=>`
          <label style="display:flex;align-items:flex-start;gap:10px;padding:9px 4px;border-bottom:1px solid var(--line);cursor:pointer;font-family:Arial,sans-serif;font-size:13px;">
            <input type="checkbox" class="text-list-entry-check" data-id="${escapeHtml(String(e.id))}" checked style="width:20px;height:20px;flex-shrink:0;margin-top:1px;"/>
            <span>${escapeHtml(e.line)}</span>
          </label>
        `).join('')}
      </div>
      <div class="section-label">Send To</div>
      <div id="recipCheckWrap">${recipOptionsHtml}</div>
      <a href="#" id="manageRecipLink" style="display:block;font-family:Arial,sans-serif;font-size:12px;color:var(--barn);text-decoration:underline;margin:12px 0 16px;">Manage recipients</a>
      <div class="modal-actions">
        <button class="btn btn-outline" id="cancelTextListSelection">Cancel</button>
        <button class="btn btn-barn" id="sendTextListBtn">Open in Messages</button>
      </div>
    `);
    modal.querySelector('#cancelTextListSelection').addEventListener('click', closeModal);
    modal.querySelector('#manageRecipLink').addEventListener('click', (e)=>{
      e.preventDefault();
      closeModal();
      manageRecipientsModal(()=> sendTextListModal(title, entries, reopenFn));
    });
    modal.querySelector('#sendTextListBtn').addEventListener('click', async ()=>{
      const checkedIds = new Set([...modal.querySelectorAll('.text-list-entry-check')].filter(cb=>cb.checked).map(cb=>cb.dataset.id));
      const selectedLines = entries.filter(e=> checkedIds.has(String(e.id))).map(e=>e.line);
      if(selectedLines.length === 0){ showToast('Select at least one entry'); return; }
      const bodyText = `${title} (${fmtDate(todayLocal())})\n\n` + selectedLines.join('\n');
      const checkedRecips = [...modal.querySelectorAll('.recipCheck:checked')].map(cb=> recipients[parseInt(cb.dataset.idx, 10)]);
      closeModal();
      if(checkedRecips.length === 0){
        // No recipient selected — open Messages blank, same as before recipients existed.
        window.location.href = 'sms:&body=' + encodeURIComponent(bodyText);
        return;
      }
      if(checkedRecips.length === 1){
        // A single recipient works reliably as a direct link on iOS.
        const phone = checkedRecips[0].phone.replace(/[^\d+]/g,'');
        window.location.href = 'sms:' + phone + '?body=' + encodeURIComponent(bodyText);
      } else {
        // iOS does not reliably fill in multiple recipients from a web link —
        // copy the message instead so nothing silently gets left out.
        try{
          await navigator.clipboard.writeText(bodyText);
          showToast(`Message copied — open Messages, pick your group (${checkedRecips.map(r=>r.name).join(', ')}), and paste`);
        }catch(e){
          showToast('Could not copy — try selecting just one recipient');
        }
      }
    });
  }
  function textListSelectionModal(category, days){
    const { title, entries } = computeTextListEntries(category, days);
    sendTextListModal(title, entries, ()=> textListSelectionModal(category, days));
  }

  // ---- screens ----
  (function(){ var st = document.createElement('style'); st.textContent = `#app #importView{padding-left:4px;padding-right:4px;color:#2B2620;}
#app #importView input, #app #importView select, #app #importView textarea{font-family:Arial,sans-serif;background:#F7F2E6;border:2px solid #2B2620;color:#2B2620;padding:10px 12px;font-size:16px;border-radius:10px;width:100%;min-width:0;box-sizing:border-box;}
#app #importView textarea{resize:vertical;}
#app #importView .field{margin-bottom:12px;}
#app #importView .field label{display:block;font-family:Arial,sans-serif;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:5px;}
#app #importView .banner{font-family:Arial,sans-serif;font-size:12px;background:#f4d9d5;border:2px solid var(--barn); color:var(--barn);padding:10px 12px;border-radius:2px;margin-bottom:14px;line-height:1.5;}
#app #importView .banner-note{background:#fbeecb;border-color:var(--tag);color:#6b4e12;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
#app #importView .modal-title{font-size:22px;font-weight:700;margin:0 0 16px;font-family:Arial,sans-serif;color:#2B2620;}
#app #importView .cow-card{display:flex;justify-content:space-between;align-items:center;padding:14px 14px;margin-bottom:10px; background:var(--paper-raised);border:2px solid #2E88C4;border-left:8px solid var(--pasture); border-radius:2px;cursor:pointer;}
#app #importView .cow-num{font-size:22px;font-weight:700;font-family:Arial,sans-serif;}
#app #importView .cow-meta{font-family:Arial,sans-serif;font-size:13px;color:var(--muted);margin-top:2px;}
#app #importView .btn-pasture{background:var(--pasture);color:var(--paper);border-color:var(--pasture);}`; document.head.appendChild(st); })();
  var CATTLE = ['cows','treatments','calvings','general_notes','weights','breeding_records'];
  function ready(){ Lite.addStyles(); S.addFormStyles(); useLists(CATTLE); Lite.ensureCowData(); }
  Lite.register('importData', function(root){
    ready();
    Lite.setSubtitle('Import Data');
    root.innerHTML = `<div class="view" id="importView">
    <button class="btn btn-outline btn-full" id="importHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:14px;">Import Data</div>

    <div class="section-label">Which section?</div>
    <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
      <button class="btn btn-pasture" id="importTypeMeds" style="flex:1;min-width:120px;">Meds &amp; Notes</button>
      <button class="btn btn-outline" id="importTypeCalving" style="flex:1;min-width:120px;">Calving</button>
      <button class="btn btn-outline" id="importTypeNotes" style="flex:1;min-width:120px;">Notes</button>
      <button class="btn btn-outline" id="importTypeWeights" style="flex:1;min-width:120px;">Weights</button>
      <button class="btn btn-outline" id="importTypeBreeding" style="flex:1;min-width:120px;">Breeding</button>
    </div>

    <div id="importFormatHint" class="banner banner-note" style="display:block;"></div>

    <div class="field">
      <label>Paste Your Rows</label>
      <textarea id="importTextarea" rows="8" placeholder="Paste rows here — one entry per line"></textarea>
    </div>
    <button class="btn btn-barn btn-full" id="importParseBtn" style="margin-bottom:16px;">Preview</button>

    <div id="importPreviewWrap" class="hidden">
      <div class="section-label">Preview</div>
      <div id="importPreviewSummary" class="cow-meta" style="margin-bottom:10px;"></div>
      <div id="importPreviewList" style="max-height:280px;overflow-y:auto;margin-bottom:14px;"></div>
      <button class="btn btn-barn btn-full" id="importConfirmBtn">Import Valid Rows</button>
    </div>
  </div>
`;
    el('importHomeBtn').addEventListener('click', function(){ Lite.show('home'); });
    [['importTypeMeds','meds'],['importTypeCalving','calving'],['importTypeNotes','notes'],['importTypeWeights','weights'],['importTypeBreeding','breeding']].forEach(function(p){
      el(p[0]).addEventListener('click', function(){ setImportType(p[1]); });
    });
    el('importParseBtn').addEventListener('click', parseAndPreviewImport);
    el('importConfirmBtn').addEventListener('click', confirmImport);
    setImportType('meds');
  });
  Lite.tools = {
    exportAll: function(){ return exportEverything(); },
    epd: function(){ ready(); openEpdUpdateModal(); },
    textList: function(){ ready(); textCategoryPickerModal(); },
    sendText: function(title, entries){ Lite.addStyles(); S.addFormStyles(); sendTextListModal(title, entries, null); }
  };
})();
