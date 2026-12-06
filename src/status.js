// Turns the engine's status (undefined when no engine answers) into [headline, tone, detail, error] for the popup.
export function describeStatus(s, now, onCount, nameOf) {
  if (!s) return ['Not running in Meet yet.', '', 'Open Google Meet, or reload a Meet tab that was open before installing.'];
  if (!s.hookSeen) return ['Waiting for the camera.', 'warn', 'Turn your camera on in Meet. If it is on, reload the Meet tab.'];
  if (s.engine === 'failed') return ['Engine failed to start.', 'bad', 'Reload the Meet tab.', s.lastError];
  if (s.engine !== 'ready') return ['Loading models…', 'warn', ''];
  if (now - s.lastFrameAt > 2000) return ['Camera is off.', '', 'Or the Meet tab stopped sending frames.', s.lastError];
  if (s.active) return ['Working.', 'ok', `Showing ${nameOf(s.active) ?? s.active}.`, s.lastError];
  if (!s.enabled) return ['Paused.', '', 'Effects are switched off.', s.lastError];
  return ['Working.', 'ok', onCount ? 'Watching for gestures.' : 'No memes are on. Switch some on below.', s.lastError];
}
