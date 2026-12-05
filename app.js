(function () {
  "use strict";

  const catalog = Array.isArray(window.ISO_CATALOG) ? window.ISO_CATALOG : [];

  const state = {
    osFilter: "all",
    archFilter: "all",
    searchQuery: "",
    liveMeta: new Map() // item.id -> { status: 'ok'|'warn'|'loading', filename, sizeLabel, hashType, hashValue }
  };

  // DOM elements
  const isoGrid = document.getElementById("isoGrid");
  const emptyState = document.getElementById("emptyState");
  const statTotal = document.getElementById("statTotal");
  const catalogSearch = document.getElementById("catalogSearch");
  const archFilter = document.getElementById("archFilter");
  const osTabs = Array.from(document.querySelectorAll(".os-tab"));
  const resetFiltersBtn = document.getElementById("resetFiltersBtn");
  const verifyAllBtn = document.getElementById("verifyAllBtn");
  const themeToggle = document.getElementById("themeToggle");
  const themeIconSun = document.getElementById("themeIconSun");
  const themeIconMoon = document.getElementById("themeIconMoon");
  const liveArchiveForm = document.getElementById("liveArchiveForm");
  const liveArchiveQuery = document.getElementById("liveArchiveQuery");
  const liveSearchStatus = document.getElementById("liveSearchStatus");
  const liveSearchResults = document.getElementById("liveSearchResults");
  const toastEl = document.getElementById("toast");

  let toastTimer = null;

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  }

  function formatBytes(bytes) {
    const num = Number(bytes);
    if (!Number.isFinite(num) || num <= 0) return "";
    const gb = num / (1024 * 1024 * 1024);
    if (gb >= 1) return gb.toFixed(2) + " GB";
    const mb = num / (1024 * 1024);
    return mb.toFixed(0) + " MB";
  }

  function buildDownloadUrl(archiveId, filename) {
    return (
      "https://archive.org/download/" +
      encodeURIComponent(archiveId) +
      "/" +
      filename.split("/").map(encodeURIComponent).join("/")
    );
  }

  function buildDetailsUrl(archiveId) {
    return "https://archive.org/details/" + encodeURIComponent(archiveId);
  }

  function buildTorrentUrl(archiveId) {
    return (
      "https://archive.org/download/" +
      encodeURIComponent(archiveId) +
      "/" +
      encodeURIComponent(archiveId + "_archive.torrent")
    );
  }

  // Theme management
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const isLight = theme === "light";
    themeIconSun.hidden = !isLight;
    themeIconMoon.hidden = isLight;
    try {
      localStorage.setItem("winarchive-theme", theme);
    } catch (_) {
      // Ignore storage restrictions
    }
  }

  function initTheme() {
    let saved = "dark";
    try {
      const stored = localStorage.getItem("winarchive-theme");
      if (stored === "light" || stored === "dark") saved = stored;
    } catch (_) {
      // Ignore
    }
    applyTheme(saved);
  }

  themeToggle.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    applyTheme(current === "light" ? "dark" : "light");
  });

  // Filtering
  function getFilteredItems() {
    const q = state.searchQuery.trim().toLowerCase();
    return catalog.filter((item) => {
      if (state.osFilter !== "all" && item.osFamily !== state.osFilter) return false;
      if (state.archFilter !== "all" && item.arch !== state.archFilter) return false;
      if (!q) return true;
      const haystack = [
        item.osName,
        item.version,
        item.edition,
        item.arch,
        item.language,
        item.filename,
        item.archiveId,
        item.notes
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function renderCatalog() {
    const items = getFilteredItems();
    statTotal.textContent = String(items.length);
    isoGrid.replaceChildren();
    emptyState.hidden = items.length > 0;

    for (const item of items) {
      const live = state.liveMeta.get(item.id);
      const effectiveFilename = (live && live.filename) || item.filename;
      const effectiveSize = (live && live.sizeLabel) || item.sizeLabel;
      const effectiveHashType = (live && live.hashType) || item.hashType;
      const effectiveHashValue = (live && live.hashValue) || item.hashValue;

      const card = createEl("article", "iso-card");

      // Top section
      const top = createEl("div");
      const topRow = createEl("div", "iso-card-top");

      const osBadge = createEl("span", "os-badge os-" + item.osFamily, item.osName);
      const badgeGroup = createEl("div", "badge-group");
      badgeGroup.appendChild(createEl("span", "pill", item.arch));
      if (item.recommended) {
        badgeGroup.appendChild(createEl("span", "pill recommended", "Recommended"));
      }
      if (live && live.status === "ok") {
        badgeGroup.appendChild(createEl("span", "pill live-ok", "Archive Verified"));
      } else if (live && live.status === "warn") {
        badgeGroup.appendChild(createEl("span", "pill live-warn", "Check Item"));
      }

      topRow.append(osBadge, badgeGroup);

      const title = createEl("h2", "iso-title", item.osName + " — " + item.version);
      const edition = createEl("p", "iso-edition", item.edition + " · " + item.language);
      const notes = createEl("p", "iso-notes", item.notes);

      top.append(topRow, title, edition, notes);

      // Metadata grid
      const metaTable = createEl("div", "meta-table");

      const fileCell = createEl("div", "meta-item");
      fileCell.append(
        createEl("span", "meta-label", "ISO Filename"),
        createEl("span", "meta-value mono", effectiveFilename)
      );
      fileCell.title = effectiveFilename;

      const sizeCell = createEl("div", "meta-item");
      sizeCell.append(
        createEl("span", "meta-label", "File Size"),
        createEl("span", "meta-value", effectiveSize)
      );

      metaTable.append(fileCell, sizeCell);

      const hashRow = createEl("div", "hash-row");
      const hashText = createEl("div", "hash-text");
      hashText.appendChild(
        createEl("span", "meta-label", effectiveHashType || "Checksum")
      );
      const hashValEl = createEl(
        "span",
        "meta-value mono",
        effectiveHashValue || "Click 'Verify' to fetch from archive.org"
      );
      if (effectiveHashValue) hashValEl.title = effectiveHashValue;
      hashText.appendChild(hashValEl);
      hashRow.appendChild(hashText);

      if (effectiveHashValue) {
        const copyBtn = createEl("button", "copy-mini-btn", "Copy Hash");
        copyBtn.type = "button";
        copyBtn.addEventListener("click", () => {
          navigator.clipboard.writeText(effectiveHashValue).then(
            () => showToast(effectiveHashType + " copied to clipboard."),
            () => showToast("Copy failed — select hash manually.")
          );
        });
        hashRow.appendChild(copyBtn);
      }

      metaTable.appendChild(hashRow);

      // Actions
      const actions = createEl("div", "iso-actions");

      const downloadBtn = createEl(
        "a",
        "btn btn-primary",
        "Download ISO (" + effectiveSize + ")"
      );
      downloadBtn.href = buildDownloadUrl(item.archiveId, effectiveFilename);
      downloadBtn.target = "_blank";
      downloadBtn.rel = "noopener noreferrer";

      const actionRow = createEl("div", "iso-actions-row");

      const detailsLink = createEl("a", "btn btn-secondary", "Archive.org Page");
      detailsLink.href = buildDetailsUrl(item.archiveId);
      detailsLink.target = "_blank";
      detailsLink.rel = "noopener noreferrer";

      const verifyOrTorrentBtn = createEl(
        "button",
        "btn btn-ghost",
        live && live.status === "loading" ? "Checking..." : "Verify Live"
      );
      verifyOrTorrentBtn.type = "button";
      verifyOrTorrentBtn.disabled = Boolean(live && live.status === "loading");
      verifyOrTorrentBtn.addEventListener("click", () => {
        verifyItemMetadata(item);
      });

      actionRow.append(detailsLink, verifyOrTorrentBtn);

      const torrentRow = createEl("div", "iso-actions-row");
      const torrentLink = createEl("a", "btn btn-ghost", "Torrent Mirror");
      torrentLink.href = buildTorrentUrl(item.archiveId);
      torrentLink.target = "_blank";
      torrentLink.rel = "noopener noreferrer";

      const copyCmdBtn = createEl("button", "btn btn-ghost", "Copy Verify Cmd");
      copyCmdBtn.type = "button";
      copyCmdBtn.addEventListener("click", () => {
        const alg = effectiveHashType === "SHA-1" ? "SHA1" : "SHA256";
        const cmd = `Get-FileHash .\\${effectiveFilename} -Algorithm ${alg}`;
        navigator.clipboard.writeText(cmd).then(
          () => showToast("PowerShell Get-FileHash command copied."),
          () => showToast("Copy failed.")
        );
      });

      torrentRow.append(torrentLink, copyCmdBtn);
      actions.append(downloadBtn, actionRow, torrentRow);

      card.append(top, metaTable, actions);
      isoGrid.appendChild(card);
    }
  }

  function pickMatchingIsoFile(files, item) {
    if (!Array.isArray(files)) return null;
    const isos = files.filter(
      (f) => typeof f.name === "string" && f.name.toLowerCase().endsWith(".iso")
    );
    if (isos.length === 0) return null;

    const exact = isos.find(
      (f) => f.name.toLowerCase() === item.filename.toLowerCase()
    );
    if (exact) return exact;

    if (item.arch === "x86") {
      const x86Match = isos.find((f) => /x86|x32|32bit/i.test(f.name));
      if (x86Match) return x86Match;
    } else if (item.arch === "x64") {
      const x64Match = isos.find((f) => /x64|64bit/i.test(f.name));
      if (x64Match) return x64Match;
    }
    return isos[0];
  }

  async function verifyItemMetadata(item) {
    state.liveMeta.set(item.id, { status: "loading" });
    renderCatalog();

    try {
      const resp = await fetch(
        "https://archive.org/metadata/" + encodeURIComponent(item.archiveId)
      );
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();

      if (!data || data.is_dark || !Array.isArray(data.files)) {
        state.liveMeta.set(item.id, { status: "warn" });
        renderCatalog();
        showToast("Item metadata unavailable or restricted for " + item.archiveId);
        return;
      }

      const isoFile = pickMatchingIsoFile(data.files, item);
      if (!isoFile) {
        state.liveMeta.set(item.id, { status: "warn" });
        renderCatalog();
        showToast("No .iso file listed directly in " + item.archiveId);
        return;
      }

      const hashType = isoFile.sha256
        ? "SHA-256"
        : isoFile.sha1
        ? "SHA-1"
        : isoFile.md5
        ? "MD5"
        : item.hashType;
      const hashValue = (
        isoFile.sha256 ||
        isoFile.sha1 ||
        isoFile.md5 ||
        item.hashValue ||
        ""
      ).toUpperCase();

      state.liveMeta.set(item.id, {
        status: "ok",
        filename: isoFile.name,
        sizeLabel: formatBytes(isoFile.size) || item.sizeLabel,
        hashType,
        hashValue
      });
      renderCatalog();
      showToast("Verified " + isoFile.name + " on archive.org");
    } catch (err) {
      state.liveMeta.set(item.id, { status: "warn" });
      renderCatalog();
      showToast("Could not reach archive.org metadata API (" + err.message + ")");
    }
  }

  verifyAllBtn.addEventListener("click", async () => {
    const items = getFilteredItems();
    if (items.length === 0) return;
    verifyAllBtn.disabled = true;
    showToast("Checking " + items.length + " items on archive.org...");
    await Promise.allSettled(items.map((item) => verifyItemMetadata(item)));
    verifyAllBtn.disabled = false;
  });

  // Tab & input bindings
  osTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      osTabs.forEach((t) => {
        t.classList.remove("active");
        t.setAttribute("aria-selected", "false");
      });
      tab.classList.add("active");
      tab.setAttribute("aria-selected", "true");
      state.osFilter = tab.dataset.os || "all";
      renderCatalog();
    });
  });

  catalogSearch.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderCatalog();
  });

  archFilter.addEventListener("change", (e) => {
    state.archFilter = e.target.value;
    renderCatalog();
  });

  resetFiltersBtn.addEventListener("click", () => {
    state.osFilter = "all";
    state.archFilter = "all";
    state.searchQuery = "";
    catalogSearch.value = "";
    archFilter.value = "all";
    osTabs.forEach((t, idx) => {
      const active = idx === 0;
      t.classList.toggle("active", active);
      t.setAttribute("aria-selected", active ? "true" : "false");
    });
    renderCatalog();
  });

  // Copy guide snippets
  document.querySelectorAll("[data-copy-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.getAttribute("data-copy-target"));
      if (!target) return;
      navigator.clipboard.writeText(target.textContent).then(
        () => showToast("Command copied to clipboard."),
        () => showToast("Copy failed.")
      );
    });
  });

  // Live Internet Archive search
  async function resolveLiveItemIsos(identifier, containerEl, btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = "Loading ISOs...";
    try {
      const resp = await fetch(
        "https://archive.org/metadata/" + encodeURIComponent(identifier)
      );
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      const isos = Array.isArray(data.files)
        ? data.files.filter(
            (f) => typeof f.name === "string" && f.name.toLowerCase().endsWith(".iso")
          )
        : [];

      containerEl.replaceChildren();
      if (isos.length === 0) {
        containerEl.appendChild(
          createEl("p", "", "No direct .iso files found in this archive item.")
        );
        btnEl.textContent = "No ISOs Found";
        return;
      }

      for (const file of isos.slice(0, 6)) {
        const link = createEl(
          "a",
          "btn btn-primary",
          file.name + (file.size ? " (" + formatBytes(file.size) + ")" : "")
        );
        link.href = buildDownloadUrl(identifier, file.name);
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.style.width = "100%";
        link.style.justifyContent = "flex-start";
        link.style.overflow = "hidden";
        link.style.textOverflow = "ellipsis";
        containerEl.appendChild(link);
      }
      btnEl.textContent = "ISOs Loaded (" + isos.length + ")";
    } catch (err) {
      btnEl.disabled = false;
      btnEl.textContent = "Retry Load ISOs";
      showToast("Metadata lookup failed: " + err.message);
    }
  }

  liveArchiveForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const raw = liveArchiveQuery.value.trim();
    if (!raw) return;

    liveSearchStatus.textContent = "Searching Internet Archive...";
    liveSearchResults.replaceChildren();

    const query = `mediatype:software AND (${raw})`;
    const url =
      "https://archive.org/advancedsearch.php?q=" +
      encodeURIComponent(query) +
      "&fl[]=identifier&fl[]=title&fl[]=downloads&fl[]=item_size&sort[]=downloads+desc&rows=9&output=json";

    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      const docs = (data && data.response && data.response.docs) || [];

      if (docs.length === 0) {
        liveSearchStatus.textContent = "No matching Archive.org items found.";
        return;
      }

      liveSearchStatus.textContent =
        "Showing top " + docs.length + " Internet Archive results (sorted by downloads):";

      for (const doc of docs) {
        const card = createEl("div", "live-item");
        const header = createEl("div");
        header.appendChild(createEl("h3", "", doc.title || doc.identifier));

        const infoParts = ["ID: " + doc.identifier];
        if (doc.item_size) infoParts.push(formatBytes(doc.item_size));
        if (doc.downloads) infoParts.push(Number(doc.downloads).toLocaleString() + " downloads");
        header.appendChild(createEl("p", "", infoParts.join(" · ")));

        const filesBox = createEl("div", "live-item-files");

        const btnRow = createEl("div", "iso-actions-row");
        const viewLink = createEl("a", "btn btn-secondary", "Open Page");
        viewLink.href = buildDetailsUrl(doc.identifier);
        viewLink.target = "_blank";
        viewLink.rel = "noopener noreferrer";

        const loadBtn = createEl("button", "btn btn-ghost", "Load .iso Links");
        loadBtn.type = "button";
        loadBtn.addEventListener("click", () => {
          resolveLiveItemIsos(doc.identifier, filesBox, loadBtn);
        });

        btnRow.append(viewLink, loadBtn);
        card.append(header, filesBox, btnRow);
        liveSearchResults.appendChild(card);
      }
    } catch (err) {
      liveSearchStatus.textContent =
        "Could not query archive.org (" + err.message + "). You can still search directly on archive.org.";
    }
  });

  // Boot
  initTheme();
  renderCatalog();
})();
