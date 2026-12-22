import { useEffect, useRef, useState } from 'react';
import { getNextAvailableDates } from '@youpload/shared/client/utils/dateUtils';
import { Button } from '@youpload/shared/client/components/ui/Button';
import { Input } from '@youpload/shared/client/components/ui/Input';
import { Textarea } from '@youpload/shared/client/components/ui/Textarea';
import { TagInput } from '../../ui/TagInput';
import { Modal } from '@youpload/shared/client/components/ui/Modal';
import { FLAT_CTA, StickyActionBar } from '@youpload/shared/client/components/ui/Stepper';
import { ArrowRight } from '../../ui/icons';
import { BulkScheduleModal } from '@youpload/shared/client/components/Upload/BulkScheduleModal';
import { timezoneCityName } from '@youpload/shared/client/components/Settings/TimezonePicker';
import { FileDropZone } from '@youpload/shared/client/components/Upload/FileDropZone';
import { PinterestFeedModal } from '../PinterestFeedModal';
import { formatScheduleDate } from '@youpload/shared/client/components/Upload/BulkReport';
import type { BulkVideoItem } from '@youpload/shared/client/components/Upload/BulkReport';
import type { Template, Visibility } from '../../../types';
import { useSettingsStore } from '../../../store/settingsStore';
import { parseFilename, applySmartTags, applySmartTagsToTags } from '@youpload/shared/client/utils/smartTags';

interface EditPhaseProps {
  items: BulkVideoItem[];
  setItems: React.Dispatch<React.SetStateAction<BulkVideoItem[]>>;
  bulkError: string | null;
  setBulkError?: React.Dispatch<React.SetStateAction<string | null>>;
  allReady: boolean;
  isAuthenticated: boolean;
  userId: string | null;
  channelTitle: string | null | undefined;
  templates: Template[];
  addTemplate: (template: Omit<Template, 'id'>) => void;
  frequency: number;
  lastUploadDate: string | null;
  scheduledHour: number;
  scheduledMinute: number;
  youtubeScheduledDates: string[];
  isScheduling: boolean;
  previewUrlsRef: React.MutableRefObject<string[]>;
  handleConnectAccount: () => void;
  handleBulkPrivate: () => void;
  handleBulkSchedule: () => void;
  handleBulkScheduleCustom: (dates: string[]) => void;
  handleSortByName: () => void;
  handleReset: () => void;
  handleUploadAll: () => void;
  handleCreateAll: () => void;
  releaseSourceFiles: (item: BulkVideoItem) => void;
}

type EditForm = {
  title: string;
  description: string;
  tags: string[];
  selectedTemplateId: string | null;
  visibility: Visibility;
  scheduledDate: string;
};

function getItemStatus(item: BulkVideoItem): { label: string; className: string } {
  if (item.publishedVideoUrl) return { label: 'Uploaded', className: 'bg-white text-ink border-white' };
  if (item.error) return { label: 'Failed', className: 'bg-danger text-white border-line' };
  if (!item.videoBlob) return { label: 'Needs preparation', className: 'bg-accent text-ink border-transparent' };
  if (!item.title.trim()) return { label: 'Needs details', className: 'bg-accent text-ink border-transparent' };
  if (item.visibility === 'scheduled') return { label: 'Scheduled', className: 'bg-white text-ink border-white' };
  return { label: 'Ready', className: 'bg-white text-ink border-white' };
}

// Secondary row action.
const ROW_BTN =
  'flex h-8 items-center justify-center gap-1.5 rounded-control border border-line bg-transparent px-3 text-sm font-medium text-white hover:bg-white hover:text-ink hover:border-white transition-colors cursor-pointer';

export function EditPhase({
  items,
  setItems,
  bulkError,
  setBulkError,
  allReady,
  isAuthenticated,
  userId,
  channelTitle,
  templates,
  addTemplate,
  frequency,
  lastUploadDate,
  scheduledHour,
  scheduledMinute,
  youtubeScheduledDates,
  isScheduling,
  previewUrlsRef,
  handleConnectAccount,
  handleBulkPrivate,
  handleBulkSchedule,
  handleBulkScheduleCustom,
  handleSortByName,
  handleReset,
  handleUploadAll,
  handleCreateAll,
  releaseSourceFiles,
}: EditPhaseProps) {
  // Edit modal state
  const [editingItem, setEditingItem] = useState<BulkVideoItem | null>(null);
  const [editForm, setEditForm] = useState<EditForm | null>(null);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState('');
  const [showPinterestModal, setShowPinterestModal] = useState(false);

  const editTitleInputRef = useRef<HTMLInputElement>(null);
  const editTitleSelectionRef = useRef<{ start: number; end: number } | null>(null);

  const editDescInputRef = useRef<HTMLTextAreaElement>(null);
  const editDescSelectionRef = useRef<{ start: number; end: number } | null>(null);

  const handleInsertEditTitleTag = (tag: string) => {
    if (!editingItem) return;
    const parsed = parseFilename(editingItem.audioName, smartTagsConfig);
    const resolved = applySmartTags(tag, parsed);
    const tagVal = resolved || tag;
    const input = editTitleInputRef.current;
    const current = editForm?.title || '';
    let start = current.length;
    let end = current.length;

    if (editTitleSelectionRef.current) {
      start = editTitleSelectionRef.current.start;
      end = editTitleSelectionRef.current.end;
    } else if (input && typeof input.selectionStart === 'number' && document.activeElement === input) {
      start = input.selectionStart;
      end = input.selectionEnd ?? input.selectionStart;
    }

    start = Math.max(0, Math.min(start, current.length));
    end = Math.max(start, Math.min(end, current.length));

    const next = current.slice(0, start) + tagVal + current.slice(end);
    const newPos = start + tagVal.length;
    editTitleSelectionRef.current = { start: newPos, end: newPos };
    setEditForm((prev) => (prev ? { ...prev, title: next } : prev));

    setTimeout(() => {
      if (input) {
        input.focus();
        input.setSelectionRange(newPos, newPos);
      }
    }, 0);
  };

  const handleInsertEditDescTag = (tag: string) => {
    if (!editingItem) return;
    const parsed = parseFilename(editingItem.audioName, smartTagsConfig);
    const resolved = applySmartTags(tag, parsed);
    const tagVal = resolved || tag;
    const textarea = editDescInputRef.current;
    const current = editForm?.description || '';
    let start = current.length;
    let end = current.length;

    if (editDescSelectionRef.current) {
      start = editDescSelectionRef.current.start;
      end = editDescSelectionRef.current.end;
    } else if (textarea && typeof textarea.selectionStart === 'number' && document.activeElement === textarea) {
      start = textarea.selectionStart;
      end = textarea.selectionEnd ?? textarea.selectionStart;
    }

    start = Math.max(0, Math.min(start, current.length));
    end = Math.max(start, Math.min(end, current.length));

    const next = current.slice(0, start) + tagVal + current.slice(end);
    const newPos = start + tagVal.length;
    editDescSelectionRef.current = { start: newPos, end: newPos };
    setEditForm((prev) => (prev ? { ...prev, description: next } : prev));

    setTimeout(() => {
      if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(newPos, newPos);
      }
    }, 0);
  };

  // Drag-to-reorder state
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Schedule modal state
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);

  // Bulk template modal state
  const [bulkTemplateModalOpen, setBulkTemplateModalOpen] = useState(false);
  const [bulkSelectedTemplateId, setBulkSelectedTemplateId] = useState('');

  // Add More modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [localImages, setLocalImages] = useState<File[]>([]);
  const [localAudios, setLocalAudios] = useState<File[]>([]);
  const [deletedItem, setDeletedItem] = useState<BulkVideoItem | null>(null);
  const [undoSeconds, setUndoSeconds] = useState(5);
  const deletedItemRef = useRef<BulkVideoItem | null>(null);
  const deletedIndexRef = useRef(0);
  const deleteTimerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const itemsRef = useRef(items);
  const releaseSourceFilesRef = useRef(releaseSourceFiles);
  itemsRef.current = items;
  releaseSourceFilesRef.current = releaseSourceFiles;

  const clearDeleteTimers = () => {
    if (deleteTimerRef.current !== null) window.clearTimeout(deleteTimerRef.current);
    if (countdownTimerRef.current !== null) window.clearInterval(countdownTimerRef.current);
    deleteTimerRef.current = null;
    countdownTimerRef.current = null;
  };

  const permanentlyReleaseItem = (item: BulkVideoItem) => {
    releaseSourceFilesRef.current(item);
    if (item.videoUrl) URL.revokeObjectURL(item.videoUrl);
    const imageStillUsed = itemsRef.current.some(
      (other) => other.id !== item.id && other.imagePreview === item.imagePreview,
    );
    if (item.imagePreview && !imageStillUsed) URL.revokeObjectURL(item.imagePreview);
  };

  useEffect(() => () => {
    clearDeleteTimers();
    if (deletedItemRef.current) permanentlyReleaseItem(deletedItemRef.current);
  }, []);

  const { smartTagsConfig, timezone } = useSettingsStore();
  const pairsToAdd =
    localImages.length > 0 && localAudios.length > 0
      ? localImages.length === 1
        ? localAudios.length
        : Math.min(localImages.length, localAudios.length)
      : 0;
  const uncreatedCount = items.filter((it) => !it.videoBlob && !it.error).length;
  const missingTitleCount = items.filter((it) => !it.title.trim()).length;

  const handleConfirmAddMore = () => {
    const n = pairsToAdd;
    if (n === 0 || localImages.length === 0) return;

    const newItems: BulkVideoItem[] = [];
    for (let i = 0; i < n; i++) {
      const imageFile = localImages[i % localImages.length];
      const imgUrl = URL.createObjectURL(imageFile);
      previewUrlsRef.current.push(imgUrl);
      newItems.push({
        id: crypto.randomUUID(),
        imageFile,
        audioFile: localAudios[i],
        imagePreview: imgUrl,
        audioName: localAudios[i].name,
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

    setItems((prev) => [...prev, ...newItems]);
    setLocalImages([]);
    setLocalAudios([]);
    setAddModalOpen(false);
  };

  const handleCloseAddModal = () => {
    setLocalImages([]);
    setLocalAudios([]);
    setAddModalOpen(false);
  };

  const handleLocalImageFiles = (files: File[]) => {
    const filtered = files.filter((f) => f.type.startsWith('image/'));
    if (filtered.length === 0) return;
    setLocalImages((prev) => [...prev, ...filtered]);
  };

  const handleLocalAudioFiles = (files: File[]) => {
    const filtered = files.filter(
      (f) =>
        f.type.startsWith('audio/') ||
        /\.(mp3|wav|flac|m4a|aac|ogg|wma|opus)$/i.test(f.name),
    );
    if (filtered.length === 0) return;
    setLocalAudios((prev) => [...prev, ...filtered]);
  };

  const updateItem = (id: string, patch: Partial<BulkVideoItem>) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    );
  };

  const commitEdit = () => {
    if (editingItem && editForm) {
      const finalTitle = editForm.title.trim() || editingItem.audioName.replace(/\.[^/.]+$/, '');
      updateItem(editingItem.id, { ...editForm, title: finalTitle });
    }
    setEditingItem(null);
    setEditForm(null);
  };

  const removeItem = (id: string) => {
    const item = items.find((entry) => entry.id === id);
    if (!item) return;

    if (deletedItemRef.current) {
      clearDeleteTimers();
      permanentlyReleaseItem(deletedItemRef.current);
    }

    deletedItemRef.current = item;
    deletedIndexRef.current = items.findIndex((entry) => entry.id === id);
    setDeletedItem(item);
    setUndoSeconds(5);
    setItems((prev) => prev.filter((item) => item.id !== id));
    if (editingItem?.id === id) {
      setEditingItem(null);
      setEditForm(null);
    }

    countdownTimerRef.current = window.setInterval(() => {
      setUndoSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    deleteTimerRef.current = window.setTimeout(() => {
      permanentlyReleaseItem(item);
      deletedItemRef.current = null;
      setDeletedItem(null);
      clearDeleteTimers();
    }, 5000);
  };

  const undoRemoveItem = () => {
    const item = deletedItemRef.current;
    if (!item) return;
    const insertAt = deletedIndexRef.current;
    clearDeleteTimers();
    setItems((prev) => {
      if (prev.some((entry) => entry.id === item.id)) return prev;
      const next = [...prev];
      next.splice(Math.min(insertAt, next.length), 0, item);
      return next;
    });
    deletedItemRef.current = null;
    setDeletedItem(null);
  };

  const handleDragDrop = (dropIdx: number) => {
    if (dragIndex === null || dragIndex === dropIdx) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIndex, 1);
      next.splice(dropIdx, 0, moved);
      return next;
    });
  };

  const saveAsTemplate = () => {
    if (!editForm) return;
    addTemplate({
      name: saveTemplateName.trim(),
      title: editForm.title,
      description: editForm.description,
      tags: [...editForm.tags],
    });
    setShowSaveTemplate(false);
  };

  return (
    <div className="space-y-6 animate-slide-up">
      {/* Bulk actions toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 p-2 bg-inset rounded-card">
        <span className="px-2 text-xs font-medium text-subtle">All videos:</span>
        <Button size="sm" variant="ghost" onClick={handleBulkPrivate}>
          Make private
        </Button>
        <Button size="sm" variant="ghost" onClick={handleBulkSchedule} disabled={isScheduling}>
          {isScheduling ? 'Checking…' : 'Auto-schedule'}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setScheduleModalOpen(true)}>
          Custom schedule
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            if (templates.length > 0 && !bulkSelectedTemplateId) {
              setBulkSelectedTemplateId(templates[0].id);
            }
            setBulkTemplateModalOpen(true);
          }}
          disabled={templates.length === 0 || items.length === 0}
          title={templates.length === 0 ? 'Create a template in Settings first' : 'Apply template to all videos with Smart Tags'}
        >
          Apply template
        </Button>
        <span className="hidden sm:block w-px h-5 bg-white/15 mx-1" aria-hidden="true" />
        <Button
          size="sm"
          variant="ghost"
          onClick={handleSortByName}
          disabled={items.length < 2}
          title="Sort alphabetically by title"
        >
          Sort A–Z
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setAddModalOpen(true)}
          className="sm:ml-auto"
        >
          + Add videos
        </Button>
      </div>

      {/* Banner: videos need preparation */}
      {uncreatedCount > 0 && (
        <div className="flex items-center justify-between gap-4 px-4 py-3 bg-surface border border-accent/40 rounded-card">
          <div>
            <p className="text-sm font-medium text-white">
              {uncreatedCount} video{uncreatedCount > 1 ? 's' : ''} need preparation
            </p>
            <p className="text-xs font-normal text-muted mt-0.5">
              Already prepared videos will stay as they are
            </p>
          </div>
          <Button variant="accent" size="sm" onClick={handleCreateAll}>
            Prepare videos
          </Button>
        </div>
      )}

      {/* YouTube schedule notice */}
      {youtubeScheduledDates.length > 0 && (
        <div className="px-4 py-3 bg-accent rounded-control">
          <p className="text-sm font-medium text-ink">
            Skipped {youtubeScheduledDates.length} occupied YouTube scheduled day
            {youtubeScheduledDates.length > 1 ? 's' : ''}
          </p>
          <p className="text-xs font-medium text-ink/80 mt-1">
            {youtubeScheduledDates.slice(0, 5).map(formatScheduleDate).join(', ')}
            {youtubeScheduledDates.length > 5 ? '...' : ''}
          </p>
        </div>
      )}

      {/* Error banner */}
      {bulkError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-accent rounded-control text-sm font-medium text-ink">
          <span>{bulkError}</span>
          {(!isAuthenticated || !userId || !channelTitle) && (
            <Button variant="accent" size="sm" onClick={handleConnectAccount}>
              Connect Account
            </Button>
          )}
        </div>
      )}

      {/* One main video queue */}
      <p className="px-1 text-xs font-normal text-muted">
        <strong className="text-white tabular-nums">{items.length}</strong> video{items.length !== 1 ? 's' : ''} · press Details to fill in a video, drag to reorder.
      </p>
      <div className="space-y-2">
        {items.map((item, i) => (
          <div
            key={item.id}
            draggable={items.length > 1}
            onDragStart={() => setDragIndex(i)}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverIndex(i);
            }}
            onDrop={() => handleDragDrop(i)}
            onDragEnd={() => {
              setDragIndex(null);
              setDragOverIndex(null);
            }}
            className={`cv-auto bg-surface border border-line rounded-card overflow-hidden transition-all ${
              dragIndex === i
                ? 'opacity-50'
                : dragOverIndex === i && dragIndex !== i
                  ? 'border-t-4 border-t-accent'
                  : ''
            }`}
          >
            <div className="flex items-center gap-3 px-3 py-2.5">
              <span
                className={`shrink-0 text-muted hover:text-white transition-colors ${
                  items.length > 1 ? 'cursor-grab' : ''
                }`}
              >
                <svg width="12" height="18" viewBox="0 0 12 18" fill="currentColor">
                  <circle cx="4" cy="2" r="1.5" />
                  <circle cx="8" cy="2" r="1.5" />
                  <circle cx="4" cy="7" r="1.5" />
                  <circle cx="8" cy="7" r="1.5" />
                  <circle cx="4" cy="12" r="1.5" />
                  <circle cx="8" cy="12" r="1.5" />
                  <circle cx="4" cy="17" r="1.5" />
                  <circle cx="8" cy="17" r="1.5" />
                </svg>
              </span>
              <span className="text-sm font-medium text-muted w-6 text-center shrink-0">{i + 1}</span>
              <img
                src={item.imagePreview}
                alt=""
                className="w-16 h-9 rounded-control border border-line object-cover shrink-0"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white truncate">
                  {item.title || item.audioName}
                </p>
                <p className="text-xs font-normal text-muted truncate">
                  {item.audioName}
                </p>
                {item.error && !item.publishedVideoUrl && (
                  <p className="text-xs text-danger truncate mt-0.5 font-medium" title={item.error}>
                    ⚠️ {item.error}
                  </p>
                )}
                {item.publishedVideoUrl && (
                  <a
                    href={item.publishedVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-ink bg-white border border-white px-2 py-0.5 rounded-full font-medium mt-1 inline-block"
                  >
                    View on YouTube ↗
                  </a>
                )}
              </div>
              {(() => {
                const status = getItemStatus(item);
                return (
                  <span className={`hidden rounded-full border px-2.5 py-0.5 text-xs font-medium sm:inline-flex ${status.className}`}>
                    {status.label}
                  </span>
                );
              })()}
              <div className="flex shrink-0 items-center gap-2">
                {item.videoBlob && (
                  <button
                    type="button"
                    onClick={async () => {
                      const defaultName = `${(item.title || item.audioName).replace(/[^a-zA-Z0-9_\-\u0400-\u04FF ]/g, '') || 'video'}.mp4`;
                      if (window.electronAPI?.saveVideoDialog) {
                        const jobId = (item.videoBlob as any)?.jobId;
                        let buffer: ArrayBuffer | undefined;
                        try {
                          buffer = await item.videoBlob!.arrayBuffer();
                        } catch {}
                        await window.electronAPI.saveVideoDialog({ jobId, buffer, defaultName });
                      } else {
                        const url = URL.createObjectURL(item.videoBlob!);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = defaultName;
                        a.click();
                        URL.revokeObjectURL(url);
                      }
                    }}
                    title="Save MP4"
                    className={ROW_BTN}
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.5V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                    </svg>
                    <span className="hidden sm:inline">Save MP4</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    editTitleSelectionRef.current = null;
                    editDescSelectionRef.current = null;
                    setEditingItem(item);
                    const initialTitle = item.title.trim() || item.audioName.replace(/\.[^/.]+$/, '');
                    setEditForm({
                      title: initialTitle,
                      description: item.description,
                      tags: [...item.tags],
                      selectedTemplateId: item.selectedTemplateId,
                      visibility: item.visibility,
                      scheduledDate: item.scheduledDate,
                    });
                  }}
                  className="rounded-control bg-accent hover:bg-accent-hover px-3.5 py-1.5 text-sm font-medium text-ink transition-colors cursor-pointer"
                >
                  Details
                </button>
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  aria-label={`Remove ${item.audioName}`}
                  title="Remove this video"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path strokeLinecap="round" d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7l1-3h4l1 3" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        ))}
        {items.length === 0 && (
          <div className="rounded-control border border-dashed border-line bg-inset px-6 py-10 text-center">
            <p className="text-sm font-medium text-white">No videos in this batch</p>
            <p className="mt-1 text-xs font-normal text-muted">Use Add More to add another audio and cover.</p>
          </div>
        )}
      </div>

      <StickyActionBar>
        <div className="flex items-center gap-2 min-w-0">
          <Button variant="ghost" size="sm" onClick={handleReset}>
            Start over
          </Button>
          <p className={`text-sm truncate ${allReady ? 'text-muted' : 'text-accent font-medium'}`}>
            {allReady
              ? `${items.filter((it) => !it.publishedVideoUrl).length || items.length} ready to upload`
              : [
                  uncreatedCount > 0 ? `${uncreatedCount} need${uncreatedCount > 1 ? '' : 's'} creating` : '',
                  missingTitleCount > 0 ? `${missingTitleCount} missing title${missingTitleCount > 1 ? 's' : ''}` : '',
                ].filter(Boolean).join(' · ') || 'Not ready yet'}
          </p>
        </div>
        <Button variant="accent" className={FLAT_CTA} onClick={handleUploadAll} disabled={!allReady}>
          {items.some((it) => it.publishedVideoUrl)
            ? `Upload remaining (${items.filter((it) => !it.publishedVideoUrl).length})`
            : `Upload ${items.length} video${items.length !== 1 ? 's' : ''}`}
          <ArrowRight size={16} />
        </Button>
      </StickyActionBar>

      {deletedItem && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 w-[calc(100vw-2rem)] z-[90] flex max-w-sm items-center gap-4 rounded-control bg-accent text-ink px-4 py-3"
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-ink">Video removed</p>
            <p className="truncate text-xs font-medium text-ink/80">{deletedItem.audioName}</p>
          </div>
          <Button size="sm" variant="secondary" onClick={undoRemoveItem}>
            Undo ({undoSeconds}s)
          </Button>
        </div>
      )}

      {/* ── Add More modal ─────────────────────────────────────── */}
      <Modal
        isOpen={addModalOpen}
        onClose={handleCloseAddModal}
        title="Add More Videos"
        size="lg"
        headerAction={
          pairsToAdd > 0 ? (
            <Button variant="accent" size="sm" onClick={handleConfirmAddMore}>
              Add {pairsToAdd} video{pairsToAdd > 1 ? 's' : ''}
            </Button>
          ) : undefined
        }
      >
        <div className="space-y-4">
          <p className="text-sm font-medium text-muted">
            Audio and covers are matched by order.
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col">
              <FileDropZone
                files={localImages}
                type="image"
                accept="image/*"
                onAddFiles={handleLocalImageFiles}
                onRemoveFile={(file) =>
                  setLocalImages((prev) => prev.filter((candidate) => candidate !== file))
                }
              />
              <div className="mt-3 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setShowPinterestModal(true)}
                  className="w-full py-2.5 px-3 rounded-control bg-surface border border-line text-white font-medium text-sm tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2 group hover:border-white"
                >
                  <svg className="w-3.5 h-3.5 text-[#E60023] fill-current" viewBox="0 0 24 24">
                    <path d="M12 0C5.373 0 0 5.372 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12 0-6.628-5.373-12-12-12z" />
                  </svg>
                  <span>Add from Pinterest</span>
                </button>
              </div>
            </div>
            <FileDropZone
              files={localAudios}
              type="audio"
              accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/wave,audio/flac,audio/x-flac,audio/mp4,audio/aac,audio/ogg,audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg"
              onAddFiles={handleLocalAudioFiles}
              onRemoveFile={(file) =>
                setLocalAudios((prev) => prev.filter((candidate) => candidate !== file))
              }
            />
          </div>

          {(localImages.length > 0 || localAudios.length > 0) && (
            <p className="text-xs font-medium text-muted text-center">
              {localImages.length} images · {localAudios.length} audios →{' '}
              <span className={pairsToAdd > 0 ? 'text-white' : 'text-accent'}>
                {pairsToAdd} video{pairsToAdd !== 1 ? 's' : ''} will be added
              </span>
              {localImages.length !== localAudios.length &&
                localImages.length > 0 &&
                localAudios.length > 0 && (
                  <span className="text-accent"> (extra files will not be used)</span>
                )}
            </p>
          )}
        </div>
      </Modal>

      {/* ── Edit item modal ─────────────────────────────────────── */}
      <Modal
        isOpen={!!editingItem}
        // Closing the editor any way (click outside, Esc, ✕) keeps the changes.
        onClose={commitEdit}
        title={editingItem?.audioName || ''}
        size="lg"
        headerAction={
          editingItem && editForm ? (
            <Button
              variant="accent"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                commitEdit();
              }}
            >
              Save
            </Button>
          ) : undefined
        }
      >
        {editingItem && editForm && (
          <div className="space-y-4">
            {editingItem.error && (
              <div className="p-3 bg-inset rounded-control space-y-1.5 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-accent">
                  <svg className="w-4 h-4 text-accent shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <span>Previous Upload Failure:</span>
                </div>
                <p className="text-white leading-relaxed tabular-nums font-medium text-xs bg-surface border border-line p-2 rounded-control break-words">
                  {editingItem.error}
                </p>
              </div>
            )}

            {/* Template selector */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-white">Template</label>
              <select
                value={editForm.selectedTemplateId || ''}
                onChange={(e) => {
                  const id = e.target.value;
                  const patch: Partial<EditForm> = { selectedTemplateId: id || null };
                  if (id) {
                    const tmpl = templates.find((t) => t.id === id);
                    if (tmpl) {
                      const parsed = parseFilename(editingItem.audioName, smartTagsConfig);
                      patch.title = applySmartTags(tmpl.title, parsed);
                      patch.description = applySmartTags(tmpl.description, parsed);
                      patch.tags = applySmartTagsToTags(tmpl.tags, parsed);
                    }
                  }
                  setEditForm((prev) => (prev ? { ...prev, ...patch } : prev));
                }}
                className="w-full px-3.5 py-2.5 bg-surface border border-line rounded-control text-white font-medium focus:outline-none text-sm"
              >
                <option value="">No template</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {editForm.selectedTemplateId && (
              <div className="flex items-center gap-2.5 p-3 bg-accent/10 border border-accent/25 rounded-control text-xs text-white">
                <span className="text-sm">✨</span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-white">Smart Tags applied</p>
                  <p className="text-xs text-muted truncate">
                    Fields filled from <span className="tabular-nums font-medium text-white">{editingItem.audioName}</span>
                  </p>
                </div>
              </div>
            )}

            {/* Save as template */}
            {!showSaveTemplate ? (
              <button
                type="button"
                onClick={() => {
                  setShowSaveTemplate(true);
                  setSaveTemplateName('');
                }}
                className="text-xs font-medium text-muted hover:text-accent transition-colors flex items-center gap-1 cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path d="M12 4.5v15m7.5-7.5h-15" />
                </svg>
                Save as template
              </button>
            ) : (
              <div className="flex items-center gap-2 p-3 bg-inset rounded-control">
                <Input
                  label=""
                  placeholder="Template name..."
                  value={saveTemplateName}
                  onChange={(e) => setSaveTemplateName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && saveTemplateName.trim()) {
                      saveAsTemplate();
                    }
                    if (e.key === 'Escape') setShowSaveTemplate(false);
                  }}
                  autoFocus
                />
                <Button
                  variant="accent"
                  size="sm"
                  disabled={!saveTemplateName.trim()}
                  onClick={() => {
                    if (saveTemplateName.trim()) {
                      saveAsTemplate();
                    }
                  }}
                >
                  Save
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setShowSaveTemplate(false)}>
                  Cancel
                </Button>
              </div>
            )}

            <div>
              <Input
                ref={editTitleInputRef}
                label="Title"
                value={editForm.title}
                onChange={(e) => {
                  setEditForm((prev) => (prev ? { ...prev, title: e.target.value } : prev));
                  editTitleSelectionRef.current = {
                    start: e.target.selectionStart ?? e.target.value.length,
                    end: e.target.selectionEnd ?? e.target.value.length,
                  };
                }}
                onSelect={(e) => {
                  const target = e.currentTarget;
                  editTitleSelectionRef.current = {
                    start: target.selectionStart ?? target.value.length,
                    end: target.selectionEnd ?? target.value.length,
                  };
                }}
                onClick={(e) => {
                  const target = e.currentTarget;
                  editTitleSelectionRef.current = {
                    start: target.selectionStart ?? target.value.length,
                    end: target.selectionEnd ?? target.value.length,
                  };
                }}
                onKeyUp={(e) => {
                  const target = e.currentTarget;
                  editTitleSelectionRef.current = {
                    start: target.selectionStart ?? target.value.length,
                    end: target.selectionEnd ?? target.value.length,
                  };
                }}
              />
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <span className="text-xs text-muted font-medium mr-1">Insert tag:</span>
                {['{beatname}', '{bpm}', '{key}', '{detune}', '{yourname}', '{coprod1}', '{coprod2}', '{producers}'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertEditTitleTag(t)}
                    className="px-2 py-0.5 rounded-control text-xs font-medium bg-inset hover:bg-accent text-white hover:text-ink border border-line transition-colors cursor-pointer hover:border-white"
                  >
                    +{t}
                  </button>
                ))}
              </div>
              {/[<>]/.test(editForm.title) && (
                <p className="text-xs font-medium text-accent mt-1">
                  ⚠️ YouTube strictly forbids &apos;&lt;&apos; and &apos;&gt;&apos; characters in the title.
                </p>
              )}
            </div>

            <div>
              <Textarea
                ref={editDescInputRef}
                label="Description"
                value={editForm.description}
                onChange={(e) => {
                  setEditForm((prev) => (prev ? { ...prev, description: e.target.value } : prev));
                  editDescSelectionRef.current = {
                    start: e.target.selectionStart ?? e.target.value.length,
                    end: e.target.selectionEnd ?? e.target.value.length,
                  };
                }}
                onSelect={(e) => {
                  const target = e.currentTarget;
                  editDescSelectionRef.current = {
                    start: target.selectionStart ?? target.value.length,
                    end: target.selectionEnd ?? target.value.length,
                  };
                }}
                onClick={(e) => {
                  const target = e.currentTarget;
                  editDescSelectionRef.current = {
                    start: target.selectionStart ?? target.value.length,
                    end: target.selectionEnd ?? target.value.length,
                  };
                }}
                onKeyUp={(e) => {
                  const target = e.currentTarget;
                  editDescSelectionRef.current = {
                    start: target.selectionStart ?? target.value.length,
                    end: target.selectionEnd ?? target.value.length,
                  };
                }}
                rows={10}
              />
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <span className="text-xs text-muted font-medium mr-1">Insert tag:</span>
                {['{beatname}', '{bpm}', '{key}', '{detune}', '{yourname}', '{coprod1}', '{coprod2}', '{producers}'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertEditDescTag(t)}
                    className="px-2 py-0.5 rounded-control text-xs font-medium bg-inset hover:bg-accent text-white hover:text-ink border border-line transition-colors cursor-pointer hover:border-white"
                  >
                    +{t}
                  </button>
                ))}
              </div>
              {/[<>]/.test(editForm.description) && (
                <p className="text-xs font-medium text-accent mt-1">
                  ⚠️ YouTube strictly forbids &apos;&lt;&apos; and &apos;&gt;&apos; characters in description.
                </p>
              )}
            </div>

            <TagInput
              label="Tags"
              tags={editForm.tags}
              onChange={(tags) =>
                setEditForm((prev) => (prev ? { ...prev, tags } : prev))
              }
            />

            {/* Visibility */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-white">Visibility</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['private', 'unlisted', 'public'] as const).map((vis) => (
                  <button
                    key={vis}
                    type="button"
                    onClick={() =>
                      setEditForm((prev) => (prev ? { ...prev, visibility: vis } : prev))
                    }
                    className={`px-4 py-2.5 rounded-full text-sm font-medium border border-line capitalize transition-all cursor-pointer  hover:border-white ${
                      editForm.visibility === vis
                        ? 'bg-white text-ink '
                        : 'bg-surface text-white hover:bg-inset'
                    }`}
                  >
                    {vis}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const dates = getNextAvailableDates(
                      frequency,
                      lastUploadDate,
                      1,
                      scheduledHour,
                      scheduledMinute,
                      [],
                      timezone,
                    );
                    setEditForm((prev) =>
                      prev
                        ? {
                            ...prev,
                            visibility: 'scheduled',
                            scheduledDate: prev.scheduledDate || dates[0] || '',
                          }
                        : prev,
                    );
                  }}
                  className={`px-4 py-2.5 rounded-control text-sm font-medium border border-line transition-all cursor-pointer  hover:border-white ${
                    editForm.visibility === 'scheduled'
                      ? 'bg-white text-ink '
                      : 'bg-surface text-white hover:bg-inset'
                  }`}
                >
                  Scheduled
                </button>
              </div>
            </div>

            {editForm.visibility === 'scheduled' && (
              <Input
                label={`Publish date & time (${timezoneCityName(timezone)})`}
                type="datetime-local"
                value={editForm.scheduledDate}
                onChange={(e) =>
                  setEditForm((prev) =>
                    prev ? { ...prev, scheduledDate: e.target.value } : prev,
                  )
                }
              />
            )}
          </div>
        )}
      </Modal>

      {/* Custom schedule modal */}
      <BulkScheduleModal
        isOpen={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        itemsCount={items.length}
        frequency={frequency}
        scheduledHour={scheduledHour}
        scheduledMinute={scheduledMinute}
        onApply={(dates) => {
          handleBulkScheduleCustom(dates);
          setScheduleModalOpen(false);
        }}
        onError={(message) => setBulkError?.(message)}
      />

      {/* Bulk Apply Template Modal */}
      <Modal
        isOpen={bulkTemplateModalOpen}
        onClose={() => setBulkTemplateModalOpen(false)}
        title="Apply Template to All Videos"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-xs font-normal text-muted leading-relaxed">
            Select a template to apply to all <strong className="text-white font-medium">{items.length}</strong> videos. Each video's title, description, and tags will automatically be parsed from its audio filename using your Smart Tags settings.
          </p>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-white">Choose Template</label>
            <select
              value={bulkSelectedTemplateId}
              onChange={(e) => setBulkSelectedTemplateId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-surface border border-line rounded-control text-white font-medium focus:outline-none text-sm"
            >
              <option value="">Select a template...</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {bulkSelectedTemplateId && items.length > 0 && (() => {
            const tmpl = templates.find((t) => t.id === bulkSelectedTemplateId);
            if (!tmpl) return null;
            const previewParsed = parseFilename(items[0].audioName, smartTagsConfig);
            const previewTitle = applySmartTags(tmpl.title, previewParsed);
            return (
              <div className="p-3 bg-inset rounded-control space-y-1.5 text-xs">
                <span className="text-xs font-medium text-muted tracking-wider block">
                  Live Preview for first video ({items[0].audioName}):
                </span>
                <p className="font-medium text-white truncate">{previewTitle}</p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {applySmartTagsToTags(tmpl.tags, previewParsed).slice(0, 4).map((tag, idx) => (
                    <span key={idx} className="px-2 py-0.5 bg-surface border border-line rounded-control text-xs text-white font-medium">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="flex justify-end gap-2 pt-2 border-t border-line">
            <Button variant="ghost" size="sm" onClick={() => setBulkTemplateModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="accent"
              size="sm"
              disabled={!bulkSelectedTemplateId}
              onClick={() => {
                const tmpl = templates.find((t) => t.id === bulkSelectedTemplateId);
                if (!tmpl) return;
                setItems((prev) =>
                  prev.map((it) => {
                    const parsed = parseFilename(it.audioName, smartTagsConfig);
                    return {
                      ...it,
                      selectedTemplateId: tmpl.id,
                      title: applySmartTags(tmpl.title, parsed),
                      description: applySmartTags(tmpl.description, parsed),
                      tags: applySmartTagsToTags(tmpl.tags, parsed),
                    };
                  })
                );
                setBulkTemplateModalOpen(false);
              }}
            >
              Apply to All ({items.length})
            </Button>
          </div>
        </div>
      </Modal>

      <PinterestFeedModal
        isOpen={showPinterestModal}
        onClose={() => setShowPinterestModal(false)}
        onAddFiles={(files) => {
          setLocalImages((prev) => [...prev, ...files]);
        }}
      />
    </div>
  );
}
