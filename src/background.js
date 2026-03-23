// background.js — Page Reader Assistant service worker

chrome.runtime.onInstalled.addListener(() => {
  console.log('[PageReaderAssistant] Extension installed.');
});
