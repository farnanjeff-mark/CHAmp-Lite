/* CHAmp-Lite extra: the To-Do list pop-up. NOT run at startup (see LITE_EXTRAS in index.html);
 * only its count on the home screen is part of the main app. The list, wording and saving are CHAmp's,
 * copied. Like CHAmp, changes are not held with no signal, and the x deletes without asking. */
(function(){
  'use strict';
  if(Lite.todo) return;
  var D = Lite.data, HEADERS = Lite.HEADERS, H = Lite.escapeHtml;
  function showToast(m){ Lite.toast(m); }
  function api(path, options){ return Lite.api(path, options); }
  function send(path, method, body){
    return api(path, { method: method, headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}), body: JSON.stringify(body) });
  }
  (function(){ var st = document.createElement('style'); st.textContent = '#todoListItems input.todo-check{border-radius:3px;}'; document.head.appendChild(st); })();   // CHAmp's square corners
  var haveList = false, loadFailed = false, changes = 0;
  function todos(){ return D.todos || []; }
  function changed(){
    changes++;
    if(haveList) Lite.saveCopy('todos');
    document.dispatchEvent(new CustomEvent('lite:todos'));   // the home count
  }
  async function addTodo(text){
    try{
      var inserted = await send('/todos', 'POST', { text: text });
      (D.todos = D.todos || []).push(inserted[0]);
      changed();
    }catch(e){ showToast('Could not save — try again'); }
  }
  async function updateTodo(id, body){
    try{
      var updated = await send('/todos?id=eq.' + encodeURIComponent(id), 'PATCH', body);
      var idx = todos().findIndex(function(t){ return t.id === id; });
      if(idx !== -1) D.todos[idx] = updated[0];
      changed();
    }catch(e){ showToast('Could not save — try again'); }
  }
  async function deleteTodo(id){
    try{
      await api('/todos?id=eq.' + encodeURIComponent(id), { method:'DELETE' });
      D.todos = todos().filter(function(t){ return t.id !== id; });
      changed();
    }catch(e){ showToast('Could not remove — try again'); }
  }

  function todoListModal(){
    if(document.getElementById('todoListItems')) return;   // already open
    Lite.addStyles();
    var modal = Lite.openModal('<div class="modal-title farm-title" style="color:#2B2620;">To-Do List</div>' +
      '<div class="field" style="display:flex;gap:8px;align-items:flex-end;"><div style="flex:1;"><label>New Item</label><input type="text" id="newTodoText" placeholder="e.g. Order ear tags" autocomplete="off"/></div>' +
      '<button class="btn btn-barn" id="addTodoBtn" style="padding:12px 18px;white-space:nowrap;flex-shrink:0;">Add</button></div>' +
      '<div id="todoListItems" style="max-height:50vh;overflow-y:auto;margin-top:14px;margin-bottom:14px;"></div>' +
      '<div id="todoEmptyState" class="empty hidden"></div>' +
      '<div class="modal-actions"><button class="btn btn-barn btn-full" id="closeTodoListBtn">Close</button></div>');
    function redraw(){
      var listEl = modal.querySelector('#todoListItems');
      var emptyEl = modal.querySelector('#todoEmptyState');
      emptyEl.textContent = haveList ? 'No to-do items yet.' : (loadFailed ? 'Your list is not saved on this phone yet. Open this again with signal.' : 'Loading to-do list…');
      emptyEl.classList.toggle('hidden', todos().length !== 0);
      var sorted = todos().slice().sort(function(a,b){
        if(a.completed !== b.completed) return a.completed ? 1 : -1;
        return (a.created_at||'').localeCompare(b.created_at||'');
      });
      listEl.innerHTML = sorted.map(function(t){
        return '<div class="record" style="padding:10px 14px;display:flex;align-items:center;gap:10px;" data-todo-id="' + H(t.id) + '">' +
          '<input type="checkbox" class="todo-check rc-check" data-id="' + H(t.id) + '" ' + (t.completed ? 'checked' : '') + ' title="Completed" style="--rc-color:#3C9142;flex-shrink:0;"/>' +
          '<span class="todo-text" style="flex:1;font-family:Arial,sans-serif;font-size:15px;' + (t.completed ? 'text-decoration:line-through;color:#a08f6b;' : 'color:var(--ink);') + '">' + H(t.text) + '</span>' +
          '<button class="record-edit todo-edit-btn" data-id="' + H(t.id) + '" title="Edit" style="position:static;font-size:20px;">&#9998;</button>' +
          '<button class="record-del" data-id="' + H(t.id) + '" title="Delete" style="position:static;">&times;</button></div>';
      }).join('');
      listEl.querySelectorAll('.todo-edit-btn').forEach(function(btn){
        btn.addEventListener('click', function(){
          var row = btn.closest('[data-todo-id]');
          var id = btn.dataset.id;
          var item = todos().find(function(t){ return String(t.id) === id; });
          if(!item) return;
          row.innerHTML = '<input type="text" class="todo-edit-input" value="' + H(item.text) + '" style="flex:1;font-family:Arial,sans-serif;font-size:15px;padding:6px 8px;"/>' +
            '<button class="btn btn-outline todo-cancel-btn" style="padding:6px 10px;font-size:13px;">Cancel</button>' +
            '<button class="btn btn-barn todo-save-btn" style="padding:6px 10px;font-size:13px;">Save</button>';
          var input = row.querySelector('.todo-edit-input');
          input.focus();
          input.select();
          async function saveEdit(){
            var newText = input.value.trim();
            if(!newText) return;
            await updateTodo(item.id, { text: newText });
            redraw();
          }
          row.querySelector('.todo-save-btn').addEventListener('click', saveEdit);
          row.querySelector('.todo-cancel-btn').addEventListener('click', redraw);
          input.addEventListener('keydown', function(e){
            if(e.key === 'Enter'){ e.preventDefault(); saveEdit(); }
            if(e.key === 'Escape'){ e.preventDefault(); redraw(); }
          });
        });
      });
      listEl.querySelectorAll('.todo-check').forEach(function(cb){
        cb.addEventListener('change', async function(){ await updateTodo(cb.dataset.id, { completed: cb.checked }); redraw(); });
      });
      listEl.querySelectorAll('.record-del').forEach(function(btn){
        btn.addEventListener('click', async function(){ await deleteTodo(btn.dataset.id); redraw(); });
      });
    }
    function refresh(){
      var before = changes;
      return Lite.load(['todos']).then(function(r){
        if(changes !== before) return refresh();
        if(r.live.length || r.saved.length) haveList = true; else loadFailed = true;
        document.dispatchEvent(new CustomEvent('lite:todos'));
        if(modal.isConnected && !modal.querySelector('.todo-edit-input')) redraw();   // never wipes a line being edited
      });
    }
    if(Lite.useSaved(['todos']).length) haveList = true;
    loadFailed = false;
    redraw();
    refresh();
    async function submitNewTodo(){
      var input = modal.querySelector('#newTodoText');
      var text = input.value.trim();
      if(!text) return;
      input.value = '';
      await addTodo(text);
      redraw();
      input.focus();
    }
    modal.querySelector('#addTodoBtn').addEventListener('click', submitNewTodo);
    modal.querySelector('#newTodoText').addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); submitNewTodo(); } });
    modal.querySelector('#closeTodoListBtn').addEventListener('click', Lite.closeModal);
  }
  Lite.todo = { open: todoListModal };
})();
