// Loaded before first paint so a dark page never flashes white. A separate file
// because the security policy blocks inline scripts. See src/lib/theme.ts.
;(function () {
  var saved = null
  try {
    saved = localStorage.getItem('theme')
  } catch (error) {
    // Storage can be blocked; follow the system instead.
  }
  var dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
})()
