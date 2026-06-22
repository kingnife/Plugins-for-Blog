/* =========================================================
   BLOG — client-side storage keys
========================================================= */
const USERS_KEY = "blog_users";
const SESSION_KEY = "blog_session";
const STAGING_KEY = "blog_staging";
const LIBRARY_KEY = "blog_library";
const HISTORY_KEY = "blog_history";

const MAX_PREVIEW_BYTES = 5 * 1024 * 1024; // 5MB — larger files are tracked but not stored inline

/* =========================================================
   AUTH
========================================================= */
function getUsers() {
  return JSON.parse(localStorage.getItem(USERS_KEY) || "{}");
}

function saveUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function setSession(user) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));
}

function getSession() {
  return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
}

function getCurrentUser() {
  return getSession()?.email;
}

function signup(email, password) {
  if (!email || !password) {
    alert("Enter an email and password to continue.");
    return;
  }

  let users = getUsers();

  if (users[email]) {
    alert("An account with that email already exists.");
    return;
  }

  users[email] = {
    password,
    files: [],
    createdAt: Date.now()
  };

  saveUsers(users);
  alert("Account created. You can log in now.");
}

function login(email, password) {
  let users = getUsers();

  if (!users[email] || users[email].password !== password) {
    alert("That email and password don't match an account.");
    return;
  }

  setSession({ email });
  window.location.href = "index.html";
}

function getUserData() {
  let users = getUsers();
  let email = getCurrentUser();
  return users[email];
}

/* =========================================================
   ICONS
========================================================= */
const ICONS = {
  upload: `<svg viewBox="0 0 24 24" width="18" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M12 16V4"/>
    <path d="M8 8l4-4 4 4"/>
    <path d="M4 20h16"/>
  </svg>`,

  folder: `<svg viewBox="0 0 24 24" width="18" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M3 7h6l2 2h10v10H3z"/>
  </svg>`
};

/* =========================================================
   STORAGE HELPERS
========================================================= */
function getStaging() {
  return JSON.parse(localStorage.getItem(STAGING_KEY) || "[]");
}

function getLibrary() {
  return JSON.parse(localStorage.getItem(LIBRARY_KEY) || "{}");
}

function getHistory() {
  return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
}

function saveStaging(data) {
  localStorage.setItem(STAGING_KEY, JSON.stringify(data));
}

function saveLibrary(data) {
  localStorage.setItem(LIBRARY_KEY, JSON.stringify(data));
}

function saveHistory(data) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(data));
}

function fileIcon(type) {
  if (!type) return "•";
  if (type.includes("pdf")) return "▣";
  if (type.includes("image")) return "▢";
  if (type.includes("sheet") || type.includes("excel")) return "▤";
  if (type.includes("zip")) return "▥";
  return "•";
}

/* =========================================================
   UPLOAD → STAGING
========================================================= */
function readAsDataURL(file) {
  return new Promise(resolve => {
    if (file.size > MAX_PREVIEW_BYTES) {
      resolve(null); // tracked, but not stored inline
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

async function handleUpload(files) {
  let staging = getStaging();

  const entries = await Promise.all(
    Array.from(files).map(async file => ({
      id: crypto.randomUUID(),
      name: file.name,
      size: file.size,
      type: file.type,
      data: await readAsDataURL(file)
    }))
  );

  staging.push(...entries);
  saveStaging(staging);
  renderStaging();
}

function deleteStaged(id) {
  let staging = getStaging().filter(f => f.id != id);
  saveStaging(staging);
  renderStaging();
}

/* =========================================================
   RENDER STAGING (UPLOAD PAGE)
========================================================= */
function renderStaging() {
  const box = document.getElementById("staging");
  if (!box) return;

  let staging = getStaging();

  if (staging.length === 0) {
    box.innerHTML = `<div class="empty-note">Nothing staged yet — drop a file above to get started.</div>`;
    return;
  }

  box.innerHTML = staging.map(file => `
    <div class="file-item">
      <div>
        <b>${fileIcon(file.type)} ${file.name}</b><br>
        <small>${(file.size / 1024).toFixed(1)} KB</small>
      </div>
      <div>
        <button onclick="commitFile('${file.id}')">Commit</button>
        <button onclick="deleteStaged('${file.id}')">Delete</button>
      </div>
    </div>
  `).join("");
}

/* =========================================================
   COMMIT FILE (MOVE TO LIBRARY)
========================================================= */
let selectedFileId = null;

function commitFile(id) {
  selectedFileId = id;
  document.getElementById("commitModal").style.display = "flex";
}

function confirmCommit(folder) {
  let staging = getStaging();
  let library = getLibrary();
  let history = getHistory();

  let file = staging.find(f => f.id == selectedFileId);
  if (!file) return;

  if (!library[folder]) library[folder] = [];
  library[folder].push(file);

  staging = staging.filter(f => f.id != selectedFileId);

  history.unshift({
    file: file.name,
    folder,
    time: new Date().toLocaleString()
  });

  saveStaging(staging);
  saveLibrary(library);
  saveHistory(history.slice(0, 25)); // keep the log readable

  closeModal();
  renderStaging();
  renderLibrary();
}

function closeModal() {
  let modal = document.getElementById("commitModal");
  if (modal) modal.style.display = "none";
}

/* =========================================================
   RENDER LIBRARY (GITHUB STYLE)
========================================================= */
function renderLibrary() {
  const box = document.getElementById("library");
  if (!box) return;

  let library = getLibrary();
  let history = getHistory();
  let folders = Object.keys(library);

  if (folders.length === 0) {
    box.innerHTML = `<div class="empty-note">Your library is empty — commit a file from the upload page to see it here.</div>`;
    return;
  }

  let html = "";

  folders.forEach(folder => {
    html += `
      <div class="folder">
        <h3>${folder}</h3>

        ${library[folder].map(file => `
          <div class="file-item">
            <span>${fileIcon(file.type)} ${file.name}</span>

            <div>
              ${file.data
                ? `<button onclick="viewFile('${file.data}','${file.name}')">View</button>`
                : `<button disabled title="File too large to preview inline">View unavailable</button>`}
              ${file.data ? `<button onclick="downloadFile('${file.data}','${file.name}')">Download</button>` : ""}
              <button onclick="moveFile('${file.id}','${folder}')">Move</button>
              <button onclick="deleteFile('${folder}','${file.id}')">Delete</button>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  });

  html += `
    <div class="folder">
      <h3>Commit history</h3>
      ${history.length
        ? history.map(h => `
          <div class="file-item">
            <span>${h.file} → ${h.folder}</span>
            <small>${h.time}</small>
          </div>
        `).join("")
        : `<p class="muted" style="padding-top:10px;font-size:13.5px;">No commits yet.</p>`}
    </div>
  `;

  box.innerHTML = html;
}

/* =========================================================
   VIEW / DOWNLOAD FILE
========================================================= */
function viewFile(data, name) {
  const win = window.open();
  win.document.write(`
    <title>${name}</title>
    <iframe src="${data}" style="width:100%;height:100vh;border:none;"></iframe>
  `);
}

function downloadFile(data, name) {
  const a = document.createElement("a");
  a.href = data;
  a.download = name;
  a.click();
}

/* =========================================================
   DELETE / MOVE FILE
========================================================= */
function deleteFile(folder, id) {
  let library = getLibrary();

  library[folder] = library[folder].filter(f => f.id != id);

  if (library[folder].length === 0) {
    delete library[folder];
  }

  saveLibrary(library);
  renderLibrary();
}

function moveFile(id, currentFolder) {
  let library = getLibrary();

  let newFolder = prompt("Move to (notes / ai / business):");
  if (!newFolder || newFolder === currentFolder) return;

  let fileIndex = library[currentFolder].findIndex(f => f.id == id);
  let file = library[currentFolder][fileIndex];

  library[currentFolder].splice(fileIndex, 1);
  if (library[currentFolder].length === 0) delete library[currentFolder];

  if (!library[newFolder]) library[newFolder] = [];
  library[newFolder].push(file);

  saveLibrary(library);
  renderLibrary();
}

/* =========================================================
   SHARE LINKS
========================================================= */
function generateShareLink(fileId) {
  return `${window.location.origin}/library.html#file=${fileId}`;
}

function openSharedFile() {
  const hash = window.location.hash;
  if (!hash.includes("file=")) return;

  const id = hash.split("file=")[1];
  let users = getUsers();

  for (let email in users) {
    let file = users[email].files.find(f => f.id === id);

    if (file) {
      document.body.innerHTML = `
        <h2>${file.name}</h2>
        <iframe src="${file.data}" style="width:100%;height:90vh;border:none;"></iframe>
      `;
    }
  }
}

/* =========================================================
   UPLOAD SETUP (MULTIPLE + DRAG & DROP)
========================================================= */
function setupUpload() {
  const input = document.getElementById("fileInput");
  const drop = document.getElementById("dropZone");

  if (!input || !drop) return;

  input.addEventListener("change", e => {
    handleUpload(e.target.files);
    input.value = "";
  });

  drop.addEventListener("dragover", e => {
    e.preventDefault();
    drop.classList.add("active");
  });

  drop.addEventListener("dragleave", () => {
    drop.classList.remove("active");
  });

  drop.addEventListener("drop", e => {
    e.preventDefault();
    drop.classList.remove("active");
    handleUpload(e.dataTransfer.files);
  });
}

/* =========================================================
   LIGHTWEIGHT ASSISTANT (placeholder logic)
========================================================= */
function askAI(input) {
  input = input.toLowerCase();

  if (input.includes("summarize")) {
    return "This file contains structured content that likely belongs to your uploaded documents.";
  }
  if (input.includes("organize")) {
    return "I recommend sorting files into AI Research and Business folders based on keywords.";
  }
  if (input.includes("what")) {
    return "This document appears to be user-uploaded educational or work material.";
  }

  return "I'm not fully sure, but I can help you organize or analyze files.";
}

/* =========================================================
   INIT
========================================================= */
document.addEventListener("DOMContentLoaded", () => {
  const upload = document.getElementById("icon-upload");
  const folder = document.getElementById("icon-folder");

  if (upload) upload.innerHTML = ICONS.upload;
  if (folder) folder.innerHTML = ICONS.folder;

  setupUpload();
  renderStaging();
  renderLibrary();
  openSharedFile();
});
