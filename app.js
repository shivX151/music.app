/* Final app.js - copy into same folder as index.html */
const API_BASE = 'https://sonix-s830.onrender.com/api';

// helpers
const $ = id => document.getElementById(id);
const audio = $('audio');

let songs = [];
let currentIndex = -1;
let playlists = [];
let userId = localStorage.getItem('sonix_userId') || null;
let userEmail = localStorage.getItem('sonix_userEmail') || null;

/* helpers for varying field names */
function getSongAudioUrl(song){
  return song.audioUrl || song.preview || song.previewUrl || song.url || song.streamUrl || song.track || song.audio || song.audio_url || '';
}
function getSongArt(song){
  return song.previewImg || song.image || song.artwork || song.albumArt || '';
}
function getSongId(song){
  return song.id || song._id || song.songId || '';
}
function timeFormat(sec){
  if(!sec || isNaN(sec)) return '00:00';
  const m = Math.floor(sec/60).toString().padStart(2,'0');
  const s = Math.floor(sec%60).toString().padStart(2,'0');
  return `${m}:${s}`;
}

/* fetch & render songs */
async function fetchSongs(){
  try{
    const res = await fetch(`${API_BASE}/songs`);
    const data = await res.json();
    songs = Array.isArray(data) ? data : data.data || [];
    renderSongs(songs);
  }catch(e){
    console.error('fetchSongs', e);
    $('songsGrid').innerHTML = '<div class="col-span-full text-red-500">Failed to load songs.</div>';
  }
}
function renderSongs(list){
  const grid = $('songsGrid');
  grid.innerHTML = '';
  if(!list.length) { grid.innerHTML = '<div class="col-span-full">No songs found.</div>'; return; }
  list.forEach((song, idx) =>{
    const art = getSongArt(song) || 'https://via.placeholder.com/300x300?text=No+Image';
    const audioUrl = getSongAudioUrl(song);
    const id = getSongId(song);

    const card = document.createElement('div');
    card.className = 'bg-white dark:bg-gray-800 p-3 rounded shadow flex flex-col';
    card.innerHTML = `
      <img src="${art}" alt="art" class="w-full h-40 object-cover rounded mb-2" onerror="this.src='https://via.placeholder.com/300x300?text=No+Image'">
      <div class="flex-1">
        <div class="font-semibold truncate">${song.title || 'Untitled'}</div>
        <div class="text-sm text-gray-500 dark:text-gray-300">${song.artist || song.singer || ''}</div>
      </div>
      <div class="mt-3 flex items-center gap-2">
        <button class="playBtn px-3 py-1 rounded bg-violet-600 text-white" data-idx="${idx}" ${audioUrl? '': 'disabled'}>Play</button>
        <button class="addBtn px-2 py-1 rounded bg-yellow-300" data-id="${id}" data-idx="${idx}">＋</button>
        <button class="detailsBtn px-2 py-1 rounded bg-gray-200" data-idx="${idx}">⋯</button>
      </div>
    `;
    grid.appendChild(card);
  });
}

/* player controls */
function loadTrack(index){
  if(index < 0 || index >= songs.length) return;
  const s = songs[index];
  const url = getSongAudioUrl(s);
  if(!url){ alert('No audio URL for this track.'); return; }
  currentIndex = index;
  audio.src = url;
  $('playerArt').src = getSongArt(s);
  $('playerArt').classList.remove('hidden');
  $('playerTitle').textContent = s.title || 'Untitled';
  $('playerArtist').textContent = s.artist || s.singer || '';
  audio.play();
  $('playPauseBtn').textContent = 'Pause';
}
function playPause(){
  if(audio.paused){ audio.play(); $('playPauseBtn').textContent = 'Pause'; }
  else { audio.pause(); $('playPauseBtn').textContent = 'Play'; }
}
function prevTrack(){ if(currentIndex>0) loadTrack(currentIndex-1); }
function nextTrack(){ if(currentIndex < songs.length-1) loadTrack(currentIndex+1); }

/* search */
async function searchByTitle(title){
  if(!title){ renderSongs(songs); return; }
  try{
    const res = await fetch(`${API_BASE}/songs/title/${encodeURIComponent(title)}`);
    const data = await res.json();
    const list = Array.isArray(data) ? data : data.data || [];
    renderSongs(list);
  }catch(e){ console.error('search', e); }
}

/* auth */
async function login(email,password){
  try{
    const res = await fetch(`${API_BASE}/users/login?email=${encodeURIComponent(email)}&password=${encodeURIComponent(password)}`);
    if(!res.ok) throw new Error('Login failed');
    const data = await res.json();
    // try extract id
    let id = null;
    if(data && (data.id || data._id)) id = data.id || data._id;
    else if(data.user && (data.user.id || data.user._id)) id = data.user.id || data.user._id;
    else if(data.data && (data.data.id || data.data._id)) id = data.data.id || data.data._id;
    // fallback if email returned
    if(!id && data && data.email) id = data.email;

    if(id){
      userId = id;
      userEmail = email;
      localStorage.setItem('sonix_userId', userId);
      localStorage.setItem('sonix_userEmail', userEmail);
      updateAuthUI(true);
      await fetchPlaylistsForUser();
      $('loginModal').classList.add('hidden');
    } else {
      // store raw if no id
      localStorage.setItem('sonix_user_raw', JSON.stringify(data));
      alert('Logged in but userId not extractable; saved raw response in localStorage sonix_user_raw');
      updateAuthUI(true);
      $('loginModal').classList.add('hidden');
    }
  }catch(e){
    console.error('login', e);
    $('loginMsg').textContent = 'Login failed. Check credentials or API response.';
  }
}
function logout(){
  userId = null; userEmail = null;
  localStorage.removeItem('sonix_userId'); localStorage.removeItem('sonix_userEmail');
  updateAuthUI(false);
}

/* playlists */
async function createPlaylist(name){
  if(!userId){ alert('Login required'); return; }
  try{
    const payload = { name, userId };
    const res = await fetch(`${API_BASE}/playlists`, {
      method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)
    });
    if(!res.ok) throw new Error('Failed create');
    await fetchPlaylistsForUser();
    $('newPlaylistName').value = '';
  }catch(e){ console.error('createPlaylist', e); alert('Failed to create playlist'); }
}
async function fetchPlaylistsForUser(){
  if(!userId) return;
  try{
    const res = await fetch(`${API_BASE}/playlists/user/${encodeURIComponent(userId)}`);
    const data = await res.json();
    playlists = Array.isArray(data)?data:data.data||[];
    renderPlaylists();
  }catch(e){ console.error('fetchPlaylistsForUser', e); }
}
function renderPlaylists(){
  const el = $('playlistsList');
  el.innerHTML = '';
  playlists.forEach(p=>{
    const pid = p.id||p._id||'';
    const div = document.createElement('div');
    div.className = 'p-2 border rounded flex items-center justify-between bg-gray-50 dark:bg-gray-700';
    div.innerHTML = `
      <div>
        <div class="font-semibold">${p.name}</div>
        <div class="text-sm text-gray-500">${(p.songs||[]).length} songs</div>
      </div>
      <div class="flex items-center gap-2">
        <button class="openPlaylistBtn px-2 py-1 bg-white rounded" data-id="${pid}">Open</button>
        <button class="deletePlaylistBtn px-2 py-1 bg-red-500 text-white rounded" data-id="${pid}">Delete</button>
      </div>
    `;
    el.appendChild(div);
  });
}
async function deletePlaylist(playlistId){
  if(!userId){ alert('Login required'); return; }
  if(!confirm('Delete playlist?')) return;
  try{
    const res = await fetch(`${API_BASE}/playlists/${encodeURIComponent(playlistId)}?userId=${encodeURIComponent(userId)}`, { method:'DELETE' });
    if(!res.ok) throw new Error('Failed delete');
    await fetchPlaylistsForUser();
  }catch(e){ console.error('deletePlaylist', e); alert('Failed to delete'); }
}
async function addSongToPlaylist(playlistId, songId){
  try{
    const res = await fetch(`${API_BASE}/playlists/${encodeURIComponent(playlistId)}/songs`, {
      method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ songId })
    });
    if(!res.ok){
      const text = await res.text();
      throw new Error('Add failed: '+text);
    }
    alert('Song added (if endpoint available).');
    await fetchPlaylistsForUser();
  }catch(e){
    console.error('addSongToPlaylist', e);
    alert('Could not add song. Backend may not support POST /playlists/{id}/songs.');
  }
}
async function removeSongFromPlaylist(playlistId, songId){
  try{
    const res = await fetch(`${API_BASE}/playlists/${encodeURIComponent(playlistId)}/songs/${encodeURIComponent(songId)}`, { method:'DELETE' });
    if(!res.ok) throw new Error('Failed remove');
    await fetchPlaylistsForUser();
  }catch(e){ console.error('removeSongFromPlaylist', e); alert('Failed to remove song'); }
}

/* events */
document.addEventListener('click', (e)=>{
  if(e.target.classList.contains('playBtn')){
    const idx = Number(e.target.dataset.idx); loadTrack(idx);
  }
  if(e.target.classList.contains('addBtn')){
    if(!userId){ alert('Login to add to playlist'); return; }
    // open small chooser prompt showing playlist names instead of entering ids
    const idx = Number(e.target.dataset.idx);
    const songId = e.target.dataset.id;
    if(!playlists.length){ alert('No playlists — create one first'); return; }
    // build chooser
    const choice = prompt(`Enter playlist number to add:\n${playlists.map((p,i)=>`${i+1}. ${p.name} (id:${p.id||p._id})`).join('\n')}`);
    const num = Number(choice);
    if(num && playlists[num-1]){
      addSongToPlaylist(playlists[num-1].id || playlists[num-1]._id, songId);
    }
  }
  if(e.target.classList.contains('detailsBtn')){
    const idx = Number(e.target.dataset.idx); const s = songs[idx];
    alert(`Title: ${s.title}\nArtist: ${s.artist||s.singer}\nID: ${getSongId(s)}`);
  }
  if(e.target.classList.contains('openPlaylistBtn')){
    const id = e.target.dataset.id;
    const p = playlists.find(x => (x.id||x._id)==id);
    if(!p){ alert('Playlist not found'); return; }
    // show playlist songs and allow remove
    const list = p.songs || [];
    if(!list.length){ alert('Playlist empty'); return; }
    const lines = list.map((si, i)=>`${i+1}. ${si.title||si.name||si.songTitle || si.id || si._id} (id:${si.id||si._id||si.songId||''})`).join('\n');
    const choice = prompt(`Songs in "${p.name}":\n${lines}\n\nEnter song number to remove (or Cancel):`);
    const num = Number(choice);
    if(num && list[num-1]){
      const sid = list[num-1].id || list[num-1]._id || list[num-1].songId || '';
      if(sid) removeSongFromPlaylist(id, sid);
      else alert('Song id not available to remove.');
    }
  }
  if(e.target.classList.contains('deletePlaylistBtn')){
    const id = e.target.dataset.id; if(confirm('Delete playlist?')) deletePlaylist(id);
  }
});

/* header buttons wiring */
$('searchBtn').addEventListener('click', ()=> searchByTitle($('searchInput').value.trim()));
$('searchInput').addEventListener('keydown', (e)=> { if(e.key==='Enter') searchByTitle(e.target.value.trim()); });

$('loginOpenBtn').addEventListener('click', ()=> $('loginModal').classList.remove('hidden'));
$('loginCancel').addEventListener('click', ()=> $('loginModal').classList.add('hidden'));
$('loginSubmit').addEventListener('click', ()=> login($('emailInput').value.trim(), $('passwordInput').value));

$('logoutBtn').addEventListener('click', ()=> { logout(); });

$('createPlaylistBtn').addEventListener('click', ()=> {
  const name = $('newPlaylistName').value.trim();
  if(!name) return alert('Enter playlist name');
  createPlaylist(name);
});

/* profile modal */
$('profileBtn').addEventListener('click', ()=> openProfileModal());
$('closeProfile').addEventListener('click', ()=> $('profileModal').classList.add('hidden'));

function updateAuthUI(loggedIn){
  if(loggedIn){
    $('loginOpenBtn').classList.add('hidden');
    $('logoutBtn').classList.remove('hidden');
    $('profileBtn').classList.remove('hidden');
    $('profileInfo').textContent = `Logged in as ${userEmail || 'user'}`;
  }else{
    $('loginOpenBtn').classList.remove('hidden');
    $('logoutBtn').classList.add('hidden');
    $('profileBtn').classList.add('hidden');
    $('profileInfo').textContent = 'Not logged in.';
    $('playlistsList').innerHTML = '';
  }
}

async function openProfileModal(){
  $('profileModal').classList.remove('hidden');
  if(!userId){ $('profileInfo').textContent = 'Not logged in.'; return; }
  try{
    const res = await fetch(`${API_BASE}/users`);
    const data = await res.json();
    const list = Array.isArray(data)?data:data.data||[];
    const u = list.find(x => (x.id||x._id||x.email) == userId || x.email == userEmail);
    if(u) $('profileInfo').innerHTML = `<div><strong>${u.name || u.email || 'User'}</strong><div class="text-sm">${u.email || ''}</div></div>`;
    else $('profileInfo').textContent = `Logged in (id: ${userId})`;
  }catch(e){ $('profileInfo').textContent = `Logged in (id: ${userId})`; }
  await fetchPlaylistsForUser();
}

/* audio events */
audio.addEventListener('timeupdate', ()=>{
  const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
  $('progressFill').style.width = pct + '%';
  $('currentTime').textContent = timeFormat(audio.currentTime);
  $('duration').textContent = timeFormat(audio.duration);
});
audio.addEventListener('ended', ()=> { $('playPauseBtn').textContent = 'Play'; nextTrack(); });

$('playPauseBtn').addEventListener('click', playPause);
$('prevBtn').addEventListener('click', prevTrack);
$('nextBtn').addEventListener('click', nextTrack);
$('volume').addEventListener('input', (e)=> { audio.volume = e.target.value; });

/* Load users into dropdown for quick test */
async function loadUsersForDropdown(){
  try{
    const res = await fetch(`${API_BASE}/users`);
    const data = await res.json();
    const list = Array.isArray(data)?data:data.data||[];
    const sel = $('userSelect');
    sel.innerHTML = '<option value=\"\">-- Pick user (auto-fill) --</option>';
    list.forEach(u=>{
      const opt = document.createElement('option');
      // default password guess; change if your test users have different password
      opt.value = JSON.stringify({ email: u.email, password: '123456' });
      opt.textContent = `${u.name || u.email} (${u.email})`;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', function(){
      if(this.value){
        const d = JSON.parse(this.value);
        $('emailInput').value = d.email;
        $('passwordInput').value = d.password;
      }
    });
  }catch(e){ console.error('loadUsersForDropdown', e); }
}

/* init */
(async function init(){
  updateAuthUI(!!userId);
  await fetchSongs();
  await loadUsersForDropdown();
  if(userId) await fetchPlaylistsForUser();
})();
