(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const DB_NAME = "HydraulicMasteryLocalDB";
  const DB_VERSION = 1;
  const STORE = "resources";
  const CATEGORIES = ["PDF Library","Pump & Motor Gallery","Calculations","Technical Notes","Special Resources"];
  const FILE_LIMIT = 25 * 1024 * 1024;
  let db, resources = [], isAdmin = false, toastTimer;

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const icon = c => ({"PDF Library":"▤","Pump & Motor Gallery":"⚙","Calculations":"∑","Technical Notes":"▧","Special Resources":"✧"}[c] || "▤");
  const toast = msg => { $("toast").textContent = msg; $("toast").classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(()=>$("toast").classList.remove("show"),3000); };
  const modal = (id,open) => { $(id).classList.toggle("hidden",!open); document.body.style.overflow = open ? "hidden" : ""; };
  const makeId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

  function openDB() {
    return new Promise((resolve,reject) => {
      const req = indexedDB.open(DB_NAME,DB_VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(STORE)) {
          const s = d.createObjectStore(STORE,{keyPath:"id"});
          s.createIndex("createdAt","createdAt");
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  function tx(mode, action) {
    return new Promise((resolve,reject) => {
      const t = db.transaction(STORE,mode), store = t.objectStore(STORE);
      let result;
      try { result = action(store); } catch(e) { reject(e); return; }
      t.oncomplete = () => resolve(result?.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }
  const allItems = () => new Promise((resolve,reject) => {
    const req = db.transaction(STORE).objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
  async function refresh() {
    resources = (await allItems()).sort((a,b)=>b.createdAt-a.createdAt);
    render();
    if (isAdmin) renderAdmin();
  }
  function render() {
    const q = $("searchInput").value.trim().toLowerCase(), cat = $("categoryFilter").value;
    const list = resources.filter(r => r.published && (cat==="all" || r.category===cat) &&
      [r.title,r.category,r.model,r.tags,r.description,r.content].join(" ").toLowerCase().includes(q));
    $("resourceCount").textContent = resources.filter(r=>r.published).length;
    $("visibleCount").textContent = list.length;
    $("resultsTitle").textContent = cat==="all" ? "Latest resources" : cat;
    $("resultsHint").textContent = q ? `Results matching “${q}”` : "Stored in this browser";
    $("emptyState").classList.toggle("hidden",!!list.length);
    $("resourceGrid").innerHTML = list.map(r => {
      const img = r.file && r.file.type.startsWith("image/") ? `<img class="resource-image" src="${URL.createObjectURL(r.file)}" alt="${esc(r.title)}" loading="lazy">` : "";
      const file = r.file ? `<a class="resource-link" href="${URL.createObjectURL(r.file)}" target="_blank" rel="noopener" download="${esc(r.fileName||r.title)}">Open / download ↗</a>` : "";
      const content = r.content ? `<button class="mini-btn view-note" data-id="${esc(r.id)}">Read details</button>` : "";
      return `<article class="resource-card">${img ? `<div class="resource-image-link">${img}</div>` : ""}
        <div class="resource-card-top"><span class="resource-icon">${icon(r.category)}</span><span class="resource-type">${esc(r.category)}</span></div>
        <h4>${esc(r.title)}</h4><p>${esc(r.description || r.model || "Technical resource from Hydraulic Mastery.")}</p>
        <div class="resource-meta"><span>${esc(r.model || new Date(r.createdAt).toLocaleDateString())}</span><span>${file || content}</span></div></article>`;
    }).join("");
    document.querySelectorAll(".view-note").forEach(b=>b.addEventListener("click",()=>showNote(resources.find(r=>r.id===b.dataset.id))));
  }
  function showNote(r) {
    if (!r) return;
    const w = window.open("","_blank");
    if (!w) { toast("Allow pop-ups to read this note."); return; }
    w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(r.title)}</title><style>body{font:16px/1.8 Arial;background:#0b1b2c;color:#eaf3fb;padding:36px;max-width:850px;margin:auto}h1{color:#e5b52b;white-space:pre-wrap}p{white-space:pre-wrap}</style><h1>${esc(r.title)}</h1><p>${esc(r.content)}</p>`);
    w.document.close();
  }
  function renderAdmin() {
    const el = $("adminResourceList");
    if (!resources.length) { el.innerHTML = '<p class="muted">No resources saved yet.</p>'; return; }
    el.innerHTML = resources.map(r=>`<div class="admin-row"><div><b>${esc(r.title)}</b><small>${esc(r.category)} · ${r.published?"Published":"Pending review"}</small></div><div class="admin-row-actions">${!r.published?`<button class="mini-btn approve-btn" data-id="${esc(r.id)}">Approve</button>`:""}<button class="mini-btn edit-btn" data-id="${esc(r.id)}">Edit</button><button class="mini-btn danger delete-btn" data-id="${esc(r.id)}">Delete</button></div></div>`).join("");
    el.querySelectorAll(".approve-btn").forEach(b=>b.onclick=()=>updateItem(b.dataset.id,{published:true}));
    el.querySelectorAll(".edit-btn").forEach(b=>b.onclick=()=>editItem(b.dataset.id));
    el.querySelectorAll(".delete-btn").forEach(b=>b.onclick=()=>deleteItem(b.dataset.id));
  }
  async function updateItem(id,patch) {
    const item=resources.find(r=>r.id===id); if(!item)return;
    await tx("readwrite",s=>s.put({...item,...patch,updatedAt:Date.now()}));
    await refresh(); toast("Resource updated.");
  }
  function editItem(id) {
    const r=resources.find(x=>x.id===id); if(!r)return;
    $("editingId").value=r.id; $("resourceTitle").value=r.title; $("resourceCategory").value=r.category;
    $("resourceModel").value=r.model||""; $("resourceTags").value=r.tags||"";
    $("resourceDescription").value=r.description||""; $("resourceContent").value=r.content||"";
    $("resourcePublished").checked=!!r.published;
    $("currentFile").textContent=r.fileName?`Current file: ${r.fileName} (choose a new file to replace it)`:"No file attached.";
    $("currentFile").classList.remove("hidden"); $("saveResourceBtn").textContent="Update resource";
    updateContentLabel(); $("resourceForm").scrollIntoView({behavior:"smooth",block:"start"});
  }
  async function deleteItem(id) {
    if(!confirm("Delete this resource from this browser?"))return;
    await tx("readwrite",s=>s.delete(id)); await refresh(); toast("Resource deleted.");
  }
  function updateContentLabel() {
    $("contentLabel").classList.toggle("hidden",!["Calculations","Technical Notes","Special Resources"].includes($("resourceCategory").value));
  }
  function resetForm() {
    $("resourceForm").reset(); $("editingId").value=""; $("currentFile").classList.add("hidden");
    $("saveResourceBtn").textContent="Publish resource"; $("resourceMessage").textContent="";
    $("resourceMessage").classList.remove("success"); updateContentLabel();
  }
  async function saveAdminResource(e) {
    e.preventDefault();
    if(!isAdmin)return;
    const old=resources.find(r=>r.id===$("editingId").value), f=$("resourceFile").files[0];
    if(f && f.size>FILE_LIMIT){$("resourceMessage").textContent="File exceeds 25 MB.";return;}
    const item={
      id:old?.id||makeId(), title:$("resourceTitle").value.trim(), category:$("resourceCategory").value,
      model:$("resourceModel").value.trim(), tags:$("resourceTags").value.trim(),
      description:$("resourceDescription").value.trim(), content:$("resourceContent").value.trim(),
      file:f||old?.file||null, fileName:f?.name||old?.fileName||"",
      published:$("resourcePublished").checked, createdAt:old?.createdAt||Date.now(), updatedAt:Date.now()
    };
    await tx("readwrite",s=>s.put(item)); resetForm(); await refresh(); toast("Resource saved in this browser.");
  }
  async function submitPublic(e) {
    e.preventDefault();
    const f=$("publicFile").files[0], msg=$("publicSubmitMessage");
    if(f && f.size>FILE_LIMIT){msg.textContent="File exceeds 25 MB.";return;}
    const item={
      id:makeId(), title:$("publicTitle").value.trim(), category:$("publicCategory").value,
      model:$("publicModel").value.trim(), tags:"", description:$("publicContent").value.trim().slice(0,1500),
      content:$("publicContent").value.trim(), file:f||null, fileName:f?.name||"",
      contributorName:$("submitterName").value.trim(), published:false, createdAt:Date.now(), updatedAt:Date.now()
    };
    await tx("readwrite",s=>s.add(item)); $("publicSubmitForm").reset();
    msg.textContent="Saved as pending in this browser. Admin can review it on this device.";
    await refresh();
  }
  async function hashPin(pin,salt) {
    const enc=new TextEncoder();
    const key=await crypto.subtle.importKey("raw",enc.encode(pin),"PBKDF2",false,["deriveBits"]);
    const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(salt),iterations:120000,hash:"SHA-256"},key,256);
    return [...new Uint8Array(bits)].map(b=>b.toString(16).padStart(2,"0")).join("");
  }
  async function login(e) {
    e.preventDefault();
    const pin=$("loginPassword").value, saved=localStorage.getItem("hm_local_pin_hash"), salt=localStorage.getItem("hm_local_pin_salt");
    const msg=$("loginMessage");
    if(!saved) {
      if(pin.length<4){msg.textContent="Use at least 4 characters.";return;}
      const s=makeId(); localStorage.setItem("hm_local_pin_salt",s); localStorage.setItem("hm_local_pin_hash",await hashPin(pin,s));
      msg.textContent="Local PIN created. This is not secure authentication."; isAdmin=true;
    } else {
      if(await hashPin(pin,salt)!==saved){msg.textContent="Incorrect PIN.";return;}
      isAdmin=true; msg.textContent="";
    }
    $("loginForm").reset(); $("adminOpen").textContent="Admin dashboard"; $("logoutBtn").classList.remove("hidden");
    modal("loginModal",false); modal("adminModal",true); await refresh();
  }
  function logout(){isAdmin=false;$("adminOpen").textContent="Admin login";$("logoutBtn").classList.add("hidden");modal("adminModal",false);toast("Admin panel closed.");}
  function exportBackup() {
    const data=resources.map(r=>({...r,file:null,fileData:null}));
    const jobs=resources.map(async r=>{
      if(r.file) data.find(x=>x.id===r.id).fileData=await blobToDataURL(r.file);
    });
    Promise.all(jobs).then(()=>{
      const blob=new Blob([JSON.stringify({format:"HM_LOCAL_BACKUP_V1",resources:data},null,2)],{type:"application/json"});
      const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="hydraulic-mastery-backup.json";a.click();URL.revokeObjectURL(a.href);
    });
  }
  const blobToDataURL = blob => new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);});
  async function importBackup(file) {
    if(!file)return;
    try{
      const obj=JSON.parse(await file.text());
      if(obj.format!=="HM_LOCAL_BACKUP_V1"||!Array.isArray(obj.resources))throw Error("Invalid Hydraulic Mastery backup.");
      for(const r of obj.resources){
        let blob=null;
        if(r.fileData){const res=await fetch(r.fileData);blob=await res.blob();}
        const {fileData,...rest}=r; await tx("readwrite",s=>s.put({...rest,file:blob}));
      }
      await refresh();toast("Backup imported.");
    }catch(e){toast(e.message||"Could not import backup.");}
    $("importBackupInput").value="";
  }
  function wire() {
    $("submitOpen").onclick=()=>modal("submitModal",true);
    $("heroSubmitOpen").onclick=()=>modal("submitModal",true);
    $("publicSubmitForm").onsubmit=submitPublic;
    $("adminOpen").onclick=()=>{if(isAdmin){modal("adminModal",true);refresh();}else{
      const first=!localStorage.getItem("hm_local_pin_hash");
      $("loginSubmit").textContent=first?"Create admin PIN":"Unlock admin panel";
      $("loginPassword").placeholder=first?"Create a PIN (at least 4 characters)":"Enter your admin PIN";
      $("loginPassword").autocomplete=first?"new-password":"current-password";
      modal("loginModal",true);
    }};
    $("logoutBtn").onclick=logout;
    document.querySelectorAll("[data-close]").forEach(el=>el.onclick=()=>{
      const map={login:"loginModal",admin:"adminModal",submit:"submitModal"}; if(map[el.dataset.close])modal(map[el.dataset.close],false);
    });
    $("loginForm").onsubmit=login; $("resourceForm").onsubmit=saveAdminResource;
    $("cancelEditBtn").onclick=resetForm;
    $("resourceCategory").onchange=updateContentLabel;
    $("searchInput").oninput=render;
    $("categoryFilter").onchange=()=>{document.querySelectorAll(".category-tile").forEach(b=>b.classList.toggle("active",b.dataset.category===$("categoryFilter").value));render();};
    document.querySelectorAll(".category-tile").forEach(b=>b.onclick=()=>{$("categoryFilter").value=b.dataset.category;document.querySelectorAll(".category-tile").forEach(x=>x.classList.toggle("active",x===b));render();});
    $("exportBackupBtn").onclick=exportBackup;
    $("importBackupInput").onchange=e=>importBackup(e.target.files[0]);
  }
  async function init(){
    $("year").textContent=new Date().getFullYear();
    try{db=await openDB();await refresh();$("connectionStatus").className="connection offline";$("connectionStatus").innerHTML='<span class="status-dot"></span> Local browser storage';}
    catch(e){$("resourceGrid").innerHTML='<div class="loading-card">Browser storage is unavailable. Try a modern browser or localhost.</div>';console.error(e);}
    wire();
  }
  document.addEventListener("DOMContentLoaded",init);
})();