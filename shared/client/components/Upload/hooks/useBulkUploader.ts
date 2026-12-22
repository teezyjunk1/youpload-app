import { useState } from 'react';
import { uploadToYouTube, YouTubeUploadError, type UploadMetadata } from '../../../utils/youtubeUploader';
import { toInstantIso } from '../../../utils/zonedTime';
import { clearScheduleCache, getTokenChannelId, getYouTubeAccessToken } from '@app/utils/youtubeAuth';
import { markDashboardStale } from '../../Menu/dashboardCache';
import { addLog } from '../../../store/logStore';
import { useSettingsStore } from '@app/store/settingsStore';
import type { BulkVideoItem } from '../BulkReport';
import type { Phase } from '../types';

interface Options {
  items: BulkVideoItem[];
  hasYouTubeChannel: boolean;
  channelTitle: string | null | undefined;
  setItems: React.Dispatch<React.SetStateAction<BulkVideoItem[]>>;
  setPhase: React.Dispatch<React.SetStateAction<Phase>>;
  setBulkError: React.Dispatch<React.SetStateAction<string | null>>;
  setOverallProgress: React.Dispatch<React.SetStateAction<number>>;
  setReportCopied: React.Dispatch<React.SetStateAction<boolean>>;
  setLastUploadDate: (date: string | null) => void;
}

/** Why no more videos can be uploaded today, or null when this error is about one video only. */
function dailyLimit(message: string): string | null {
  const text = message.toLowerCase();
  if (text.includes('uploadlimitexceeded')) {
    return 'YouTube does not take more videos on this channel today. Verify your phone number in YouTube Studio for a higher limit, or continue tomorrow.';
  }
  if (text.includes('quota')) {
    return 'Your Google project has used up its uploads for today: Google allows 100 a day. The count starts again at midnight Pacific time.';
  }
  return null;
}

export function useBulkUploader({
  items,
  hasYouTubeChannel,
  channelTitle,
  setItems,
  setPhase,
  setBulkError,
  setOverallProgress,
  setReportCopied,
  setLastUploadDate,
}: Options) {
  const { timezone, userId } = useSettingsStore();
  const [isUploading, setIsUploading] = useState(false);

  const updateItem = (id: string, patch: Partial<BulkVideoItem>) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    );
  };

  const uploadTargets = async (
    targets: { item: BulkVideoItem; index: number }[],
  ) => {
    if (!hasYouTubeChannel) {
      setBulkError('Please connect your YouTube channel before uploading.');
      return;
    }

    const errors: string[] = [];
    for (const { item } of targets) {
      if (!item.videoBlob) {
        errors.push(`${item.audioName}: no video`);
        continue;
      }
      if (!item.title.trim()) {
        errors.push(`${item.audioName}: title missing`);
        continue;
      }
      // Without a date YouTube would keep the video private forever.
      if (item.visibility === 'scheduled' && !toInstantIso(item.scheduledDate, timezone)) {
        errors.push(`${item.audioName}: release date missing`);
        continue;
      }
    }
    if (errors.length > 0) {
      setBulkError(errors.join('; '));
      return;
    }

    // The access token decides which channel receives the videos.
    if (await getYouTubeAccessToken()) {
      const tokenChannelId = getTokenChannelId();
      if (tokenChannelId && userId && tokenChannelId !== userId) {
        setBulkError(`Nothing was uploaded: YouTube access belongs to another channel than ${channelTitle || 'the one shown here'}. Pick the channel again in the account menu.`);
        return;
      }
    }

    setIsUploading(true);
    setPhase('uploading');
    setBulkError(null);
    setReportCopied(false);
    setOverallProgress(0);

    const keptOldDetails: string[] = [];
    try {
      for (let i = 0; i < targets.length; i++) {
        const { item } = targets[i];

        updateItem(item.id, {
          error: null,
          uploadStatus: 'Uploading...',
          uploadProgress: 5,
        });

        const metadata: UploadMetadata = {
          title: item.title.trim(),
          description: item.description,
          tags: item.tags,
          visibility: item.visibility,
          scheduledDate:
            (item.visibility === 'scheduled' && toInstantIso(item.scheduledDate, timezone)) || undefined,
        };
        const openedWith = { details: JSON.stringify(metadata), size: item.videoBlob!.size };
        const resumeSessionUrl = item.uploadSessionUrl || null;
        const earlier = resumeSessionUrl ? item.uploadSessionOpenedWith : null;
        const outdatedSession = earlier && earlier.details !== openedWith.details ? { size: earlier.size } : null;
        let session = resumeSessionUrl ? earlier ?? openedWith : null;
        try {
          const url = await uploadToYouTube(
            item.videoBlob!,
            metadata,
            (p) => {
              setItems((prev) => {
                const targetIdx = prev.findIndex((it) => it.id === item.id);
                if (targetIdx === -1) return prev;
                const copy = [...prev];
                copy[targetIdx] = {
                  ...copy[targetIdx],
                  uploadProgress: p,
                  uploadStatus: p < 90 ? 'Uploading...' : 'Processing...',
                };
                return copy;
              });
            },
            {
              sessionUrl: resumeSessionUrl,
              outdatedSession,
              onAlreadyUploaded: () => keptOldDetails.push(item.title.trim()),
              onSession: (sessionUrl) => {
                session = openedWith;
                updateItem(item.id, {
                  uploadSessionUrl: sessionUrl,
                  uploadSessionOpenedWith: openedWith,
                });
              },
            },
          );

          setLastUploadDate(
            metadata.scheduledDate ?? new Date().toISOString(),
          );
          clearScheduleCache();
          markDashboardStale();

          updateItem(item.id, {
            publishedVideoUrl: url,
            uploadProgress: 100,
            uploadStatus: 'Done',
            error: null,
            uploadSessionUrl: null,
            uploadSessionOpenedWith: null,
          });

          addLog(
            'upload',
            `Bulk: ${item.title || item.audioName}`,
            channelTitle || 'Unknown',
            channelTitle || undefined,
            'success',
          );
        } catch (err: unknown) {
          // Once YouTube opened a session the video may still appear: keep it for a resume.
          const sessionUrl = err instanceof YouTubeUploadError ? err.sessionUrl : null;
          const rawMsg = err instanceof Error ? err.message : 'Upload failed';
          const reachedLimit = dailyLimit(rawMsg);

          const displayMsg = reachedLimit
            ? reachedLimit
            : sessionUrl
              ? `${rawMsg}. Retry continues this upload without creating a duplicate.`
              : rawMsg;

          updateItem(item.id, {
            error: displayMsg,
            uploadProgress: 0,
            uploadStatus: 'Failed',
            uploadSessionUrl: sessionUrl,
            uploadSessionOpenedWith: sessionUrl ? session : null,
          });
          addLog(
            'upload',
            `Failed: ${item.audioName} - ${rawMsg}`,
            channelTitle || 'Unknown',
            channelTitle || undefined,
            'error',
          );

          if (reachedLimit) {
            // Everything after this one would be refused today as well.
            for (const { item: remaining } of targets.slice(i + 1)) {
              updateItem(remaining.id, { error: `Skipped: ${reachedLimit}`, uploadProgress: 0, uploadStatus: 'Failed' });
            }
            setBulkError(`Upload stopped. ${reachedLimit}`);
            break;
          }
        }

        setOverallProgress(Math.round(((i + 1) / targets.length) * 100));
      }
    } finally {
      setIsUploading(false);
    }

    if (keptOldDetails.length > 0) {
      setBulkError(
        `Already on YouTube from the earlier attempt, without your latest edits: ${keptOldDetails.join(', ')}. Change the details in YouTube Studio.`,
      );
    }
    setPhase('done');
  };

  /** Uploads every item that is not on YouTube yet (first run and "retry failed"). */
  const handleUploadPending = async () => {
    const targets = items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => !item.publishedVideoUrl);
    if (targets.length === 0) return;
    await uploadTargets(targets);
  };

  const handleRetryItem = async (
    itemId: string,
    updatedPatch?: Partial<BulkVideoItem>
  ) => {
    const index = items.findIndex((item) => item.id === itemId);
    if (index < 0) return;
    let item = items[index];
    if (updatedPatch) {
      item = { ...item, ...updatedPatch, error: null };
      updateItem(itemId, { ...updatedPatch, error: null });
    }
    if (item.publishedVideoUrl) return;
    await uploadTargets([{ item, index }]);
  };

  return {
    isUploading,
    handleUploadPending,
    handleRetryItem,
  };
}
