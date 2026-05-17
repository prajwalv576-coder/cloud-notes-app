/**
 * api.js — AWS API Gateway ↔ Lambda Communication Layer
 * ──────────────────────────────────────────────────────
 * Handles all HTTP requests to the backend.
 * Falls back to localStorage when DEMO_MODE = true.
 */

const API = (() => {

  // ── Local (Demo) Storage Helpers ──────────────────────────────────
  // Used when CONFIG.DEMO_MODE = true; simulates a real cloud backend.

  /** Reads all notes from localStorage */
  function localGetAll() {
    const raw = localStorage.getItem("cloudnotes_notes");
    return raw ? JSON.parse(raw) : [];
  }

  /** Saves the full notes array back to localStorage */
  function localSave(notes) {
    localStorage.setItem("cloudnotes_notes", JSON.stringify(notes));
  }

  /** Generates a simple unique ID */
  function generateId() {
    return "note_" + Date.now() + "_" + Math.random().toString(36).slice(2, 9);
  }

  // ── Cloud (AWS) Fetch Helper ───────────────────────────────────────

  /**
   * Makes an HTTP request to the API Gateway.
   * @param {string} path - e.g. "/notes" or "/notes/note_123"
   * @param {string} method - GET, POST, PUT, DELETE
   * @param {object|null} body - request body for POST/PUT
   */
  async function cloudRequest(path, method = "GET", body = null) {
    const options = {
      method,
      headers: { "Content-Type": "application/json" }
    };
    if (body) options.body = JSON.stringify(body);

    const response = await fetch(CONFIG.API_BASE_URL + path, options);

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.message || `HTTP ${response.status}`);
    }

    return response.json();
  }

  // ── Public API Methods ─────────────────────────────────────────────

  /**
   * Fetch all notes from cloud or local storage.
   * @returns {Promise<Array>} Array of note objects
   */
  async function getNotes() {
    if (CONFIG.DEMO_MODE) {
      // Simulate async delay like a real network call
      await delay(300);
      return localGetAll();
    }
    return cloudRequest("/notes");
  }

  /**
   * Create a new note.
   * @param {object} noteData - { title, content, category, priority, pinned }
   * @returns {Promise<object>} The created note with server-assigned fields
   */
  async function createNote(noteData) {
    if (CONFIG.DEMO_MODE) {
      await delay(200);
      const notes = localGetAll();
      const now = new Date().toISOString();
      const newNote = {
        noteId: generateId(),
        ...noteData,
        createdAt: now,
        updatedAt: now
      };
      notes.unshift(newNote); // add to front
      localSave(notes);
      return newNote;
    }
    return cloudRequest("/notes", "POST", noteData);
  }

  /**
   * Update an existing note.
   * @param {string} noteId - The note's unique ID
   * @param {object} updates - Fields to update
   * @returns {Promise<object>} The updated note
   */
  async function updateNote(noteId, updates) {
    if (CONFIG.DEMO_MODE) {
      await delay(200);
      const notes = localGetAll();
      const idx = notes.findIndex(n => n.noteId === noteId);
      if (idx === -1) throw new Error("Note not found");
      notes[idx] = { ...notes[idx], ...updates, updatedAt: new Date().toISOString() };
      localSave(notes);
      return notes[idx];
    }
    return cloudRequest(`/notes/${noteId}`, "PUT", updates);
  }

  /**
   * Delete a note permanently.
   * @param {string} noteId - The note's unique ID
   * @returns {Promise<object>} Confirmation message
   */
  async function deleteNote(noteId) {
    if (CONFIG.DEMO_MODE) {
      await delay(200);
      const notes = localGetAll().filter(n => n.noteId !== noteId);
      localSave(notes);
      return { message: "Deleted" };
    }
    return cloudRequest(`/notes/${noteId}`, "DELETE");
  }

  // Helper: fake async delay for demo mode
  function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Expose public methods
  return { getNotes, createNote, updateNote, deleteNote };

})();
