/**
 * ui.js — UI Rendering & DOM Manipulation
 * ─────────────────────────────────────────
 * Renders note cards, modals, toasts, stats, and handles
 * all visual updates to the DOM.
 */

const UI = (() => {

  // ── Toast Notifications ───────────────────────────────────────────

  /**
   * Shows a toast notification at the bottom-right.
   * @param {string} message - The message to display
   * @param {'info'|'success'|'error'|'warning'} type
   * @param {number} duration - How long to show in ms
   */
  function showToast(message, type = "info", duration = 3500) {
    const container = document.getElementById("toast-container");

    const icons = {
      info: "ph-info",
      success: "ph-check-circle",
      error: "ph-x-circle",
      warning: "ph-warning"
    };

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <i class="ph-bold ${icons[type] || icons.info}"></i>
      <span>${message}</span>
    `;

    container.appendChild(toast);

    // Auto-remove after duration
    setTimeout(() => {
      toast.classList.add("out");
      toast.addEventListener("animationend", () => toast.remove());
    }, duration);
  }

  // ── Stats Dashboard ───────────────────────────────────────────────

  /** Updates the stat cards with current counts */
  function updateStats() {
    const stats = Notes.getStats();
    animateNumber("statTotal", stats.total);
    animateNumber("statPinned", stats.pinned);
    animateNumber("statHighPriority", stats.highPriority);
    animateNumber("statSynced", stats.synced);
  }

  /** Animated number counter for stat cards */
  function animateNumber(elementId, target) {
    const el = document.getElementById(elementId);
    if (!el) return;
    const current = parseInt(el.textContent) || 0;
    if (current === target) return;

    const steps = 20;
    const delta = (target - current) / steps;
    let count = current;
    let step = 0;

    const timer = setInterval(() => {
      count += delta;
      step++;
      el.textContent = Math.round(step < steps ? count : target);
      if (step >= steps) clearInterval(timer);
    }, 20);
  }

  // ── Badge Counts ──────────────────────────────────────────────────

  /** Updates sidebar nav badge counters */
  function updateBadges() {
    const counts = Notes.getBadgeCounts();
    const allBadge = document.getElementById("badge-all");
    const pinnedBadge = document.getElementById("badge-pinned");
    if (allBadge) allBadge.textContent = counts.all;
    if (pinnedBadge) pinnedBadge.textContent = counts.pinned;
  }

  // ── Note Card Rendering ───────────────────────────────────────────

  /**
   * Renders filtered notes into the grid container.
   * @param {Array} notes - Array of note objects to render
   */
  function renderNotes(notes) {
    const grid = document.getElementById("notesGrid");
    const emptyState = document.getElementById("emptyState");
    const loadingState = document.getElementById("loadingState");

    // Hide loading
    loadingState.classList.add("hidden");

    if (!notes || notes.length === 0) {
      grid.innerHTML = "";
      emptyState.classList.remove("hidden");
      return;
    }

    emptyState.classList.add("hidden");

    // Build card HTML for all notes
    grid.innerHTML = notes.map((note, index) => buildNoteCard(note, index)).join("");

    // Attach event listeners to every card
    grid.querySelectorAll(".note-card").forEach(card => {
      const id = card.dataset.id;

      // Click card body → open editor
      card.addEventListener("click", e => {
        // Don't open if clicking action buttons
        if (e.target.closest(".note-action-btn")) return;
        App.openNote(id);
      });

      // Pin button
      card.querySelector(".pin-btn")?.addEventListener("click", e => {
        e.stopPropagation();
        App.togglePin(id);
      });

      // Edit button
      card.querySelector(".edit-btn")?.addEventListener("click", e => {
        e.stopPropagation();
        App.openNote(id);
      });

      // Delete button
      card.querySelector(".delete-btn")?.addEventListener("click", e => {
        e.stopPropagation();
        App.confirmDelete(id);
      });
    });
  }

  /**
   * Builds the HTML string for a single note card.
   * @param {object} note - Note object
   * @param {number} index - Index for staggered animation delay
   * @returns {string} HTML string
   */
  function buildNoteCard(note, index) {
    const delay = Math.min(index * 40, 400); // stagger up to 400ms
    const pinIcon = note.pinned ? "ph-push-pin-slash" : "ph-push-pin";
    const pinClass = note.pinned ? "pin-active" : "";
    const cardClass = note.pinned ? "note-card pinned" : "note-card";
    const preview = note.content
      ? note.content.replace(/</g, "&lt;").replace(/>/g, "&gt;")
      : "<em>No content</em>";

    return `
      <div class="${cardClass}" data-id="${note.noteId}" 
           style="animation-delay:${delay}ms" role="article" 
           aria-label="Note: ${escapeAttr(note.title)}">
        ${note.pinned ? '<span class="pin-badge">📌 Pinned</span>' : ""}
        <div class="note-card-top">
          <div class="note-title">${escapeHtml(note.title) || "Untitled"}</div>
          <div class="note-actions">
            <button class="note-action-btn pin-btn ${pinClass}" title="${note.pinned ? "Unpin" : "Pin"}">
              <i class="ph-bold ${pinIcon}"></i>
            </button>
            <button class="note-action-btn edit-btn" title="Edit">
              <i class="ph-bold ph-pencil-simple"></i>
            </button>
            <button class="note-action-btn delete-btn" title="Delete">
              <i class="ph-bold ph-trash"></i>
            </button>
          </div>
        </div>
        <p class="note-preview">${preview}</p>
        <div class="note-meta">
          <div class="priority-dot ${note.priority || "low"}" title="Priority: ${note.priority || "low"}"></div>
          <span class="note-tag tag-${note.category || "other"}">${note.category || "other"}</span>
          <span class="note-time">${formatTime(note.updatedAt)}</span>
        </div>
      </div>
    `;
  }

  // ── Modal Controls ────────────────────────────────────────────────

  /**
   * Opens the note editor modal.
   * @param {object|null} note - Existing note to edit, or null for new note
   */
  function openNoteModal(note = null) {
    const modal = document.getElementById("modalBackdrop");
    const title = document.getElementById("modalTitle");
    const noteTitle = document.getElementById("noteTitle");
    const noteContent = document.getElementById("noteContent");
    const noteCategory = document.getElementById("noteCategory");
    const notePriority = document.getElementById("notePriority");

    // Set modal title
    title.textContent = note ? "Edit Note" : "New Note";

    // Populate fields
    noteTitle.value = note?.title || "";
    noteContent.value = note?.content || "";
    noteCategory.value = note?.category || "personal";
    notePriority.value = note?.priority || "low";

    // Store note ID for updates
    modal.dataset.noteId = note?.noteId || "";

    // Update char counter
    updateCharCounter(noteContent.value.length);

    // Check for existing draft
    const draft = Notes.loadDraft(note?.noteId || null);
    if (draft && draft.content !== (note?.content || "")) {
      document.getElementById("draftNotice").classList.remove("hidden");
      // Optionally offer to restore draft (auto-restore for now)
      if (!note) {
        noteTitle.value = draft.title || "";
        noteContent.value = draft.content || "";
        noteCategory.value = draft.category || "personal";
        notePriority.value = draft.priority || "low";
        updateCharCounter(noteContent.value.length);
      }
    } else {
      document.getElementById("draftNotice").classList.add("hidden");
    }

    // Reset smart hint
    document.getElementById("smartHint").classList.add("hidden");

    // Show modal
    modal.classList.remove("hidden");
    document.body.style.overflow = "hidden";

    // Focus title
    setTimeout(() => noteTitle.focus(), 100);
  }

  /** Closes the note editor modal */
  function closeNoteModal() {
    document.getElementById("modalBackdrop").classList.add("hidden");
    document.getElementById("voiceIndicator").classList.add("hidden");
    document.body.style.overflow = "";
    Voice.stop();
  }

  /** Opens the delete confirmation modal */
  function openDeleteModal() {
    document.getElementById("deleteBackdrop").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  /** Closes the delete confirmation modal */
  function closeDeleteModal() {
    document.getElementById("deleteBackdrop").classList.add("hidden");
    document.body.style.overflow = "";
  }

  // ── Character Counter ─────────────────────────────────────────────

  /** Updates the character counter display */
  function updateCharCounter(count) {
    const el = document.getElementById("charCount");
    const wrap = el?.parentElement;
    if (!el) return;
    el.textContent = count;
    if (wrap) {
      wrap.className = "char-counter";
      if (count > 4500) wrap.classList.add("danger");
      else if (count > 4000) wrap.classList.add("warn");
    }
  }

  // ── Smart Hint ────────────────────────────────────────────────────

  /**
   * Shows or hides the smart priority hint.
   * @param {string|null} keyword - Detected keyword, or null to hide
   * @param {string} priority - Detected priority level
   */
  function showSmartHint(keyword, priority) {
    const hint = document.getElementById("smartHint");
    const text = document.getElementById("smartHintText");

    if (keyword && priority !== "low") {
      const emoji = priority === "high" ? "🔴" : "🟡";
      text.textContent = `${emoji} Smart tag: "${keyword}" → ${priority} priority auto-set!`;
      hint.classList.remove("hidden");
    } else {
      hint.classList.add("hidden");
    }
  }

  // ── Loading State ─────────────────────────────────────────────────

  function showLoading() {
    document.getElementById("loadingState").classList.remove("hidden");
    document.getElementById("notesGrid").innerHTML = "";
    document.getElementById("emptyState").classList.add("hidden");
  }

  function hideLoading() {
    document.getElementById("loadingState").classList.add("hidden");
  }

  // ── Section Title ─────────────────────────────────────────────────

  const FILTER_LABELS = {
    all: "All Notes",
    pinned: "📌 Pinned Notes",
    recent: "🕒 Recently Edited",
    "cat-personal": "Personal",
    "cat-work": "Work",
    "cat-study": "Study",
    "cat-ideas": "Ideas",
    "cat-other": "Other",
    "priority-high": "🔴 High Priority",
    "priority-medium": "🟡 Medium Priority",
    "priority-low": "🟢 Low Priority"
  };

  function updateSectionTitle(filter) {
    const el = document.getElementById("sectionTitle");
    if (el) el.textContent = FILTER_LABELS[filter] || "Notes";
  }

  // ── Helpers ───────────────────────────────────────────────────────

  function escapeHtml(str) {
    if (!str) return "";
    return str.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  }
  function escapeAttr(str) {
    if (!str) return "";
    return str.replace(/"/g,"&quot;");
  }

  /** Formats an ISO date to a readable relative time string */
  function formatTime(isoStr) {
    if (!isoStr) return "";
    const date = new Date(isoStr);
    const now = Date.now();
    const diff = now - date.getTime();
    const mins = Math.floor(diff / 60000);
    const hrs  = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    if (hrs < 24) return `${hrs}h ago`;
    if (days < 7) return `${days}d ago`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  // Expose public API
  return {
    showToast,
    updateStats, updateBadges,
    renderNotes,
    openNoteModal, closeNoteModal,
    openDeleteModal, closeDeleteModal,
    updateCharCounter, showSmartHint,
    showLoading, hideLoading,
    updateSectionTitle
  };

})();
