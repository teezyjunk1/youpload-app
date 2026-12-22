import { create } from 'zustand';

/** A YouTube channel connected to the app, as /api/youtube/session lists it. */
export interface SessionChannel {
  id: string;
  title: string;
  thumbnail: string | null;
  /** False when Google ended the access and the user has to sign in again. */
  connected: boolean;
  /** The Google key to sign in with again, or null when it was removed. */
  keyId: string | null;
}

interface AccountStore {
  channels: SessionChannel[];
  activeChannelId: string | null;
  setSession: (session: { channels: SessionChannel[]; activeChannelId: string | null }) => void;
}

export const useAccountStore = create<AccountStore>((set) => ({
  channels: [],
  activeChannelId: null,
  setSession: (session) => set(session),
}));
