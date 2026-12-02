/* CHAmp-Lite extra: Settings and App Info. NOT loaded at startup.
 * Settings is CHAmp's own pop-up, copied, with two differences:
 *  - the sign-in email is not in this (public) code; it is typed once and kept on this phone only
 *  - CHAmp's Home-button arranging is left out (Lite's Home is laid out differently)
 * The password is checked by the database's sign-in and is never saved. */
(function(){
  'use strict';
  if(Lite.settings) return;
  var D = Lite.data, HEADERS = Lite.HEADERS;
  var SUPABASE_URL = 'https://nuutfigyhjyqhtxotuln.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_jvBVaIs5ZYmOUuE8o28mqQ_RMipD5Xw';   // public key, same one CHAmp uses
  var EMAIL_KEY = 'champlite_login_email_v1';
  function el(id){ return document.getElementById(id); }
  function esc(s){ return Lite.escapeHtml(s); }

  (function(){
    var st = document.createElement('style');
    st.textContent = '#app #appInfoView{padding-left:4px;padding-right:4px;color:#2B2620;}' +
      '#app #appInfoView .modal-title{font-size:22px;font-weight:700;margin:0 0 16px;font-family:Arial,sans-serif;color:#2B2620;}' +
      '.setting-row{display:flex;align-items:center;justify-content:space-between;gap:12px;background:#fff;border:1.5px solid #2E88C4;border-radius:10px;padding:11px 14px;margin-bottom:12px;font-family:Arial,sans-serif;font-size:14px;color:#0C5A8E;font-weight:700;}' +
      '.setting-row .setting-sub{display:block;font-size:11px;font-weight:400;color:#44627F;margin-top:2px;}' +
      '.switch{position:relative;display:inline-block;width:50px;height:28px;flex:none;}' +
      '.switch input{opacity:0;width:0;height:0;position:absolute;}' +
      '.switch .slider{position:absolute;inset:0;background:#B8C4CF;border-radius:28px;cursor:pointer;transition:background .2s;}' +
      '.switch .slider::before{content:"";position:absolute;height:22px;width:22px;left:3px;top:3px;background:#fff;border-radius:50%;transition:transform .2s;box-shadow:0 1px 3px rgba(0,0,0,.3);}' +
      '.switch input:checked + .slider{background:#2E88C4;}' +
      '.switch input:checked + .slider::before{transform:translateX(22px);}';
    document.head.appendChild(st);
  })();

  function openModal(html){
    var m = Lite.openModal(html); m.style.color = '#2B2620';
    var t = m.querySelector('.modal-title'); if(t) t.style.color = '#2B2620';
    return m;
  }
  function savedEmail(){ try{ return localStorage.getItem(EMAIL_KEY) || ''; }catch(e){ return ''; } }

  // Same check CHAmp makes: the typed password is turned into the Vault sign-in code and the database says yes or no.
  async function checkVaultPassword(email, pw){
    var enc = new TextEncoder();
    var bk = await crypto.subtle.importKey('raw', enc.encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits({ name:'PBKDF2', hash:'SHA-256', salt:enc.encode('champ-vault-login-v1'), iterations:250000 }, bk, 256);
    var s = ''; new Uint8Array(bits).forEach(function(b){ s += String.fromCharCode(b); });
    var res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=password', {
      method:'POST', headers:{ 'apikey':SUPABASE_KEY, 'Content-Type':'application/json' }, cache:'no-store',
      body: JSON.stringify({ email: email, password: btoa(s) })
    });
    var json = null; try{ json = await res.json(); }catch(e){}
    if(res.ok && json && json.access_token){
      // signed in only to prove the password; sign right back out
      try{ fetch(SUPABASE_URL + '/auth/v1/logout', { method:'POST', headers:{ 'apikey':SUPABASE_KEY, 'Authorization':'Bearer ' + json.access_token, 'Content-Type':'application/json' }, body:'{}' }).catch(function(){}); }catch(e){}
      return 'ok';
    }
    return res.status === 429 ? 'toomany' : 'wrong';
  }

  function hideLaNow(){
    var on = true;
    (D.app_settings || []).forEach(function(r){ if(r.key === 'hide_la_breeding_activity') on = (r.value !== 'false'); });
    return on;
  }
  async function saveLaBreedingSetting(on, toggle){
    try{
      await Lite.api('/app_settings', {
        method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'resolution=merge-duplicates,return=representation'}),
        body: JSON.stringify({ key:'hide_la_breeding_activity', value: on ? 'true' : 'false', updated_at: new Date().toISOString() })
      });
      var rows = (D.app_settings || []).filter(function(r){ return r.key !== 'hide_la_breeding_activity'; });
      rows.push({ key:'hide_la_breeding_activity', value: on ? 'true' : 'false' });
      D.app_settings = rows; Lite.saveCopy('app_settings');
    }catch(e){
      toggle.checked = hideLaNow();   // could not save: put the switch back the way it was
      Lite.toast('Could not save — try again');
    }
  }

  // Home arrangement: arrows and a Main/More switch; each change is saved at once (needs signal) and put back if it cannot be.
  function wireHomeLayout(modal){
    var list = modal.querySelector('#menuSetList'), msg = modal.querySelector('#menuSetMsg');
    var T = Lite.homeTiles, labels = {}; T.defs.forEach(function(d){ labels[d[0]] = d[1]; });
    var arrowStyle = 'width:34px;height:34px;padding:0;font-size:16px;line-height:1;border:2px solid #0C5A8E;border-radius:8px;background:#fff;color:#0C5A8E;cursor:pointer;';
    var busy = false;
    function draw(){
      var lay = T.layout();
      list.innerHTML = '<div style="font-family:Arial,sans-serif;font-size:13px;color:#44627F;padding:4px 0 2px;">Pick where each button goes: Top (up to ' + T.topMax + ', next to Profile), Main, or More (second page, blue arrow on Home). Profile stays fixed. The arrows set the order.</div>' +
        '<div class="setting-row" style="gap:8px;font-family:Arial,sans-serif;font-size:11px;font-weight:700;color:#0C5A8E;"><span style="flex:1;"></span><span style="width:76px;"></span><span style="width:46px;text-align:center;">Top</span><span style="width:46px;text-align:center;">Main</span><span style="width:46px;text-align:center;">More</span></div>' +
        lay.order.map(function(k, i){
          var zone = lay.top.indexOf(k) !== -1 ? 'top' : (lay.more.indexOf(k) !== -1 ? 'more' : 'main'), first = i === 0, last = i === lay.order.length - 1;
          function radio(z){ return '<label style="width:46px;display:flex;justify-content:center;"><input type="radio" name="zone-' + k + '" data-zone-id="' + k + '" value="' + z + '"' + (zone === z ? ' checked' : '') + ' style="width:22px;height:22px;accent-color:#0C5A8E;"/></label>'; }
          return '<div class="setting-row" style="align-items:center;gap:8px;">' +
            '<span style="flex:1;min-width:0;">' + esc(labels[k]) + '</span>' +
            '<button type="button" data-up="' + k + '" style="' + arrowStyle + (first ? 'opacity:.3;' : '') + '" aria-label="Move ' + esc(labels[k]) + ' up">&#9650;</button>' +
            '<button type="button" data-down="' + k + '" style="' + arrowStyle + (last ? 'opacity:.3;' : '') + '" aria-label="Move ' + esc(labels[k]) + ' down">&#9660;</button>' +
            radio('top') + radio('main') + radio('more') + '</div>';
        }).join('');
    }
    async function save(next){
      var before = T.layout();
      function put(lay){
        var rows = (D.app_settings || []).filter(function(r){ return r.key !== T.key; });
        rows.push({ key: T.key, value: JSON.stringify(lay) });
        D.app_settings = rows;
      }
      put(next); draw(); busy = true; msg.textContent = '';
      try{
        await Lite.api('/app_settings', {
          method:'POST', headers: Object.assign({}, HEADERS, {'Prefer':'resolution=merge-duplicates,return=representation'}),
          body: JSON.stringify({ key: T.key, value: JSON.stringify(next), updated_at: new Date().toISOString() })
        });
        Lite.saveCopy('app_settings');
      }catch(e){
        put(before); draw();   // could not save: put it back the way it was
        msg.textContent = 'Could not save \u2014 check your signal and try again.';
      }
      busy = false;
    }
    list.addEventListener('click', function(e){
      var btn = e.target.closest('button'); if(!btn || busy) return;
      var up = btn.getAttribute('data-up'), down = btn.getAttribute('data-down');
      if(!up && !down) return;
      var lay = T.layout(), id = up || down, i = lay.order.indexOf(id), j = i + (up ? -1 : 1);
      if(j < 0 || j >= lay.order.length) return;
      var order = lay.order.slice(); order[i] = order[j]; order[j] = id;
      save({ order: order, more: lay.more, top: lay.top });
    });
    list.addEventListener('change', function(e){
      var rb = e.target, id = rb.getAttribute('data-zone-id'); if(!id) return;
      if(busy){ draw(); return; }
      var lay = T.layout(), zone = rb.value;
      var top = lay.top.filter(function(k){ return k !== id; }), more = lay.more.filter(function(k){ return k !== id; });
      if(zone === 'top'){
        if(top.length >= T.topMax){ msg.textContent = 'The top row is full (' + T.topMax + '). Move one of them to Main or More first.'; draw(); return; }
        top.push(id);
      } else if(zone === 'more') more.push(id);
      msg.textContent = '';
      save({ order: lay.order, more: more, top: top });
    });
    draw();
    return draw;
  }

  function openSettings(){
    Lite.need(['app_settings']);
    var known = savedEmail();
    var modal = openModal(`
      <div class="modal-title">Settings</div>
      <div id="settingsLock">
        <div style="font-family:Arial,sans-serif;font-size:13px;color:#44627F;margin-bottom:12px;">Enter your Vault password to open Settings.</div>
        ${known ? '' : '<div class="field"><label>Sign-in email (asked once, kept on this phone only)</label><input type="email" id="settingsEmail" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"/></div>'}
        <div class="field"><label>Password</label><input type="text" id="settingsPw" name="settings-code" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" style="-webkit-text-security:disc;text-security:disc;" readonly onfocus="this.removeAttribute('readonly')"/></div>
        <div id="settingsMsg" style="font-family:Arial,sans-serif;font-size:13px;color:#6F2E24;min-height:18px;margin-bottom:8px;"></div>
        <div class="modal-actions">
          <button class="btn btn-nav-tool" id="settingsUnlockBtn" style="justify-content:center;">Unlock</button>
          <button class="btn btn-barn" id="settingsCancelBtn">Cancel</button>
        </div>
      </div>
      <div id="settingsBody" class="hidden">
        <label class="setting-row" for="showLaBreedingToggle">
          <span>Hide LA breeding activity<span class="setting-sub">On hides breedings of cows owned by LA from the Activity report and its count.</span></span>
          <span class="switch"><input type="checkbox" id="showLaBreedingToggle"/><span class="slider"></span></span>
        </label>
        <div style="font-family:Arial,sans-serif;font-weight:700;font-size:14px;color:#0C5A8E;margin:14px 0 4px;">Home screen buttons</div>
        <div style="font-family:Arial,sans-serif;font-size:13px;color:#44627F;margin-bottom:6px;">Use the arrows to move a button up or down. The switch shows (on) or hides (off) it on Home. Utilities always stays on, since Settings is inside it. Same on every device.</div>
        <div id="menuSetMsg" style="font-family:Arial,sans-serif;font-size:13px;color:#6F2E24;min-height:18px;"></div>
        <div id="menuSetList"></div>
        <div class="modal-actions"><button class="btn btn-barn btn-full" id="settingsCloseBtn">Close</button></div>
      </div>
    `);
    var pwEl = modal.querySelector('#settingsPw'), emailEl = modal.querySelector('#settingsEmail'), msgEl = modal.querySelector('#settingsMsg'), goBtn = modal.querySelector('#settingsUnlockBtn');
    var working = false;
    async function tryUnlock(){
      if(working) return;
      var pw = pwEl.value, email = known || (emailEl ? emailEl.value.trim() : '');
      if(!email){ msgEl.textContent = 'Enter your sign-in email.'; return; }
      if(!pw){ msgEl.textContent = 'Enter your Vault password.'; return; }
      working = true; goBtn.disabled = true; goBtn.textContent = 'Checking…'; msgEl.textContent = '';
      var result = 'error';
      try{ result = await checkVaultPassword(email, pw); }catch(e){ result = 'error'; }
      working = false; goBtn.disabled = false; goBtn.textContent = 'Unlock';
      pwEl.value = '';
      if(result === 'ok'){
        if(!known){ try{ localStorage.setItem(EMAIL_KEY, email); }catch(e){} known = email; }
        modal.querySelector('#settingsLock').classList.add('hidden');
        modal.querySelector('#settingsBody').classList.remove('hidden');
        var t = modal.querySelector('#showLaBreedingToggle');
        t.checked = hideLaNow();
        var redraw = wireHomeLayout(modal);
        // pick up a change made on another device
        Lite.load(['app_settings']).then(function(){ if(t.isConnected){ t.checked = hideLaNow(); redraw(); } }).catch(function(){});
        t.addEventListener('change', function(e){ saveLaBreedingSetting(e.target.checked, t); });
      } else {
        msgEl.textContent = result === 'toomany' ? 'Too many tries. Wait a few minutes and try again.'
          : result === 'wrong' ? 'That password or email is not right.'
          : 'Could not check the password. Check your signal and try again.';
      }
    }
    goBtn.addEventListener('click', tryUnlock);
    pwEl.addEventListener('keydown', function(e){ if(e.key === 'Enter') tryUnlock(); });
    modal.querySelector('#settingsCancelBtn').addEventListener('click', Lite.closeModal);
    modal.querySelector('#settingsCloseBtn').addEventListener('click', Lite.closeModal);
    setTimeout(function(){ try{ (emailEl || pwEl).focus(); }catch(e){} }, 50);
  }
  Lite.settings = { open: openSettings };

  Lite.register('appInfo', function(root){
    Lite.addStyles(); Lite.records.shared.addFormStyles();
    Lite.setSubtitle('App Info');
    root.innerHTML = `<div class="view" id="appInfoView">
    <button class="btn btn-outline btn-full" id="appInfoHomeBtn" style="margin-bottom:16px;">🏠 Home</button>
    <div class="modal-title" style="margin-bottom:16px;">App Info / Handoff Guide</div>
    <div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:var(--ink);">

      <div class="section-label" style="margin-top:0;">What This App Is</div>
      <p>CHAmp Lite is the quick-start, field version of the Herd Health Ledger (CHAmp), built for Farnan Cattle Company. It uses the same cow records as CHAmp, so a change made in one shows up in the other.</p>

      <div class="section-label">How It's Built</div>
      <p>It's a small web app with no app store and no install: one page (<code>index.html</code>) plus a few small files, each with a version number like <code>?v=14</code>. A phone only downloads the files that changed. Rarely used screens (Utilities lists, Export, Settings and so on) load only when tapped. Data is stored in a separate database service (Supabase), not in the files.</p>

      <div class="section-label">Where Things Live</div>
      <p><b>Live app:</b> farnanjeff-mark.github.io/CHAmp-Lite/<br/>
      <b>Code (GitHub):</b> github.com/farnanjeff-mark/CHAmp-Lite<br/>
      <b>Database (Supabase):</b> project at nuutfigyhjyqhtxotuln.supabase.co (shared with CHAmp)</p>

      <div class="section-label">Making a Change</div>
      <p>Someone (a developer, or an AI coding assistant like Claude) edits the file for that screen, raises its <code>?v=</code> number in <code>index.html</code>, then commits to GitHub. Wait for the green checkmark under the repo's "Actions" tab and the live site updates within a minute or two. Phones pick up the new files the next time Lite is opened with signal.</p>

      <div class="section-label">You Can Manage Yourself (No Code Needed)</div>
      <p>These have their own "+ Add" and remove buttons right in the app:</p>
      <p>• Bulls — Utilities → Breed Lists<br/>
      • Medicines — Utilities → Meds<br/>
      • Locations — Utilities → Locations<br/>
      • Owners — Utilities → Owners<br/>
      • Buyers — Utilities → Buyers<br/>
      • Groups — Utilities → Groups<br/>
      • Reasons — Utilities → Reasons<br/>
      • Equipment — Farm Ops → Equipment Maintenance<br/>
      • Text Recipients — Utilities → Text a List → Manage recipients</p>

      <div class="section-label">Still Needs a Developer to Change</div>
      <p>Status (Active/Sold/Deceased), Herd Season (Spring/Fall), Birth Assist, and Pregnancy Method are built into the code on purpose, because the app's logic depends on those exact values.</p>

      <div class="section-label">Database Changes</div>
      <p>Lite never changes the database's tables. If CHAmp needs a database change, make it first; Lite reads the same tables.</p>

      <div class="section-label">Access Needed to Maintain This App</div>
      <p>Whoever takes this over will need to be added as a collaborator on the GitHub repo, and given access to the Supabase project (or the login credentials for both). Without that access, this document alone won't be enough — make sure a trusted person actually has a way in, not just this explanation of how things work.</p>
    </div>
  </div>`;
    el('appInfoHomeBtn').addEventListener('click', function(){ Lite.show('home'); });
    window.scrollTo(0,0);
  });
})();
