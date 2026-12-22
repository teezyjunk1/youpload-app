/** A short history of what the app did, kept on this computer. The Help page can copy it into a bug report. */
export interface LogEntry {
  timestamp: string;
  action: string;
  details: string;
  user: string;
  channel?: string;
  status: 'success' | 'error' | 'info';
}

const LOG_KEY = 'upload-logs';
const MAX_LOGS = 500;

function readLogs(): LogEntry[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

export function addLog(
  action: string,
  details: string,
  user: string,
  channel?: string,
  status: LogEntry['status'] = 'info',
): void {
  const entry: LogEntry = { timestamp: new Date().toISOString(), action, details, user, channel, status };
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify([...readLogs(), entry].slice(-MAX_LOGS)));
  } catch {
    /* storage unavailable or full */
  }
}

/** Newest last. */
export function getRecentLogs(limit: number): LogEntry[] {
  return readLogs().slice(-limit);
}
