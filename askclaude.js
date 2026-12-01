/* CHAmp-Lite extra: Ask Claude. NOT loaded at startup.
 * CHAmp's own screen, copied: type a question, Claude looks through your records (read only) and answers.
 * Differences: the passcode and the Paragraph/Table choice are kept under Lite's own names (champlite_...),
 * and Export to Excel and Save Question are not included. Print, Text and Columns are. */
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
    setTimeout(function(){ try{ (getPass() ? q : passIn).focus(); }catch(e){} }, 50);
  }
  Lite.askClaude = { open: askClaudeModal };
})();
