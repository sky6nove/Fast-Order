/**
 * Fast-Order: Service Worker em Segundo Plano da Extensão
 */
chrome.runtime.onInstalled.addListener(() => {
  console.log('[Fast-Order Extensão] Instalada com sucesso!');
  chrome.storage.local.get(['serverUrl', 'tenantSlug', 'autoSync', 'soundAlert'], (res) => {
    if (!res.serverUrl) {
      chrome.storage.local.set({
        serverUrl: 'http://localhost:3000',
        tenantSlug: 'default',
        autoSync: true,
        soundAlert: true,
        stats: { syncCount: 0, connected: false },
      });
    }
  });
  chrome.action.setBadgeText({ text: 'ON' });
  chrome.action.setBadgeBackgroundColor({ color: '#10B981' });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.autoSync) {
    const isAuto = changes.autoSync.newValue;
    chrome.action.setBadgeText({ text: isAuto ? 'ON' : 'OFF' });
    chrome.action.setBadgeBackgroundColor({ color: isAuto ? '#10B981' : '#6B7280' });
  }
});
