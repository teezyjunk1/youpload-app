import { useRef } from 'react';
import { createVideo, cancelFFmpeg } from '../../../utils/videoCreator';
import type { BulkVideoItem } from '@youpload/shared/client/components/Upload/BulkReport';
import type { Phase } from '@youpload/shared/client/components/Upload/types';

interface Options {
  items: BulkVideoItem[];
  resolution: string;
  quality: number;
  audioQuality: string;
  setItems: React.Dispatch<React.SetStateAction<BulkVideoItem[]>>;
  setPhase: React.Dispatch<React.SetStateAction<Phase>>;
  setBulkError: React.Dispatch<React.SetStateAction<string | null>>;
  setOverallProgress: React.Dispatch<React.SetStateAction<number>>;
}

export function useBulkVideoCreator({
  items,
  resolution,
  quality,
  audioQuality,
  setItems,
  setPhase,
  setBulkError,
  setOverallProgress,
}: Options) {
  const creationCancelledRef = useRef(false);

  const handleCreateAll = async () => {
    if (items.length === 0) return;
    creationCancelledRef.current = false;
    setPhase('creating');
    setBulkError(null);

    const [w, h] = resolution === '1920x1080' ? [1920, 1080] : [1280, 720];

    for (let i = 0; i < items.length; i++) {
      if (creationCancelledRef.current) return;

      // Skip items that already have a video
      if (items[i].videoBlob) {
        setOverallProgress(Math.round(((i + 1) / items.length) * 100));
        continue;
      }

      setItems((prev) => {
        const copy = [...prev];
        copy[i] = { ...copy[i], creatorProgress: 5 };
        return copy;
      });

      try {
        const blob = await createVideo(
          items[i].imageFile,
          items[i].audioFile,
          w,
          h,
          quality,
          audioQuality,
          (p) => {
            setItems((prev) => {
              const copy = [...prev];
              if (copy[i]) copy[i] = { ...copy[i], creatorProgress: p };
              return copy;
            });
          },
        );

        if (creationCancelledRef.current) {
          return;
        }

        if (items[i].videoUrl) {
          try {
            URL.revokeObjectURL(items[i].videoUrl as string);
          } catch {
            /* ignore */
          }
        }
        const url = URL.createObjectURL(blob);
        setItems((prev) => {
          const copy = [...prev];
          copy[i] = {
            ...copy[i],
            videoBlob: blob,
            videoUrl: url,
            creatorProgress: 100,
          };
          return copy;
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Creation failed';
        if (msg === 'Cancelled' || creationCancelledRef.current) {
          setPhase('select');
          return;
        }
        setItems((prev) => {
          const copy = [...prev];
          copy[i] = {
            ...copy[i],
            error: msg,
            creatorProgress: 0,
          };
          return copy;
        });
      }

      const totalProgress = Math.round(((i + 1) / items.length) * 100);
      setOverallProgress(totalProgress);
    }

    if (creationCancelledRef.current) return;
    setPhase('edit');
  };

  const handleCancelCreation = () => {
    creationCancelledRef.current = true;
    cancelFFmpeg();
    setPhase('select');
    setOverallProgress(0);
  };

  return {
    handleCreateAll,
    handleCancelCreation,
  };
}
