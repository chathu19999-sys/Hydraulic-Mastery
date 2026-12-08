(() => {
  "use strict";
  const cfg = window.HM_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const CATEGORIES = ["PDF Library","Pump & Motor Gallery","Calculations","Technical Notes","Special Resources"];
  const FILE_LIMIT = (Number(cfg.MAX_FILE_SIZE_MB) || 25) * 1024 * 1024;
  let supabase = null, currentUser = null, resources = [], toastTimer = null;

  const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.includes("YOUR-PROJECT") &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");

  function toast(message) {
    const el = $("toast"); el.textContent = message; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }
  function setConnection(state, label) {
    const el = $("connectionStatus"); el.className = "connection " + state;
    el.lastChild.textContent = " " + label;
  }
  function escapeHTML(value="") {
    return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  function categoryIcon(category) {
    return {"PDF Library":"▤","Pump & Motor Gallery":"⚙","Calculations":"∑","Technical Notes":"▧","Special Resources":"✧"}[category] || "▤";
  }
  function isImage(file) { return file && /^image\/(png|jpeg|webp)$/i.test(file.type); }
  function setModal(id, open) { $(id).classList.toggle("hidden", !open); document.body.style.overflow = open ? "hidden" : ""; }

  async function init() {
    $("year").textContent = new Date().getFullYear();
    if (!configured || !window.supabase?.createClient) {
      setConnection("offline", "Setup required");
      $("resourceGrid").innerHTML = '<div class="loading-card">Connect your Supabase project to load the live resource library. See README.md.</div>';
      $("resourceCount").textContent = "—"; $("visibleCount").textContent = "0";
      wireEvents(); return;
    }
    supabase = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    wireEvents();
    const { data: { session } } = await supabase.auth.getSession();
    currentUser = session?.user || null;
    updateAuthUI();
    supabase.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null; updateAuthUI();
      if (currentUser) loadResources();
    });
    await loadResources();
  }

  function wireEvents() {
    $("adminOpen").addEventListener("click", () => {
      if (!configured) { toast("Add your Supabase settings in config.js first."); return; }
      if (currentUser) { setModal("adminModal", true); loadAdminList(); }
      else setModal("loginModal", true);
    });
    $("logoutBtn").addEventListener("click", async () => {
      if (supabase) { await supabase.auth.signOut(); toast("You have signed out."); }
    });
    document.querySelectorAll("[data-close]").forEach(el => el.addEventListener("click", () => {
      setModal(el.dataset.close === "login" ? "loginModal" : "adminModal", false);
    }));
    $("loginForm").addEventListener("submit", login);
    $("resourceForm").addEventListener("submit", saveResource);
    $("cancelEditBtn").addEventListener("click", resetForm);
    $("searchInput").addEventListener("input", renderResources);
    $("categoryFilter").addEventListener("change", (e) => {
      document.querySelectorAll(".category-tile").forEach(b => b.classList.toggle("active", b.dataset.category === e.target.value));
      renderResources();
    });
    document.querySelectorAll(".category-tile").forEach(btn => btn.addEventListener("click", () => {
      $("categoryFilter").value = btn.dataset.category; document.querySelectorAll(".category-tile").forEach(b => b.classList.toggle("active", b === btn)); renderResources();
    }));
    $("resourceCategory").addEventListener("change", updateContentLabel);
    $("resourceFile").addEventListener("change", () => {
      const f = $("resourceFile").files[0];
      if (f && f.size > FILE_LIMIT) { $("resourceFile").value = ""; $("resourceMessage").textContent = `File exceeds ${cfg.MAX_FILE_SIZE_MB || 25} MB.`; }
    });
    updateContentLabel();
  }

  function updateAuthUI() {
    // Keep the dashboard button available after login so the admin can reopen it.
    $("adminOpen").classList.remove("hidden");
    $("adminOpen").textContent = currentUser ? "Admin dashboard" : "Admin login";
    $("logoutBtn").classList.toggle("hidden", !currentUser);
    if (!currentUser) setModal("adminModal", false);
  }

  async function login(event) {
    event.preventDefault();
    if (!supabase) return;
    const msg = $("loginMessage"); msg.textContent = "Signing in…";
    const { error } = await supabase.auth.signInWithPassword({
      email: $("loginEmail").value.trim(), password: $("loginPassword").value
    });
    if (error) { msg.textContent = error.message; return; }
    msg.textContent = ""; $("loginForm").reset(); setModal("loginModal", false);
    setModal("adminModal", true); await loadAdminList(); toast("Signed in.");
  }

  async function loadResources() {
    if (!supabase) return;
    $("resourceGrid").innerHTML = '<div class="loading-card"><div class="spinner"></div><span>Loading engineering resources…</span></div>';
    const { data, error } = await supabase.from("resources")
      .select("id,title,category,model,tags,description,content,file_name,file_path,file_url,mime_type,published,created_at")
      .eq("published", true).order("created_at", { ascending: false });
    if (error) {
      $("resourceGrid").innerHTML = '<div class="loading-card">Could not load resources. Check the Supabase setup and database policies.</div>';
      setConnection("offline", "Database error"); console.error(error); return;
    }
    resources = data || []; setConnection("online", "Connected"); renderResources();
  }

  function renderResources() {
    const q = $("searchInput").value.trim().toLowerCase();
    const cat = $("categoryFilter").value;
    const filtered = resources.filter(r => (cat === "all" || r.category === cat) &&
      [r.title,r.category,r.model,r.tags,r.description,r.content].filter(Boolean).join(" ").toLowerCase().includes(q));
    $("resourceCount").textContent = resources.length;
    $("visibleCount").textContent = filtered.length;
    $("resultsTitle").textContent = cat === "all" ? "Latest resources" : cat;
    $("resultsHint").textContent = q ? `Results matching “${q}”` : "Newest additions from the library";
    $("emptyState").classList.toggle("hidden", filtered.length !== 0);
    if (!filtered.length) { $("resourceGrid").innerHTML = ""; return; }
    $("resourceGrid").innerHTML = filtered.map(r => {
      const fileLink = r.file_url ? `<a class="resource-link" href="${escapeHTML(r.file_url)}" target="_blank" rel="noopener">Open resource ↗</a>` : "";
      const noteLink = r.content ? `<button class="mini-btn view-note" data-id="${r.id}">Read details</button>` : "";
      const date = r.created_at ? new Date(r.created_at).toLocaleDateString() : "";
      const imagePreview = r.mime_type && r.mime_type.startsWith("image/") && r.file_url
        ? `<a class="resource-image-link" href="${escapeHTML(r.file_url)}" target="_blank" rel="noopener"><img class="resource-image" src="${escapeHTML(r.file_url)}" alt="${escapeHTML(r.title)}" loading="lazy"></a>` : "";
      return `<article class="resource-card">
        ${imagePreview}
        <div class="resource-card-top"><span class="resource-icon">${categoryIcon(r.category)}</span><span class="resource-type">${escapeHTML(r.category)}</span></div>
        <h4>${escapeHTML(r.title)}</h4>
        <p>${escapeHTML(r.description || r.model || "Technical resource from Hydraulic Mastery.")}</p>
        <div class="resource-meta"><span>${escapeHTML(r.model || date)}</span><span>${fileLink || noteLink}</span></div>
      </article>`;
    }).join("");
    document.querySelectorAll(".view-note").forEach(btn => btn.addEventListener("click", () => {
      const item = resources.find(r => r.id === btn.dataset.id); if (item) showNote(item);
    }));
  }

  function showNote(item) {
    const w = window.open("", "_blank", "noopener,noreferrer");
    if (!w) { toast("Allow pop-ups to view this note."); return; }
    const safeTitle = escapeHTML(item.title), safeContent = escapeHTML(item.content).replace(/\n/g,"<br>");
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title><style>body{font:16px/1.8 Arial;background:#0b1b2c;color:#eaf3fb;padding:40px;max-width:850px;margin:auto}h1{color:#65c7f4}p{white-space:normal;color:#c2d1df}</style></head><body><h1>${safeTitle}</h1><p>${safeContent}</p></body></html>`);
    w.document.close();
  }

  async function saveResource(event) {
    event.preventDefault();
    if (!currentUser) { toast("Please sign in first."); return; }
    const id = $("editingId").value;
    const file = $("resourceFile").files[0];
    const btn = $("saveResourceBtn"), msg = $("resourceMessage");
    if (file && file.size > FILE_LIMIT) { msg.textContent = `File exceeds ${cfg.MAX_FILE_SIZE_MB || 25} MB.`; return; }
    btn.disabled = true; btn.textContent = "Saving…"; msg.textContent = "";
    let existing = id ? resources.find(r => r.id === id) : null;
    let filePath = existing?.file_path || null, fileUrl = existing?.file_url || null;
    let fileName = existing?.file_name || null, mimeType = existing?.mime_type || null;
    try {
      if (file) {
        const cleanName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-100);
        const path = `${currentUser.id}/${crypto.randomUUID()}-${cleanName}`;
        const { error: uploadError } = await supabase.storage.from(cfg.STORAGE_BUCKET || "hm-resources").upload(path, file, { upsert: false, contentType: file.type || "application/octet-stream" });
        if (uploadError) throw uploadError;
        const { data: publicData } = supabase.storage.from(cfg.STORAGE_BUCKET || "hm-resources").getPublicUrl(path);
        filePath = path; fileUrl = publicData.publicUrl; fileName = file.name; mimeType = file.type || null;
      }
      const payload = {
        title: $("resourceTitle").value.trim(),
        category: $("resourceCategory").value,
        model: $("resourceModel").value.trim() || null,
        tags: $("resourceTags").value.trim() || null,
        description: $("resourceDescription").value.trim() || null,
        content: $("resourceContent").value.trim() || null,
        file_path: filePath, file_url: fileUrl, file_name: fileName, mime_type: mimeType,
        published: $("resourcePublished").checked,
        updated_at: new Date().toISOString()
      };
      if (id) {
        const { error } = await supabase.from("resources").update(payload).eq("id", id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("resources").insert(payload);
        if (error) throw error;
      }
      msg.textContent = "Resource saved successfully."; msg.classList.add("success");
      resetForm(); await loadResources(); await loadAdminList(); toast("Resource saved.");
    } catch (err) {
      console.error(err); msg.textContent = err.message || "Could not save resource.";
    } finally {
      btn.disabled = false; btn.textContent = id ? "Update resource" : "Publish resource";
    }
  }

  async function loadAdminList() {
    if (!supabase || !currentUser) return;
    const el = $("adminResourceList"); el.innerHTML = '<p class="muted">Loading resources…</p>';
    const { data, error } = await supabase.from("resources").select("id,title,category,published,file_path").order("created_at",{ascending:false}).limit(100);
    if (error) { el.textContent = error.message; return; }
    if (!data?.length) { el.innerHTML = '<p class="muted">No resources have been added yet.</p>'; return; }
    el.innerHTML = data.map(r => `<div class="admin-row"><div><b>${escapeHTML(r.title)}</b><small>${escapeHTML(r.category)} · ${r.published ? "Published" : "Draft"}</small></div><div class="admin-row-actions"><button class="mini-btn edit-btn" data-id="${r.id}">Edit</button><button class="mini-btn danger delete-btn" data-id="${r.id}">Delete</button></div></div>`).join("");
    el.querySelectorAll(".edit-btn").forEach(b => b.addEventListener("click", () => editResource(b.dataset.id)));
    el.querySelectorAll(".delete-btn").forEach(b => b.addEventListener("click", () => deleteResource(b.dataset.id)));
  }

  async function editResource(id) {
    const { data, error } = await supabase.from("resources").select("*").eq("id",id).single();
    if (error) { toast(error.message); return; }
    $("editingId").value = data.id; $("resourceTitle").value = data.title || "";
    $("resourceCategory").value = data.category; $("resourceModel").value = data.model || "";
    $("resourceTags").value = data.tags || ""; $("resourceDescription").value = data.description || "";
    $("resourceContent").value = data.content || ""; $("resourcePublished").checked = !!data.published;
    $("currentFile").textContent = data.file_name ? `Current file: ${data.file_name} (choose a new file to replace it)` : "No file attached.";
    $("currentFile").classList.remove("hidden"); $("saveResourceBtn").textContent = "Update resource";
    updateContentLabel(); $("resourceForm").scrollIntoView({behavior:"smooth",block:"start"});
  }

  async function deleteResource(id) {
    if (!confirm("Delete this resource permanently? This also removes its attached file.")) return;
    const { data, error } = await supabase.from("resources").select("file_path").eq("id",id).single();
    if (error) { toast(error.message); return; }
    const { error: deleteError } = await supabase.from("resources").delete().eq("id",id);
    if (deleteError) { toast(deleteError.message); return; }
    if (data.file_path) {
      const { error: storageError } = await supabase.storage.from(cfg.STORAGE_BUCKET || "hm-resources").remove([data.file_path]);
      if (storageError) console.warn("Storage file cleanup failed:", storageError.message);
    }
    await loadResources(); await loadAdminList(); toast("Resource deleted.");
  }

  function resetForm() {
    $("resourceForm").reset(); $("editingId").value = ""; $("currentFile").classList.add("hidden");
    $("saveResourceBtn").textContent = "Publish resource"; $("resourceMessage").textContent = "";
    $("resourceMessage").classList.remove("success"); updateContentLabel();
  }
  function updateContentLabel() {
    const cat = $("resourceCategory").value;
    $("contentLabel").classList.toggle("hidden", !["Calculations","Technical Notes","Special Resources"].includes(cat));
  }

  document.addEventListener("DOMContentLoaded", init);
})();
