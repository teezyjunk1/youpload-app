import { useState } from 'react';
import { Button } from '@youpload/shared/client/components/ui/Button';
import { Modal } from '@youpload/shared/client/components/ui/Modal';
import { Input } from '@youpload/shared/client/components/ui/Input';
import { Textarea } from '@youpload/shared/client/components/ui/Textarea';
import { TagInput } from '../../ui/TagInput';
import { formatScheduleDate } from '@youpload/shared/client/components/Upload/BulkReport';
import type { BulkVideoItem } from '@youpload/shared/client/components/Upload/BulkReport';
import type { Visibility } from '../../../types';
import { useSettingsStore } from '../../../store/settingsStore';
import { timezoneCityName } from '@youpload/shared/client/components/Settings/TimezonePicker';
import { tomorrowWallTime, toMs } from '@youpload/shared/client/utils/zonedTime';

interface DonePhaseProps {
  items: BulkVideoItem[];
  bulkError?: string | null;
  successCount: number;
  failedCount: number;
  scheduledCount: number;
  reportCopied: boolean;
  handleRetryFailed: () => void;
  handleRetryItem: (id: string, updatedPatch?: Partial<BulkVideoItem>) => void;
  handleCopyReport: () => void;
  handleReset: () => void;
  onBackToEdit: () => void;
  onUpdateItem?: (id: string, patch: Partial<BulkVideoItem>) => void;
}

interface EditFormState {
  title: string;
  description: string;
  tags: string[];
  visibility: Visibility;
  scheduledDate: string;
}

export function DonePhase({
  items,
  bulkError,
  successCount,
  failedCount,
  scheduledCount,
  reportCopied,
  handleRetryFailed,
  handleRetryItem,
  handleCopyReport,
  handleReset,
  onBackToEdit,
  onUpdateItem,
}: DonePhaseProps) {
  const timezone = useSettingsStore((state) => state.timezone);
  const [editingItem, setEditingItem] = useState<BulkVideoItem | null>(null);
  const [editForm, setEditForm] = useState<EditFormState | null>(null);

  const openEditor = (item: BulkVideoItem) => {
    setEditingItem(item);
    setEditForm({
      title: item.title,
      description: item.description,
      tags: [...item.tags],
      visibility: item.visibility,
      scheduledDate: item.scheduledDate,
    });
  };

  const closeEditor = () => {
    setEditingItem(null);
    setEditForm(null);
  };

  const handleSaveOnly = () => {
    if (!editingItem || !editForm) return;
    const patch = { ...editForm, error: null, uploadStatus: 'Ready to retry' };
    onUpdateItem?.(editingItem.id, patch);
    closeEditor();
  };

  const handleSaveAndRetry = () => {
    if (!editingItem || !editForm) return;
    const patch = { ...editForm, error: null };
    onUpdateItem?.(editingItem.id, patch);
    handleRetryItem(editingItem.id, patch);
    closeEditor();
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5 py-4 animate-slide-up">
      <div className="text-center space-y-4">
        <div
          className={`w-14 h-14 mx-auto rounded-full flex items-center justify-center ${
            failedCount > 0 ? 'bg-accent' : 'bg-block-mint'
          }`}
        >
          <svg
            className="w-7 h-7 text-ink"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            {failedCount > 0 ? (
              <path d="M12 9v3.75m0 3.75h.008M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            ) : (
              <path d="M4.5 12.75l6 6 9-13.5" />
            )}
          </svg>
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-medium tracking-tight text-white">
            {failedCount > 0 ? 'Some uploads need attention' : 'All done'}
          </h2>
          <p className="text-muted text-sm font-normal">
            {successCount} uploaded, {failedCount} failed
          </p>
        </div>
      </div>

      {bulkError && (
        <div className="p-4 bg-inset border border-accent/40 rounded-control text-sm text-white font-normal">
          {bulkError}
        </div>
      )}

      <div className="grid grid-cols-3 divide-x divide-line-soft rounded-card bg-inset py-3 text-center">
        <div>
          <p className="text-xl font-medium text-white tabular-nums">{successCount}</p>
          <p className="text-xs text-muted font-normal">uploaded</p>
        </div>
        <div>
          <p className={`text-xl font-medium tabular-nums ${failedCount > 0 ? 'text-accent' : 'text-white'}`}>{failedCount}</p>
          <p className="text-xs text-muted font-normal">failed / pending</p>
        </div>
        <div>
          <p className="text-xl font-medium text-white tabular-nums">{scheduledCount}</p>
          <p className="text-xs text-muted font-normal">scheduled</p>
        </div>
      </div>

      <div className="space-y-2">
        {items.map((item) => (
          <div
            key={item.id}
            className="cv-auto px-4 py-3 bg-surface border border-line-soft rounded-card"
          >
            <div className="flex items-center gap-3">
              <span
                aria-label={item.publishedVideoUrl ? 'Uploaded' : 'Failed'}
                title={item.publishedVideoUrl ? 'Uploaded' : 'Failed'}
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-medium text-ink ${
                  item.publishedVideoUrl ? 'bg-block-mint' : 'bg-accent'
                }`}
              >
                {item.publishedVideoUrl ? '✓' : '!'}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-white truncate">
                  {item.title || item.audioName}
                </p>
                <p className="text-xs font-normal text-muted truncate mt-0.5">
                  {item.audioName}
                </p>
                {item.visibility === 'scheduled' && item.scheduledDate && (
                  <p className="text-xs text-muted mt-0.5 font-normal">
                    Scheduled · <span className="text-white">{formatScheduleDate(item.scheduledDate)}</span>
                  </p>
                )}
                {item.error && !item.publishedVideoUrl && (
                  <div className="mt-2.5 p-2.5 bg-inset rounded-control text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-medium text-accent">
                      <svg className="w-3.5 h-3.5 text-accent shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <span>YouTube Error Reason:</span>
                    </div>
                    <p className="text-white font-medium break-words leading-relaxed">{item.error}</p>
                  </div>
                )}
              </div>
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
                    className="flex h-8 items-center justify-center gap-1.5 rounded-control border border-line bg-transparent px-3 text-sm font-medium text-white hover:bg-white hover:text-ink hover:border-white transition-colors cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.5V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                    </svg>
                    Save MP4
                  </button>
                )}
                {!item.publishedVideoUrl && (
                  <>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => openEditor(item)}
                    >
                      Fix details
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleRetryItem(item.id)}
                    >
                      Retry
                    </Button>
                  </>
                )}
                {item.publishedVideoUrl && (
                  <a
                    href={item.publishedVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-8 items-center justify-center gap-1.5 rounded-control border border-line bg-transparent px-3 text-sm font-medium text-white hover:bg-white hover:text-ink hover:border-white transition-colors cursor-pointer"
                  >
                    View on YouTube ↗
                  </a>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        {failedCount > 0 && (
          <>
            <Button onClick={handleRetryFailed}>Retry All Failed</Button>
            <Button variant="ghost" onClick={onBackToEdit}>
              Back to details
            </Button>
          </>
        )}
        <Button variant="secondary" onClick={handleCopyReport}>
          {reportCopied ? 'Copied' : 'Copy Report'}
        </Button>
        <Button variant={failedCount > 0 ? 'ghost' : 'primary'} onClick={handleReset}>
          Upload more
        </Button>
      </div>

      {/* ── In-place Editor Modal for Failed Upload ── */}
      {editingItem && editForm && (
        <Modal
          isOpen={true}
          onClose={closeEditor}
          title={editingItem.audioName}
          size="lg"
        >
          <div className="space-y-4">
            {/* Error banner with diagnostic explanation */}
            {editingItem.error && (
              <div className="p-3 bg-inset rounded-control space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-accent">
                  <svg className="w-4 h-4 text-accent shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <span>Why YouTube rejected this video:</span>
                </div>
                <p className="text-white leading-relaxed tabular-nums font-medium text-xs bg-surface border border-line p-2 rounded-control">
                  {editingItem.error}
                </p>

                {/* Quick Auto-Fix Actions */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {(/[<>]/.test(editForm.title) ||
                    /[<>]/.test(editForm.description) ||
                    editForm.tags.some((t) => /[<>]/.test(t))) && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditForm((prev) =>
                          prev
                            ? {
                                ...prev,
                                title: prev.title.replace(/[<>]/g, ''),
                                description: prev.description.replace(/[<>]/g, ''),
                                tags: prev.tags
                                  .map((t) => t.replace(/[<>]/g, '').trim())
                                  .filter(Boolean),
                              }
                            : prev,
                        );
                      }}
                      className="px-2.5 py-1 bg-accent text-ink border border-ink rounded-control text-xs font-medium btn-lift transition-all cursor-pointer"
                    >
                      ⚡ Auto-remove &apos;&lt;&apos; and &apos;&gt;&apos;
                    </button>
                  )}

                  {editForm.tags.join(',').length > 500 && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditForm((prev) => {
                          if (!prev) return prev;
                          const trimmed = [...prev.tags];
                          while (trimmed.length > 0 && trimmed.join(',').length > 500) {
                            trimmed.pop();
                          }
                          return { ...prev, tags: trimmed };
                        });
                      }}
                      className="px-2.5 py-1 bg-accent text-ink border border-ink rounded-control text-xs font-medium btn-lift transition-all cursor-pointer"
                    >
                      ⚡ Trim tags to fit 500 chars
                    </button>
                  )}

                  {editForm.visibility === 'scheduled' &&
                    editForm.scheduledDate &&
                    toMs(editForm.scheduledDate, timezone) <= Date.now() && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditForm((prev) => (prev ? { ...prev, scheduledDate: tomorrowWallTime(timezone) } : prev));
                        }}
                        className="px-2.5 py-1 bg-accent text-ink border border-ink rounded-control text-xs font-medium btn-lift transition-all cursor-pointer"
                      >
                        ⚡ Set schedule date to tomorrow
                      </button>
                    )}
                </div>
              </div>
            )}

            {/* Title */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-white">
                  Video Title
                </label>
                <span
                  className={`text-xs font-medium ${
                    editForm.title.length > 100 || /[<>]/.test(editForm.title)
                      ? 'text-accent font-medium'
                      : 'text-muted'
                  }`}
                >
                  {editForm.title.length}/100 chars
                </span>
              </div>
              <Input
                value={editForm.title}
                onChange={(e) =>
                  setEditForm((prev) => (prev ? { ...prev, title: e.target.value } : prev))
                }
                placeholder="Title..."
              />
              {/[<>]/.test(editForm.title) && (
                <p className="text-xs font-medium text-accent">
                  ⚠️ YouTube strictly forbids &apos;&lt;&apos; and &apos;&gt;&apos; characters in the title.
                </p>
              )}
            </div>

            {/* Description */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-white">
                  Description
                </label>
                <span
                  className={`text-xs font-medium ${
                    editForm.description.length > 5000 || /[<>]/.test(editForm.description)
                      ? 'text-accent font-medium'
                      : 'text-muted'
                  }`}
                >
                  {editForm.description.length}/5000 chars
                </span>
              </div>
              <Textarea
                value={editForm.description}
                onChange={(e) =>
                  setEditForm((prev) =>
                    prev ? { ...prev, description: e.target.value } : prev,
                  )
                }
                placeholder="Description..."
              />
              {/[<>]/.test(editForm.description) && (
                <p className="text-xs font-medium text-accent">
                  ⚠️ YouTube strictly forbids &apos;&lt;&apos; and &apos;&gt;&apos; characters in description.
                </p>
              )}
            </div>

            {/* Tags */}
            <div className="space-y-1">
              <TagInput
                label="Tags"
                tags={editForm.tags}
                onChange={(tags) =>
                  setEditForm((prev) => (prev ? { ...prev, tags } : prev))
                }
              />
            </div>

            {/* Visibility & Schedule */}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-white">
                Visibility
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['private', 'unlisted', 'public'] as const).map((vis) => (
                  <button
                    key={vis}
                    type="button"
                    onClick={() =>
                      setEditForm((prev) => (prev ? { ...prev, visibility: vis } : prev))
                    }
                    className={`px-4 py-2.5 rounded-control text-sm font-medium border border-line capitalize transition-all cursor-pointer  hover:border-white ${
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
                    setEditForm((prev) =>
                      prev
                        ? {
                            ...prev,
                            visibility: 'scheduled',
                            scheduledDate: prev.scheduledDate || tomorrowWallTime(timezone),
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
              <div className="space-y-1">
                <Input
                  label={`Publish Date & Time (${timezoneCityName(timezone)})`}
                  type="datetime-local"
                  value={editForm.scheduledDate}
                  onChange={(e) =>
                    setEditForm((prev) =>
                      prev ? { ...prev, scheduledDate: e.target.value } : prev,
                    )
                  }
                />
                {editForm.scheduledDate &&
                  toMs(editForm.scheduledDate, timezone) <= Date.now() && (
                    <p className="text-xs font-medium text-accent">
                      ⚠️ Scheduled date must be in the future.
                    </p>
                  )}
              </div>
            )}

            {/* Footer actions */}
            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <Button variant="ghost" size="sm" onClick={closeEditor}>
                Cancel
              </Button>
              <Button variant="secondary" size="sm" onClick={handleSaveOnly}>
                Save Changes
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!editForm.title.trim()}
                onClick={handleSaveAndRetry}
              >
                Save &amp; Retry Upload
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
