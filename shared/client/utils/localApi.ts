import { CHANNEL_HEADER, getActiveChannelId } from './activeChannel';

/** Calls the app's own local server for the channel this window works with. */
export async function localApi(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers || {});
  const channelId = getActiveChannelId();
  if (channelId && !headers.has(CHANNEL_HEADER)) headers.set(CHANNEL_HEADER, channelId);
  return fetch(url, { cache: 'no-store', ...options, headers });
}
