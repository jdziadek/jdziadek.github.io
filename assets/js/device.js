// Runs before first paint (classic script in <head>): marks the device so CSS can pick the store button
// in the action colour without moving anything later. Android -> Google Play, iPhone/iPad -> App Store, else desktop.
(function () {
  var d = document.documentElement, n = navigator, ua = n.userAgent || '', p = '';
  try { p = (n.userAgentData && n.userAgentData.platform) || ''; } catch (e) {}
  var dev = 'desktop';
  if (/android/i.test(p) || /Android/.test(ua)) dev = 'android';
  else if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && n.maxTouchPoints > 1)) dev = 'ios';
  d.setAttribute('data-device', dev);
  d.classList.add('js');
  if (window.innerWidth >= 1024) d.setAttribute('data-wide', '');
})();
