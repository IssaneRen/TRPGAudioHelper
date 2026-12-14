// Only constant event codes and page names leave the app.
(() => {
  if (navigator.doNotTrack === '1' || window.top !== window) return
  const app = location.pathname.split('/')[2]
  const pages = {
    'story-house': location.pathname.endsWith('/records.html') ? 'records.html' : '',
    'clocktower-quiz': '', 'reading-analysis': '', 'xinzhi-reader': '',
    'music-listen': location.pathname.includes('/studio/') ? 'studio/' : '',
    gallery: '', 'writing-pen': location.search === '?desk' ? 'desk' : '', 'video-studio': '',
  }
  if (!Object.hasOwn(pages, app)) return
  const pagePath = '/apps/' + app + '/' + pages[app]
  const key = (storage, prefix) => {
    const name = 'analytics-' + prefix + '-id'
    if (!storage.getItem(name)) storage.setItem(name, prefix + '_' + crypto.randomUUID())
    return storage.getItem(name)
  }
  const report = eventName => {
    try {
      const anonymousId = key(localStorage, 'anonymous'), sessionId = key(sessionStorage, 'session')
      fetch('/site-api/api/analytics/events', {
        method: 'POST', keepalive: true, referrerPolicy: 'no-referrer',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ eventName, anonymousId, sessionId, pagePath }),
      }).catch(() => {})
    } catch { /* Browsing with storage disabled should still work. */ }
  }
  const rules = {
    gallery: { '.thumbnails a': 'art' },
    'story-house': { '.choices button': 'turn', '.story-actions .quiet': 'end' },
    'reading-analysis': { '[data-vote]': 'vote', '#mark': 'mark' },
    'xinzhi-reader': { 'a[href*="/read/"]': 'read', 'a[href$="/highlights"]': 'highlights' },
    'writing-pen': { 'button[title^="导出"],.editor-foot button': 'export', 'button[title^="导入"]': 'import' },
    'music-listen': { '#play,#btn-play': 'play', '#next': 'song', '#btn-wav': 'wav', '#btn-share': 'share' },
    'video-studio': { 'button.devices': 'environment', '[data-usage="save"]': 'save', '[data-usage="render"]': 'render' },
  }
  document.addEventListener('click', e => {
    for (const [selector, code] of Object.entries(rules[app] || {})) {
      if (e.target.closest?.(selector)) { report('click_' + code); break }
    }
  }, true)
  document.addEventListener('submit', e => {
    if (app === 'clocktower-quiz' && e.target.matches('form[data-question]')) report('click_answer')
    if (app === 'story-house' && e.target.matches('form.panel')) report('click_turn')
  }, true)
  report('page_view')
})()
