const sessions = {};

export function getMemory(sessionId) {
  if (!sessions[sessionId]) {
    sessions[sessionId] = [];
  }

  return sessions[sessionId].slice(-10);
}

export function saveMessage(sessionId, message) {
  if (!sessions[sessionId]) {
    sessions[sessionId] = [];
  }

  sessions[sessionId].push(message);
}
