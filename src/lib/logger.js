// Simple logger for DVR extension
(function() {
  const PREFIX = '[DVR]';
  const DEBUG = false; // set true for verbose output

  window.DVRLogger = {
    log: (...args) => { if (DEBUG) console.log(PREFIX, ...args); },
    info: (...args) => console.info(PREFIX, ...args),
    warn: (...args) => console.warn(PREFIX, ...args),
    error: (...args) => console.error(PREFIX, ...args),
  };
})();
