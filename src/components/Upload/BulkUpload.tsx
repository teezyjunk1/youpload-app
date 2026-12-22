import { useState, useCallback, useRef, useEffect, lazy, Suspense } from 'react';
import { useBlocker, useNavigate } from 'react-router-dom';
import { useSettingsStore } from '../../store/settingsStore';
import { Button } from '@youpload/shared/client/components/ui/Button';
import { Modal } from '@youpload/shared/client/components/ui/Modal';
import { PageHeader } from '@youpload/shared/client/components/ui/PageHeader';
import { Stepper } from '@youpload/shared/client/components/ui/Stepper';
import { buildBulkReport } from '@youpload/shared/client/components/Upload/BulkReport';
import type { BulkVideoItem } from '@youpload/shared/client/components/Upload/BulkReport';
import type { Phase } from '@youpload/shared/client/components/Upload/types';

import { useBulkUploadFiles } from '@youpload/shared/client/components/Upload/hooks/useBulkUploadFiles';
import { useBulkVideoCreator } from './hooks/useBulkVideoCreator';
import { useBulkUploader } from '@youpload/shared/client/components/Upload/hooks/useBulkUploader';
import { useUnsavedWorkGuard } from '@youpload/shared/client/utils/useUnsavedWorkGuard';
import { useBulkScheduler } from '@youpload/shared/client/components/Upload/hooks/useBulkScheduler';

import { SelectPhase } from './phases/SelectPhase';
import { CoverPhase } from '@youpload/shared/client/components/Upload/phases/CoverPhase';

const CreatingPhase = lazy(() => import('@youpload/shared/client/components/Upload/phases/CreatingPhase').then(m => ({ default: m.CreatingPhase })));
const UploadingPhase = lazy(() => import('@youpload/shared/client/components/Upload/phases/UploadingPhase').then(m => ({ default: m.UploadingPhase })));
const DonePhase = lazy(() => import('./phases/DonePhase').then(m => ({ default: m.DonePhase })));
const EditPhase = lazy(() => import('./phases/EditPhase').then(m => ({ default: m.EditPhase })));

const STEPS = ['Add files', 'Covers', 'Details', 'Upload'];

const STEP_INDEX: Record<Phase, number> = {
  select: 0,
  covers: 1,
  creating: 2,
  edit: 2,
  uploading: 3,
  done: STEPS.length,
};

const STEP_HINT: Record<Phase, string> = {
  select: 'Drop your beats and cover images. One cover can be reused for several beats.',
  covers: 'Drag a cover onto a beat, or use a quick preset.',
  creating: 'Rendering videos on your device — keep the app open.',
  edit: 'Check titles, tags and release dates, then upload.',
  uploading: 'Sending videos to YouTube — keep the app open.',
  done: 'Here’s how your upload went.',
};

export function BulkUpload() {
  // ─── Core state ───────────────────────────────────────────────────────────
  const [phase, setPhase] = useState<Phase>('select');
  const [items, setItems] = useState<BulkVideoItem[]>([]);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [overallProgress, setOverallProgress] = useState(0);
  const [reportCopied, setReportCopied] = useState(false);
  const navigate = useNavigate();

  // Object-URL registries (kept in parent so cleanup happens on unmount)
  const previewUrlsRef = useRef<string[]>([]);
  const videoUrlsRef = useRef<string[]>([]);

  // ─── Settings ─────────────────────────────────────────────────────────────
  const {
    resolution,
    frequency,
    lastUploadDate,
    templates,
    isAuthenticated,
    scheduledHour,
    scheduledMinute,
    quality,
    audioQuality,
    channelTitle,
    userId,
    setLastUploadDate,
    addTemplate,
  } = useSettingsStore();

  const hasYouTubeChannel = isAuthenticated && Boolean(userId && channelTitle);

  // ─── Hooks ────────────────────────────────────────────────────────────────
  const {
    imageFiles,
    audioFiles,
    handleImageFiles,
    handleAudioFiles,
    removeImageFile,
    removeAudioFile,
    resetFiles,
    releaseSourceFiles,
  } = useBulkUploadFiles({ items, setItems, setBulkError, previewUrlsRef });

  const { handleCreateAll, handleCancelCreation } =
    useBulkVideoCreator({
      items,
      resolution,
      quality,
      audioQuality,
        setItems,
      setPhase,
      setBulkError,
      setOverallProgress,
    });

  const { isScheduling, youtubeScheduledDates, handleBulkPrivate, handleBulkSchedule, handleBulkScheduleCustom } =
    useBulkScheduler({
      items,
      frequency,
      lastUploadDate,
      scheduledHour,
      scheduledMinute,
      setItems,
      setBulkError,
      setLastUploadDate,
    });

  const { isUploading, handleUploadPending, handleRetryItem } = useBulkUploader({
    items,
    hasYouTubeChannel,
    channelTitle,
    setItems,
    setPhase,
    setBulkError,
    setOverallProgress,
    setReportCopied,
    setLastUploadDate,
  });

  // ─── Navigation blocker ───────────────────────────────────────────────────
  const isBusy =
    phase === 'creating' ||
    phase === 'uploading' ||
    items.some((it) => it.videoBlob && !it.publishedVideoUrl);

  const blocker = useBlocker(isBusy);

  // ─── URL cleanup ──────────────────────────────────────────────────────────
  const cleanupAllUrls = useCallback(() => {
    for (const url of previewUrlsRef.current) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* ignore */
      }
    }
    previewUrlsRef.current = [];

    for (const url of videoUrlsRef.current) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* ignore */
      }
    }
    videoUrlsRef.current = [];
  }, []);

  useEffect(() => cleanupAllUrls, [cleanupAllUrls]);

  useEffect(() => {
    videoUrlsRef.current = items
      .filter((it) => it.videoUrl)
      .map((it) => it.videoUrl!);
  }, [items]);

  // ─── beforeunload guard ───────────────────────────────────────────────────
  useUnsavedWorkGuard(
    isBusy ||
      items.some((it) => !it.publishedVideoUrl) ||
      (phase !== 'done' && (imageFiles.length > 0 || audioFiles.length > 0)),
  );

  // ─── Misc handlers ────────────────────────────────────────────────────────
  const handleConnectAccount = () => {
    setBulkError(null);
    navigate('/connect');
  };

  const handleOpenCovers = () => {
    if (items.length === 0) return;
    setBulkError(null);
    setPhase('covers');
  };

  const handleSortByName = () => {
    setItems((prev) => {
      const sorted = [...prev].sort((a, b) => {
        const nameA = (a.title || a.audioName).toLowerCase();
        const nameB = (b.title || b.audioName).toLowerCase();
        return nameA.localeCompare(nameB);
      });
      return sorted;
    });
  };

  const handleCopyReport = async () => {
    const report = buildBulkReport(items, channelTitle);
    try {
      if (typeof window !== 'undefined' && window.electronAPI?.clipboardWriteText) {
        await window.electronAPI.clipboardWriteText(report);
      } else {
        await navigator.clipboard.writeText(report);
      }
    } catch {
      await navigator.clipboard.writeText(report);
    }
    setReportCopied(true);
    window.setTimeout(() => setReportCopied(false), 1800);
  };

  const handleReset = () => {
    cleanupAllUrls();
    setItems([]);
    resetFiles();
    previewUrlsRef.current = [];
    setPhase('select');
    setBulkError(null);
  };

  // ─── Derived values ───────────────────────────────────────────────────────
  const unuploadedItems = items.filter((it) => !it.publishedVideoUrl);
  const allReady =
    items.length > 0 &&
    (unuploadedItems.length > 0
      ? unuploadedItems.every((it) => it.videoBlob && it.title.trim())
      : items.every((it) => it.videoBlob && it.title.trim()));
  const hasErrors = items.some((it) => it.error);
  const failedCount = items.filter((it) => !it.publishedVideoUrl).length;
  const successCount = items.filter((it) => it.publishedVideoUrl).length;
  const scheduledCount = items.filter(
    (it) => it.visibility === 'scheduled' && it.scheduledDate,
  ).length;

  // ─── Render ───────────────────────────────────────────────────────────────
  const renderPhase = () => {
    if (!hasYouTubeChannel) {
      return (
        <div className="max-w-2xl mx-auto space-y-6 animate-slide-up text-center py-8">
          <div className="space-y-2">
            <h2 className="text-3xl font-medium font-heading tracking-tight text-white">
              Connect YouTube First
            </h2>
            <p className="text-sm font-normal text-muted max-w-md mx-auto">
              Batch uploading is available after connecting your YouTube channel.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-5 bg-inset rounded-control text-left max-w-xl mx-auto">
            <div className="flex items-center gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-accent border border-ink text-sm font-medium text-ink">
                Y
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-white font-heading">Channel not connected</p>
                <p className="text-xs font-medium text-muted">
                  Connect your Google account to select a YouTube channel.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleConnectAccount}
              className="w-full sm:w-auto px-6 py-2.5 rounded-control bg-accent border border-ink text-ink text-sm font-medium btn-lift transition-all cursor-pointer whitespace-nowrap"
            >
              Connect Account
            </button>
          </div>
        </div>
      );
    }

    if (phase === 'select') {
      return (
        <SelectPhase
          items={items}
          imageFiles={imageFiles}
          audioFiles={audioFiles}
          handleImageFiles={handleImageFiles}
          handleAudioFiles={handleAudioFiles}
          removeImageFile={removeImageFile}
          removeAudioFile={removeAudioFile}
          handleReset={handleReset}
          handleContinue={handleOpenCovers}
          bulkError={bulkError}
        />
      );
    }

    if (phase === 'covers') {
      return (
        <CoverPhase
          items={items}
          imageFiles={imageFiles}
          setItems={setItems}
          previewUrlsRef={previewUrlsRef}
          onBack={() => setPhase('select')}
          onContinue={handleCreateAll}
        />
      );
    }

    if (phase === 'creating') {
      return (
        <CreatingPhase
          items={items}
          overallProgress={overallProgress}
          handleCancelCreation={handleCancelCreation}
        />
      );
    }

    if (phase === 'uploading') {
      return (
        <UploadingPhase
          items={items}
          overallProgress={overallProgress}
          successCount={successCount}
          hasErrors={hasErrors}
          isUploading={isUploading}
          setPhase={setPhase}
        />
      );
    }

    if (phase === 'done') {
      return (
        <DonePhase
          items={items}
          bulkError={bulkError}
          successCount={successCount}
          failedCount={failedCount}
          scheduledCount={scheduledCount}
          reportCopied={reportCopied}
          handleRetryFailed={handleUploadPending}
          handleRetryItem={handleRetryItem}
          handleCopyReport={handleCopyReport}
          handleReset={handleReset}
          onBackToEdit={() => setPhase('edit')}
          onUpdateItem={(id, patch) => {
            setItems((prev) =>
              prev.map((it) => (it.id === id ? { ...it, ...patch } : it))
            );
          }}
        />
      );
    }

    // phase === 'edit'
    return (
      <EditPhase
        items={items}
        setItems={setItems}
        bulkError={bulkError}
        setBulkError={setBulkError}
        allReady={allReady}
        isAuthenticated={isAuthenticated}
        userId={userId}
        channelTitle={channelTitle}
        templates={templates}
        addTemplate={addTemplate}
        frequency={frequency}
        lastUploadDate={lastUploadDate}
        scheduledHour={scheduledHour}
        scheduledMinute={scheduledMinute}
        youtubeScheduledDates={youtubeScheduledDates}
        isScheduling={isScheduling}
        previewUrlsRef={previewUrlsRef}
        handleConnectAccount={handleConnectAccount}
        handleBulkPrivate={handleBulkPrivate}
        handleBulkSchedule={handleBulkSchedule}
        handleBulkScheduleCustom={handleBulkScheduleCustom}
        handleSortByName={handleSortByName}
        handleReset={handleReset}
        handleUploadAll={handleUploadPending}
        handleCreateAll={handleCreateAll}
        releaseSourceFiles={releaseSourceFiles}
      />
    );
  };

  return (
    <>
      <Modal
        isOpen={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without saving?"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm font-normal text-muted leading-relaxed">
            You have videos being prepared or ready to upload. Are you sure you want to leave?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => blocker.reset?.()}>
              Stay
            </Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Leave
            </Button>
          </div>
        </div>
      </Modal>

      <div className="w-full animate-slide-up pb-4">
        <PageHeader
          title="Upload beats"
          description={hasYouTubeChannel ? STEP_HINT[phase] : undefined}
          actions={hasYouTubeChannel && <Stepper steps={STEPS} active={STEP_INDEX[phase]} />}
        />

        <div className="studio-card p-4 sm:p-6 text-white">
          <Suspense fallback={
            <div className="min-h-[300px] flex items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
            </div>
          }>
            {renderPhase()}
          </Suspense>
        </div>
      </div>

    </>
  );
}
