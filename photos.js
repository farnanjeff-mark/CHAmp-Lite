/* CHAmp-Lite extra: cow photos (add and delete). NOT loaded at startup.
 * The code is CHAmp's own, copied: the photo is shrunk, saved to the same cow-photos storage as CHAmp, and listed on the cow's profile.
 * Like CHAmp, adding or deleting a photo needs signal (not held for later). */
(function(){
  'use strict';
  if(Lite.photos) return;
  var SUPABASE_URL = 'https://nuutfigyhjyqhtxotuln.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_jvBVaIs5ZYmOUuE8o28mqQ_RMipD5Xw';   // public key, same one CHAmp uses
  var S = Lite.records.shared;
  var HEADERS = Lite.HEADERS;
  function api(path, options){ return Lite.api(path, options); }
  function showToast(m){ Lite.toast(m); }
  function photoList(){ return Lite.data.cow_photos || (Lite.data.cow_photos = []); }
  function redraw(num){
    try{ Lite.saveCopy('cow_photos'); }catch(e){}
    var view = document.getElementById('profileView');
    if(view && Lite.redraw) Lite.redraw();
    return num;
  }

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

  async function uploadCowPhoto(file, cowNum){
    const blob = await compressImageFile(file);
    const path = `${cowNum}/${Date.now()}.jpg`;
    const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/cow-photos/${path}`, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': 'Bearer ' + SUPABASE_KEY,
        'Content-Type': 'image/jpeg'
      },
      body: blob
    });
    if(!uploadRes.ok){
      const errText = await uploadRes.text().catch(()=> '');
      throw new Error('Upload failed: ' + errText);
    }
    const photoUrl = `${SUPABASE_URL}/storage/v1/object/public/cow-photos/${path}`;
    const inserted = await api('/cow_photos', {
      method: 'POST',
      headers: Object.assign({}, HEADERS, {'Prefer':'return=representation'}),
      body: JSON.stringify({
        cow_number: cowNum,
        storage_path: path,
        photo_url: photoUrl,
        taken_at: S.todayLocal()
      })
    });
    return inserted[0];
  }

  async function deleteCowPhoto(photo, num){
    if(!confirm('Delete this photo? This can\'t be undone.')) return;
    try{
      await fetch(`${SUPABASE_URL}/storage/v1/object/cow-photos/${photo.storage_path}`, {
        method: 'DELETE',
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY }
      });
      await api('/cow_photos?id=eq.' + encodeURIComponent(photo.id), { method:'DELETE' });
      Lite.data.cow_photos = photoList().filter(p=>p.id !== photo.id);
      redraw(num);
      showToast('Photo removed');
    }catch(e){
      showToast('Could not remove photo — try again');
    }
  }

  Lite.photos = {
    add: async function(file, num){
      showToast('Uploading photo…');
      try{
        const inserted = await uploadCowPhoto(file, num);
        photoList().push(inserted);
        redraw(num);
        showToast('Photo added');
      }catch(err){
        showToast('Could not upload photo — try again');
      }
    },
    remove: function(photo, num){ return deleteCowPhoto(photo, num); }
  };
})();
