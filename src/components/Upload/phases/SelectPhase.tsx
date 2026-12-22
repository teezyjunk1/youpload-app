import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@youpload/shared/client/components/ui/Button';
import { FileDropZone } from '@youpload/shared/client/components/Upload/FileDropZone';
import { PinterestFeedModal } from '../PinterestFeedModal';
import { FLAT_CTA, StickyActionBar } from '@youpload/shared/client/components/ui/Stepper';
import { ArrowRight } from '../../ui/icons';
import type { BulkVideoItem } from '@youpload/shared/client/components/Upload/BulkReport';

interface SelectPhaseProps {
  items: BulkVideoItem[];
  imageFiles: File[];
  audioFiles: File[];
  handleImageFiles: (files: File[]) => void;
  handleAudioFiles: (files: File[]) => void;
  removeImageFile: (file: File) => void;
  removeAudioFile: (file: File) => void;
  handleReset: () => void;
  handleContinue: () => void;
  bulkError?: string | null;
}

export function SelectPhase({
  items,
  imageFiles,
  audioFiles,
  handleImageFiles,
  handleAudioFiles,
  removeImageFile,
  removeAudioFile,
  handleReset,
  handleContinue,
  bulkError,
}: SelectPhaseProps) {
  const [showPinterestModal, setShowPinterestModal] = useState(false);

  const hasFiles = imageFiles.length > 0 || audioFiles.length > 0;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
      <AnimatePresence>
        {bulkError && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="alert"
            className="px-4 py-3 bg-accent rounded-control text-sm font-medium text-ink"
          >
            {bulkError}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-3 min-w-0">
          <div className="flex-1 min-h-0 flex flex-col">
            <FileDropZone
              files={imageFiles}
              type="image"
              accept="image/*"
              onAddFiles={handleImageFiles}
              onRemoveFile={removeImageFile}
            />
          </div>
          <button
            type="button"
            onClick={() => setShowPinterestModal(true)}
            className="w-full py-2.5 px-4 rounded-control bg-inset border border-line-soft text-white font-medium text-sm transition-colors cursor-pointer flex items-center gap-2.5 hover:border-white"
          >
            <span className="w-5 h-5 rounded-full bg-[#E60023] flex items-center justify-center text-white shrink-0">
              <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 0C5.373 0 0 5.372 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12 0-6.628-5.373-12-12-12z" />
              </svg>
            </span>
            <span>Add from Pinterest</span>
          </button>
        </div>
        <FileDropZone
          files={audioFiles}
          type="audio"
          accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/wave,audio/flac,audio/x-flac,audio/mp4,audio/aac,audio/ogg,audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg"
          onAddFiles={handleAudioFiles}
          onRemoveFile={removeAudioFile}
        />
      </div>

      <StickyActionBar>
        <div className="min-w-0 text-sm">
          {items.length > 0 ? (
            <p className="text-white truncate">
              <strong className="tabular-nums">{items.length}</strong> video{items.length !== 1 ? 's' : ''} ready
            </p>
          ) : audioFiles.length > 0 && imageFiles.length === 0 ? (
            <p className="text-accent font-medium">Add at least one cover</p>
          ) : imageFiles.length > 0 && audioFiles.length === 0 ? (
            <p className="text-accent font-medium">Now add your beats</p>
          ) : (
            <p className="text-muted">Add covers and beats to start</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {hasFiles && (
            <Button variant="ghost" onClick={handleReset}>
              Clear
            </Button>
          )}
          <Button
            className={FLAT_CTA}
            onClick={handleContinue}
            disabled={imageFiles.length === 0 || audioFiles.length === 0}
          >
            Next: covers <ArrowRight size={16} />
          </Button>
        </div>
      </StickyActionBar>

      <PinterestFeedModal
        isOpen={showPinterestModal}
        onClose={() => setShowPinterestModal(false)}
        onAddFiles={handleImageFiles}
      />
    </motion.div>
  );
}
