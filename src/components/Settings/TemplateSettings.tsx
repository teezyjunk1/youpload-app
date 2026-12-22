import { useState, useRef } from 'react';
import { useSettingsStore } from '../../store/settingsStore';
import type { Template } from '../../types';
import { Button } from '@youpload/shared/client/components/ui/Button';
import { Input } from '@youpload/shared/client/components/ui/Input';
import { Textarea } from '@youpload/shared/client/components/ui/Textarea';
import { TagInput } from '../ui/TagInput';
import { Modal } from '@youpload/shared/client/components/ui/Modal';
import { motion, AnimatePresence } from 'framer-motion';
import { addLog } from '@youpload/shared/client/store/logStore';
import { SmartTagsSettings } from '@youpload/shared/client/components/Settings/SmartTagsSettings';

const emptyTemplate = {
  name: '',
  title: '',
  description: '',
  tags: [] as string[],
};

type ExportEntry = Omit<Template, 'id'>;

function downloadJson(data: ExportEntry[], filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function TemplateSettings() {
  const { templates, channelTitle, addTemplate, updateTemplate, deleteTemplate } =
    useSettingsStore();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...emptyTemplate });
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const titleSelectionRef = useRef<{ start: number; end: number } | null>(null);

  const descInputRef = useRef<HTMLTextAreaElement>(null);
  const descSelectionRef = useRef<{ start: number; end: number } | null>(null);

  // Export
  const [exportOpen, setExportOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Import
  const fileRef = useRef<HTMLInputElement>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<'success' | 'error'>('error');

  const openAdd = () => {
    setEditingId(null);
    titleSelectionRef.current = null;
    descSelectionRef.current = null;
    setForm({ ...emptyTemplate });
    setModalOpen(true);
  };

  const openEdit = (t: Template) => {
    setEditingId(t.id);
    titleSelectionRef.current = null;
    descSelectionRef.current = null;
    setForm({ name: t.name, title: t.title, description: t.description, tags: [...t.tags] });
    setModalOpen(true);
  };

  const handleInsertTitleTag = (tag: string) => {
    const input = titleInputRef.current;
    const current = form.title || '';
    let start = current.length;
    let end = current.length;

    if (titleSelectionRef.current) {
      start = titleSelectionRef.current.start;
      end = titleSelectionRef.current.end;
    } else if (input && typeof input.selectionStart === 'number' && document.activeElement === input) {
      start = input.selectionStart;
      end = input.selectionEnd ?? input.selectionStart;
    }

    start = Math.max(0, Math.min(start, current.length));
    end = Math.max(start, Math.min(end, current.length));

    const next = current.slice(0, start) + tag + current.slice(end);
    const newPos = start + tag.length;
    titleSelectionRef.current = { start: newPos, end: newPos };
    setForm((prev) => ({ ...prev, title: next }));

    setTimeout(() => {
      if (input) {
        input.focus();
        input.setSelectionRange(newPos, newPos);
      }
    }, 0);
  };

  const handleInsertDescriptionTag = (tag: string) => {
    const textarea = descInputRef.current;
    const current = form.description || '';
    let start = current.length;
    let end = current.length;

    if (descSelectionRef.current) {
      start = descSelectionRef.current.start;
      end = descSelectionRef.current.end;
    } else if (textarea && typeof textarea.selectionStart === 'number' && document.activeElement === textarea) {
      start = textarea.selectionStart;
      end = textarea.selectionEnd ?? textarea.selectionStart;
    }

    start = Math.max(0, Math.min(start, current.length));
    end = Math.max(start, Math.min(end, current.length));

    const next = current.slice(0, start) + tag + current.slice(end);
    const newPos = start + tag.length;
    descSelectionRef.current = { start: newPos, end: newPos };
    setForm((prev) => ({ ...prev, description: next }));

    setTimeout(() => {
      if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(newPos, newPos);
      }
    }, 0);
  };

  const handleSave = () => {
    if (!form.name.trim()) return;
    if (editingId) {
      updateTemplate(editingId, form);
      addLog('template', `Template updated: ${form.name.trim()}`, channelTitle || 'Unknown', channelTitle || undefined, 'success');
    } else {
      addTemplate(form);
      addLog('template', `Template created: ${form.name.trim()}`, channelTitle || 'Unknown', channelTitle || undefined, 'success');
    }
    setModalOpen(false);
  };

  const handleDelete = (id: string) => {
    const template = templates.find((item) => item.id === id);
    deleteTemplate(id);
    addLog('template', `Template deleted: ${template?.name || id}`, channelTitle || 'Unknown', channelTitle || undefined, 'success');
    setDeleteConfirm(null);
  };

  const openExport = () => {
    setSelectedIds(new Set(templates.map((t) => t.id)));
    setExportOpen(true);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectAll = () => setSelectedIds(new Set(templates.map((t) => t.id)));
  const deselectAll = () => setSelectedIds(new Set());

  const handleExport = () => {
    const selected = templates
      .filter((t) => selectedIds.has(t.id))
      .map(({ id: _id, ...rest }) => rest);
    if (selected.length === 0) return;
    downloadJson(selected, `youpload-templates-${new Date().toISOString().slice(0, 10)}.json`);
    addLog('template', `Exported ${selected.length} template${selected.length === 1 ? '' : 's'}`, channelTitle || 'Unknown', channelTitle || undefined, 'success');
    setExportOpen(false);
  };

  const handleImport = () => {
    fileRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(reader.result as string);
        if (!Array.isArray(raw)) {
          setImportStatus('error');
          setImportMessage('Invalid file: expected an array of templates');
          return;
        }

        const validCandidates: Omit<Template, 'id'>[] = [];
        for (const item of raw) {
          if (
            item &&
            typeof item.name === 'string' &&
            item.name.trim() &&
            typeof item.title === 'string' &&
            typeof item.description === 'string' &&
            Array.isArray(item.tags)
          ) {
            validCandidates.push({
              name: item.name.trim(),
              title: item.title,
              description: item.description,
              tags: item.tags.filter((t: unknown): t is string => typeof t === 'string').slice(0, 50),
            });
          }
        }

        if (validCandidates.length === 0) {
          setImportStatus('error');
          setImportMessage('No valid templates found in file');
          return;
        }

        for (const item of validCandidates) {
          addTemplate(item);
        }

        addLog('template', `Imported ${validCandidates.length} template${validCandidates.length === 1 ? '' : 's'}`, channelTitle || 'Unknown', channelTitle || undefined, 'success');

        setImportStatus('success');
        setImportMessage(`Imported ${validCandidates.length} template${validCandidates.length > 1 ? 's' : ''}`);
      } catch {
        setImportStatus('error');
        setImportMessage('Failed to parse file');
      }
    };
    reader.readAsText(file);

    if (fileRef.current) fileRef.current.value = '';
  };

  const titleClass = "text-lg font-medium tracking-tight text-white";
  const descClass = "text-sm text-muted mt-0.5";
  const ghostPill =
    'px-4 py-2 rounded-control text-sm font-medium bg-white/[0.08] text-white hover:bg-white/[0.16] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
  const yellowPill =
    'inline-flex items-center gap-1.5 px-4 py-2 rounded-control text-sm font-medium bg-accent text-ink hover:bg-accent-hover active:scale-[0.98] transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100';

  return (
    <div className="space-y-10">
      {/* Smart Tags Configuration */}
      <SmartTagsSettings />

      <section className="space-y-5 pt-10 border-t border-line-soft">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h3 className={titleClass}>Templates</h3>
            <p className={descClass}>
              Pre-filled title, description and tags for your uploads. Each channel has its own.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileRef} type="file" accept=".json" onChange={handleFileChange} className="hidden" />
            <button type="button" onClick={handleImport} className={ghostPill}>
              Import
            </button>
            <button type="button" onClick={openExport} disabled={templates.length === 0} className={ghostPill}>
              Export
            </button>
            <button
              type="button"
              onClick={openAdd}
              className={yellowPill}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              New template
            </button>
          </div>
        </div>

        <AnimatePresence>
          {importMessage && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-control text-sm font-medium border ${
                importStatus === 'success' ? 'border-line-soft bg-inset text-white' : 'border-danger/40 bg-danger/10 text-white'
              }`}
            >
              <span>{importMessage}</span>
              <button
                type="button"
                onClick={() => setImportMessage(null)}
                aria-label="Dismiss"
                className="p-1 rounded-full text-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {templates.length === 0 ? (
          <div className="text-center py-12 px-4 border border-dashed border-line-soft rounded-card">
            <p className="text-white font-medium">No templates yet</p>
            <p className="text-muted text-sm mt-1">Create one to fill upload details in a click.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {templates.map((t) => (
              <div
                key={t.id}
                className="group p-4 bg-surface rounded-card border border-transparent hover:border-white transition-colors flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="font-medium text-white truncate">{t.name}</h4>
                    <p className="text-sm text-muted mt-0.5 line-clamp-2">{t.title || 'No title template'}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(t)}
                      className="px-3 py-1.5 rounded-control text-sm font-medium text-white border border-line-soft hover:border-white transition-colors cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirm(t.id)}
                      aria-label={`Delete ${t.name}`}
                      title="Delete"
                      className="p-1.5 rounded-full text-muted hover:text-danger hover:bg-danger/10 transition-colors cursor-pointer"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M8 6V4h8v2m1 0v14a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V6" />
                      </svg>
                    </button>
                  </div>
                </div>
                {t.tags.length > 0 && (
                  <div className="flex gap-1.5 flex-wrap">
                    {t.tags.slice(0, 8).map((tag, i) => (
                      <span key={i} className="px-2 py-0.5 bg-surface text-muted rounded-full text-xs font-medium">
                        {tag}
                      </span>
                    ))}
                    {t.tags.length > 8 && (
                      <span className="px-2 py-0.5 text-subtle text-xs font-medium">+{t.tags.length - 8}</span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add / Edit Template Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Template' : 'New Template'}
      >
        <div className="space-y-6">
          <Input
            label="Template Name"
            placeholder="e.g. Type Beat, Free Download, etc."
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />

          <div>
            <Input
              ref={titleInputRef}
              label="Default Title"
              placeholder="e.g. [FREE] {beatname} ({bpm} BPM) - prod. {producers}"
              value={form.title}
              onChange={(e) => {
                setForm({ ...form, title: e.target.value });
                titleSelectionRef.current = {
                  start: e.target.selectionStart ?? e.target.value.length,
                  end: e.target.selectionEnd ?? e.target.value.length,
                };
              }}
              onSelect={(e) => {
                const target = e.currentTarget;
                titleSelectionRef.current = {
                  start: target.selectionStart ?? target.value.length,
                  end: target.selectionEnd ?? target.value.length,
                };
              }}
              onClick={(e) => {
                const target = e.currentTarget;
                titleSelectionRef.current = {
                  start: target.selectionStart ?? target.value.length,
                  end: target.selectionEnd ?? target.value.length,
                };
              }}
              onKeyUp={(e) => {
                const target = e.currentTarget;
                titleSelectionRef.current = {
                  start: target.selectionStart ?? target.value.length,
                  end: target.selectionEnd ?? target.value.length,
                };
              }}
            />
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="text-xs text-subtle font-medium mr-1">Insert:</span>
              {['{beatname}', '{bpm}', '{key}', '{detune}', '{yourname}', '{coprod1}', '{coprod2}', '{producers}'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleInsertTitleTag(t)}
                  className="px-2 py-0.5 rounded-control text-xs font-mono font-medium bg-inset text-muted hover:text-accent border border-line-soft hover:border-accent/50 transition-colors cursor-pointer"
                >
                  +{t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <Textarea
              ref={descInputRef}
              label="Default Description"
              placeholder="e.g. Purchase link... BPM: {bpm} | Key: {key} | Produced by {producers}"
              value={form.description}
              onChange={(e) => {
                setForm({ ...form, description: e.target.value });
                descSelectionRef.current = {
                  start: e.target.selectionStart ?? e.target.value.length,
                  end: e.target.selectionEnd ?? e.target.value.length,
                };
              }}
              onSelect={(e) => {
                const target = e.currentTarget;
                descSelectionRef.current = {
                  start: target.selectionStart ?? target.value.length,
                  end: target.selectionEnd ?? target.value.length,
                };
              }}
              onClick={(e) => {
                const target = e.currentTarget;
                descSelectionRef.current = {
                  start: target.selectionStart ?? target.value.length,
                  end: target.selectionEnd ?? target.value.length,
                };
              }}
              onKeyUp={(e) => {
                const target = e.currentTarget;
                descSelectionRef.current = {
                  start: target.selectionStart ?? target.value.length,
                  end: target.selectionEnd ?? target.value.length,
                };
              }}
              rows={6}
            />
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="text-xs text-subtle font-medium mr-1">Insert:</span>
              {['{beatname}', '{bpm}', '{key}', '{detune}', '{yourname}', '{coprod1}', '{coprod2}', '{producers}'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleInsertDescriptionTag(t)}
                  className="px-2 py-0.5 rounded-control text-xs font-mono font-medium bg-inset text-muted hover:text-accent border border-line-soft hover:border-accent/50 transition-colors cursor-pointer"
                >
                  +{t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <TagInput
              label="Default Tags"
              tags={form.tags}
              onChange={(tags) => setForm({ ...form, tags })}
            />
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="text-xs text-subtle font-medium mr-1">Insert:</span>
              {['{beatname}', '{beatname} type beat', '{bpm} bpm', '{key}', '{detune}', '{yourname}', '{coprod1}', '{coprod2}'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    if (!form.tags.includes(t)) {
                      setForm((prev) => ({ ...prev, tags: [...prev.tags, t] }));
                    }
                  }}
                  className="px-2 py-0.5 rounded-control text-xs font-mono font-medium bg-inset text-muted hover:text-accent border border-line-soft hover:border-accent/50 transition-colors cursor-pointer"
                >
                  +{t}
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-4 border-t border-line-soft">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="accent" onClick={handleSave} disabled={!form.name.trim()}>
              Save template
            </Button>
          </div>
        </div>
      </Modal>

      {/* Export Modal */}
      <Modal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export Templates"
        size="md"
      >
        <div className="space-y-6">
          <div className="flex gap-3">
            <Button variant="secondary" size="sm" onClick={selectAll}>
              Select all
            </Button>
            <Button variant="secondary" size="sm" onClick={deselectAll}>
              Deselect all
            </Button>
          </div>

          <div className="max-h-[50vh] overflow-y-auto space-y-2 pr-2 custom-scrollbar">
            {templates.map((t) => (
              <label
                key={t.id}
                className="flex items-center gap-3 p-3 bg-inset text-white border border-line-soft hover:border-white rounded-control cursor-pointer transition-colors"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.has(t.id)}
                  onChange={() => toggleSelect(t.id)}
                  className="w-5 h-5 rounded border border-line bg-surface accent-accent"
                />
                <div className="min-w-0">
                  <span className="text-sm font-medium tracking-wide">{t.name}</span>
                  <span className="text-xs text-muted truncate block mt-0.5">
                    {t.title?.slice(0, 60)}{t.title && t.title.length > 60 ? '…' : ''}
                  </span>
                </div>
              </label>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-line-soft">
            <Button variant="ghost" onClick={() => setExportOpen(false)}>
              Cancel
            </Button>
            <Button variant="accent" onClick={handleExport} disabled={selectedIds.size === 0}>
              Export selected ({selectedIds.size})
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        title="Delete Template"
        size="sm"
      >
        <div className="space-y-6">
          <p className="text-sm font-normal text-muted">
            Are you sure you want to delete this template? This action cannot be
            undone.
          </p>
          <div className="flex justify-end gap-2 pt-4 border-t border-line-soft">
            <Button variant="ghost" onClick={() => setDeleteConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => deleteConfirm && handleDelete(deleteConfirm)}
            >
              Delete
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
