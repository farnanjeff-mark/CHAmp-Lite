/* CHAmp-Lite, part 2: the screen switcher.
 * Small helpers every screen uses: switch screens, show a short message, escape text.
 * Each screen lives in its own part (home.js, and later cows.js, records.js, ...) and registers
 * itself here by name. */
(function(){
  'use strict';
  var root = document.getElementById('app');
  var toastEl = null, toastTimer = null;

  Lite.screens = {};
  Lite.register = function(name, fn){ Lite.screens[name] = fn; };
  var showCount = 0;   // goes up on every screen change, so a slow extra never pops up after you've moved on
  // the screen name under "Farnan Cattle Company" (CHAmp's style)
  Lite.setSubtitle = function(text){
    var el = document.getElementById('liteSubtitle');
    if(el){ el.textContent = text || ''; el.style.display = text ? 'block' : 'none'; }
  };
  // ---------- wide screen (a computer): home stays on the left, every other screen opens on the right, like CHAmp ----------
  var WIDE_QUERY = 'screen and (min-width:1100px) and (hover:hover) and (pointer:fine)';
  Lite.isWide = function(){ return !!(window.matchMedia && window.matchMedia(WIDE_QUERY).matches); };
  var left = null, pane = null;
  var PLACEHOLDER = '<p style="text-align:center;font:16px Arial,sans-serif;color:#44627F;margin:46px 0 0;">Pick a tile or enter a cow number on the left.</p>';
  function ensureWide(){
    if(left && left.isConnected) return;
    root.innerHTML = '';
    left = document.createElement('div'); left.id = 'liteLeft';
    pane = document.createElement('div'); pane.id = 'litePane';
    root.appendChild(left); root.appendChild(pane);
  }
  function renderInto(name, args, into){
    var fn = Lite.screens[name];
    var extra = fn ? null : extraFor(name);
    if(!fn && !extra){ Lite.toast('That screen is not built yet'); return; }
    var mine = ++showCount;
    into.innerHTML = '';
    Lite.setSubtitle('');
    window.scrollTo(0, 0);
    if(fn){ fn(into, args || {}); return; }
    waiting('Loading…', false, null, null, into);
    Lite.loadExtra(extra).then(function(){
      if(mine === showCount && Lite.screens[name]) Lite.show(name, args);
    }).catch(function(){
      if(mine === showCount) waiting('This part is not on your phone yet, and it could not be loaded. Check your signal.', true, name, args, into);
    });
  }
  Lite.show = function(name, args){
    var wide = Lite.isWide();
    document.body.classList.toggle('lite-wide', wide);
    if(!wide){
      if(left){ left = pane = null; root.innerHTML = ''; }
      return renderInto(name, args, root);
    }
    ensureWide();
    if(!left.querySelector('#liteHome') && Lite.screens.home) renderInto('home', {}, left);
    else if(Lite.homeRefresh) Lite.homeRefresh();
    if(name === 'home'){ showCount++; pane.innerHTML = PLACEHOLDER; Lite.setSubtitle(''); window.scrollTo(0, 0); return; }
    renderInto(name, args, pane);
  };
  if(window.matchMedia){
    var mq = window.matchMedia(WIDE_QUERY);
    var onMode = function(){ if(Lite.screens.home) Lite.show('home'); };
    if(mq.addEventListener) mq.addEventListener('change', onMode); else if(mq.addListener) mq.addListener(onMode);
  }
  document.body.classList.toggle('lite-wide', Lite.isWide());
  // on a computer, clicking the left side closes any pop-up that is open on the right
  root.addEventListener('click', function(e){
    if(!left || !left.contains(e.target)) return;
    while(document.querySelector('.modal-backdrop')) Lite.closeModal();
  }, true);
  // on a computer, the keyboard drives the keypad (digits, Enter = Go, Backspace; Esc closes the pop-up or goes back to the pick-a-tile screen)
  document.addEventListener('keydown', function(e){
    if(!Lite.isWide() || e.ctrlKey || e.metaKey || e.altKey) return;
    var a = document.activeElement, tag = a && a.tagName;
    if(tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (a && a.isContentEditable)) return;
    if(e.key === 'Escape'){
      if(document.querySelector('.modal-backdrop')) Lite.closeModal(); else if(left) Lite.show('home');
      return;
    }
    if(document.querySelector('.modal-backdrop') || document.querySelector('.vlt, #cbOverlay')) return;
    if(a && a !== document.body && !(left && left.contains(a))) return;
    var pad = document.getElementById('litePad');
    if(!pad || !pad.offsetParent) return;
    var btn = null;
    if(/^[0-9]$/.test(e.key)) btn = pad.querySelector('.lite-digit[data-digit="' + e.key + '"]');
    else if(e.key === 'Enter') btn = document.getElementById('liteGo');
    else if(e.key === 'Backspace') btn = document.getElementById('liteBack');
    if(btn){ e.preventDefault(); btn.click(); }
  });
  function waiting(message, retry, name, args, into){
    into = into || root;
    var box = 'display:block;width:100%;box-sizing:border-box;background:#fff;border:2px solid #2E88C4;border-radius:10px;padding:13px;margin-bottom:14px;font:700 14px Arial,sans-serif;text-transform:uppercase;color:#2B2620;cursor:pointer;';
    into.innerHTML = '<button type="button" id="liteWaitHome" style="' + box + '">\ud83c\udfe0 Home</button>' +
      '<p style="text-align:center;font-size:15px;color:#2B2620;">' + Lite.escapeHtml(message) + '</p>' +
      (retry ? '<button type="button" id="liteWaitRetry" style="' + box + '">Try Again</button>' : '');
    document.getElementById('liteWaitHome').addEventListener('click', function(){ Lite.show('home'); });
    if(retry) document.getElementById('liteWaitRetry').addEventListener('click', function(){ Lite.show(name, args); });
  }

  // ---------- extras: parts that load only when needed (the list is in index.html) ----------
  var EXTRA_WAIT_MS = 20000;
  var extraLoads = {};
  function extras(){ return window.LITE_EXTRAS || {}; }
  function extraFor(screen){
    return Object.keys(extras()).filter(function(k){ return extras()[k].screens.indexOf(screen) !== -1; })[0] || null;
  }
  Lite.loadExtra = function(key){
    if(extraLoads[key]) return extraLoads[key];
    extraLoads[key] = new Promise(function(resolve, reject){
      var tag = document.createElement('script');
      var done = false;
      function fail(){
        if(done) return; done = true;
        clearTimeout(timer); tag.remove(); delete extraLoads[key]; reject(new Error('could not load ' + key));
      }
      var timer = setTimeout(fail, EXTRA_WAIT_MS);
      tag.src = extras()[key].file;
      tag.onload = function(){ if(done) return; done = true; clearTimeout(timer); resolve(); };
      tag.onerror = fail;
      document.body.appendChild(tag);
    });
    return extraLoads[key];
  };
  // After the home screen is up: quietly save each extra on the phone, one at a time, without running it,
  // so it opens with no signal. Its list of data is refreshed too. Same saved-parts store as sw.js.
  var savingStarted = false;
  Lite.saveExtras = async function(){
    if(savingStarted) return;
    savingStarted = true;
    var keys = Object.keys(extras());
    for(var i = 0; i < keys.length; i++){
      var extra = extras()[keys[i]];
      // a computer-only part (the Register) is not downloaded in the background on a phone
      if(extra.wideOnly && !(window.innerWidth >= 1000 && window.matchMedia && window.matchMedia('(hover:hover) and (pointer:fine)').matches)) continue;
      try{
        if(window.caches){
          var store = await caches.open('champlite-parts-v1');
          if(!(await store.match(extra.file))) await store.add(extra.file);
        }
        if(extra.data) await Lite.load(extra.data);
      }catch(e){ savingStarted = false; }   // no signal: try again next time the home screen loads
    }
  };

  Lite.escapeHtml = function(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(ch){
      return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch];
    });
  };

  // Same cow-number order as CHAmp: by first character, then ascending (369, 3001, 3102).
  Lite.cowNumCmp = function(a, b){
    var x = String(a == null ? '' : a).toUpperCase(), y = String(b == null ? '' : b).toUpperCase();
    var fx = x.charAt(0), fy = y.charAt(0);
    if(fx !== fy) return fx < fy ? -1 : 1;
    return x.localeCompare(y, undefined, { numeric: true });
  };

  Lite.toast = function(msg){
    if(!toastEl){
      toastEl = document.createElement('div');
      toastEl.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:86%;background:#0C5A8E;color:#fff;border:2px solid #fff;border-radius:12px;padding:10px 16px;font-family:Arial,sans-serif;font-size:14px;text-align:center;z-index:50;display:none;';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ toastEl.style.display = 'none'; }, 2600);
  };

  // Pop-up box used by the forms (same look as CHAmp's pop-ups; the style rules come with cows.js).
  // Pop-ups stack like CHAmp's: a form opened from the Calf Record sits on top of it, and closing it shows the Calf Record again.
  var modalStack = [];
  Lite.closeModal = function(){ var top = modalStack.pop(); if(top) top.remove(); if(left && Lite.homeRefresh) Lite.homeRefresh(); };
  Lite.openModal = function(html){
    var backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = '<div class="modal">' + html + '</div>';
    backdrop.addEventListener('click', function(e){ if(e.target === backdrop && modalStack[modalStack.length - 1] === backdrop) Lite.closeModal(); });
    document.body.appendChild(backdrop);
    modalStack.push(backdrop);
    return backdrop.querySelector('.modal');
  };
})();
