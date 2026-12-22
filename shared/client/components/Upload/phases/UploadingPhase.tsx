import { Button } from '@youpload/shared/client/components/ui/Button';
import type { BulkVideoItem } from '@youpload/shared/client/components/Upload/BulkReport';
import type { Phase } from '@youpload/shared/client/components/Upload/types';

interface UploadingPhaseProps {
  items: BulkVideoItem[];
  overallProgress: number;
  successCount: number;
  hasErrors: boolean;
  isUploading?: boolean;
  setPhase: React.Dispatch<React.SetStateAction<Phase>>;
}

export function UploadingPhase({
  items,
  overallProgress,
  successCount,
  hasErrors,
  isUploading = false,
  setPhase,
}: UploadingPhaseProps) {
  return (
    <div className="max-w-lg mx-auto text-center space-y-5 py-6">
      <h2 className="text-xl font-medium tracking-tight text-white">Sending to YouTube</h2>

      <div className="space-y-2">
        <div className="h-2.5 bg-inset rounded-full overflow-hidden">
          <div
            className="h-full bg-accent rounded-full transition-all duration-500 ease-out"
            style={{ width: `${overallProgress}%` }}
          />
        </div>
        <p className="text-sm text-muted font-medium">
          {overallProgress}% overall ({successCount}/{items.length} done)
        </p>
      </div>

      <div className="space-y-2 text-left max-h-80 overflow-y-auto custom-scrollbar pr-1">
        {items.map((item) => (
          <div
            key={item.id}
            className="cv-auto flex items-center gap-3 px-3 py-2 bg-inset rounded-control"
          >
            {item.error ? (
              <svg className="w-5 h-5 text-accent shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : item.publishedVideoUrl ? (
              <svg className="w-5 h-5 text-white shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path d="M4.5 12.75l6 6 9-13.5" />
              </svg>
            ) : (
              <div className="w-5 h-5 shrink-0">
                <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{item.title || item.audioName}</p>
              <p className="text-xs font-normal text-muted">{item.error || item.uploadStatus || 'Waiting...'}</p>
            </div>
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full border border-line ${item.error ? 'bg-danger text-white' : item.publishedVideoUrl ? 'bg-white text-ink' : 'bg-accent text-ink'}`}>
              {item.uploadProgress}%
            </span>
          </div>
        ))}
      </div>

      {hasErrors && !isUploading && (
        <Button variant="secondary" onClick={() => setPhase('edit')}>
          Back to details
        </Button>
      )}
    </div>
  );
}
