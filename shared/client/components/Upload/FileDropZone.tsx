import { useState, useRef } from 'react';
import { motion } from 'framer-motion';

interface FileDropZoneProps {
  files: File[];
  type: 'image' | 'audio';
  accept: string;
  onAddFiles: (files: File[]) => void;
  onRemoveFile: (file: File) => void;
}

const fileKeys = new WeakMap<File, string>();
let nextFileKey = 0;

function getFileKey(file: File) {
  const existingKey = fileKeys.get(file);
  if (existingKey) return existingKey;

  const key = `${file.name}-${file.size}-${file.lastModified}-${nextFileKey++}`;
  fileKeys.set(file, key);
  return key;
}

const IMAGE_ICON = (
  <svg className="w-6 h-6 text-current" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0022.5 18.75V5.25A2.25 2.25 0 0020.25 3H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z" />
  </svg>
);

const AUDIO_ICON = (
  <svg className="w-6 h-6 text-current" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <path strokeLinecap="round" strokeLinejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" />
  </svg>
);

export function FileDropZone({
  files,
  type,
  accept,
  onAddFiles,
  onRemoveFile,
}: FileDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const label = type === 'image' ? 'Cover' : 'Audio';
  const formatHint = type === 'image' ? 'PNG, JPG, WEBP' : 'MP3, WAV, FLAC';
  const icon = type === 'image' ? IMAGE_ICON : AUDIO_ICON;

  const filterValidFiles = (rawFiles: File[]) => {
    if (type === 'image') {
      return rawFiles.filter(
        (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name)
      );
    }
    return rawFiles.filter(
      (f) =>
        f.type.startsWith('audio/') ||
        /\.(mp3|wav|flac|m4a|aac|ogg|aiff|wma|opus)$/i.test(f.name)
    );
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const valid = filterValidFiles(Array.from(e.target.files));
      if (valid.length > 0) onAddFiles(valid);
    }
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => setIsDragging(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files.length > 0) {
      const valid = filterValidFiles(Array.from(e.dataTransfer.files));
      if (valid.length > 0) onAddFiles(valid);
    }
  };

  // ── Empty state ───────────────────────────────────────────────────────────
  if (files.length === 0) {
    return (
      <div className="h-full min-h-[200px]">
        <input ref={inputRef} type="file" multiple accept={accept} className="hidden" onChange={handleInputChange} />
        <motion.div
          role="button"
          tabIndex={0}
          aria-label={`Drop ${label}s here or click to browse`}
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`relative h-full min-h-[200px] flex flex-col items-center justify-center border border-dashed border-line rounded-card p-6 text-center cursor-pointer transition-all duration-150  hover:border-white ${
            isDragging
              ? 'bg-accent text-ink'
              : 'bg-surface hover:bg-inset'
          }`}
        >
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3 relative z-10"
          >
            <div className={`w-12 h-12 mx-auto rounded-control flex items-center justify-center transition-colors ${
              isDragging ? 'bg-accent text-ink' : 'bg-accent text-ink'
            }`}>
              {icon}
            </div>
            <div>
              <p className={`text-base font-medium tracking-tight ${isDragging ? 'text-ink' : 'text-white'}`}>
                {type === 'image' ? 'Drop cover images' : 'Drop beats'}
              </p>
              <p className={`text-xs mt-1 font-medium ${isDragging ? 'text-ink/80' : 'text-muted'}`}>
                {formatHint} · or click to browse
              </p>
            </div>
          </motion.div>
        </motion.div>
      </div>
    );
  }

  // ── Files selected — management panel ────────────────────────────────────
  return (
    <div className="h-full flex flex-col min-h-[200px]">
      <input ref={inputRef} type="file" multiple accept={accept} className="hidden" onChange={handleInputChange} />
      <motion.div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`flex flex-col flex-1 border border-line rounded-card overflow-hidden transition-colors duration-150 ${
          isDragging
            ? 'bg-accent'
            : 'bg-surface'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-line bg-inset shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 flex items-center justify-center rounded-control bg-white text-ink">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75" />
              </svg>
            </div>
            <p className="text-sm font-medium tracking-tight text-white">
              {files.length} {type === 'image' ? `cover${files.length !== 1 ? 's' : ''}` : `beat${files.length !== 1 ? 's' : ''}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex items-center gap-1.5 text-sm font-medium text-ink px-3 py-1.5 rounded-control bg-accent hover:bg-accent-hover transition-colors cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Add more
          </button>
        </div>

        {/* File list */}
        <div className="flex-1 min-h-0 max-h-56 overflow-y-auto p-1.5 custom-scrollbar">
          {files.map((file) => (
            <div
              key={getFileKey(file)}
              className="cv-auto group flex items-center gap-3 px-3 py-1.5 rounded-control hover:bg-inset transition-colors"
            >
              <div className="w-1.5 h-1.5 rounded-full bg-white/60 shrink-0 group-hover:bg-accent transition-colors" />
              <span className="flex-1 text-sm font-normal text-white truncate min-w-0">
                {file.name}
              </span>
              <button
                type="button"
                onClick={() => onRemoveFile(file)}
                className="shrink-0 w-6 h-6 flex items-center justify-center rounded-control text-muted hover:text-white hover:bg-white/10 transition-colors opacity-0 group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
                title={`Remove ${file.name}`}
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
        </div>

        {/* Drop hint */}
        <div className="px-4 py-2 text-center border-t border-line-soft shrink-0 mt-auto">
          <p className="text-xs font-medium text-subtle">Drop more {type === 'image' ? 'covers' : 'beats'} here</p>
        </div>
      </motion.div>
    </div>
  );
}
