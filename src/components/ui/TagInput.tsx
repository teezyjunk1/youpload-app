import React, { useState, useRef, useEffect, useId } from 'react';
import { fetchTagPool, buildGenerationFromPool, MAX_TAGS_LENGTH } from '../../utils/tagGenerator';

interface TagInputProps {
  tags: string[];
  onChange: (tags: string[]) => void;
  label?: string;
}

const MAX_TOTAL_LENGTH = MAX_TAGS_LENGTH;

export function TagInput({ tags, onChange, label }: TagInputProps) {
  const [input, setInput] = useState('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingText, setEditingText] = useState('');
  const editInputRef = useRef<HTMLInputElement>(null);
  const promptInputRef = useRef<HTMLInputElement>(null);
  const generatedId = useId();

  // Copy feedback state
  const [copied, setCopied] = useState(false);

  // Tag Generator state
  const [isPromptOpen, setIsPromptOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [tagPool, setTagPool] = useState<string[]>([]);
  const [generations, setGenerations] = useState<string[][]>([]);
  const [currentGenIndex, setCurrentGenIndex] = useState<number>(-1);
  const [genSeedCount, setGenSeedCount] = useState<number>(0);

  const totalLength = tags.join(',').length;

  useEffect(() => {
    if (editingIndex !== null && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingIndex]);

  useEffect(() => {
    if (isPromptOpen && promptInputRef.current) {
      promptInputRef.current.focus();
      promptInputRef.current.select();
    }
  }, [isPromptOpen]);

  const addTag = (value: string) => {
    const trimmed = value.replace(/[<>]/g, '').trim().toLowerCase();
    if (trimmed && !tags.includes(trimmed)) {
      const newTags = [...tags, trimmed];
      const newLength = newTags.join(',').length;
      if (newLength <= MAX_TOTAL_LENGTH) {
        onChange(newTags);
      }
    }
    setInput('');
  };

  const removeTag = (index: number) => {
    onChange(tags.filter((_, i) => i !== index));
  };

  const startEdit = (index: number) => {
    setEditingIndex(index);
    setEditingText(tags[index]);
  };

  const commitEdit = () => {
    if (editingIndex === null) return;
    const trimmed = editingText.replace(/[<>]/g, '').trim().toLowerCase();
    const newTags = [...tags];
    if (trimmed && trimmed !== tags[editingIndex] && !tags.includes(trimmed)) {
      newTags[editingIndex] = trimmed;
      const newLength = newTags.join(',').length;
      if (newLength <= MAX_TOTAL_LENGTH) {
        onChange(newTags);
      }
    } else if (!trimmed) {
      // Empty edit → remove tag
      newTags.splice(editingIndex, 1);
      onChange(newTags);
    }
    setEditingIndex(null);
    setEditingText('');
  };

  const handleEditKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitEdit();
    } else if (e.key === 'Escape') {
      setEditingIndex(null);
      setEditingText('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(input);
    } else if (e.key === 'Backspace' && !input && tags.length > 0 && editingIndex === null) {
      removeTag(tags.length - 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text');
    let newTags = pasted
      .split(/[,;\n]+/)
      .map((t) => t.replace(/[<>]/g, '').trim().toLowerCase())
      .filter((t) => t && !tags.includes(t));
    newTags = Array.from(new Set(newTags));
    if (newTags.length) {
      const candidate = [...tags, ...newTags];
      const newLength = candidate.join(',').length;
      if (newLength <= MAX_TOTAL_LENGTH) {
        onChange(candidate);
      } else {
        // Add as many as fit
        const limited: string[] = [...tags];
        for (const t of newTags) {
          const trial = [...limited, t];
          if (trial.join(',').length <= MAX_TOTAL_LENGTH) {
            limited.push(t);
          } else {
            break;
          }
        }
        if (limited.length > tags.length) onChange(limited);
      }
    }
  };

  const clearAll = () => {
    onChange([]);
  };

  const copyAll = async () => {
    if (!tags.length) return;
    try {
      const text = tags.join(', ');
      if (typeof window !== 'undefined' && window.electronAPI?.clipboardWriteText) {
        await window.electronAPI.clipboardWriteText(text);
      } else {
        await navigator.clipboard.writeText(text);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = tags.join(', ');
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (err) {
        console.error('[TagInput] Failed to copy tags:', err);
      }
    }
  };

  // Tag generator triggers
  const handleGenerate = async () => {
    const q = searchQuery.trim();
    if (!q || isGenerating) return;

    setIsGenerating(true);
    try {
      const pool = await fetchTagPool(q);
      setTagPool(pool);
      setActiveQuery(q);

      // Gen 1 (seed 0)
      const gen1 = buildGenerationFromPool(pool, 0);
      setGenerations([gen1]);
      setCurrentGenIndex(0);
      setGenSeedCount(1);
      onChange(gen1);
      setIsPromptOpen(false);
    } catch (err) {
      console.error('[TagInput] Error generating tags:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRegenerate = async () => {
    if (isGenerating || !activeQuery || generations.length >= 3) return;
    setIsGenerating(true);

    try {
      let pool = tagPool;
      if (!pool || pool.length === 0) {
        pool = await fetchTagPool(activeQuery);
        setTagPool(pool);
      }

      // 3 fixed seeds: 0 = Gen 1, 1 = Gen 2, 2 = Gen 3
      const nextSeed = generations.length;
      const nextGen = buildGenerationFromPool(pool, nextSeed);

      if (generations.length < 3) {
        const updated = [...generations, nextGen];
        setGenerations(updated);
        setCurrentGenIndex(updated.length - 1);
        onChange(nextGen);
      }
    } catch (err) {
      console.error('[TagInput] Error regenerating tags:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const goToGeneration = (index: number) => {
    if (index < 0 || index >= generations.length) return;
    setCurrentGenIndex(index);
    onChange(generations[index]);
  };

  const closeGenerator = () => {
    setGenerations([]);
    setCurrentGenIndex(-1);
    setActiveQuery('');
    setTagPool([]);
  };

  return (
    <div className="space-y-1.5 font-sans">
      {label && (
        <div className="flex items-center justify-between">
          <label htmlFor={`${generatedId}-input`} className="block text-xs font-medium tracking-tight text-white">
            {label}
            <span className="text-muted ml-1.5 text-xs font-normal">
              (press enter or comma to add)
            </span>
          </label>
          <span className={`text-xs tabular-nums font-medium ${totalLength > MAX_TOTAL_LENGTH * 0.9 ? 'text-accent' : 'text-muted'}`}>
            {totalLength}/{MAX_TOTAL_LENGTH}
          </span>
        </div>
      )}

      {/* Tags container */}
      <div className="flex flex-wrap gap-1.5 p-2.5 bg-surface border border-line rounded-card min-h-[48px] focus-within:border-accent transition-all duration-150">
        {tags.map((tag, i) =>
          editingIndex === i ? (
            <input
              key={i}
              ref={editInputRef}
              value={editingText}
              onChange={(e) => setEditingText(e.target.value)}
              onKeyDown={handleEditKeyDown}
              onBlur={commitEdit}
              className="inline-flex items-center px-3 py-1 bg-inset border border-accent text-white rounded-full text-xs font-medium outline-none min-w-[80px]"
              style={{ width: `${Math.max(editingText.length * 10 + 40, 80)}px` }}
            />
          ) : (
            <span
              key={i}
              onClick={() => startEdit(i)}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-accent hover:bg-accent-hover border border-ink text-ink rounded-control text-sm font-medium cursor-pointer transition-all select-none group/tag btn-lift"
              title="Click to edit"
            >
              <span>{tag}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeTag(i);
                }}
                aria-label={`Remove ${tag}`}
                className="text-ink/70 hover:text-accent transition-colors ml-0.5 text-xs font-medium cursor-pointer"
              >
                &#10005;
              </button>
            </span>
          )
        )}
        <input
          id={`${generatedId}-input`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          maxLength={Math.max(MAX_TOTAL_LENGTH - totalLength, 0)}
          placeholder={tags.length === 0 ? 'Add tags...' : ''}
          className="flex-1 min-w-[140px] bg-transparent border-none outline-none text-white placeholder:text-muted/60 text-sm py-0.5 font-normal"
        />
      </div>

      {/* Action Row: Generate tags (left) | Copy all tags + Clear all tags (right) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsPromptOpen((prev) => !prev);
              if (!searchQuery && activeQuery) {
                setSearchQuery(activeQuery);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1 text-sm font-medium rounded-control transition-all cursor-pointer border border-line  hover:border-white ${
              isPromptOpen
                ? 'bg-white text-ink'
                : 'bg-surface hover:bg-raised text-white'
            }`}
          >
            <svg className="w-3.5 h-3.5 text-accent" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
            </svg>
            <span>Generate tags</span>
          </button>
        </div>

        {tags.length > 0 && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={copyAll}
              className="text-xs text-white hover:text-accent transition-colors flex items-center gap-1.5 cursor-pointer font-medium"
              title="Copy all tags comma-separated"
            >
              {copied ? (
                <>
                  <svg className="w-3.5 h-3.5 text-white shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-ink bg-white px-2 py-0.5 rounded-full border border-white font-medium">Copied!</span>
                </>
              ) : (
                <>
                  <svg className="w-3.5 h-3.5 text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" />
                  </svg>
                  <span>Copy all tags</span>
                </>
              )}
            </button>
            <span className="text-white/40 select-none">•</span>
            <button
              type="button"
              onClick={clearAll}
              className="text-xs text-muted hover:text-accent transition-colors cursor-pointer font-medium"
            >
              Clear all tags
            </button>
          </div>
        )}
      </div>

      {/* Query Prompt Card */}
      {isPromptOpen && (
        <div className="p-3.5 bg-inset rounded-control space-y-2.5 animate-in fade-in duration-150">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-medium text-white">
              <svg className="w-3.5 h-3.5 text-accent" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
              </svg>
              <span>Search query for tags</span>
              <span className="text-xs text-muted font-normal hidden sm:inline">(YouTube suggest, max 450 chars)</span>
            </div>
            <button
              type="button"
              onClick={() => setIsPromptOpen(false)}
              className="text-white hover:text-accent font-medium text-xs px-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="flex gap-2">
            <input
              ref={promptInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleGenerate();
                } else if (e.key === 'Escape') {
                  setIsPromptOpen(false);
                }
              }}
              placeholder="e.g. rexv2 + maajins type beat"
              className="flex-1 bg-surface border border-line rounded-control px-3 py-1.5 text-xs text-white placeholder:text-muted/60 focus:outline-none focus:border-accent transition-colors"
            />
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating || !searchQuery.trim()}
              className="px-3.5 py-1.5 bg-accent hover:bg-accent-hover disabled:opacity-50 text-ink text-sm font-medium rounded-control border border-ink btn-lift transition-all flex items-center gap-1.5 shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              {isGenerating ? (
                <>
                  <svg className="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  <span>Finding...</span>
                </>
              ) : (
                <span>Generate</span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Generations Control Bar */}
      {generations.length > 0 && (
        <div className="p-2.5 bg-surface border border-line rounded-card flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-muted text-xs shrink-0 font-medium">Query:</span>
            <span className="text-white font-medium truncate max-w-[180px] sm:max-w-[240px]" title={activeQuery}>
              "{activeQuery}"
            </span>
            <button
              type="button"
              onClick={() => {
                setSearchQuery(activeQuery);
                setIsPromptOpen(true);
              }}
              className="text-accent hover:text-white text-xs underline ml-1 cursor-pointer font-medium"
            >
              change
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Navigation between generations */}
            <div className="flex items-center bg-inset rounded-tray p-1">
              <button
                type="button"
                disabled={currentGenIndex <= 0}
                onClick={() => goToGeneration(currentGenIndex - 1)}
                className="px-2 py-0.5 text-white hover:text-accent disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-not-allowed font-medium"
                title="Previous generation"
              >
                ◀
              </button>
              <span className="px-2 text-xs tabular-nums text-white font-medium select-none">
                {currentGenIndex + 1} / {generations.length}
              </span>
              <button
                type="button"
                disabled={currentGenIndex >= generations.length - 1}
                onClick={() => goToGeneration(currentGenIndex + 1)}
                className="px-2 py-0.5 text-white hover:text-accent disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-not-allowed font-medium"
                title="Next generation"
              >
                ▶
              </button>
            </div>

            {/* Regenerate button */}
            <button
              type="button"
              onClick={handleRegenerate}
              disabled={isGenerating || generations.length >= 3}
              className={`px-2.5 py-1 rounded-control text-xs font-medium flex items-center gap-1.5 transition-all border border-line ${
                generations.length >= 3
                  ? 'bg-inset text-muted cursor-not-allowed opacity-50'
                  : 'bg-white hover:bg-accent text-ink cursor-pointer '
              }`}
              title={
                generations.length >= 3
                  ? 'All 3 generations used. Use ◀ ▶ to switch between them.'
                  : 'Generate alternative set of tags (up to 3)'
              }
            >
              <svg className={`w-3.5 h-3.5 ${generations.length >= 3 ? 'text-muted' : 'text-ink'} ${isGenerating ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <span>{generations.length >= 3 ? 'Regenerated (3/3)' : 'Regenerate'}</span>
            </button>

            {/* Dismiss generation bar */}
            <button
              type="button"
              onClick={closeGenerator}
              className="text-white hover:text-accent p-1 rounded hover:bg-raised transition-colors cursor-pointer ml-1 font-medium"
              title="Close generation bar"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
