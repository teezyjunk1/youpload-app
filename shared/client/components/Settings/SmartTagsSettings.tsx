import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSettingsStore } from '@app/store/settingsStore';
import {
  SUPPORTED_SMART_TAGS,
  parseFilename,
  applySmartTags,
  autoDetectPattern,
} from '@youpload/shared/client/utils/smartTags';
import type { NicknameAtOption, TextCasingOption } from '@app/types';
import { Modal } from '@youpload/shared/client/components/ui/Modal';
import { Button } from '@youpload/shared/client/components/ui/Button';

export function SmartTagsSettings() {
  const { smartTagsConfig, setSmartTagsConfig } = useSettingsStore();

  // Wizard state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [wizardFilename, setWizardFilename] = useState('midnight 132 f#m @prodbyapex @skye.mp3');
  const [wizardPattern, setWizardPattern] = useState(smartTagsConfig.pattern || '{beatname} {bpm} {key} {yourname} {coprod1}');
  const [wizardIsManualPattern, setWizardIsManualPattern] = useState(false);

  // Wizard formatting options
  const [wizardAtSign, setWizardAtSign] = useState<NicknameAtOption>(smartTagsConfig.atSignOption || 'original');
  const [wizardCasing, setWizardCasing] = useState<TextCasingOption>(smartTagsConfig.casingOption || 'original');
  const [wizardProducer, setWizardProducer] = useState(smartTagsConfig.defaultProducerName || '');
  const [wizardSeparator, setWizardSeparator] = useState(smartTagsConfig.collaboratorSeparator || ' x ');

  // Quick edit / Fine-tuning toggle
  const [isFineTuningOpen, setIsFineTuningOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [successToast, setSuccessToast] = useState(false);

  // Live pattern tester in fine-tuning view
  const [testFilename, setTestFilename] = useState('midnight 132 f#m @prodbyapex @skye.mp3');
  const [sampleTemplateTitle, setSampleTemplateTitle] = useState('[FREE] {beatname} ({bpm} BPM) - prod. {producers}');

  const patternInputRef = useRef<HTMLInputElement>(null);
  const patternSelectionRef = useRef<{ start: number; end: number } | null>(null);

  // Temporary config preview for wizard step 2 & 3
  const wizardPreviewConfig = useMemo(() => {
    return {
      ...smartTagsConfig,
      pattern: wizardPattern,
      atSignOption: wizardAtSign,
      casingOption: wizardCasing,
      defaultProducerName: wizardProducer,
      collaboratorSeparator: wizardSeparator,
    };
  }, [smartTagsConfig, wizardPattern, wizardAtSign, wizardCasing, wizardProducer, wizardSeparator]);

  const wizardParsedSample = useMemo(() => {
    return parseFilename(wizardFilename, wizardPreviewConfig);
  }, [wizardFilename, wizardPreviewConfig]);

  const wizardRenderedTitle = useMemo(() => {
    return applySmartTags('[FREE] {beatname} ({bpm} BPM) - prod. {producers}', wizardParsedSample);
  }, [wizardParsedSample]);

  // Main tester preview for fine-tuning
  const parsedSample = useMemo(() => {
    return parseFilename(testFilename, smartTagsConfig);
  }, [testFilename, smartTagsConfig]);

  const previewRenderedTitle = useMemo(() => {
    return applySmartTags(sampleTemplateTitle, parsedSample);
  }, [sampleTemplateTitle, parsedSample]);

  // Start Wizard
  const handleStartWizard = useCallback(() => {
    setWizardStep(1);
    const initialName = testFilename.trim() || 'midnight 132 f#m @prodbyapex @skye.mp3';
    setWizardFilename(initialName);
    const detected = autoDetectPattern(initialName);
    setWizardPattern(detected);
    setWizardIsManualPattern(false);
    setWizardAtSign(smartTagsConfig.atSignOption || 'original');
    setWizardCasing(smartTagsConfig.casingOption || 'original');
    setWizardProducer(smartTagsConfig.defaultProducerName || '');
    setWizardSeparator(smartTagsConfig.collaboratorSeparator || ' x ');
    setWizardOpen(true);
  }, [testFilename, smartTagsConfig]);

  useEffect(() => {
    const onOpenWizard = () => handleStartWizard();
    window.addEventListener('open-smart-tags-wizard', onOpenWizard);
    return () => window.removeEventListener('open-smart-tags-wizard', onOpenWizard);
  }, [handleStartWizard]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('smart-tags-wizard-state', { detail: { open: wizardOpen } }));
  }, [wizardOpen]);

  // Step 1 -> Step 2
  const handleProceedToStep2 = () => {
    if (!wizardFilename.trim()) return;
    const detected = autoDetectPattern(wizardFilename.trim());
    setWizardPattern(detected);
    setWizardIsManualPattern(false);
    setWizardStep(2);
  };

  // Step 3 Finish & Save
  const handleSaveWizard = () => {
    setSmartTagsConfig({
      pattern: wizardPattern.trim(),
      atSignOption: wizardAtSign,
      casingOption: wizardCasing,
      defaultProducerName: wizardProducer.trim(),
      collaboratorSeparator: wizardSeparator,
    });
    setWizardOpen(false);
    setSuccessToast(true);
    setTimeout(() => setSuccessToast(false), 3500);
  };

  // Insert tag in manual pattern input
  const handleInsertTag = (tag: string) => {
    const current = smartTagsConfig.pattern || '';
    const input = patternInputRef.current;
    let start = current.length;
    let end = current.length;

    if (patternSelectionRef.current) {
      start = patternSelectionRef.current.start;
      end = patternSelectionRef.current.end;
    } else if (input && typeof input.selectionStart === 'number' && document.activeElement === input) {
      start = input.selectionStart;
      end = input.selectionEnd ?? input.selectionStart;
    }

    start = Math.max(0, Math.min(start, current.length));
    end = Math.max(start, Math.min(end, current.length));

    const nextPattern = current.slice(0, start) + tag + current.slice(end);
    const newPos = start + tag.length;
    patternSelectionRef.current = { start: newPos, end: newPos };
    setSmartTagsConfig({ pattern: nextPattern });

    setTimeout(() => {
      if (input) {
        input.focus();
        input.setSelectionRange(newPos, newPos);
      }
    }, 0);
  };

  return (
    <div className="relative space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-lg font-medium tracking-tight text-white">Smart tags</h3>
          <p className="mt-1 text-sm text-muted">
            {smartTagsConfig.pattern ? (
              <>Reads file names as <span className="text-white">{smartTagsConfig.pattern}</span></>
            ) : (
              'Fills in the title, BPM, key and producers from your file names.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Button size="sm" variant="quiet" onClick={() => setGuideOpen(true)}>Guide</Button>
          <Button size="sm" variant="quiet" aria-expanded={isFineTuningOpen} onClick={() => setIsFineTuningOpen((prev) => !prev)}>
            {isFineTuningOpen ? 'Hide rules' : 'Edit rules'}
          </Button>
          <Button size="sm" variant="quiet" onClick={handleStartWizard}>
            {smartTagsConfig.pattern ? 'Run setup again' : 'Set up'}
          </Button>
        </div>
      </div>

      {/* Success Notice */}
      <AnimatePresence>
        {successToast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="p-3 bg-white border border-white rounded-control flex items-center gap-2 text-ink text-xs font-medium"
          >
            <svg className="w-4 h-4 shrink-0 text-ink" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            <span>Smart Tags settings have been updated and saved!</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tweak / Fine-Tuning Section (Expandable) */}
      <AnimatePresence>
        {isFineTuningOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-6 pt-2 overflow-hidden"
          >
            <div className="space-y-6">
              {/* Pattern manual edit */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-white font-mono">
                    Filename Pattern
                  </label>
                  <span className="text-xs text-muted font-mono">
                    e.g. {'{beatname} {bpm} {key} {yourname} {coprod1}'}
                  </span>
                </div>

                <div className="relative">
                  <input
                    ref={patternInputRef}
                    type="text"
                    value={smartTagsConfig.pattern}
                    onChange={(e) => {
                      setSmartTagsConfig({ pattern: e.target.value });
                      patternSelectionRef.current = {
                        start: e.target.selectionStart ?? e.target.value.length,
                        end: e.target.selectionEnd ?? e.target.value.length,
                      };
                    }}
                    onSelect={(e) => {
                      const target = e.currentTarget;
                      patternSelectionRef.current = {
                        start: target.selectionStart ?? target.value.length,
                        end: target.selectionEnd ?? target.value.length,
                      };
                    }}
                    onClick={(e) => {
                      const target = e.currentTarget;
                      patternSelectionRef.current = {
                        start: target.selectionStart ?? target.value.length,
                        end: target.selectionEnd ?? target.value.length,
                      };
                    }}
                    onKeyUp={(e) => {
                      const target = e.currentTarget;
                      patternSelectionRef.current = {
                        start: target.selectionStart ?? target.value.length,
                        end: target.selectionEnd ?? target.value.length,
                      };
                    }}
                    placeholder="{beatname} {bpm} {key} {yourname} {coprod1}"
                    className="w-full px-4 py-3 bg-surface border border-line rounded-card text-white font-mono text-sm focus:outline-none"
                  />
                </div>

                {/* Quick Tag Pills */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-xs font-medium text-muted mr-1 font-mono">Insert tag:</span>
                  {SUPPORTED_SMART_TAGS.map((t) => (
                    <button
                      key={t.tag}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleInsertTag(t.tag)}
                      title={t.description}
                      className="px-2.5 py-1 rounded-control text-sm font-medium bg-surface hover:bg-accent text-white hover:text-ink border border-line transition-colors cursor-pointer hover:border-white"
                    >
                      +{t.tag}
                    </button>
                  ))}
                </div>
              </div>

              {/* Formatting & Behavior Rules */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-line">
                {/* Handle @ Option */}
                <div className="space-y-2">
                  <label className="text-xs font-medium text-white font-mono block">
                    Nickname Prefix (@)
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-surface border border-line rounded-tray">
                    {(
                      [
                        { id: 'original', label: 'As in file' },
                        { id: 'add', label: 'Add @' },
                        { id: 'remove', label: 'No @' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSmartTagsConfig({ atSignOption: opt.id as NicknameAtOption })}
                        className={`py-1.5 px-2 rounded-control text-xs font-medium transition-all text-center cursor-pointer ${
                          smartTagsConfig.atSignOption === opt.id
                            ? 'bg-accent text-ink '
                            : 'text-muted hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted font-normal">
                    {smartTagsConfig.atSignOption === 'add' && 'Enforces @ prefix for all handles'}
                    {smartTagsConfig.atSignOption === 'remove' && 'Removes @ prefix from handles'}
                    {smartTagsConfig.atSignOption === 'original' && 'Keeps handles exactly as typed in filename'}
                  </p>
                </div>

                {/* Text Casing Option */}
                <div className="space-y-2">
                  <label className="text-xs font-medium text-white font-mono block">
                    Letter Casing
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-surface border border-line rounded-tray">
                    {(
                      [
                        { id: 'original', label: 'As in file' },
                        { id: 'uppercase', label: 'UPPERCASE' },
                        { id: 'lowercase', label: 'lowercase' },
                        { id: 'titlecase', label: 'Title Case' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSmartTagsConfig({ casingOption: opt.id as TextCasingOption })}
                        className={`py-1.5 px-2 rounded-control text-xs font-medium transition-all text-center cursor-pointer ${
                          smartTagsConfig.casingOption === opt.id
                            ? 'bg-accent text-ink '
                            : 'text-muted hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted font-normal">
                    Standardizes text case across titles and metadata
                  </p>
                </div>

                {/* Default Producer Name */}
                <div className="space-y-2">
                  <label className="text-xs font-medium text-white font-mono block">
                    Default Producer Name
                  </label>
                  <input
                    type="text"
                    value={smartTagsConfig.defaultProducerName}
                    onChange={(e) => setSmartTagsConfig({ defaultProducerName: e.target.value })}
                    placeholder="e.g. teezyjunk"
                    className="w-full px-3.5 py-2.5 bg-surface border border-line rounded-control text-white text-xs font-medium focus:outline-none"
                  />
                  <p className="text-xs text-muted font-normal">
                    Fallback for {'{yourname}'} when not found in filename
                  </p>
                </div>

                {/* Collaborators separator */}
                <div className="space-y-2">
                  <label className="text-xs font-medium text-white font-mono block">
                    Collab Separator
                  </label>
                  <div className="flex gap-1.5">
                    {[' x ', ' & ', ' + ', ', '].map((sep) => (
                      <button
                        key={sep}
                        type="button"
                        onClick={() => setSmartTagsConfig({ collaboratorSeparator: sep })}
                        className={`flex-1 py-2 rounded-control text-xs font-medium border border-line transition-all cursor-pointer hover:border-white ${
                          smartTagsConfig.collaboratorSeparator === sep
                            ? 'bg-accent text-ink '
                            : 'bg-surface text-white hover:bg-accent hover:text-ink '
                        } active:scale-[0.98]`}
                      >
                        {sep.trim()}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted font-normal">
                    Used when joining multiple artists for {'{producers}'}
                  </p>
                </div>
              </div>

              {/* Live Interactive Tester */}
              <div className="bg-surface border border-line rounded-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-white flex items-center gap-1.5 font-mono">
                    <span className="w-2.5 h-2.5 rounded-full bg-white border border-white animate-pulse" />
                    Live Pattern Tester
                  </span>
                  <span className="text-xs text-muted font-normal hidden sm:inline">
                    Test against any filename to see real-time variable extraction
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1.5 font-mono">
                      Sample Audio Filename
                    </label>
                    <input
                      type="text"
                      value={testFilename}
                      onChange={(e) => setTestFilename(e.target.value)}
                      placeholder="e.g. midnight 132 f#m @prodbyapex @skye.mp3"
                      className="w-full px-3.5 py-2.5 bg-inset border border-line rounded-control text-white font-mono text-xs focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-muted mb-1.5 font-mono">
                      Sample Template Title
                    </label>
                    <input
                      type="text"
                      value={sampleTemplateTitle}
                      onChange={(e) => setSampleTemplateTitle(e.target.value)}
                      placeholder="[FREE] {beatname} ({bpm} BPM) - prod. {producers}"
                      className="w-full px-3.5 py-2.5 bg-inset border border-line rounded-control text-white font-mono text-xs focus:outline-none"
                    />
                  </div>
                </div>

                {/* Parsed Variables Grid */}
                <div className="pt-2">
                  <span className="text-xs font-medium text-muted block mb-2 font-mono">
                    Extracted Variables:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(() => {
                      const entries = Object.entries(parsedSample).filter(
                        ([k, v]) => Boolean(v) && k !== 'filename' && k !== 'collaborators' && k !== 'coprods' && !k.startsWith('collaborator')
                      );
                      if (entries.length === 0) {
                        return (
                          <span className="text-xs text-muted italic">
                            No variables extracted — enter a sample filename above.
                          </span>
                        );
                      }
                      return entries.map(([tagKey, tagVal]) => (
                        <div
                          key={tagKey}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-inset rounded-control text-xs font-mono"
                        >
                          <span className="text-muted font-medium">{`{${tagKey}}`}</span>
                          <span className="text-white">→</span>
                          <span className="text-ink font-medium bg-white px-1.5 rounded">{tagVal}</span>
                        </div>
                      ));
                    })()}
                  </div>
                </div>

                {/* Rendered Title Result Box */}
                <div className="p-3.5 bg-accent rounded-control space-y-1">
                  <span className="text-xs font-medium text-ink font-mono block">
                    Generated YouTube Title Output:
                  </span>
                  <p className="text-sm font-medium text-ink tracking-wide font-mono">
                    {previewRenderedTitle || <span className="text-[#555555] italic">Empty output</span>}
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3-STEP SMART TAGS SETUP WIZARD MODAL */}
      <Modal
        isOpen={wizardOpen}
        onClose={() => setWizardOpen(false)}
        title="Smart Tags Setup Wizard"
        size="lg"
      >
        <div className="space-y-6 text-white">
          {/* Wizard Step Progress Indicator */}
          <div className="flex items-center justify-between border-b border-line pb-4">
            <div className="flex items-center gap-2">
              <span className={`w-6 h-6 rounded-full border border-line flex items-center justify-center text-xs font-medium ${wizardStep === 1 ? 'bg-accent text-ink' : 'bg-white text-ink'}`}>
                {wizardStep > 1 ? '✓' : '1'}
              </span>
              <span className={`text-xs font-medium ${wizardStep === 1 ? 'text-white' : 'text-muted'}`}>
                1. Filename
              </span>
            </div>
            <div className="w-8 h-[2px] bg-white" />
            <div className="flex items-center gap-2">
              <span className={`w-6 h-6 rounded-full border border-line flex items-center justify-center text-xs font-medium ${wizardStep === 2 ? 'bg-accent text-ink' : wizardStep > 2 ? 'bg-white text-ink' : 'bg-inset text-muted'}`}>
                {wizardStep > 2 ? '✓' : '2'}
              </span>
              <span className={`text-xs font-medium ${wizardStep === 2 ? 'text-white' : 'text-muted'}`}>
                2. Pattern & Preview
              </span>
            </div>
            <div className="w-8 h-[2px] bg-white" />
            <div className="flex items-center gap-2">
              <span className={`w-6 h-6 rounded-full border border-line flex items-center justify-center text-xs font-medium ${wizardStep === 3 ? 'bg-accent text-ink' : 'bg-inset text-muted'}`}>
                3
              </span>
              <span className={`text-xs font-medium ${wizardStep === 3 ? 'text-white' : 'text-muted'}`}>
                3. Rules & Finish
              </span>
            </div>
          </div>

          {/* STEP 1: How do you name your beats? */}
          {wizardStep === 1 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="space-y-1">
                <h4 className="text-base font-medium text-white font-heading">How do you typically name your beat files?</h4>
                <p className="text-xs text-muted leading-relaxed">
                  Enter or paste an example filename from your project (e.g. your latest exported beat). We will analyze it to automatically detect your naming structure.
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-white font-mono block">
                  Example Audio Filename
                </label>
                <input
                  type="text"
                  value={wizardFilename}
                  onChange={(e) => setWizardFilename(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleProceedToStep2();
                    }
                  }}
                  placeholder="e.g. midnight 132 f#m @prodbyapex @skye.mp3"
                  className="w-full px-4 py-3 bg-inset border border-line rounded-control text-white font-mono text-sm focus:outline-none"
                  autoFocus
                />
              </div>

              {/* Presets */}
              <div className="space-y-2 pt-1">
                <span className="text-xs text-muted font-medium block">
                  Or click one of these common examples to test:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'midnight 132 f#m @prodbyapex @skye.mp3',
                    'Moonlight (140bpm) C#m.wav',
                    'toxic 145bpm d minor @apex.mp3',
                    'Euphoria - 130bpm - Am - @teezy.wav',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setWizardFilename(preset)}
                      className="px-2.5 py-1 text-sm font-medium bg-inset hover:bg-accent border border-line rounded-control text-white hover:text-ink transition-colors cursor-pointer hover:border-white"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-line">
                <Button variant="ghost" onClick={() => setWizardOpen(false)} className="text-xs font-medium">
                  Cancel
                </Button>
                <Button variant="accent"
                  onClick={handleProceedToStep2}
                  disabled={!wizardFilename.trim()}
                  className="bg-accent text-ink text-xs font-medium"
                >
                  Analyze Filename →
                </Button>
              </div>
            </div>
          )}

          {/* STEP 2: Pattern verification & preview */}
          {wizardStep === 2 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="space-y-1">
                <h4 className="text-base font-medium text-white font-heading">Does this pattern match your structure?</h4>
                <p className="text-xs text-muted leading-relaxed">
                  We analyzed <span className="text-white font-mono font-medium">"{wizardFilename}"</span> and generated this Smart Tags pattern:
                </p>
              </div>

              {/* Detected Pattern Box */}
              <div className="p-4 bg-inset rounded-control space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted font-mono">
                    Detected Filename Pattern
                  </span>
                  <button
                    type="button"
                    onClick={() => setWizardIsManualPattern((prev) => !prev)}
                    className="text-xs text-accent hover:underline font-medium cursor-pointer"
                  >
                    {wizardIsManualPattern ? 'Done editing' : 'Edit pattern manually'}
                  </button>
                </div>

                {wizardIsManualPattern ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={wizardPattern}
                      onChange={(e) => setWizardPattern(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-surface border border-line rounded-control text-white font-mono text-sm focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-1">
                      {SUPPORTED_SMART_TAGS.map((t) => (
                        <button
                          key={t.tag}
                          type="button"
                          onClick={() => setWizardPattern((prev) => `${prev} ${t.tag}`.trim())}
                          className="px-2 py-0.5 rounded-control text-xs font-mono font-medium bg-surface hover:bg-accent text-white hover:text-ink border border-line cursor-pointer hover:border-white"
                        >
                          +{t.tag}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="px-4 py-2.5 bg-accent rounded-control text-ink font-mono text-sm font-medium tracking-wide">
                    {wizardPattern || <span className="text-[#555555] italic">No pattern detected</span>}
                  </div>
                )}
              </div>

              {/* Extracted Variables Preview */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-white font-mono block">
                  Extracted Variables From Your Sample:
                </span>
                <div className="flex flex-wrap gap-2">
                  {(() => {
                    const entries = Object.entries(wizardParsedSample).filter(
                      ([k, v]) => Boolean(v) && k !== 'filename' && k !== 'collaborators' && k !== 'coprods' && !k.startsWith('collaborator')
                    );
                    if (entries.length === 0) {
                      return (
                        <span className="text-xs text-accent font-medium italic">
                          No variables could be extracted. Click "Edit pattern manually" above to adjust.
                        </span>
                      );
                    }
                    return entries.map(([tagKey, tagVal]) => (
                      <div
                        key={tagKey}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-inset rounded-control text-xs font-mono"
                      >
                        <span className="text-muted font-medium">{`{${tagKey}}`}</span>
                        <span className="text-white">→</span>
                        <span className="text-ink font-medium bg-white px-1.5 rounded">{tagVal}</span>
                      </div>
                    ));
                  })()}
                </div>
              </div>

              {/* Sample Generated YouTube Title */}
              <div className="p-3.5 bg-inset rounded-control space-y-1">
                <span className="text-xs font-medium text-muted font-mono block">
                  Generated YouTube Title Output:
                </span>
                <p className="text-sm font-medium text-white tracking-wide font-mono">
                  {wizardRenderedTitle || <span className="text-muted italic">Empty</span>}
                </p>
              </div>

              <div className="flex justify-between items-center pt-4 border-t border-line">
                <Button variant="ghost" onClick={() => setWizardStep(1)} className="text-xs font-medium">
                  ← Back to Filename
                </Button>
                <Button variant="accent"
                  onClick={() => setWizardStep(3)}
                  disabled={!wizardPattern.trim()}
                  className="bg-accent text-ink text-xs font-medium"
                >
                  Yes, Pattern Looks Good →
                </Button>
              </div>
            </div>
          )}

          {/* STEP 3: Customize rules and finish */}
          {wizardStep === 3 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="space-y-1">
                <h4 className="text-base font-medium text-white font-heading">Customize formatting rules</h4>
                <p className="text-xs text-muted leading-relaxed">
                  Choose how your titles, text case, and producer handles should be formatted when uploaded to YouTube.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Prefix */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-white font-mono block">
                    Nickname Prefix (@)
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-inset rounded-tray">
                    {(
                      [
                        { id: 'original', label: 'As in file' },
                        { id: 'add', label: 'Add @' },
                        { id: 'remove', label: 'No @' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setWizardAtSign(opt.id)}
                        className={`py-1.5 px-2 rounded-control text-xs font-medium transition-all text-center cursor-pointer ${
                          wizardAtSign === opt.id
                            ? 'bg-accent text-ink '
                            : 'text-muted hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Casing */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-white font-mono block">
                    Letter Casing
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-inset rounded-tray">
                    {(
                      [
                        { id: 'original', label: 'As in file' },
                        { id: 'titlecase', label: 'Title Case' },
                        { id: 'uppercase', label: 'UPPERCASE' },
                        { id: 'lowercase', label: 'lowercase' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setWizardCasing(opt.id)}
                        className={`py-1.5 px-1.5 rounded-control text-xs font-medium transition-all text-center cursor-pointer ${
                          wizardCasing === opt.id
                            ? 'bg-accent text-ink '
                            : 'text-muted hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Default Producer Name */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-white font-mono block">
                    Default Producer Name
                  </label>
                  <input
                    type="text"
                    value={wizardProducer}
                    onChange={(e) => setWizardProducer(e.target.value)}
                    placeholder="e.g. teezyjunk"
                    className="w-full px-3.5 py-2.5 bg-inset border border-line rounded-control text-white text-xs font-medium focus:outline-none"
                  />
                  <p className="text-xs text-muted">
                    Fallback alias for {'{yourname}'} if not in filename
                  </p>
                </div>

                {/* Collab Separator */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-white font-mono block">
                    Collab Separator
                  </label>
                  <div className="flex gap-1.5">
                    {[' x ', ' & ', ' + ', ', '].map((sep) => (
                      <button
                        key={sep}
                        type="button"
                        onClick={() => setWizardSeparator(sep)}
                        className={`flex-1 py-2 rounded-control text-xs font-medium border border-line transition-all cursor-pointer hover:border-white ${
                          wizardSeparator === sep
                            ? 'bg-accent text-ink '
                            : 'bg-inset text-white hover:bg-accent hover:text-ink '
                        } active:scale-[0.98]`}
                      >
                        {sep.trim()}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted">
                    Used when joining multiple artists for {'{producers}'}
                  </p>
                </div>
              </div>

              {/* Live Preview of formatted title */}
              <div className="p-3.5 bg-white border border-white rounded-control space-y-1">
                <span className="text-xs font-medium text-ink font-mono block">
                  Final Rendered Title Preview:
                </span>
                <p className="text-sm font-medium text-ink tracking-wide font-mono">
                  {wizardRenderedTitle || <span className="text-[#555555] italic">Empty output</span>}
                </p>
              </div>

              <div className="flex justify-between items-center pt-4 border-t border-line">
                <Button variant="ghost" onClick={() => setWizardStep(2)} className="text-xs font-medium">
                  ← Back to Pattern
                </Button>
                <Button variant="accent"
                  onClick={handleSaveWizard}
                  className="bg-white text-ink text-xs font-medium flex items-center gap-1.5"
                >
                  <span>Save & Finish ✓</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Guide Modal */}
      <Modal
        isOpen={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="Smart Tags — Complete Guide"
        size="lg"
      >
        <div className="space-y-6 text-white text-sm max-h-[75vh] overflow-y-auto pr-2 custom-scrollbar">
          <div className="p-4 bg-inset rounded-control space-y-2">
            <h4 className="font-medium text-white text-base font-heading">How Smart Tags Work</h4>
            <p className="text-xs text-muted leading-relaxed">
              When uploading videos to Youpload, you no longer have to manually retype track names, tempos, musical keys, or collaborator handles for each beat.
              Simply configure your typical audio filename structure below, insert tags like <code className="text-ink bg-accent px-1 py-0.5 rounded font-mono text-xs font-medium">{'{beatname}'}</code> or <code className="text-ink bg-accent px-1 py-0.5 rounded font-mono text-xs font-medium">{'{bpm}'}</code> into your templates, and Youpload will automatically substitute the real values from each audio file!
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="font-medium text-white text-xs font-mono">
              Supported Smart Tags
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SUPPORTED_SMART_TAGS.map((t) => (
                <div key={t.tag} className="p-3.5 bg-inset rounded-control space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-medium text-accent">{t.tag}</span>
                    <span className="text-xs text-muted font-medium font-mono">{t.name}</span>
                  </div>
                  <p className="text-xs text-white">{t.description}</p>
                  <p className="text-xs font-mono text-muted">e.g. {t.example}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
