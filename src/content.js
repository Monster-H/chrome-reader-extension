// content.js — Page Reader Assistant
// Passive content script; actual extraction is done via scripting.executeScript in popup.js
// This file is kept for future messaging support.

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'PING') {
    sendResponse({ status: 'ok' });
  }
});
