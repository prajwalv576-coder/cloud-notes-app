/**
 * voice.js — Browser Voice-to-Note Feature
 * ──────────────────────────────────────────
 * Uses the Web Speech API (SpeechRecognition) to convert
 * spoken words into note content in real-time.
 *
 * Browser support: Chrome, Edge (good), Firefox/Safari (limited).
 */

const Voice = (() => {

  let recognition = null;   // SpeechRecognition instance
  let isListening = false;  // Current state

  /**
   * Checks if the browser supports the Web Speech API.
   * @returns {boolean}
   */
  function isSupported() {
    return "SpeechRecognition" in window || "webkitSpeechRecognition" in window;
  }

  /**
   * Initializes the SpeechRecognition instance with settings.
   */
  function init() {
    if (!isSupported()) return;

    // Use vendor-prefixed version for Chrome
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();

    // Settings
    recognition.continuous = true;       // Keep listening until stopped
    recognition.interimResults = true;   // Show words as they're spoken
    recognition.lang = "en-US";

    // Called as words are recognized
    recognition.onresult = (event) => {
      let transcript = "";

      // Loop through all results, collect final ones
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          transcript += event.results[i][0].transcript + " ";
        }
      }

      // Append to the note content textarea
      if (transcript.trim()) {
        const textarea = document.getElementById("noteContent");
        if (textarea) {
          textarea.value += transcript;
          UI.updateCharCounter(textarea.value.length);

          // Trigger smart priority check on new content
          const titleVal = document.getElementById("noteTitle")?.value || "";
          const { priority, keyword } = Notes.detectPriority(textarea.value + " " + titleVal);
          if (keyword) {
            document.getElementById("notePriority").value = priority;
            UI.showSmartHint(keyword, priority);
          }
        }
      }
    };

    // Called when recognition ends (e.g., no input for a while)
    recognition.onend = () => {
      if (isListening) {
        // Auto-restart if we didn't manually stop
        recognition.start();
      }
    };

    // Handle errors gracefully
    recognition.onerror = (event) => {
      console.warn("Voice recognition error:", event.error);
      if (event.error === "not-allowed") {
        UI.showToast("Microphone permission denied. Please allow access.", "error");
        stop();
      } else if (event.error === "no-speech") {
        // Silently handle no speech — just wait
      } else {
        UI.showToast("Voice recognition error: " + event.error, "warning");
      }
    };
  }

  /**
   * Starts voice recognition.
   * Updates the UI to show the listening indicator.
   */
  function start() {
    if (!isSupported()) {
      UI.showToast("Voice input not supported in this browser. Try Chrome!", "warning");
      return;
    }

    if (!recognition) init();

    try {
      recognition.start();
      isListening = true;

      // Show voice indicator, hide voice button
      document.getElementById("voiceIndicator").classList.remove("hidden");
      const voiceBtn = document.getElementById("voiceBtn");
      if (voiceBtn) voiceBtn.classList.add("active");

      UI.showToast("🎙 Listening... speak your note!", "info", 2000);
    } catch (e) {
      // Already started — ignore
    }
  }

  /**
   * Stops voice recognition.
   */
  function stop() {
    if (recognition && isListening) {
      isListening = false;
      recognition.stop();

      // Hide voice indicator
      document.getElementById("voiceIndicator").classList.add("hidden");
      const voiceBtn = document.getElementById("voiceBtn");
      if (voiceBtn) voiceBtn.classList.remove("active");
    }
  }

  /** Toggles voice on/off */
  function toggle() {
    isListening ? stop() : start();
  }

  return { isSupported, start, stop, toggle };

})();
