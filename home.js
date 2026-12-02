/* CHAmp-Lite, part 3: the home screen (version 2: Profile and Go now open the cattle list and the cow cards).
 * Number pad, Profile button, and the 11 status tiles. Counts use CHAmp's own rules.
 * Tiles, Profile, and Add Cow open their screens in later steps; for now they show a short message.
 * Go finds the cow and shows a simple list. The full cow screen comes in step 4. */
(function(){
  'use strict';
  var H = Lite.escapeHtml;

  // Which tables each group of tiles needs.
  var HOME_FIRST  = ['cows'];
  var HOME_REST   = ['breeding_records', 'calvings', 'treatments', 'general_notes', 'weights',
                     'calf_treatments', 'calf_weights', 'home_stats_settings', 'app_settings', 'todos'];
  var HOME_ALL    = HOME_FIRST.concat(HOME_REST);
  var NEEDS = {
    todo: ['todos'], calved: ['cows'], flagged: ['cows'], inHeat: ['cows'],
    open: ['cows', 'breeding_records'],
    dueSoon: ['cows', 'breeding_records', 'calvings'],
    calvedSince: ['cows', 'calvings', 'home_stats_settings'],
    activity: ['cows', 'treatments', 'calvings', 'general_notes', 'weights', 'breeding_records',
               'calf_treatments', 'calf_weights', 'app_settings']
  };

  function rows(n){ return Lite.data[n] || []; }
  function isActive(cow){ return !cow.status || cow.status === 'Active'; }
  function todayDate(){ var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function daysAgo(iso){
    var d = new Date(iso + 'T00:00:00');
    var now = new Date(); now.setHours(0, 0, 0, 0);
    return Math.round((now - d) / 86400000);
  }
  function fmtDateShort(iso){
    var d = new Date(iso + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: '2-digit' });
  }
  function byCow(list, key){
    var m = {};
    list.forEach(function(r){ (m[r[key]] = m[r[key]] || []).push(r); });
    return m;
  }
  function latestBreeding(list){
    return list.slice().sort(function(a, b){ return String(b.breed_date || '').localeCompare(String(a.breed_date || '')); })[0];
  }

  // The counts, worked out the same way CHAmp works them out.
  Lite.homeCounts = function(){
    var cows = rows('cows'), breeding = byCow(rows('breeding_records'), 'cow_number'), calv = byCow(rows('calvings'), 'cow_number');
    var out = {};
    out.todo = rows('todos').filter(function(t){ return !t.completed; }).length;
    out.calved  = cows.filter(function(c){ return c.calved; }).length;
    out.flagged = cows.filter(function(c){ return c.needs_entry; }).length;
    out.sell    = cows.filter(function(c){ return c.sell; }).length;
    out.inHeat  = cows.filter(function(c){ return c.in_heat; }).length;

    out.open = 0;
    cows.forEach(function(cow){
      if(!isActive(cow)) return;
      var latest = latestBreeding(breeding[cow.number] || []);
      if(latest && latest.pregnancy_status === 'Open') out.open++;
    });

    var cutoff = todayDate(); cutoff.setDate(cutoff.getDate() + 14);
    out.dueSoon = 0;
    cows.forEach(function(cow){
      if(!isActive(cow)) return;
      var list = (breeding[cow.number] || []).filter(function(b){ return b.expected_due_date; });
      if(list.length === 0) return;
      var latest = latestBreeding(list);
      var alreadyCalved = (calv[cow.number] || []).some(function(c){ return c.calving_date >= latest.breed_date; });
      if(alreadyCalved) return;
      var due = new Date(latest.expected_due_date + 'T00:00:00');
      if(due > cutoff) return;
      out.dueSoon++;
    });

    var settings = rows('home_stats_settings')[0];
    out.calvedSinceDate = settings && settings.calved_since_date ? settings.calved_since_date : null;
    out.calvedSince = 0;
    if(out.calvedSinceDate){
      var seen = {};
      var since = out.calvedSinceDate;
      rows('calvings').filter(function(c){ return c.calving_date >= since; })
        .sort(function(a, b){ return b.calving_date.localeCompare(a.calving_date); })
        .forEach(function(c){
          if(seen[c.cow_number]) return;
          seen[c.cow_number] = true;
          var cow = cows.filter(function(cw){ return cw.number === c.cow_number; })[0];
          if(!cow || !isActive(cow)) return;
          out.calvedSince++;
        });
    }

    var hideLa = true;
    rows('app_settings').forEach(function(s){ if(s.key === 'hide_la_breeding_activity') hideLa = (s.value !== 'false'); });
    var laCows = {};
    cows.forEach(function(c){ if(c.owner === 'LA') laCows[c.number] = true; });
    out.activity = 0;
    rows('treatments').forEach(function(t){ if(daysAgo(t.date) === 0) out.activity++; });
    rows('calvings').forEach(function(c){ if(daysAgo(c.calving_date) === 0) out.activity++; });
    rows('general_notes').forEach(function(n){ if(daysAgo(n.note_date) === 0) out.activity++; });
    rows('weights').forEach(function(w){ if(daysAgo(w.weigh_date) === 0) out.activity++; });
    rows('breeding_records').forEach(function(b){ if(daysAgo(b.breed_date) === 0 && !(hideLa && laCows[b.cow_number])) out.activity++; });
    rows('calf_treatments').forEach(function(t){ if(daysAgo(t.date) === 0) out.activity++; });
    rows('calf_weights').forEach(function(w){ if(daysAgo(w.weigh_date) === 0) out.activity++; });
    return out;
  };

  // Same search CHAmp uses on the home number pad: exact match first, else every number that contains it.
  Lite.searchCows = function(query){
    var q = String(query || '').trim().toLowerCase();
    if(!q) return [];
    var cows = rows('cows');
    var exact = cows.filter(function(c){ return String(c.number).toLowerCase() === q; })[0];
    if(exact) return [exact];
    return cows.filter(function(c){ return String(c.number).toLowerCase().indexOf(q) >= 0; })
      .sort(function(a, b){ return (isActive(b) - isActive(a)) || Lite.cowNumCmp(a.number, b.number); });
  };

  // ---------- look ----------
  var BLUE = 'linear-gradient(135deg,#2E88C4,#0C5A8E)';
  var tileBox = 'background:' + BLUE + ';border:2px solid #fff;border-radius:10px;min-height:70px;padding:8px 2px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;color:#fff;cursor:pointer;min-width:0;';
  var numStyle = 'font-size:30px;font-weight:400;line-height:1;';
  var lblStyle = 'font-size:14px;font-weight:700;letter-spacing:.02em;text-align:center;line-height:1.1;';
  var keyStyle = 'background:#fff;color:#0C5A8E;border:2px solid #2E88C4;border-radius:10px;font-family:Arial,sans-serif;font-size:28px;font-weight:400;height:70px;padding:0;letter-spacing:.05em;cursor:pointer;';

  function countTile(key, label, more){
    return '<div class="lite-tile" data-tile="' + key + '" role="button" style="' + tileBox + (more || '') + '">' +
      '<span id="n-' + key + '" style="' + numStyle + '">&ndash;</span>' +
      '<span id="l-' + key + '" style="' + lblStyle + '">' + label + '</span></div>';
  }
  function iconTile(key, icon, label, more){
    return '<div class="lite-tile" data-tile="' + key + '" role="button" style="' + tileBox + (more || '') + '">' +
      '<span style="font-size:24px;line-height:1;">' + icon + '</span>' +
      '<span style="' + lblStyle + 'letter-spacing:normal;white-space:nowrap;">' + label + '</span></div>';
  }
  var ROW = 'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;';

  // The movable tiles, in their first-time order. The arrangement is saved in the shared settings table
  // under Lite's own name (CHAmp's own layout row is never touched).
  var TILE_DEFS = [
    ['tally', 'Tally', function(m){ return iconTile('tally', '&#128290;', 'Tally', m); }],
    ['todo', 'To Do', function(m){ return countTile('todo', 'To Do', m); }],
    ['activity', 'Activity', function(m){ return countTile('activity', 'Activity', m); }],
    ['calved', 'Calved', function(m){ return countTile('calved', 'Calved', m); }],
    ['dueSoon', 'Due Soon', function(m){ return countTile('dueSoon', 'Due Soon', m); }],
    ['calvedSince', 'Calved Since', function(m){ return countTile('calvedSince', 'Calved Since', m); }],
    ['inHeat', 'In Heat', function(m){ return countTile('inHeat', 'In Heat', m); }],
    ['open', 'Open', function(m){ return countTile('open', 'Open', m); }],
    ['fieldCount', 'Field Cnt', function(m){ return iconTile('fieldCount', '&#9989;', 'Field Cnt', m); }],
    ['flagged', 'Flagged', function(m){ return countTile('flagged', 'Flagged', m); }],
    ['farmOps', 'Farm Ops', function(m){ return iconTile('farmOps', '&#128668;', 'Farm Ops', m); }],
    ['bulk', 'Bulk', function(m){ return iconTile('bulk', '&#128295;', 'Bulk', m); }],
    ['askClaude', 'Ask Claude', function(m){ return iconTile('askClaude', '&#128172;', 'Ask Claude', m); }],
    ['utilities', 'Utilities', function(m){ return iconTile('utilities', '&#128736;&#65039;', 'Utilities', m); }],
    ['voice', 'Voice', function(m){ return iconTile('voice', '&#127908;', 'Voice', m); }],
    ['vault', 'Vault', function(m){ return iconTile('vault', '&#128272;', 'Vault', m); }],
    ['checkbook', 'Register', function(m){ return iconTile('checkbook', '&#128210;', 'Register', m); }]
  ];
  // Like CHAmp, the Register only shows on a computer screen (wide, with a mouse). On a phone it is left out of Main, More and the
  // Settings list; nothing about its saved place is lost, because the layout fix-up puts any missing tile back at the end.
  var WIDE_ONLY = ['checkbook'];
  function isComputer(){ return window.innerWidth >= 1000 && !!(window.matchMedia && window.matchMedia('(hover:hover) and (pointer:fine)').matches); }
  function availKeys(){ return TILE_DEFS.map(function(d){ return d[0]; }).filter(function(k){ return WIDE_ONLY.indexOf(k) === -1 || isComputer(); }); }
  var LAYOUT_KEY = 'champlite_home_layout';
  var TOP_DEFAULT = ['tally', 'todo', 'activity'], TOP_MAX = 3;
  // { order: [keys], more: [keys] } from the saved settings; anything missing or unknown is fixed up.
  // "more" tiles live on the second page. Utilities can go to More too; the More arrow always shows when anything is there.
  function layout(){
    var raw = null;
    (Lite.data.app_settings || []).forEach(function(r){ if(r.key === LAYOUT_KEY) raw = r.value; });
    var saved = {};
    try{ saved = JSON.parse(raw || '{}') || {}; }catch(e){ saved = {}; }
    if(!saved || typeof saved !== 'object') saved = {};
    var known = availKeys();
    var order = (Array.isArray(saved.order) ? saved.order : []).filter(function(k, i, a){ return known.indexOf(k) !== -1 && a.indexOf(k) === i; });
    known.forEach(function(k){ if(order.indexOf(k) === -1) order.push(k); });
    // "top" = the (up to 3) tiles in the top row next to Profile. First time (nothing saved): Tally, To Do, Activity, like before.
    var top = (Array.isArray(saved.top) ? saved.top : TOP_DEFAULT).filter(function(k, i, a){ return known.indexOf(k) !== -1 && a.indexOf(k) === i; }).slice(0, TOP_MAX);
    var more = (Array.isArray(saved.more) ? saved.more : []).filter(function(k){ return known.indexOf(k) !== -1 && top.indexOf(k) === -1; });
    return { order: order, more: more, top: top };
  }
  Lite.homeTiles = { layout: layout, key: LAYOUT_KEY, topMax: TOP_MAX };
  Object.defineProperty(Lite.homeTiles, 'defs', { get: function(){ var ok = availKeys(); return TILE_DEFS.filter(function(d){ return ok.indexOf(d[0]) !== -1; }).map(function(d){ return [d[0], d[1]]; }); } });
  // Main: rows of four (a last row of two or one is stretched across). More: big tiles, two per row (a lone last tile keeps full-row width).
  var renderedLayout = '';
  function tilesHtml(page){
    var lay = layout(); renderedLayout = JSON.stringify(lay) + (page || 'main');
    var isMore = page === 'more';
    var show = lay.order.filter(function(k){ return lay.top.indexOf(k) === -1 && (lay.more.indexOf(k) !== -1) === isMore; });
    var build = {}; TILE_DEFS.forEach(function(d){ build[d[0]] = d[2]; });
    var per = isMore ? 2 : 4, out = '';
    for(var i = 0; i < show.length; i += per){
      var row = show.slice(i, i + per);
      var span = isMore ? (row.length === 1 ? 2 : 1) : (row.length === 2 ? 2 : (row.length === 1 ? 4 : 1));
      var m = span > 1 ? 'grid-column:span ' + span + ';' : '';
      var last = i + per >= show.length;
      out += '<div style="' + (isMore ? 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;' : (row.length === 3 ? ROW.replace('repeat(4', 'repeat(3') : ROW)) + (last ? '' : 'margin-bottom:6px;') + '">' + row.map(function(k){ return build[k](m); }).join('') + '</div>';
    }
    return out;
  }
  // Top row: Profile (fixed) plus up to three tiles of your choice, in the order they are listed in Settings.
  function topRowHtml(){
    var lay = layout(), build = {}; TILE_DEFS.forEach(function(d){ build[d[0]] = d[2]; });
    return '<div id="liteProfile" role="button" style="' + tileBox + 'font-size:14px;font-weight:700;letter-spacing:.02em;"><span style="font-size:24px;line-height:1;">&#128046;</span>Profile</div>' +
      lay.order.filter(function(k){ return lay.top.indexOf(k) !== -1; }).map(function(k){ return build[k](''); }).join('');
  }
  function topRowCols(){ return 'repeat(' + (1 + layout().top.length) + ',minmax(0,1fr))'; }
  // The More / Back arrows live inside the white "Farnan Cattle Company" box, like CHAmp on a phone (right end = More, left end = back to Main).
  function tabSvg(dir){
    return '<svg viewBox="0 0 22 44" width="30" height="44" aria-hidden="true"><path d="' + (dir === 'r' ? 'M2 3 L19 22 L2 41 Z' : 'M20 3 L3 22 L20 41 Z') +
      '" fill="#0C5A8E" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  }
  var nav = { more: null, back: null };
  function hdrArrow(id, dir, label){
    var el = document.getElementById(id); if(el) return el;
    var box = document.querySelector('#liteHeader > div'); if(!box) return null;
    box.style.position = 'relative';
    el = document.createElement('div');
    el.id = id; el.setAttribute('role', 'button'); el.setAttribute('aria-label', label);
    el.style.cssText = 'position:absolute;top:0;bottom:0;' + (dir === 'r' ? 'right:0;justify-content:flex-end;padding-right:8px;' : 'left:0;justify-content:flex-start;padding-left:8px;') +
      'width:64px;display:none;align-items:center;cursor:pointer;touch-action:manipulation;';
    el.innerHTML = tabSvg(dir);
    el.addEventListener('click', function(){ var f = dir === 'r' ? nav.more : nav.back; if(f) f(); });
    box.appendChild(el);
    return el;
  }
  function hideHdrArrows(){ ['liteToMore', 'liteToMain'].forEach(function(i){ var e = document.getElementById(i); if(e) e.style.display = 'none'; }); nav.more = nav.back = null; }
  var showOrig = Lite.show;
  Lite.show = function(name){ if(name !== 'home' && !(Lite.isWide && Lite.isWide())) hideHdrArrows(); return showOrig.apply(this, arguments); };


  function homeHtml(){
    var digits = '';
    ['1','2','3','4','5','6','7','8','9'].forEach(function(d){
      digits += '<button type="button" class="lite-digit" data-digit="' + d + '" style="' + keyStyle + '">' + d + '</button>';
    });
    return '' +
    '<div id="liteHome" style="font-family:Arial,sans-serif;position:relative;padding:0 14px;">' +
      '<style>#liteTiles.more .lite-tile{min-height:104px !important;gap:6px;}#liteTiles.more .lite-tile span:first-child{font-size:42px !important;line-height:1;}#liteTiles.more .lite-tile span:last-child{font-size:16px !important;}</style>' +
      '<div id="liteTopRow" style="display:grid;grid-template-columns:' + topRowCols() + ';gap:6px;margin:9px 0 12px;">' + topRowHtml() + '</div>' +
      '<div id="litePad" style="position:relative;max-width:280px;margin:0 auto 18px;padding:16px 16px 8px;background:' + BLUE + ';border:2px solid #fff;border-radius:20px;">' +
        '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-bottom:8px;">' +
          '<div id="liteDisplay" style="grid-column:span 2;background:#fff;border:2px solid #2E88C4;border-radius:10px;padding:0 4px;min-height:70px;box-sizing:border-box;font-size:30px;font-weight:700;color:#0C5A8E;text-align:center;display:flex;align-items:center;justify-content:center;">&nbsp;</div>' +
          '<button type="button" id="liteBack" style="' + keyStyle + 'font-size:28px;">&#9003;</button>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-bottom:8px;">' + digits +
          '<div id="liteAddCow" role="button" style="background:#3C9142;border:2px solid #fff;border-radius:10px;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;"><span style="font-size:26px;font-weight:700;line-height:1;">+</span><span style="font-size:14px;font-weight:700;">Add Cow</span></div>' +
          '<button type="button" class="lite-digit" data-digit="0" style="' + keyStyle + '">0</button>' +
          '<button type="button" id="liteGo" style="background:#3C9142;color:#fff;border:2px solid #fff;border-radius:10px;font-family:Arial,sans-serif;font-size:26px;height:70px;padding:0;letter-spacing:.05em;cursor:pointer;">Go</button>' +
        '</div>' +
      '</div>' +
      '<div id="liteTiles">' + tilesHtml('main') + '</div>' +
      '<div id="liteStatus" style="margin-top:14px;text-align:center;font-size:12px;color:#0C5A8E;min-height:16px;"></div>' +
    '</div>';
  }

  var TILE_NOTES = {
    calved: 'The Calved list', dueSoon: 'The Due Soon list', calvedSince: 'Calved Since', activity: 'Today\'s Activity',
    flagged: 'The Flagged list', open: 'The Open list', fieldCount: 'Field Count',
    tally: 'Herd Tally', inHeat: 'The In Heat list'
  };

  function ageLabel(iso){
    if(!iso) return 'an earlier visit';
    var d = new Date(iso);
    if(isNaN(d.getTime())) return 'an earlier visit';
    var mins = Math.round((Date.now() - d.getTime()) / 60000);
    if(mins < 1) return 'just now';
    if(mins < 60) return mins + ' minute' + (mins === 1 ? '' : 's') + ' ago';
    var hrs = Math.round(mins / 60);
    if(hrs < 24) return hrs + ' hour' + (hrs === 1 ? '' : 's') + ' ago';
    var days = Math.round(hrs / 24);
    return days + ' day' + (days === 1 ? '' : 's') + ' ago';
  }

  // ---------- the screen ----------
  Lite.register('home', function(root){
    root.innerHTML = homeHtml();
    var value = '';
    var have = {};            // tables that are ready to count (from a saved copy or loaded live)
    var live = {};            // tables loaded live this visit
    var home = document.getElementById('liteHome');
    function alive(){ return document.getElementById('liteHome') === home && !!home; }

    function showValue(){ document.getElementById('liteDisplay').innerHTML = value ? H(value) : '&nbsp;'; }
    function cap(n){ return n > 99 ? '99+' : String(n); }
    function ready(key){ return NEEDS[key].every(function(t){ return have[t]; }); }

    function updateCounts(){
      if(!alive()) return;
      var c = Lite.homeCounts();
      ['todo', 'calved', 'dueSoon', 'calvedSince', 'activity', 'flagged', 'open', 'inHeat', 'activity', 'fieldCount', 'tally'].forEach(function(key){
        var el = document.getElementById('n-' + key);
        if(el) el.textContent = ready(key) ? (key === 'calvedSince' ? String(c[key]) : cap(c[key])) : '–';
      });
      var lbl = document.getElementById('l-calvedSince');
      if(lbl && ready('calvedSince')) lbl.textContent = c.calvedSinceDate ? fmtDateShort(c.calvedSinceDate) : 'Set date';
    }
    function updateStatus(){
      if(!alive()) return;
      var el = document.getElementById('liteStatus');
      var pending = Lite.pendingCount();
      var parts = [];
      if(live.cows) parts.push('Up to date');
      else if(have.cows) parts.push('Saved copy from ' + ageLabel(Lite.cacheSavedAt()) + ', waiting for signal');
      else parts.push('Loading…');
      if(pending) parts.push(pending + ' save' + (pending === 1 ? '' : 's') + ' waiting to send');
      el.textContent = parts.join(' · ');
    }
    function absorb(res){
      (res.live || []).forEach(function(t){ have[t] = true; live[t] = true; });
      (res.saved || []).forEach(function(t){ have[t] = true; });
      redrawTiles(); updateCounts(); updateStatus();
    }


    // ---- Voice (copied from CHAmp): say a cow number, or "mark 4008 calved" ----
    var VOICE_WORDS = {zero:'0',oh:'0',o:'0',one:'1',won:'1',two:'2',to:'2',too:'2',three:'3',four:'4',for:'4',five:'5',six:'6',seven:'7',eight:'8',ate:'8',nine:'9'};
    var VOICE_TEENS = {ten:'10',eleven:'11',twelve:'12',thirteen:'13',fourteen:'14',fifteen:'15',sixteen:'16',seventeen:'17',eighteen:'18',nineteen:'19'};
    var VOICE_TENS = {twenty:'2',thirty:'3',forty:'4',fifty:'5',sixty:'6',seventy:'7',eighty:'8',ninety:'9'};
    function parseSpokenCowNumber(text){
      var toks = String(text||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').split(/\s+/).filter(Boolean);
      var out = '';
      for(var i=0;i<toks.length;i++){
        var t = toks[i];
        if(/^[0-9]+$/.test(t)) out += t;
        else if(/^[a-z][0-9]+$/.test(t) || /^[0-9]+[a-z]$/.test(t)) out += t.toUpperCase();
        else if(VOICE_TEENS[t]) out += VOICE_TEENS[t];
        else if(VOICE_TENS[t]){
          var nxt = toks[i+1];
          if(nxt && VOICE_WORDS[nxt] && VOICE_WORDS[nxt] !== '0' && nxt !== 'o' && nxt !== 'to' && nxt !== 'too' && nxt !== 'for' && nxt !== 'oh'){ out += VOICE_TENS[t] + VOICE_WORDS[nxt]; i++; }
          else out += VOICE_TENS[t] + '0';
        }
        else if(VOICE_WORDS[t]) out += VOICE_WORDS[t];
        else if(/^[a-z]$/.test(t)) out += t.toUpperCase();
      }
      return out.slice(0,6);
    }
    var VOICE_MARKS = {
      calved: { label:'Calved',  get:function(c){ return !!c.calved; },      set:function(n,v){ return Lite.toggleCalved(n,v); } },
      flag:   { label:'Flagged', get:function(c){ return !!c.needs_entry; }, set:function(n,v){ return Lite.toggleNeedsEntry(n,v); } }
    };
    function parseVoiceMarkCommand(text){
      var t = ' ' + String(text||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ') + ' ';
      var on = /\s(mark|check|set)\s/.test(t);
      var off = /\s(unmark|uncheck|unset|remove|clear)\s/.test(t) || /\s(un mark|un check)\s/.test(t);
      if(!on && !off) return null;
      var kind = null;
      if(/\s(calved|calve|calving|calf)\s/.test(t)) kind = 'calved';
      else if(/\s(flagged|flag)\s/.test(t)) kind = 'flag';
      else if(/\s(open|opened)\s/.test(t)) return { unsupported:'open' };
      if(!kind) return null;
      var cleaned = t.replace(/\s(un ?mark|un ?check|unset|mark|check|set|remove|clear|as|a|the|cow|number|calved|calve|calving|calf|flagged|flag|preg|pregnant|pregbt|bt|sell|sale|sold|tag|tags|tagged|needed|is|it)\s/g,' ').replace(/\s(un ?mark|un ?check|unset|mark|check|set|remove|clear|as|a|the|cow|number|calved|calve|calving|calf|flagged|flag|preg|pregnant|pregbt|bt|sell|sale|sold|tag|tags|tagged|needed|is|it)\s/g,' ');
      var num = parseSpokenCowNumber(cleaned);
      if(!num) return null;
      return { kind: kind, num: num, value: !off };
    }
    function voiceMarkConfirm(cmd){
      if(cmd.unsupported){ Lite.toast('Open can’t be marked by voice — use the Open box on her card'); return; }
      var cow = (Lite.data.cows || []).filter(function(c){ return String(c.number).toLowerCase() === cmd.num.toLowerCase(); })[0];
      var m = VOICE_MARKS[cmd.kind];
      if(!cow){ Lite.toast('No cow found with number ' + cmd.num); return; }
      if(m.get(cow) === cmd.value){ Lite.toast('#' + cow.number + ' is already ' + (cmd.value ? 'marked' : 'unmarked') + ' ' + m.label); return; }
      var modal = Lite.openModal(
        '<div class="modal-title">' + (cmd.value ? 'Mark' : 'Unmark') + ' #' + H(cow.number) + '?</div>' +
        '<div style="font-family:Arial,sans-serif;font-size:16px;margin-bottom:14px;">' + (cmd.value ? 'Check' : 'Uncheck') + ' <b>' + m.label + '</b> for cow #' + H(cow.number) + '?</div>' +
        '<div class="modal-actions">' +
          '<button class="btn btn-outline" id="voiceMarkNo">No</button>' +
          '<button class="btn" id="voiceMarkYes" style="background:#3C9142;color:#fff;border-color:#3C9142;">Yes</button>' +
        '</div>');
      modal.querySelector('#voiceMarkNo').addEventListener('click', Lite.closeModal);
      modal.querySelector('#voiceMarkYes').addEventListener('click', function(){
        Lite.closeModal();
        Promise.resolve(m.set(cow.number, cmd.value)).then(function(){
          updateCounts(); updateStatus();
          Lite.toast('#' + cow.number + ' ' + (cmd.value ? 'marked ' : 'unmarked ') + m.label);
        });
      });
    }
    var voiceRec = null;
    var VOICE_TILE_HTML = null;
    function voiceSearch(){
      var btn = home.querySelector('[data-tile="voice"]');
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if(!SR){ Lite.toast('Voice is not available here — use the keypad'); return; }
      if(voiceRec){ try{ voiceRec.stop(); }catch(e){} return; }
      var rec = new SR();
      voiceRec = rec;
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 3;
      if(btn && VOICE_TILE_HTML === null) VOICE_TILE_HTML = btn.innerHTML;
      var savedBg = btn ? btn.style.background : '';
      function reset(){
        voiceRec = null;
        var b = home.querySelector('[data-tile="voice"]');
        if(b && VOICE_TILE_HTML !== null){ b.innerHTML = VOICE_TILE_HTML; b.style.background = savedBg; }
      }
      if(btn){
        btn.querySelectorAll('span')[1].textContent = 'Listening';
        btn.style.background = '#3F1D4D';
      }
      var heard = false;
      rec.onresult = function(ev){
        heard = true;
        var res = ev.results[0];
        for(var i=0;i<res.length;i++){
          var cmd = parseVoiceMarkCommand(res[i].transcript);
          if(cmd){ voiceMarkConfirm(cmd); return; }
        }
        var num = '';
        for(var j=0;j<res.length && !num;j++) num = parseSpokenCowNumber(res[j].transcript);
        if(!num){ Lite.toast('Did not catch a number — try again'); return; }
        value = num;
        showValue();
        Lite.toast('Heard ' + num);
        var go = document.getElementById('liteGo');
        if(go && alive()) go.click();   // open her card right away, same as the keypad Go
      };
      rec.onerror = function(ev){
        var e = ev && ev.error;
        if(e === 'not-allowed' || e === 'service-not-allowed') Lite.toast('Allow the microphone for this app, or use the keypad');
        else if(e === 'no-speech') Lite.toast("Didn't hear anything — try again");
        else if(e !== 'aborted') Lite.toast('Voice did not work — use the keypad');
        heard = true;
      };
      rec.onend = function(){ if(!heard) Lite.toast("Didn't hear anything — try again"); reset(); };
      try{ rec.start(); }catch(e){ reset(); Lite.toast('Voice did not work — use the keypad'); }
    }

    // Number pad
    home.addEventListener('click', function(e){
      var digit = e.target.closest('.lite-digit');
      if(digit){ if(value.length < 6){ value += digit.getAttribute('data-digit'); showValue(); } return; }
      if(e.target.closest('#liteBack')){ value = value.slice(0, -1); showValue(); return; }
      if(e.target.closest('#liteGo')){
        if(!value.trim()){ Lite.toast('Enter a cow number'); return; }
        if(!have.cows){ Lite.toast('Cows are still loading'); return; }
        var found = Lite.searchCows(value);
        if(!found.length){ Lite.toast('No cow found matching "' + value + '"'); return; }
        Lite.show('cards', { cows: found });
        return;
      }
      if(e.target.closest('#liteAddCow')){
        if(!Lite.addCow) Lite.toast('Opening Add Cow\u2026');
        Lite.loadExtra('addcow').then(function(){ if(alive() && !document.querySelector('.modal-backdrop')) Lite.addCow.open(); })
          .catch(function(){ Lite.toast('Add Cow could not be loaded. Check your signal and try again.'); });
        return;
      }
      if(e.target.closest('#liteProfile')){ Lite.show('cattle'); return; }
      var tile = e.target.closest('.lite-tile');
      if(tile){
        var kind = tile.getAttribute('data-tile');
        if(kind === 'farmOps'){ Lite.show('farmOps'); return; }
        if(kind === 'utilities'){ Lite.show('utilities'); return; }
        if(kind === 'voice'){ voiceSearch(); return; }
        if(kind === 'checkbook'){
          if(!Lite.checkbook) Lite.toast('Opening Register\u2026');
          Lite.loadExtra('checkbook').then(function(){ if(alive() && !document.querySelector('.modal-backdrop')) Lite.checkbook.open(); })
            .catch(function(){ Lite.toast('Register could not be loaded. Check your signal and try again.'); });
          return;
        }
        if(kind === 'vault'){
          if(!Lite.vault) Lite.toast('Opening Vault\u2026');
          Lite.loadExtra('vault').then(function(){ if(alive() && !document.querySelector('.modal-backdrop')) Lite.vault.open(); })
            .catch(function(){ Lite.toast('Vault could not be loaded. Check your signal and try again.'); });
          return;
        }
        if(kind === 'askClaude'){
          if(!Lite.askClaude) Lite.toast('Opening Ask Claude\u2026');
          Lite.loadExtra('askclaude').then(function(){ if(alive() && !document.querySelector('.modal-backdrop')) Lite.askClaude.open(); })
            .catch(function(){ Lite.toast('Ask Claude could not be loaded. Check your signal and try again.'); });
          return;
        }
        if(kind === 'bulk'){
          if(!Lite.bulk) Lite.toast('Opening Bulk Entry\u2026');
          Lite.loadExtra('bulk').then(function(){ if(alive() && !document.querySelector('.modal-backdrop')) Lite.bulk.open(); })
            .catch(function(){ Lite.toast('Bulk Entry could not be loaded. Check your signal and try again.'); });
          return;
        }
        if(kind === 'todo'){
          if(!Lite.todo) Lite.toast('Opening To Do\u2026');
          Lite.loadExtra('todo').then(function(){ if(alive()) Lite.todo.open(); })
            .catch(function(){ Lite.toast('To Do could not be loaded. Check your signal and try again.'); });
          return;
        }
        if(Lite.reports && ['calved', 'dueSoon', 'calvedSince', 'flagged', 'open', 'inHeat', 'activity', 'fieldCount', 'tally'].indexOf(kind) !== -1){ Lite.reports.open(kind); return; }
        Lite.toast((TILE_NOTES[kind] || 'That screen') + ' opens in a later step');
      }
    });

    // Instant: saved copy first. Then fresh cows, then the rest, so the pad is useful right away.
    Lite.useSaved(HOME_ALL).forEach(function(t){ have[t] = true; });
    var page = 'main', drawn = renderedLayout;
    function setPage(p){
      page = p; var isMore = p === 'more', lay = layout();
      var T = document.getElementById('liteTiles'); T.className = isMore ? 'more' : '';
      T.innerHTML = tilesHtml(p); drawn = renderedLayout;
      var tr = document.getElementById('liteTopRow');
      tr.innerHTML = topRowHtml(); tr.style.gridTemplateColumns = topRowCols();
      tr.style.display = isMore ? 'none' : 'grid';
      document.getElementById('litePad').style.display = isMore ? 'none' : 'block';
      var rm = hdrArrow('liteToMore', 'r', 'More'), lb = hdrArrow('liteToMain', 'l', 'Back to Main');
      if(rm) rm.style.display = (!isMore && lay.more.length) ? 'flex' : 'none';
      if(lb) lb.style.display = isMore ? 'flex' : 'none';
      window.scrollTo(0, 0); updateCounts();
    }
    function redrawTiles(){
      if(!alive()) return;
      if(JSON.stringify(layout()) + page === drawn) return;
      setPage(page === 'more' && !layout().more.length ? 'main' : page);
    }
    Lite.homeRefresh = function(){ if(alive()){ updateCounts(); updateStatus(); } };
    nav.more = function(){ setPage('more'); };
    nav.back = function(){ setPage('main'); };
    setPage('main'); updateStatus();
    Lite.load(HOME_FIRST).then(function(r){
      absorb(r);
      return Lite.load(HOME_REST);
    }).then(function(r){
      absorb(r);
      return Lite.flush();
    }).then(function(){ updateStatus(); if(Lite.saveExtras) Lite.saveExtras(); });

    var onQueue = function(){ if(alive()) updateStatus(); else document.removeEventListener('lite:queue', onQueue); };
    document.addEventListener('lite:queue', onQueue);
    var onTodos = function(){ if(alive()){ have.todos = true; updateCounts(); } else document.removeEventListener('lite:todos', onTodos); };
    document.addEventListener('lite:todos', onTodos);
    var onBulk = function(){ if(alive()) updateCounts(); else document.removeEventListener('lite:bulk', onBulk); };
    document.addEventListener('lite:bulk', onBulk);
    var onDate = function(){ if(alive()){ have.home_stats_settings = true; updateCounts(); } else document.removeEventListener('lite:report-date', onDate); };
    document.addEventListener('lite:report-date', onDate);
  });
})();
