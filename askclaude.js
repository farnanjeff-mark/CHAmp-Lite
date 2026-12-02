/* CHAmp-Lite extra: Ask Claude. NOT loaded at startup.
 * CHAmp's own screen, copied: type a question, Claude looks through your records (read only) and answers.
 * Differences: the passcode and the Paragraph/Table choice are kept under Lite's own names (champlite_...),
 * and Export to Excel is not included. Print, Text, Columns and Saved Reports are. */
(function(){
  'use strict';
  if(Lite.askClaude) return;
  var S = Lite.records.shared;
  var escapeHtml = Lite.escapeHtml, fmtDate = S.fmtDate, fmtDateShort = S.fmtDateShort, todayLocal = S.todayLocal;
  function showToast(m){ Lite.toast(m); }
  function openModal(html){
    var m = Lite.openModal(html); m.style.color = '#2B2620';
    var t = m.querySelector('.modal-title'); if(t) t.style.color = '#2B2620';
    return m;
  }
  function closeModal(){ Lite.closeModal(); }
  var URL_ASK = 'https://nuutfigyhjyqhtxotuln.supabase.co/functions/v1/ask-claude';
  var PASS_KEY = 'champlite_askclaude_passcode', FMT_KEY = 'champlite_askclaude_format';

  function claudeFmtAnswer(text){
    var safe = escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    return safe.split('\n').map(function(line){
      var t = line.trim();
      if(/^[-*]\s+/.test(t)) return '<div style="padding-left:14px;text-indent:-10px;">• ' + t.replace(/^[-*]\s+/, '') + '</div>';
      return t === '' ? '<div style="height:8px;"></div>' : '<div>' + t + '</div>';
    }).join('');
  }
  function claudeCellText(v){
    v = (v == null) ? '' : String(v);
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? fmtDateShort(v) : v;
  }
  function claudeTableHtml(rep, forPrint){
    var th = forPrint
      ? 'border:1px solid #999;padding:4px 6px;text-align:left;background:#eee;font-size:12px;'
      : 'padding:7px 8px;text-align:left;background:#E6F1FB;color:#0C447C;font-size:12px;font-weight:700;border-bottom:2px solid #2E88C4;white-space:nowrap;';
    var head = '<tr>' + rep.columns.map(function(c){ return '<th style="' + th + '">' + escapeHtml(c) + '</th>'; }).join('') + '</tr>';
    var body = rep.rows.map(function(r, i){
      var bg = forPrint ? '' : 'background:' + (i % 2 ? '#F7F2E6' : '#fff') + ';';
      var td = (forPrint ? 'border:1px solid #999;padding:3px 6px;font-size:12px;' : 'padding:6px 8px;font-size:13px;border-bottom:1px solid #e3e8ee;') + bg;
      return '<tr>' + r.map(function(v){ return '<td style="' + td + '">' + escapeHtml(claudeCellText(v)) + '</td>'; }).join('') + '</tr>';
    }).join('');
    return '<table style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
  }
  function claudeVisibleReport(rep, hidden){
    if(!rep || !hidden || !hidden.length) return rep;
    var keep = rep.columns.map(function(c, i){ return i; }).filter(function(i){ return hidden.indexOf(i) === -1; });
    return Object.assign({}, rep, { columns: keep.map(function(i){ return rep.columns[i]; }), rows: rep.rows.map(function(r){ return keep.map(function(i){ return r[i]; }); }) });
  }
  // Lines for the "text it" window. A two-column table with a location column becomes one line per location.
  function claudeTextEntries(item){
    var out = [];
    if(item.report){
      var rep = claudeVisibleReport(item.report, item.hidden), cols = rep.columns, rows = rep.rows;
      var li = cols.findIndex(function(c){ return /location|^lot$|farm|pasture/i.test(String(c)); });
      if(li !== -1 && cols.length === 2){
        var oi = li === 0 ? 1 : 0, groups = new Map();
        rows.forEach(function(r){
          var k = claudeCellText(r[li]).trim() || 'No location';
          if(!groups.has(k)) groups.set(k, []);
          var v = claudeCellText(r[oi]).trim();
          if(v) groups.get(k).push(v);
        });
        var i = 0;
        groups.forEach(function(vals, k){ out.push({ id: i++, line: k + ' (' + vals.length + '): ' + vals.join(', ') }); });
      } else {
        rows.forEach(function(r, i){ out.push({ id: i, line: r.map(function(v){ return claudeCellText(v).trim(); }).filter(Boolean).join(' · ') }); });
      }
    } else {
      String(item.answer || '').split('\n').map(function(l){ return l.replace(/\*\*/g, '').trim(); }).filter(Boolean).forEach(function(l, i){ out.push({ id: i, line: l }); });
    }
    return out.filter(function(e){ return e.line; });
  }
  function claudeReportHtml(rep){
    return '<div style="font-size:16px;font-weight:700;color:#0C447C;margin-bottom:4px;">' + escapeHtml(rep.title) + '</div>' +
      '<div style="font-size:13px;margin-bottom:8px;">' + escapeHtml(rep.summary) + '</div>' +
      '<div style="overflow-x:auto;">' + claudeTableHtml(rep, false) + '</div>' +
      '<div style="font-size:11px;color:#6b6350;margin-top:6px;">' + rep.rows.length + ' row' + (rep.rows.length === 1 ? '' : 's') + '</div>' +
      (rep.note ? '<div style="font-size:12px;font-style:italic;color:#6b6350;margin-top:6px;">' + escapeHtml(rep.note) + '</div>' : '');
  }
  function claudePrintAnswer(item){
    var out = document.getElementById('printListOutput');
    if(!item || (!item.answer && !item.report) || !out){ showToast('Nothing to print'); return; }
    out.innerHTML =
      '<div style="padding:24px;font-family:Arial,sans-serif;color:#000;">' +
        '<h2 style="margin:0 0 4px;">Farnan Cattle Co. — Ask Claude</h2>' +
        '<div style="font-size:13px;color:#555;margin-bottom:12px;">Printed ' + escapeHtml(fmtDate(todayLocal())) + '</div>' +
        '<div style="font-size:13px;margin-bottom:12px;"><b>Question:</b> ' + escapeHtml(item.question) + '</div>' +
        (item.report
          ? '<div style="font-size:15px;font-weight:700;margin-bottom:4px;">' + escapeHtml(item.report.title) + '</div><div style="font-size:13px;margin-bottom:8px;">' + escapeHtml(item.report.summary) + '</div>' + claudeTableHtml(item.report, true) + (item.report.note ? '<div style="font-size:12px;font-style:italic;margin-top:6px;">' + escapeHtml(item.report.note) + '</div>' : '')
          : '<div style="font-size:14px;line-height:1.45;">' + claudeFmtAnswer(item.answer) + '</div>') +
        '<div style="font-size:11px;color:#555;margin-top:16px;"><b>What was looked at:</b><ul style="margin:4px 0 0 18px;padding:0;">' + (item.looked || []).map(function(x){ return '<li>' + escapeHtml(x) + '</li>'; }).join('') + '</ul></div>' +
      '</div>';
    document.body.classList.add('printing-list');
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ window.print(); }); });
  }
  function sendText(title, entries){
    Lite.loadExtra('tools').then(function(){ Lite.tools.sendText(title, entries); })
      .catch(function(){ showToast('Text could not be loaded. Check your signal and try again.'); });
  }

  // ---------- Saved Reports (CHAmp's saved_reports / saved_report_folders tables) ----------
  // A saved Ask Claude report keeps the name, the question and Claude's answer (and table), like CHAmp's "saved answer".
  // Open it, rephrase the question if you want different data or columns, tap Update, then Save to replace it (or Save As New).
  var savedFolders = [], savedReports = [], savedLoaded = false, savedManage = false;
  var foldersOpen = new Set();
  var onSavedChange = null;  // the Ask Claude screen sets this so its starred buttons redraw
  function apiJson(path, method, body, prefer){
    var opts = { method: method };
    if(body !== undefined) opts.body = JSON.stringify(body);
    if(prefer) opts.headers = Object.assign({}, Lite.HEADERS, { 'Prefer': prefer });
    return Lite.api(path, opts);
  }
  async function loadSavedReports(){
    try{
      var res = await Promise.all([
        Lite.api('/saved_report_folders?select=*&order=name.asc', { method: 'GET' }),
        Lite.api('/saved_reports?select=*&order=created_at.desc', { method: 'GET' })
      ]);
      savedFolders = res[0] || []; savedReports = res[1] || []; savedLoaded = true;
      return true;
    }catch(e){ showToast('Could not load saved reports. Check your signal.'); return false; }
  }
  function isClaudeRow(r){ return r.report_type === 'claude_answer' || r.report_type === 'claude_question'; }
  function savedSub(r, showFolder){
    var st = r.settings || {}, fol = savedFolders.filter(function(f){ return f.id === r.folder_id; })[0];
    return (showFolder && fol ? '📁 ' + escapeHtml(fol.name) + ' — ' : '') +
      (r.report_type === 'claude_answer' ? '💬 Answer' + (st.saved_on ? ' from ' + escapeHtml(fmtDateShort(st.saved_on)) : '') + ' — ' : '💬 Question — ') +
      escapeHtml(st.question || '');
  }
  var SR_CSS = {
    folder: 'background:#fff;border:2px solid #2E88C4;border-radius:8px;margin-bottom:10px;overflow:hidden;',
    head: 'display:flex;align-items:center;gap:8px;padding:8px 8px 8px 12px;background:#E8F1F9;',
    fname: 'flex:1;font-family:Arial,sans-serif;font-weight:700;font-size:16px;color:#0C447C;cursor:pointer;min-height:44px;display:flex;align-items:center;',
    row: 'display:flex;align-items:center;gap:8px;padding:8px;border-top:1px solid #cfe0ee;background:#fff;',
    main: 'flex:1;min-width:0;cursor:pointer;font-family:Arial,sans-serif;min-height:44px;display:flex;flex-direction:column;justify-content:center;',
    title: 'font-weight:700;font-size:15px;color:#0C447C;',
    sub: 'font-size:12px;color:#6b6350;margin-top:2px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;',
    ico: 'width:44px;height:44px;flex:0 0 auto;border:none;background:none;cursor:pointer;line-height:1;padding:0;font-family:Arial,sans-serif;'
  };
  function folderNameTaken(name, exceptId){
    return savedFolders.some(function(f){ return f.id !== exceptId && f.name.toLowerCase() === name.toLowerCase(); });
  }
  async function createReportFolder(name){
    var inserted = await apiJson('/saved_report_folders', 'POST', { name: name }, 'return=representation');
    var f = inserted[0]; savedFolders.push(f);
    savedFolders.sort(function(a, b){ return a.name.localeCompare(b.name); });
    return f;
  }

  // "Save This Report": name + folder, saves the question and Claude's answer
  async function saveReportModal(spec, done){
    if(!savedLoaded && !(await loadSavedReports())) return;
    var opts = savedFolders.map(function(f){ return '<option value="' + f.id + '">' + escapeHtml(f.name) + '</option>'; }).join('');
    var modal = openModal(
      '<div class="modal-title">Save This Report</div>' +
      '<div class="field"><label>Report Name</label><input type="text" id="svrName" placeholder="e.g. Open cows by owner" value="' + escapeHtml(spec.name || '') + '" autofocus/></div>' +
      '<div class="field"><label>Folder</label><select id="svrFolder">' + opts + '<option value="__new__">+ New folder…</option></select></div>' +
      '<div class="field ' + (savedFolders.length ? 'hidden' : '') + '" id="svrNewFolderField"><label>New Folder Name</label><input type="text" id="svrNewFolder" placeholder="e.g. Weaning"/></div>' +
      '<div style="font-family:Arial,sans-serif;font-size:12px;color:#6b6350;margin-bottom:12px;">Saves your question and Claude’s answer. Open it later, change the question if you want different data or columns, and tap Update to ask again.</div>' +
      '<div class="modal-actions"><button class="btn btn-outline" id="cancelSvr">Cancel</button><button class="btn btn-barn" id="confirmSvr">Save</button></div>');
    var sel = modal.querySelector('#svrFolder');
    sel.value = savedFolders.length ? sel.options[0].value : '__new__';
    sel.addEventListener('change', function(){ modal.querySelector('#svrNewFolderField').classList.toggle('hidden', sel.value !== '__new__'); });
    modal.querySelector('#cancelSvr').addEventListener('click', closeModal);
    modal.querySelector('#confirmSvr').addEventListener('click', async function(){
      var name = modal.querySelector('#svrName').value.trim();
      if(!name){ showToast('Type a report name'); return; }
      var folderId = sel.value, newName = '';
      if(folderId === '__new__'){
        newName = modal.querySelector('#svrNewFolder').value.trim();
        if(!newName){ showToast('Type a folder name'); return; }
        var existing = savedFolders.filter(function(f){ return f.name.toLowerCase() === newName.toLowerCase(); })[0];
        if(existing){ folderId = existing.id; newName = ''; }
      }
      if(folderId !== '__new__' && savedReports.some(function(r){ return r.folder_id === folderId && r.name.toLowerCase() === name.toLowerCase(); })){
        showToast('That name is already in this folder'); return;
      }
      var btn = modal.querySelector('#confirmSvr'); btn.disabled = true;
      try{
        if(folderId === '__new__'){ var f = await createReportFolder(newName); folderId = f.id; }
        var inserted = await apiJson('/saved_reports', 'POST', { folder_id: folderId, name: name, report_type: 'claude_answer', settings: spec.settings, starred: false }, 'return=representation');
        savedReports.unshift(inserted[0]);
        foldersOpen.add(folderId);
        closeModal();
        showToast('Report saved');
        if(onSavedChange) onSavedChange();
        if(done) done(inserted[0]);
      }catch(e){ btn.disabled = false; showToast('Could not save — try again'); }
    });
  }
  // "Save" on a report opened from Saved: replaces the saved question and answer
  async function replaceSavedReport(row, settings){
    try{
      await apiJson('/saved_reports?id=eq.' + encodeURIComponent(row.id), 'PATCH', { settings: settings, report_type: 'claude_answer' }, 'return=minimal');
      row.settings = settings; row.report_type = 'claude_answer';
      showToast('Saved report updated');
      if(onSavedChange) onSavedChange();
      return true;
    }catch(e){ showToast('Could not save — try again'); return false; }
  }

  function newFolderModal(after){
    var modal = openModal(
      '<div class="modal-title">New Folder</div>' +
      '<div class="field"><label>Folder Name</label><input type="text" id="nrfName" placeholder="e.g. Weaning, Preg Check, Sale Cows" autofocus/></div>' +
      '<div class="modal-actions"><button class="btn btn-outline" id="cancelNrf">Cancel</button><button class="btn btn-barn" id="confirmNrf">Make Folder</button></div>');
    modal.querySelector('#cancelNrf').addEventListener('click', closeModal);
    modal.querySelector('#confirmNrf').addEventListener('click', async function(){
      var name = modal.querySelector('#nrfName').value.trim();
      if(!name){ showToast('Type a folder name'); return; }
      if(folderNameTaken(name)){ showToast('That folder already exists'); return; }
      var btn = modal.querySelector('#confirmNrf'); btn.disabled = true;
      try{ var f = await createReportFolder(name); foldersOpen.add(f.id); closeModal(); after(); showToast('Folder made'); }
      catch(e){ btn.disabled = false; showToast('Could not make folder — try again'); }
    });
  }
  function renameFolderModal(id, after){
    var f = savedFolders.filter(function(x){ return x.id === id; })[0]; if(!f) return;
    var modal = openModal(
      '<div class="modal-title">Rename Folder</div>' +
      '<div class="field"><label>Folder Name</label><input type="text" id="rnfName" value="' + escapeHtml(f.name) + '" autofocus/></div>' +
      '<div class="modal-actions"><button class="btn btn-outline" id="cancelRnf">Cancel</button><button class="btn btn-barn" id="confirmRnf">Save</button></div>');
    var input = modal.querySelector('#rnfName');
    setTimeout(function(){ try{ input.focus(); input.select(); }catch(e){} }, 50);
    modal.querySelector('#cancelRnf').addEventListener('click', closeModal);
    modal.querySelector('#confirmRnf').addEventListener('click', async function(){
      var name = input.value.trim();
      if(!name){ showToast('Type a folder name'); return; }
      if(name === f.name){ closeModal(); return; }
      if(folderNameTaken(name, id)){ showToast('A folder with that name already exists'); return; }
      try{
        await apiJson('/saved_report_folders?id=eq.' + encodeURIComponent(id), 'PATCH', { name: name });
        f.name = name; savedFolders.sort(function(a, b){ return a.name.localeCompare(b.name); });
        closeModal(); after(); showToast('Folder renamed');
      }catch(e){ showToast('Could not rename — try again'); }
    });
  }
  async function deleteFolder(id, after){
    var f = savedFolders.filter(function(x){ return x.id === id; })[0]; if(!f) return;
    var n = savedReports.filter(function(r){ return r.folder_id === id; }).length;
    var msg = n ? 'Delete the folder "' + f.name + '" and the ' + n + ' saved report' + (n > 1 ? 's' : '') + ' inside it? This can\'t be undone.' : 'Delete the empty folder "' + f.name + '"?';
    if(!window.confirm(msg)) return;
    try{
      await apiJson('/saved_report_folders?id=eq.' + encodeURIComponent(id), 'DELETE');
      savedFolders = savedFolders.filter(function(x){ return x.id !== id; });
      savedReports = savedReports.filter(function(r){ return r.folder_id !== id; });
      after(); showToast('Folder deleted');
    }catch(e){ showToast('Could not delete — try again'); }
  }
  async function deleteSaved(id, after){
    var r = savedReports.filter(function(x){ return x.id === id; })[0]; if(!r) return;
    if(!window.confirm('Delete the saved report "' + r.name + '"? This can\'t be undone.')) return;
    try{
      await apiJson('/saved_reports?id=eq.' + encodeURIComponent(id), 'DELETE');
      savedReports = savedReports.filter(function(x){ return x.id !== id; });
      after(); showToast('Report deleted');
    }catch(e){ showToast('Could not delete — try again'); }
  }
  function editSavedModal(id, after){
    var r = savedReports.filter(function(x){ return x.id === id; })[0]; if(!r) return;
    var modal = openModal(
      '<div class="modal-title">Edit Report</div>' +
      '<div class="field"><label>Report Name</label><input type="text" id="edrName" value="' + escapeHtml(r.name) + '"/></div>' +
      '<div class="field"><label>Folder</label><select id="edrFolder">' + savedFolders.map(function(f){ return '<option value="' + f.id + '"' + (f.id === r.folder_id ? ' selected' : '') + '>' + escapeHtml(f.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="modal-actions"><button class="btn btn-outline" id="cancelEdr">Cancel</button><button class="btn btn-barn" id="confirmEdr">Save</button></div>' +
      '<button class="btn btn-full" id="deleteEdr" style="margin-top:10px;background:#fff;color:var(--barn);border:2px solid var(--barn);">Delete This Report</button>');
    modal.querySelector('#cancelEdr').addEventListener('click', closeModal);
    modal.querySelector('#deleteEdr').addEventListener('click', function(){ closeModal(); deleteSaved(id, after); });
    modal.querySelector('#confirmEdr').addEventListener('click', async function(){
      var name = modal.querySelector('#edrName').value.trim(), folder_id = modal.querySelector('#edrFolder').value;
      if(!name){ showToast('Type a report name'); return; }
      if(name === r.name && folder_id === r.folder_id){ closeModal(); return; }
      try{
        await apiJson('/saved_reports?id=eq.' + encodeURIComponent(id), 'PATCH', { name: name, folder_id: folder_id });
        r.name = name; r.folder_id = folder_id; closeModal(); after(); showToast('Report updated');
      }catch(e){ showToast('Could not save — try again'); }
    });
  }
  async function toggleStar(id, after){
    var r = savedReports.filter(function(x){ return x.id === id; })[0]; if(!r) return;
    var next = !r.starred; r.starred = next; after();
    try{ await apiJson('/saved_reports?id=eq.' + encodeURIComponent(id), 'PATCH', { starred: next }, 'return=minimal'); }
    catch(e){ r.starred = !next; after(); showToast('Could not change star — try again'); }
  }

  // The Saved Reports list (a pop-up over Ask Claude). onOpen(row) is called when a report is tapped.
  async function savedListModal(onOpen){
    savedManage = false;
    var modal = openModal(
      '<div class="modal-title" style="display:flex;justify-content:space-between;align-items:center;"><span>⭐ Saved Reports</span>' +
        '<button class="modal-top-close-btn" style="background:none;border:none;font-size:26px;color:#a08f6b;cursor:pointer;line-height:1;padding:0 2px;">&times;</button></div>' +
      '<div style="font-family:Arial,sans-serif;font-size:13px;color:#6b6350;margin-bottom:14px;">Tap a report to open it. Change the question and tap Update to ask again. Tap Manage to star, rename, move or delete.</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px;"><button class="btn btn-nav-tool" id="srNewFolder">+ New Folder</button><button class="btn btn-nav-tool" id="srManage">&#9998; Manage</button></div>' +
      '<div id="srContent"></div>' +
      '<div class="modal-actions"><button class="btn btn-outline btn-full" id="srClose">Close</button></div>');
    var content = modal.querySelector('#srContent');
    function row(r, showFolder){
      return '<div style="' + SR_CSS.row + '">' +
        (savedManage ? '<button data-act="star" data-id="' + r.id + '" title="Star" style="width:44px;height:44px;flex:0 0 44px;border:2px solid ' + (r.starred ? '#D9A21B' : '#2E88C4') + ';border-radius:6px;background:' + (r.starred ? '#FFF4D6' : '#fff') + ';color:' + (r.starred ? '#D9A21B' : '#2E88C4') + ';font-size:24px;line-height:1;cursor:pointer;padding:0;">' + (r.starred ? '★' : '☆') + '</button>' : '') +
        '<div data-act="open" data-id="' + r.id + '" style="' + SR_CSS.main + '"><div style="' + SR_CSS.title + '">' + escapeHtml(r.name) + '</div><div style="' + SR_CSS.sub + '">' + savedSub(r, showFolder) + '</div></div>' +
        (savedManage ? '<button data-act="editreport" data-id="' + r.id + '" title="Edit report" style="' + SR_CSS.ico + 'font-size:26px;color:#0C447C;">&#9998;</button>' : '') +
      '</div>';
    }
    function render(){
      var mine = savedReports.filter(isClaudeRow), hiddenN = savedReports.length - mine.length;
      var starred = mine.filter(function(r){ return r.starred; });
      var html = '';
      if(starred.length) html += '<div class="section-label" style="margin-top:0;">★ Starred</div><div style="' + SR_CSS.folder + '">' + starred.map(function(r){ return row(r, true); }).join('') + '</div>';
      html += '<div class="section-label" style="margin-top:' + (starred.length ? '12' : '0') + 'px;">Folders</div>';
      if(!savedFolders.length) html += '<div class="empty" style="padding:24px 20px;">No folders yet.<br/>Tap "+ New Folder" above, or save a report after you ask Claude.</div>';
      savedFolders.forEach(function(f){
        var inF = mine.filter(function(r){ return r.folder_id === f.id; }), open = foldersOpen.has(f.id);
        html += '<div style="' + SR_CSS.folder + '"><div style="' + SR_CSS.head + '">' +
          '<div data-act="toggle" data-id="' + f.id + '" style="' + SR_CSS.fname + '">' + (open ? '📂' : '📁') + '&nbsp;' + escapeHtml(f.name) + '<span style="font-weight:400;font-size:13px;color:#6b6350;margin-left:8px;">' + inF.length + ' report' + (inF.length === 1 ? '' : 's') + '</span></div>' +
          (savedManage ? '<button data-act="renamefolder" data-id="' + f.id + '" title="Rename folder" style="' + SR_CSS.ico + 'font-size:26px;color:#0C447C;">&#9998;</button><button data-act="delfolder" data-id="' + f.id + '" title="Delete folder" style="' + SR_CSS.ico + 'font-size:34px;color:var(--barn);">&times;</button>' : '') +
          '</div>' + (open ? (inF.length ? inF.map(function(r){ return row(r, false); }).join('') : '<div style="font-family:Arial,sans-serif;font-size:13px;color:#8a8163;padding:12px;background:#fff;">Empty folder.</div>') : '') + '</div>';
      });
      if(hiddenN > 0) html += '<div style="font-family:Arial,sans-serif;font-size:12px;color:#8a8163;margin-top:6px;">' + hiddenN + ' other saved report' + (hiddenN === 1 ? ' is' : 's are') + ' from CHAmp’s Cow Search and ' + (hiddenN === 1 ? 'is' : 'are') + ' not shown here.</div>';
      content.innerHTML = html;
      if(onSavedChange) onSavedChange();
      var mb = modal.querySelector('#srManage');
      mb.innerHTML = savedManage ? '&#10003; Done' : '&#9998; Manage'; mb.style.background = savedManage ? '#3C9142' : ''; mb.style.color = savedManage ? '#fff' : '';
    }
    modal.querySelector('#srClose').addEventListener('click', closeModal);
    modal.querySelector('.modal-top-close-btn').addEventListener('click', closeModal);
    modal.querySelector('#srNewFolder').addEventListener('click', function(){ newFolderModal(render); });
    modal.querySelector('#srManage').addEventListener('click', function(){ savedManage = !savedManage; render(); });
    content.addEventListener('click', function(e){
      var t = e.target.closest('[data-act]'); if(!t) return;
      var act = t.getAttribute('data-act'), id = t.getAttribute('data-id');
      if(act === 'toggle'){ if(foldersOpen.has(id)) foldersOpen.delete(id); else foldersOpen.add(id); render(); }
      else if(act === 'open'){ var r = savedReports.filter(function(x){ return x.id === id; })[0]; if(r){ closeModal(); onOpen(r); } }
      else if(act === 'star') toggleStar(id, render);
      else if(act === 'editreport') editSavedModal(id, render);
      else if(act === 'renamefolder') renameFolderModal(id, render);
      else if(act === 'delfolder') deleteFolder(id, render);
    });
    render();
    if(!(await loadSavedReports())) return;
    render();
  }

  function askClaudeModal(){
    Lite.addStyles(); S.addFormStyles();
    var getPass = function(){ try{ return localStorage.getItem(PASS_KEY) || ''; }catch(e){ return ''; } };
    var setPass = function(v){ try{ if(v) localStorage.setItem(PASS_KEY, v); else localStorage.removeItem(PASS_KEY); }catch(e){} };
    var fieldLbl = 'font-family:Arial,sans-serif;font-size:12px;font-weight:700;color:#0C447C;display:block;margin-bottom:4px;';
    var inputCss = 'width:100%;box-sizing:border-box;background:#fff;border:2px solid #2E88C4;border-radius:10px;padding:10px 12px;font-family:Arial,sans-serif;font-size:16px;color:#2B2620;';
    var modal = openModal(
      '<div class="modal-title" style="display:flex;justify-content:space-between;align-items:center;">' +
        '<span>Ask Claude</span>' +
        '<button class="modal-top-close-btn" style="background:none;border:none;font-size:26px;color:#a08f6b;cursor:pointer;line-height:1;padding:0 2px;">&times;</button>' +
      '</div>' +
      '<div style="font-family:Arial,sans-serif;font-size:12px;color:#8a8163;margin-bottom:10px;">Ask any question about your herd. Claude looks up your records and answers in plain words. It can only read; it never changes anything. Needs a signal.</div>' +
      '<div class="modal-actions" style="margin-bottom:10px;"><button class="btn btn-nav-tool btn-full" id="acSavedBtn" style="justify-content:center;">\u2b50 Saved Reports</button></div>' +
      '<div id="acStarred" class="hidden" style="margin-bottom:12px;"></div>' +
      '<div id="acSavedBanner" class="hidden" style="background:#FFF4D6;border:2px solid #D9A21B;border-radius:8px;padding:8px 12px;margin-bottom:12px;font-family:Arial,sans-serif;font-size:13px;color:#2B2620;"></div>' +
      '<div id="acPassWrap" class="hidden" style="background:#E6F1FB;border-radius:8px;padding:10px 12px;margin-bottom:12px;">' +
        '<label style="' + fieldLbl + '">Passcode (asked once, then remembered on this phone)</label>' +
        '<input type="password" id="acPass" autocomplete="off" style="' + inputCss + '"/>' +
      '</div>' +
      '<div style="background:#E6F1FB;border-radius:8px;padding:10px 12px;margin-bottom:12px;">' +
        '<label style="' + fieldLbl + '">Your question</label>' +
        '<textarea id="acQuestion" rows="3" placeholder="Example: Which cows in the Birthing Lot are not Due Soon?" style="' + inputCss + 'resize:vertical;"></textarea>' +
        '<label style="' + fieldLbl + 'margin-top:10px;">Answer as</label>' +
        '<select id="acFormat" style="' + inputCss + '"><option value="paragraph">Paragraph</option><option value="table">Table</option></select>' +
      '</div>' +
      '<div class="modal-actions"><button class="btn btn-nav-tool btn-full" id="acAskBtn" style="justify-content:center;">💬 Ask</button></div>' +
      '<div id="acStatus" style="font-family:Arial,sans-serif;font-size:13px;color:#6b6350;margin:10px 0;"></div>' +
      '<div id="acAnswerWrap" class="hidden">' +
        '<div id="acAnswer" style="background:#fff;border:2px solid #2E88C4;border-radius:10px;padding:12px;font-family:Arial,sans-serif;font-size:14px;line-height:1.45;color:#2B2620;margin-bottom:10px;"></div>' +
        '<details style="font-family:Arial,sans-serif;font-size:12px;color:#0C447C;margin-bottom:14px;">' +
          '<summary style="cursor:pointer;font-weight:700;">Here\'s what I looked at</summary>' +
          '<ul id="acLooked" style="margin:6px 0 0 18px;padding:0;color:#6b6350;"></ul>' +
        '</details>' +
        '<div class="modal-actions"><button class="btn btn-nav-tool btn-full" id="acUpdateBtn" style="justify-content:center;">\ud83d\udd04 Update</button></div>' +
        '<div class="modal-actions" id="acSaveRow"><button class="btn btn-nav-tool btn-full" id="acSaveBtn" style="justify-content:center;">\u2b50 Save Report</button><button class="btn btn-nav-tool btn-full hidden" id="acSaveNewBtn" style="justify-content:center;">Save As New</button></div>' +
        '<div class="modal-actions"><button class="btn btn-barn" id="acPrintBtn">🖨️ Print</button></div>' +
        '<div class="modal-actions"><button class="btn btn-nav-tool btn-full" id="acTextBtn" style="justify-content:center;">📱 Text</button></div>' +
        '<div class="modal-actions"><button class="btn btn-nav-tool btn-full hidden" id="acColsBtn" style="justify-content:center;">☰ Columns</button></div>' +
        '<div id="acColsPanel" class="hidden" style="background:#E6F1FB;border-radius:8px;padding:10px 12px;margin-bottom:12px;font-family:Arial,sans-serif;font-size:14px;color:#2B2620;"></div>' +
      '</div>' +
      '<div class="modal-actions"><button class="btn btn-outline btn-full" id="acCloseBtn">Close</button></div>');
    var q = modal.querySelector('#acQuestion'), passWrap = modal.querySelector('#acPassWrap'), passIn = modal.querySelector('#acPass');
    var status = modal.querySelector('#acStatus'), askBtn = modal.querySelector('#acAskBtn'), ansWrap = modal.querySelector('#acAnswerWrap');
    var ansEl = modal.querySelector('#acAnswer'), lookedEl = modal.querySelector('#acLooked');
    var colsBtn = modal.querySelector('#acColsBtn'), colsPanel = modal.querySelector('#acColsPanel'), fmtSel = modal.querySelector('#acFormat');
    try{ var sf = localStorage.getItem(FMT_KEY); if(sf === 'table' || sf === 'paragraph') fmtSel.value = sf; }catch(e){}
    fmtSel.addEventListener('change', function(){ try{ localStorage.setItem(FMT_KEY, fmtSel.value); }catch(e){} });
    var current = { question: '', answer: '', looked: [], report: null, hidden: [] };
    var savedRow = null;  // savedRow = the saved report opened from Saved Reports
    var banner = modal.querySelector('#acSavedBanner'), saveBtn = modal.querySelector('#acSaveBtn'), saveNewBtn = modal.querySelector('#acSaveNewBtn');
    function drawSaveButtons(){
      askBtn.innerHTML = savedRow ? '\ud83d\udd04 Update' : '\ud83d\udcac Ask';
      saveBtn.innerHTML = savedRow ? '\ud83d\udcbe Save (replace saved)' : '\u2b50 Save Report';
      saveNewBtn.classList.toggle('hidden', !savedRow);
      if(savedRow){
        var st = savedRow.settings || {};
        banner.innerHTML = '<b>' + escapeHtml(savedRow.name) + '</b> \u2014 saved answer' + (st.saved_on ? ' from ' + escapeHtml(fmtDateShort(st.saved_on)) : '') + '. Change the question if you want different data or columns, then tap Update.';
        banner.classList.remove('hidden');
      } else banner.classList.add('hidden');
    }
    function settingsNow(){
      return { question: current.question, answer: current.answer, looked: current.looked, report: current.report, hidden: current.hidden, format: fmtSel.value, saved_on: todayLocal() };
    }
    function openSavedRow(row){
      var st = row.settings || {};
      savedRow = row;
      q.value = st.question || '';
      if(st.format === 'table' || st.format === 'paragraph') fmtSel.value = st.format;
      if(row.report_type === 'claude_answer' && (st.answer || st.report)){
        current = { question: st.question || '', answer: st.answer || '', looked: st.looked || [], report: st.report || null, hidden: st.hidden || [] };
        colsPanel.classList.add('hidden'); drawAnswer();
        colsBtn.classList.toggle('hidden', !current.report);
        lookedEl.innerHTML = current.looked.length ? current.looked.map(function(x){ return '<li>' + escapeHtml(x) + '</li>'; }).join('') : '<li>No lookups were needed.</li>';
        ansWrap.classList.remove('hidden'); status.textContent = '';
      } else {  // a saved question only (from CHAmp): ask it now
        ansWrap.classList.add('hidden'); drawSaveButtons(); ask(); return;
      }
      drawSaveButtons();
    }
    if(!getPass()) passWrap.classList.remove('hidden');

    function drawAnswer(){
      ansEl.innerHTML = current.report ? claudeReportHtml(claudeVisibleReport(current.report, current.hidden)) : claudeFmtAnswer(current.answer);
    }
    function drawColsPanel(){
      var cols = current.report ? current.report.columns : [];
      colsPanel.innerHTML = '<div style="font-size:12px;font-weight:700;color:#0C447C;margin-bottom:6px;">Check the columns you want. Print and Text use only the checked ones.</div>' +
        cols.map(function(c, i){
          return '<label style="display:flex;align-items:center;gap:10px;padding:6px 0;cursor:pointer;"><input type="checkbox" data-ci="' + i + '" ' + (current.hidden.indexOf(i) !== -1 ? '' : 'checked') + ' style="width:20px;height:20px;accent-color:#2E88C4;"/> ' + escapeHtml(c) + '</label>';
        }).join('');
    }
    colsBtn.addEventListener('click', function(){
      if(colsPanel.classList.contains('hidden')){ drawColsPanel(); colsPanel.classList.remove('hidden'); }
      else colsPanel.classList.add('hidden');
    });
    colsPanel.addEventListener('change', function(e){
      var cb = e.target.closest('input[data-ci]'); if(!cb) return;
      var i = parseInt(cb.getAttribute('data-ci'), 10), total = current.report.columns.length;
      if(!cb.checked && current.hidden.length >= total - 1){ cb.checked = true; showToast('Keep at least one column'); return; }
      current.hidden = cb.checked ? current.hidden.filter(function(x){ return x !== i; }) : current.hidden.concat(i);
      drawAnswer();
    });
    async function ask(){
      var question = q.value.trim();
      if(!question){ status.textContent = 'Type your question first.'; return; }
      var pass = getPass();
      if(!pass){
        pass = passIn.value.trim();
        if(!pass){ status.textContent = 'Enter your passcode first.'; passWrap.classList.remove('hidden'); return; }
      }
      askBtn.disabled = true;
      ansWrap.classList.add('hidden');
      status.textContent = 'Looking through your records… this can take up to a minute.';
      var ctrl = new AbortController(), timer = setTimeout(function(){ ctrl.abort(); }, 90000);
      try{
        var r = await fetch(URL_ASK, {
          method: 'POST', signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json', 'apikey': Lite.HEADERS.apikey, 'x-passcode': pass },
          body: JSON.stringify({ question: question, format: fmtSel.value })
        });
        var data = null;
        try{ data = await r.json(); }catch(e){}
        if(r.ok && data && data.ok){
          setPass(pass);
          passWrap.classList.add('hidden');
          current = { question: question, answer: data.answer || '', looked: data.looked_at || [], report: data.report || null, hidden: [] };
          colsPanel.classList.add('hidden');
          drawAnswer();
          colsBtn.classList.toggle('hidden', !current.report);
          lookedEl.innerHTML = current.looked.length ? current.looked.map(function(x){ return '<li>' + escapeHtml(x) + '</li>'; }).join('') : '<li>No lookups were needed.</li>';
          ansWrap.classList.remove('hidden');
          status.textContent = '';
          drawSaveButtons();
        } else {
          if(data && data.error === 'wrong_passcode'){ setPass(''); passWrap.classList.remove('hidden'); passIn.value = ''; }
          status.textContent = (data && data.message) ? data.message : 'Something went wrong. Try again.';
        }
      }catch(e){
        status.textContent = (e && e.name === 'AbortError') ? 'That took too long. Try a simpler question.' : 'Could not reach Claude. Check your signal and try again.';
      }finally{
        clearTimeout(timer);
        askBtn.disabled = false;
      }
    }
    askBtn.addEventListener('click', ask);
    modal.querySelector('#acCloseBtn').addEventListener('click', closeModal);
    modal.querySelector('.modal-top-close-btn').addEventListener('click', closeModal);
    modal.querySelector('#acPrintBtn').addEventListener('click', function(){ claudePrintAnswer(Object.assign({}, current, { report: claudeVisibleReport(current.report, current.hidden) })); });
    modal.querySelector('#acTextBtn').addEventListener('click', function(){
      var entries = claudeTextEntries(current);
      if(!entries.length){ showToast('Nothing to text'); return; }
      var title = ((current.report && current.report.title) || 'Ask Claude').replace(/[<>&]/g, '');
      sendText(title, entries);
    });
    modal.querySelector('#acUpdateBtn').addEventListener('click', ask);
    modal.querySelector('#acSavedBtn').addEventListener('click', function(){ savedListModal(openSavedRow); });
    saveBtn.addEventListener('click', async function(){
      if(!current.answer && !current.report){ showToast('Ask a question first'); return; }
      if(savedRow){ saveBtn.disabled = true; await replaceSavedReport(savedRow, settingsNow()); saveBtn.disabled = false; drawSaveButtons(); return; }
      var def = (current.question || '').replace(/\s+/g, ' ').slice(0, 60);
      saveReportModal({ name: def, settings: settingsNow() }, function(row){ savedRow = row; drawSaveButtons(); });
    });
    saveNewBtn.addEventListener('click', function(){
      var def = (current.question || '').replace(/\s+/g, ' ').slice(0, 60);
      saveReportModal({ name: def, settings: settingsNow() }, function(row){ savedRow = row; drawSaveButtons(); });
    });
    var starEl = modal.querySelector('#acStarred');
    function drawStarred(){
      var list = savedReports.filter(function(r){ return r.starred && isClaudeRow(r); });
      if(!list.length){ starEl.classList.add('hidden'); starEl.innerHTML = ''; return; }
      starEl.innerHTML = '<div style="font-family:Arial,sans-serif;font-size:12px;font-weight:700;color:#0C447C;margin-bottom:6px;">\u2605 Starred</div>' +
        list.map(function(r){ return '<button class="btn btn-nav-tool btn-full" data-star-id="' + r.id + '" style="justify-content:flex-start;text-align:left;margin-bottom:6px;">' + escapeHtml(r.name) + '</button>'; }).join('');
      starEl.classList.remove('hidden');
    }
    starEl.addEventListener('click', function(e){
      var b = e.target.closest('[data-star-id]'); if(!b) return;
      var r = savedReports.filter(function(x){ return x.id === b.getAttribute('data-star-id'); })[0]; if(r) openSavedRow(r);
    });
    onSavedChange = drawStarred;
    drawStarred();
    loadSavedReports().then(function(good){ if(good) drawStarred(); });
    drawSaveButtons();
    setTimeout(function(){ try{ (getPass() ? q : passIn).focus(); }catch(e){} }, 50);
  }
  Lite.askClaude = { open: askClaudeModal };
})();
