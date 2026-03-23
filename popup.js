// popup.js — Page Reader Assistant

let pageData = null;
let selectedColor = '#FFD700';

const $ = id => document.getElementById(id);

function setStatus(msg, type = '') {
  const bar = $('status-bar');
  bar.textContent = msg;
  bar.className = 'status-bar' + (type ? ' ' + type : '');
  if (type === 'success') setTimeout(() => { bar.textContent = ''; bar.className = 'status-bar'; }, 2500);
}

function showMain() {
  $('loading').classList.add('hidden');
  $('main-content').classList.remove('hidden');
}

function formatNumber(n) {
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
}

async function loadPageData() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) { setStatus('No active tab found.', 'error'); return; }

    // Truncate title
    const title = tab.title || 'Untitled';
    $('page-title').textContent = title.length > 40 ? title.slice(0, 38) + '…' : title;

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageContent
    });

    if (!results?.[0]?.result) {
      setStatus('Could not read page content.', 'error');
      showMain();
      return;
    }

    pageData = results[0].result;

    $('word-count').textContent = formatNumber(pageData.wordCount);
    $('read-time').textContent  = Math.max(1, Math.round(pageData.wordCount / 200));
    $('char-count').textContent = formatNumber(pageData.charCount);
    $('excerpt').textContent    = pageData.excerpt;

    showMain();
  } catch (err) {
    setStatus('Error: ' + err.message, 'error');
    showMain();
  }
}

// Injected into page
function extractPageContent() {
  // Try article / main / body fallback
  const candidates = [
    document.querySelector('article'),
    document.querySelector('main'),
    document.querySelector('[role="main"]'),
    document.body
  ];
  const el = candidates.find(Boolean);

  // Clone and strip scripts/styles
  const clone = el.cloneNode(true);
  clone.querySelectorAll('script, style, noscript, nav, footer, header, aside').forEach(n => n.remove());

  const text = (clone.innerText || clone.textContent || '').replace(/\s+/g, ' ').trim();
  const words = text.split(/\s+/).filter(Boolean);

  return {
    wordCount: words.length,
    charCount: text.length,
    excerpt: text.slice(0, 600) + (text.length > 600 ? '…' : '')
  };
}

// Highlight keywords on the page
async function highlightKeyword(keyword, color) {
  if (!keyword.trim()) return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (kw, col) => {
      // Remove previous highlights
      document.querySelectorAll('mark[data-reader-highlight]').forEach(m => {
        m.replaceWith(document.createTextNode(m.textContent));
      });

      if (!kw) return;

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const nodes = [];
      let node;
      while ((node = walker.nextNode())) {
        if (['SCRIPT','STYLE','MARK','NOSCRIPT'].includes(node.parentElement?.tagName)) continue;
        if (node.textContent.toLowerCase().includes(kw.toLowerCase())) nodes.push(node);
      }

      const regex = new RegExp(`(${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
      nodes.forEach(n => {
        const span = document.createElement('span');
        span.innerHTML = n.textContent.replace(regex, `<mark data-reader-highlight style="background:${col};border-radius:2px;padding:0 1px;color:#000">$1</mark>`);
        n.parentNode.replaceChild(span, n);
      });
    },
    args: [keyword, color]
  });
}

async function clearHighlights() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      document.querySelectorAll('mark[data-reader-highlight]').forEach(m => {
        m.replaceWith(document.createTextNode(m.textContent));
      });
      // Also unwrap the span wrappers we created
      document.querySelectorAll('span').forEach(s => {
        if (!s.querySelector('mark[data-reader-highlight]') && s.dataset.readerWrapper) {
          s.replaceWith(document.createTextNode(s.textContent));
        }
      });
    }
  });
}

// Event listeners
document.querySelectorAll('.swatch').forEach(sw => {
  sw.addEventListener('click', () => {
    document.querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
    sw.classList.add('active');
    selectedColor = sw.dataset.color;
  });
});

$('btn-highlight').addEventListener('click', async () => {
  const kw = $('keyword-input').value.trim();
  if (!kw) { setStatus('Please enter a keyword.', 'error'); return; }
  await highlightKeyword(kw, selectedColor);
  setStatus(`Highlighted "${kw}"`, 'success');
});

$('keyword-input').addEventListener('keydown', async e => {
  if (e.key === 'Enter') $('btn-highlight').click();
});

$('btn-clear').addEventListener('click', async () => {
  $('keyword-input').value = '';
  await clearHighlights();
  setStatus('Highlights cleared.', 'success');
});

$('btn-copy').addEventListener('click', async () => {
  if (!pageData) return;
  try {
    await navigator.clipboard.writeText(pageData.excerpt);
    setStatus('Copied to clipboard!', 'success');
  } catch {
    setStatus('Copy failed.', 'error');
  }
});

$('btn-refresh').addEventListener('click', () => {
  $('loading').classList.remove('hidden');
  $('main-content').classList.add('hidden');
  loadPageData();
});

// Init
loadPageData();
