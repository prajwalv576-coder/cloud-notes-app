/**
 * notes.js — Note Business Logic
 * ────────────────────────────────
 * Handles state management, smart tagging, search, filtering,
 * and draft persistence using localStorage.
 */

const Notes = (() => {

  // ── In-memory state ───────────────────────────────────────────────
  let allNotes = [];          // All notes loaded from backend
  let activeFilter = "all";   // Current sidebar filter
  let searchQuery = "";       // Current search query

  // ── Smart Priority Detection ──────────────────────────────────────

  /**
   * Analyzes text for priority keywords and returns suggested priority.
   * @param {string} text - Title or content text
   * @returns {{ priority: string, keyword: string|null }}
   */
  function detectPriority(text) {
    const lower = text.toLowerCase();

    for (const kw of CONFIG.PRIORITY_KEYWORDS.high) {
      if (lower.includes(kw)) return { priority: "high", keyword: kw };
    }
    for (const kw of CONFIG.PRIORITY_KEYWORDS.medium) {
      if (lower.includes(kw)) return { priority: "medium", keyword: kw };
    }
    return { priority: "low", keyword: null };
  }

  // ── Draft Management ──────────────────────────────────────────────

  /** Saves form data as a draft to localStorage */
  function saveDraft(draftData) {
    const key = draftData.noteId ? `draft_${draftData.noteId}` : "draft_new";
    localStorage.setItem(key, JSON.stringify({ ...draftData, savedAt: Date.now() }));
    updateDraftCount();
  }

  /** Loads a draft from localStorage */
  function loadDraft(noteId = null) {
    const key = noteId ? `draft_${noteId}` : "draft_new";
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }

  /** Clears a draft after successful save */
  function clearDraft(noteId = null) {
    const key = noteId ? `draft_${noteId}` : "draft_new";
    localStorage.removeItem(key);
    updateDraftCount();
  }

  /** Updates the draft count in the sidebar footer */
  function updateDraftCount() {
    const keys = Object.keys(localStorage).filter(k => k.startsWith("draft_"));
    const el = document.getElementById("draft-count");
    if (el) el.textContent = keys.length + " saved";
  }

  // ── Filtering & Search ────────────────────────────────────────────

  /**
   * Returns filtered + searched notes based on current state.
   * @returns {Array} Filtered notes array
   */
  function getFilteredNotes() {
    let result = [...allNotes];

    // Apply sidebar filter
    switch (activeFilter) {
      case "pinned":
        result = result.filter(n => n.pinned);
        break;
      case "recent":
        // Last 7 days, sorted by updatedAt
        const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        result = result
          .filter(n => new Date(n.updatedAt).getTime() > sevenDaysAgo)
          .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
        break;
      case "priority-high":
        result = result.filter(n => n.priority === "high");
        break;
      case "priority-medium":
        result = result.filter(n => n.priority === "medium");
        break;
      case "priority-low":
        result = result.filter(n => n.priority === "low");
        break;
      default:
        // Category filters: "cat-work", "cat-study", etc.
        if (activeFilter.startsWith("cat-")) {
          const cat = activeFilter.replace("cat-", "");
          result = result.filter(n => n.category === cat);
        }
        break;
    }

    // Apply search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(n =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q)
      );
    }

    // Pinned notes always float to top (within filter results)
    if (activeFilter === "all") {
      result.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
    }

    return result;
  }

  // ── Stats ─────────────────────────────────────────────────────────

  /** Returns dashboard stat counts */
  function getStats() {
    return {
      total: allNotes.length,
      pinned: allNotes.filter(n => n.pinned).length,
      highPriority: allNotes.filter(n => n.priority === "high").length,
      synced: CONFIG.DEMO_MODE ? 0 : allNotes.length
    };
  }

  /** Counts for sidebar badges */
  function getBadgeCounts() {
    return {
      all: allNotes.length,
      pinned: allNotes.filter(n => n.pinned).length
    };
  }

  // ── State Setters ─────────────────────────────────────────────────

  function setNotes(notes) { allNotes = notes; }
  function getNoteById(id) { return allNotes.find(n => n.noteId === id) || null; }
  function setFilter(filter) { activeFilter = filter; }
  function setSearch(query) { searchQuery = query; }
  function getActiveFilter() { return activeFilter; }

  /** Adds a note to in-memory state (after create) */
  function addNote(note) { allNotes.unshift(note); }

  /** Updates a note in in-memory state (after update) */
  function updateNoteInState(updatedNote) {
    const idx = allNotes.findIndex(n => n.noteId === updatedNote.noteId);
    if (idx !== -1) allNotes[idx] = updatedNote;
  }

  /** Removes a note from in-memory state (after delete) */
  function removeNoteFromState(noteId) {
    allNotes = allNotes.filter(n => n.noteId !== noteId);
  }

  // Expose public API
  return {
    detectPriority,
    saveDraft, loadDraft, clearDraft, updateDraftCount,
    getFilteredNotes,
    getStats, getBadgeCounts,
    setNotes, getNoteById,
    setFilter, setSearch, getActiveFilter,
    addNote, updateNoteInState, removeNoteFromState
  };

})();
