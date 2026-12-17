// Loaded synchronously in <head> so the right theme paints first (CSP forbids inline scripts).
// mh-theme: "system" (default: light/dark follow the OS) | "light" | "dark" | "neon"
(function () {
  var t = 'system';
  try { t = localStorage.getItem('mh-theme') || 'system'; } catch (e) { /* storage blocked */ }
  var d = document.documentElement;
  if (t === 'light' || t === 'dark' || t === 'neon') d.setAttribute('data-theme', t);
  var fx = false;
  try { fx = t === 'neon' && localStorage.getItem('mh-effects') !== 'off'; } catch (e) { /* ignore */ }
  d.classList.toggle('fx', fx);
})();
