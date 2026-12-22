import { useState, useCallback } from 'react';
import { withoutRender, type BulkVideoItem } from '../BulkReport';

interface Options {
  items: BulkVideoItem[];
  setItems: React.Dispatch<React.SetStateAction<BulkVideoItem[]>>;
  setBulkError: React.Dispatch<React.SetStateAction<string | null>>;
  previewUrlsRef: React.MutableRefObject<string[]>;
}

export function useBulkUploadFiles({
  items,
  setItems,
  setBulkError,
  previewUrlsRef,
}: Options) {
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [audioFiles, setAudioFiles] = useState<File[]>([]);

  const pairFiles = useCallback(
    (images: File[], audios: File[]) => {
      const n = audios.length;

      setItems((prevItems) => {
        if (images.length === 0 || audios.length === 0) {
          for (const item of prevItems) {
            if (item.videoUrl) {
              try {
                URL.revokeObjectURL(item.videoUrl);
              } catch {
                /* ignore */
              }
            }
          }
          return [];
        }

        const newItems: BulkVideoItem[] = [];

        for (let i = 0; i < n; i++) {
          const audio = audios[i];
          // Sequential 1-to-1 matching: track i gets image i if available;
          // otherwise it keeps its existing image or uses the latest uploaded image.
          // This avoids the previous modulo logic that shuffled all existing assignments!
          const image = i < images.length ? images[i] : images[images.length - 1];

          // Check if we already have an existing item for this audio file
          const existingItem =
            prevItems[i]?.audioFile === audio
              ? prevItems[i]
              : prevItems.find((it) => it.audioFile === audio);

          if (existingItem) {
            if (existingItem.imageFile !== image) {
              const imgUrl = URL.createObjectURL(image);
              previewUrlsRef.current.push(imgUrl);
              newItems.push({
                ...withoutRender(existingItem),
                imageFile: image,
                imagePreview: imgUrl,
              });
            } else {
              newItems.push(existingItem);
            }
          } else {
            const imgUrl = URL.createObjectURL(image);
            previewUrlsRef.current.push(imgUrl);
            newItems.push({
              id: crypto.randomUUID(),
              imageFile: image,
              audioFile: audio,
              imagePreview: imgUrl,
              audioName: audio.name,
              videoBlob: null,
              videoUrl: null,
              title: '',
              description: '',
              tags: [],
              selectedTemplateId: null,
              visibility: 'private',
              scheduledDate: '',
              creatorProgress: 0,
              uploadProgress: 0,
              uploadStatus: '',
              publishedVideoUrl: null,
              error: null,
            });
          }
        }

        return newItems;
      });

      setBulkError(null);
    },
    [previewUrlsRef, setItems, setBulkError],
  );

  const handleImageFiles = useCallback(
    (files: File[]) => {
      const existingSet = new Set(imageFiles.map((f) => `${f.name}-${f.size}-${f.lastModified}`));
      const filtered = files.filter(
        (f) =>
          (f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name)) &&
          !existingSet.has(`${f.name}-${f.size}-${f.lastModified}`)
      );
      if (filtered.length === 0) return;
      const combined = [...imageFiles, ...filtered];
      setImageFiles(combined);
      pairFiles(combined, audioFiles);
    },
    [imageFiles, audioFiles, pairFiles],
  );

  const handleAudioFiles = useCallback(
    (files: File[]) => {
      const existingSet = new Set(audioFiles.map((f) => `${f.name}-${f.size}-${f.lastModified}`));
      const filtered = files.filter(
        (f) =>
          (f.type.startsWith('audio/') ||
            /\.(mp3|wav|flac|m4a|aac|ogg|aiff|wma|opus)$/i.test(f.name)) &&
          !existingSet.has(`${f.name}-${f.size}-${f.lastModified}`),
      );
      if (filtered.length === 0) return;
      const combined = [...audioFiles, ...filtered];
      setAudioFiles(combined);
      pairFiles(imageFiles, combined);
    },
    [imageFiles, audioFiles, pairFiles],
  );

  const removeImageFile = useCallback(
    (file: File) => {
      const updated = imageFiles.filter((candidate) => candidate !== file);
      setImageFiles(updated);
      pairFiles(updated, audioFiles);
    },
    [imageFiles, audioFiles, pairFiles],
  );

  const removeAudioFile = useCallback(
    (file: File) => {
      const updated = audioFiles.filter((candidate) => candidate !== file);
      setAudioFiles(updated);
      pairFiles(imageFiles, updated);
    },
    [imageFiles, audioFiles, pairFiles],
  );

  const handleRandomize = () => {
    if (imageFiles.length < 2 || audioFiles.length === 0) return;
    const shuffled = [...imageFiles];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    setImageFiles(shuffled);
    pairFiles(shuffled, audioFiles);
  };

  const resetFiles = () => {
    for (const item of items) {
      if (item.videoUrl) {
        try {
          URL.revokeObjectURL(item.videoUrl);
        } catch {
          /* ignore */
        }
      }
    }
    setImageFiles([]);
    setAudioFiles([]);
  };

  const releaseSourceFiles = useCallback(
    (item: BulkVideoItem) => {
      const imageIsStillUsed = items.some(
        (other) => other.id !== item.id && other.imageFile === item.imageFile,
      );
      const audioIsStillUsed = items.some(
        (other) => other.id !== item.id && other.audioFile === item.audioFile,
      );

      if (!imageIsStillUsed) {
        setImageFiles((files) => files.filter((file) => file !== item.imageFile));
      }
      if (!audioIsStillUsed) {
        setAudioFiles((files) => files.filter((file) => file !== item.audioFile));
      }
    },
    [items],
  );

  return {
    imageFiles,
    audioFiles,
    handleImageFiles,
    handleAudioFiles,
    removeImageFile,
    removeAudioFile,
    handleRandomize,
    resetFiles,
    releaseSourceFiles,
  };
}
