/**
 * app.js — Main Application Controller
 * ──────────────────────────────────────
 * Wires all modules together: event listeners, CRUD operations,
 * dark mode toggle, search, filters, and modal coordination.
 *
 * Entry point: App.init() is called on DOMContentLoaded.
 */

const App = (() => {

  // ── State ─────────────────────────────────────────────────────────
  let currentDeleteId = null;   // Tracks which note is pending deletion
  let autosaveTimer = null;     // Interval ID for draft autosave
  let isGridView = true;        // Grid vs list view toggle

  // ── Init ──────────────────────────────────────────────────────────

  /** Called on page load — sets up everything */
  async function init() {
    console.log(`☁️ Cloud Notes AI v${CONFIG.VERSION} starting…`);

    // Wire all DOM event listeners
    bindEvents();

    // Load and render notes
    await loadNotes();

    // Update draft count in sidebar
    Notes.updateDraftCount();

    // Init theme from localStorage
    const saved = localStorage.getItem("cloudnotes_theme") || "dark";
    setTheme(saved);

    console.log("✅ App initialized");
  }

  // ── Event Binding ─────────────────────────────────────────────────

  function bindEvents() {

    // ── Sidebar toggle (mobile) ──
    document.getElementById("menuBtn")?.addEventListener("click", openSidebar);
    document.getElementById("sidebarClose")?.addEventListener("click", closeSidebar);
    document.getElementById("overlay")?.addEventListener("click", closeSidebar);

    // ── New Note buttons ──
    document.getElementById("newNoteBtn")?.addEventListener("click", () => openNote(null));
    document.getElementById("emptyNewBtn")?.addEventListener("click", () => openNote(null));

    // ── Modal close buttons ──
    document.getElementById("modalClose")?.addEventListener("click", () => UI.closeNoteModal());
    document.getElementById("discardBtn")?.addEventListener("click", handleDiscard);
    document.getElementById("modalBackdrop")?.addEventListener("click", handleBackdropClick);

    // ── Save buttons ──
    document.getElementById("saveNoteBtn")?.addEventListener("click", handleSaveToCloud);
    document.getElementById("saveDraftBtn")?.addEventListener("click", handleSaveDraft);

    // ── Delete modal ──
    document.getElementById("cancelDeleteBtn")?.addEventListener("click", () => UI.closeDeleteModal());
    document.getElementById("confirmDeleteBtn")?.addEventListener("click", handleConfirmDelete);
    document.getElementById("deleteBackdrop")?.addEventListener("click", (e) => {
      if (e.target === document.getElementById("deleteBackdrop")) UI.closeDeleteModal();
    });

    // ── Search ──
    const searchInput = document.getElementById("searchInput");
    searchInput?.addEventListener("input", debounce((e) => {
      Notes.setSearch(e.target.value);
      renderCurrentView();
    }, 300));

    // ── Keyboard shortcut: Cmd/Ctrl+K focuses search ──
    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        searchInput?.focus();
      }
      // Escape closes modals
      if (e.key === "Escape") {
        UI.closeNoteModal();
        UI.closeDeleteModal();
        closeSidebar();
      }
    });

    // ── Sidebar navigation ──
    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.addEventListener("click", () => {
        // Update active state
        document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");

        const filter = btn.dataset.filter;
        Notes.setFilter(filter);
        UI.updateSectionTitle(filter);
        renderCurrentView();

        // Close sidebar on mobile
        if (window.innerWidth < 768) closeSidebar();
      });
    });

    // ── Theme toggle ──
    document.getElementById("themeToggle")?.addEventListener("click", toggleTheme);

    // ── View toggle (grid/list) ──
    document.getElementById("viewGrid")?.addEventListener("click", () => setView(true));
    document.getElementById("viewList")?.addEventListener("click", () => setView(false));

    // ── Note modal: smart tagging + char counter + autosave ──
    const titleInput = document.getElementById("noteTitle");
    const contentInput = document.getElementById("noteContent");

    titleInput?.addEventListener("input", onNoteInputChange);
    contentInput?.addEventListener("input", onNoteInputChange);

    // ── Voice button ──
    document.getElementById("voiceBtn")?.addEventListener("click", () => Voice.toggle());
    document.getElementById("stopVoice")?.addEventListener("click", () => Voice.stop());
  }

  // ── Note Input: Smart Priority + Char Counter + Autosave ──────────

  function onNoteInputChange() {
    const title = document.getElementById("noteTitle")?.value || "";
    const content = document.getElementById("noteContent")?.value || "";

    // Update char counter
    UI.updateCharCounter(content.length);

    // Smart priority detection
    const { priority, keyword } = Notes.detectPriority(title + " " + content);
    if (keyword) {
      document.getElementById("notePriority").value = priority;
      UI.showSmartHint(keyword, priority);
    } else {
      UI.showSmartHint(null, null);
    }

    // Autosave draft (debounced)
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      autoSaveDraft();
    }, CONFIG.AUTOSAVE_INTERVAL);
  }

  /** Silently saves form data as a local draft */
  function autoSaveDraft() {
    const modalBackdrop = document.getElementById("modalBackdrop");
    if (modalBackdrop?.classList.contains("hidden")) return;

    const noteId = modalBackdrop?.dataset.noteId || null;
    const draft = getModalFormData();
    if (!draft.title && !draft.content) return; // Don't save empty drafts

    Notes.saveDraft({ ...draft, noteId: noteId || null });

    // Show draft saved indicator briefly
    const notice = document.getElementById("draftNotice");
    if (notice) {
      notice.classList.remove("hidden");
      setTimeout(() => notice.classList.add("hidden"), 2000);
    }
    Notes.updateDraftCount();
  }

  // ── CRUD Operations ───────────────────────────────────────────────

  /**
   * Loads all notes from the backend and renders them.
   */
  async function loadNotes() {
    UI.showLoading();
    try {
      const notes = await API.getNotes();
      Notes.setNotes(notes);
      renderCurrentView();
      UI.updateStats();
      UI.updateBadges();
    } catch (err) {
      console.error("Failed to load notes:", err);
      UI.hideLoading();
      UI.showToast("Failed to load notes: " + err.message, "error");
    }
  }

  /**
   * Opens a note in the modal for editing or creating.
   * @param {string|null} noteId - ID to edit, or null for new note
   */
  function openNote(noteId) {
    const note = noteId ? Notes.getNoteById(noteId) : null;
    UI.openNoteModal(note);
  }

  /**
   * Handles saving a note to the cloud (create or update).
   */
  async function handleSaveToCloud() {
    const modalBackdrop = document.getElementById("modalBackdrop");
    const noteId = modalBackdrop?.dataset.noteId;
    const data = getModalFormData();

    if (!data.title.trim() && !data.content.trim()) {
      UI.showToast("Please add a title or content before saving.", "warning");
      return;
    }

    const saveBtn = document.getElementById("saveNoteBtn");
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<i class="ph-bold ph-circle-notch" style="animation:spin 0.8s linear infinite"></i> Saving…';

    try {
      if (noteId) {
        // UPDATE existing note
        const updated = await API.updateNote(noteId, data);
        Notes.updateNoteInState(updated);
        Notes.clearDraft(noteId);
        UI.showToast("Note updated ✓", "success");
      } else {
        // CREATE new note
        const created = await API.createNote(data);
        Notes.addNote(created);
        Notes.clearDraft(null);
        UI.showToast("Note saved to cloud ✓", "success");
      }

      renderCurrentView();
      UI.updateStats();
      UI.updateBadges();
      UI.closeNoteModal();
    } catch (err) {
      console.error("Save failed:", err);
      UI.showToast("Save failed: " + err.message, "error");
    } finally {
      saveBtn.disabled = false;
      saveBtn.innerHTML = '<i class="ph-bold ph-cloud-arrow-up"></i> Save to Cloud';
    }
  }

  /**
   * Handles manually saving a local draft.
   */
  function handleSaveDraft() {
    const modalBackdrop = document.getElementById("modalBackdrop");
    const noteId = modalBackdrop?.dataset.noteId || null;
    const data = getModalFormData();

    Notes.saveDraft({ ...data, noteId });

    const notice = document.getElementById("draftNotice");
    notice.classList.remove("hidden");
    UI.showToast("Draft saved locally 💾", "info");
    Notes.updateDraftCount();
  }

  /**
   * Shows the delete confirmation modal.
   * @param {string} noteId
   */
  function confirmDelete(noteId) {
    currentDeleteId = noteId;
    UI.openDeleteModal();
  }

  /**
   * Handles confirmed delete action.
   */
  async function handleConfirmDelete() {
    if (!currentDeleteId) return;

    const confirmBtn = document.getElementById("confirmDeleteBtn");
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = '<i class="ph-bold ph-circle-notch" style="animation:spin 0.8s linear infinite"></i> Deleting…';

    try {
      await API.deleteNote(currentDeleteId);
      Notes.removeNoteFromState(currentDeleteId);
      Notes.clearDraft(currentDeleteId);

      renderCurrentView();
      UI.updateStats();
      UI.updateBadges();
      UI.closeDeleteModal();
      UI.showToast("Note deleted.", "success");
    } catch (err) {
      console.error("Delete failed:", err);
      UI.showToast("Delete failed: " + err.message, "error");
    } finally {
      currentDeleteId = null;
      confirmBtn.disabled = false;
      confirmBtn.innerHTML = '<i class="ph-bold ph-trash"></i> Delete';
    }
  }

  /**
   * Toggles pin status on a note.
   * @param {string} noteId
   */
  async function togglePin(noteId) {
    const note = Notes.getNoteById(noteId);
    if (!note) return;

    const newPinnedState = !note.pinned;
    try {
      const updated = await API.updateNote(noteId, { pinned: newPinnedState });
      Notes.updateNoteInState(updated);
      renderCurrentView();
      UI.updateBadges();
      UI.showToast(newPinnedState ? "Note pinned 📌" : "Note unpinned", "info", 2000);
    } catch (err) {
      UI.showToast("Failed to update pin: " + err.message, "error");
    }
  }

  // ── Modal Helpers ─────────────────────────────────────────────────

  /** Reads current form values from the modal */
  function getModalFormData() {
    return {
      title: document.getElementById("noteTitle")?.value?.trim() || "",
      content: document.getElementById("noteContent")?.value || "",
      category: document.getElementById("noteCategory")?.value || "personal",
      priority: document.getElementById("notePriority")?.value || "low",
      pinned: false
    };
  }

  /** Handles discard button — clears draft and closes modal */
  function handleDiscard() {
    const noteId = document.getElementById("modalBackdrop")?.dataset.noteId || null;
    Notes.clearDraft(noteId);
    UI.closeNoteModal();
  }

  /** Closes modal when clicking outside the modal box */
  function handleBackdropClick(e) {
    if (e.target === document.getElementById("modalBackdrop")) {
      UI.closeNoteModal();
    }
  }

  // ── View & Theme ──────────────────────────────────────────────────

  /** Renders filtered notes and updates section title */
  function renderCurrentView() {
    const filtered = Notes.getFilteredNotes();
    UI.renderNotes(filtered);
  }

  /** Toggles grid/list view layout */
  function setView(grid) {
    isGridView = grid;
    const notesGrid = document.getElementById("notesGrid");
    if (grid) {
      notesGrid.classList.remove("list-view");
      document.getElementById("viewGrid").classList.add("active");
      document.getElementById("viewList").classList.remove("active");
    } else {
      notesGrid.classList.add("list-view");
      document.getElementById("viewList").classList.add("active");
      document.getElementById("viewGrid").classList.remove("active");
    }
  }

  /** Switches between dark/light theme */
  function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("cloudnotes_theme", theme);
    const icon = document.getElementById("themeIcon");
    if (icon) {
      icon.className = theme === "dark" ? "ph-bold ph-sun" : "ph-bold ph-moon";
    }
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme");
    setTheme(current === "dark" ? "light" : "dark");
  }

  // ── Sidebar ───────────────────────────────────────────────────────

  function openSidebar() {
    document.getElementById("sidebar").classList.add("open");
    document.getElementById("overlay").classList.add("active");
    document.body.style.overflow = "hidden";
  }

  function closeSidebar() {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("overlay").classList.remove("active");
    document.body.style.overflow = "";
  }

  // ── Utility ───────────────────────────────────────────────────────

  /** Simple debounce helper — delays function execution */
  function debounce(fn, delay) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  // Expose public API (called by UI event handlers on note cards)
  return { init, openNote, confirmDelete, togglePin };

})();

// ── Bootstrap ─────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => App.init());
