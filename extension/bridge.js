// Runs in the extension's isolated world on the Meet page. Its only job is to embed the engine
// frame, which lives on the extension's own origin and so is not bound by Meet's script rules.
const frame = document.createElement('iframe');
frame.id = 'memecam-engine';
frame.src = chrome.runtime.getURL('extension/engine.html');
frame.setAttribute('aria-hidden', 'true');
frame.tabIndex = -1;
frame.style.cssText = 'position:fixed;left:-10px;top:-10px;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
document.documentElement.append(frame);
