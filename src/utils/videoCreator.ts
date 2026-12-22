// Videos are rendered by the native FFmpeg in the Electron main process.

let activeJobId: string | null = null;

function nativeRenderer() {
  const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
  if (!api?.createVideo) throw new Error('Video rendering is only available in the Youpload desktop app');
  return api;
}

export function cancelFFmpeg(): void {
  const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
  if (api?.cancelVideo) {
    api.cancelVideo(activeJobId || undefined).catch(() => {});
  }
  activeJobId = null;
}

export async function createVideo(
  imageFile: File,
  audioFile: File,
  width: number,
  height: number,
  quality: number,
  audioBitrate: string,
  onProgress?: (progress: number) => void
): Promise<Blob> {
  const api = nativeRenderer();
  const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  activeJobId = jobId;
  const unbind = onProgress
    ? api.onProgress((data) => {
        if (data.jobId === jobId) onProgress(data.progress);
      })
    : null;

  try {
    const result = await api.createVideo({
      jobId,
      imageName: imageFile.name,
      imageBuffer: await imageFile.arrayBuffer(),
      audioName: audioFile.name,
      audioBuffer: await audioFile.arrayBuffer(),
      width,
      height,
      quality,
      audioBitrate,
    });

    onProgress?.(100);
    if (result.videoUrl) {
      const videoRes = await fetch(result.videoUrl);
      if (videoRes.ok) {
        const blob = await videoRes.blob();
        (blob as Blob & { jobId?: string }).jobId = result.jobId;
        return blob;
      }
    }
    if (result.buffer) {
      return new Blob([result.buffer], { type: 'video/mp4' });
    }
    throw new Error('Failed to retrieve rendered video stream');
  } finally {
    if (activeJobId === jobId) activeJobId = null;
    unbind?.();
  }
}
