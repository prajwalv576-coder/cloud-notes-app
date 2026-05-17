/**
 * config.js — App Configuration
 * ─────────────────────────────
 * Update API_BASE_URL after deploying your API Gateway.
 * In offline/demo mode, notes are stored in localStorage.
 */

const CONFIG = {
  // ← Replace this with your API Gateway Invoke URL after deployment
  // Example: "https://abc123def.execute-api.us-east-1.amazonaws.com/prod"
  API_BASE_URL: "https://YOUR_API_GATEWAY_ID.execute-api.us-east-1.amazonaws.com/prod",

  // Demo mode: uses localStorage instead of AWS (set true for testing without AWS)
  DEMO_MODE: true,

  // Auto-save interval for drafts (milliseconds)
  AUTOSAVE_INTERVAL: 3000,

  // Max characters allowed in note content
  MAX_CHARS: 5000,

  // Keywords that trigger auto-priority tagging
  PRIORITY_KEYWORDS: {
    high: ["urgent", "asap", "critical", "emergency", "deadline", "exam", "interview", "important", "must", "due"],
    medium: ["review", "check", "follow up", "remind", "prepare", "plan", "meeting", "discuss"],
    low: []
  },

  // App version
  VERSION: "1.0.0"
};
