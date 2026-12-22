import { useEffect, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { Button } from '@youpload/shared/client/components/ui/Button';
import { Modal } from '@youpload/shared/client/components/ui/Modal';
import { FLAT_CTA, StickyActionBar } from '@youpload/shared/client/components/ui/Stepper';
import { ArrowRight } from '@app/components/ui/icons';
import { withoutRender, type BulkVideoItem } from '@youpload/shared/client/components/Upload/BulkReport';

interface CoverPhaseProps {
  items: BulkVideoItem[];
  imageFiles: File[];
  setItems: Dispatch<SetStateAction<BulkVideoItem[]>>;
  previewUrlsRef: MutableRefObject<string[]>;
  onBack: () => void;
  onContinue: () => void;
}

interface CoverOption {
  file: File;
  url: string;
}

/** A video rendered earlier shows the previous cover, so a new one means rendering again. */
function withCover(item: BulkVideoItem, option: CoverOption): BulkVideoItem {
  if (item.imageFile === option.file) return { ...item, imagePreview: option.url };
  return { ...withoutRender(item), imageFile: option.file, imagePreview: option.url };
}

export function CoverPhase({
  items,
  imageFiles,
  setItems,
  previewUrlsRef,
  onBack,
  onContinue,
}: CoverPhaseProps) {
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [draggedCoverIndex, setDraggedCoverIndex] = useState<number | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);
  const [imageOptions, setImageOptions] = useState<CoverOption[]>([]);

  useEffect(() => {
    const options = imageFiles.map((file) => ({ file, url: URL.createObjectURL(file) }));
    setImageOptions(options);
    options.forEach(({ url }) => previewUrlsRef.current.push(url));
  }, [imageFiles, previewUrlsRef]);

  const selectedItem = items.find((item) => item.id === selectedItemId) || null;

  const assignCovers = (options: CoverOption[]) => {
    if (options.length === 0) return;
    setItems((current) =>
      current.map((item, index) => {
        const option = index < options.length ? options[index] : options[options.length - 1];
        return withCover(item, option);
      }),
    );
  };

  const useOriginalOrder = () => assignCovers(imageOptions);

  const randomizeCovers = () => {
    const shuffled = [...imageOptions];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    assignCovers(shuffled);
  };

  const assignCoverToItem = (itemId: string, option: CoverOption) => {
    setItems((current) =>
      current.map((item) =>
        item.id === itemId
          ? withCover(item, option)
          : item,
      ),
    );
  };

  const chooseCover = (option: CoverOption) => {
    if (!selectedItemId) return;
    assignCoverToItem(selectedItemId, option);
    setSelectedItemId(null);
  };

  return (
    <div className="space-y-4 animate-slide-up">
      <div className="rounded-card bg-inset p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-white">
            Your covers <span className="text-muted font-medium tabular-nums">· {imageOptions.length}</span>
            <span className="hidden sm:inline text-xs font-normal text-muted"> — drag one onto a beat</span>
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={useOriginalOrder}
              className="px-3 py-1.5 rounded-control text-sm font-medium text-white border border-line hover:border-white transition-colors cursor-pointer"
            >
              Use in order
            </button>
            <button
              type="button"
              onClick={randomizeCovers}
              className="px-3 py-1.5 rounded-control text-sm font-medium text-white border border-line hover:border-white transition-colors cursor-pointer"
            >
              Shuffle
            </button>
          </div>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 custom-scrollbar">
          {imageOptions.map((option, index) => (
            <button
              key={`${option.file.name}-${index}`}
              type="button"
              draggable
              onDragStart={(event) => {
                setDraggedCoverIndex(index);
                event.dataTransfer.effectAllowed = 'copy';
              }}
              onDragEnd={() => {
                setDraggedCoverIndex(null);
                setDragOverItemId(null);
              }}
              className={`w-16 sm:w-20 shrink-0 overflow-hidden rounded-control border border-line-soft cursor-grab active:cursor-grabbing transition-opacity ${
                draggedCoverIndex === index ? 'opacity-50' : 'hover:border-white'
              }`}
              title={`Drag ${option.file.name} onto a beat`}
            >
              <img src={option.url} alt={option.file.name} className="aspect-square w-full object-cover" draggable={false} />
            </button>
          ))}
        </div>
      </div>

      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, index) => {
          const isOver = dragOverItemId === item.id;
          return (
            <li
              key={item.id}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
                setDragOverItemId(item.id);
              }}
              onDragLeave={() => setDragOverItemId(null)}
              onDrop={(event) => {
                event.preventDefault();
                if (draggedCoverIndex !== null && imageOptions[draggedCoverIndex]) {
                  assignCoverToItem(item.id, imageOptions[draggedCoverIndex]);
                }
                setDraggedCoverIndex(null);
                setDragOverItemId(null);
              }}
              className={`flex items-center gap-3 rounded-control border p-2 pr-3 transition-colors ${
                isOver ? 'bg-accent border-accent text-ink' : 'bg-surface border-line-soft text-white'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedItemId(item.id)}
                className="group relative h-12 w-12 shrink-0 overflow-hidden rounded-control cursor-pointer"
                aria-label={`Change cover for ${item.audioName}`}
              >
                <img src={item.imagePreview} alt="" className="h-full w-full object-cover" />
                <span className="absolute inset-0 hidden items-center justify-center bg-black/60 text-xs font-medium text-white group-hover:flex">
                  Change
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <p className={`truncate text-sm font-medium ${isOver ? 'text-ink' : 'text-white'}`} title={item.audioName}>
                  <span className={`tabular-nums mr-1.5 ${isOver ? 'text-ink/70' : 'text-subtle'}`}>{index + 1}</span>
                  {item.audioName}
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedItemId(item.id)}
                  className={`text-xs font-medium underline-offset-2 hover:underline cursor-pointer ${isOver ? 'text-ink/80' : 'text-muted hover:text-white'}`}
                >
                  {isOver ? 'Drop to use this cover' : 'Change cover'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <StickyActionBar>
        <Button variant="ghost" onClick={onBack}>
          ← Files
        </Button>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-sm text-muted">
            <strong className="text-white tabular-nums">{items.length}</strong> video{items.length !== 1 ? 's' : ''}
          </span>
          <Button className={FLAT_CTA} onClick={onContinue} disabled={items.length === 0}>
            Create videos <ArrowRight size={16} />
          </Button>
        </div>
      </StickyActionBar>

      <Modal
        isOpen={Boolean(selectedItem)}
        onClose={() => setSelectedItemId(null)}
        title={`Choose cover${selectedItem ? ` — ${selectedItem.audioName}` : ''}`}
        size="lg"
      >
        <div className="grid max-h-[55vh] grid-cols-2 gap-3 overflow-y-auto pr-1 custom-scrollbar sm:grid-cols-3 md:grid-cols-4">
          {imageOptions.map((option, index) => {
            const isSelected = selectedItem?.imageFile === option.file;
            return (
              <button
                key={`${option.file.name}-${index}`}
                type="button"
                onClick={() => chooseCover(option)}
                className={`group overflow-hidden rounded-control border text-left transition-colors cursor-pointer ${
                  isSelected ? 'bg-accent border-accent text-ink' : 'bg-surface border-transparent text-white hover:border-white'
                }`}
              >
                <img src={option.url} alt="" className="aspect-square w-full object-cover border-b border-line" />
                <span className={`block truncate px-2 py-2 text-xs font-medium ${isSelected ? 'text-ink' : 'text-white'}`} title={option.file.name}>
                  {option.file.name}
                </span>
              </button>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}
