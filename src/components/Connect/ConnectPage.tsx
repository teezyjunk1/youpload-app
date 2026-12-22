import { useCallback, useEffect, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Button } from '@youpload/shared/client/components/ui/Button';
import { Logo, LogoMark } from '@youpload/shared/client/components/ui/Logo';
import { ChannelAvatar } from '@youpload/shared/client/components/ChannelAvatar';
import { openExternalLink } from '@youpload/shared/client/components/Menu/releaseFormat';
import { cloudPage } from '../../utils/googleCloud';
import { addLog } from '@youpload/shared/client/store/logStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { GoogleKey, SignInStatus } from '../../vite-env';
import { Check, X, YoutubeIcon } from '../ui/icons';
import { MockBrowser } from './MockBrowser';
import { MockTheme } from './mockTheme';
import { BRANDING_VALUES, STEPS, type StepId } from './steps';

const PROGRESS_KEY = 'youpload-setup';

interface Progress {
  /** null: the start screen. */
  step: StepId | null;
  keyId: string | null;
}

const START: Progress = { step: null, keyId: null };

function readProgress(): Progress {
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) || 'null') as Progress | null;
    if (saved && STEPS.some((step) => step.id === saved.step)) return saved;
  } catch {
    /* start from the beginning */
  }
  return START;
}

// @ts-expect-error WebkitAppRegion is Electron-only and missing from CSSProperties
const drag: CSSProperties = { WebkitAppRegion: 'drag' };
// @ts-expect-error the same
const noDrag: CSSProperties = { WebkitAppRegion: 'no-drag' };

const TEXT_LINK = 'text-left text-sm text-muted underline underline-offset-4 hover:text-white cursor-pointer';

const HELP_LINK = 'cursor-pointer text-left text-sm font-medium text-accent underline underline-offset-4';

/** First launch and "Add channel": the user creates their own Google key and signs in with it. */
export function ConnectPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const hasChannel = useSettingsStore((state) => state.isAuthenticated);
  const [progress, setProgress] = useState<Progress>(readProgress);
  const [keys, setKeys] = useState<GoogleKey[]>([]);
  const [status, setStatus] = useState<SignInStatus>({ phase: 'idle' });
  const [opened, setOpened] = useState<StepId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);

  const { keyId } = progress;
  const key = keys.find((candidate) => candidate.id === keyId) ?? null;
  // Signed in while YouTube is still off: show that page until Google reports it is on.
  const waitingForApi = status.phase === 'api-disabled';
  const current = STEPS.find((step) => step.id === (waitingForApi ? 'api' : progress.step));
  const currentIndex = current ? STEPS.indexOf(current) : -1;

  const go = useCallback((next: Partial<Progress>) => {
    setError(null);
    setOpened(null);
    setProgress((prev) => {
      const merged = { ...prev, ...next };
      if (merged.step) localStorage.setItem(PROGRESS_KEY, JSON.stringify(merged));
      else localStorage.removeItem(PROGRESS_KEY);
      return merged;
    });
  }, []);

  const wantedKey = params.get('key');
  useEffect(() => {
    void window.electronAPI?.keys().then((all) => {
      setKeys(all);
      const wanted = all.find((candidate) => candidate.id === wantedKey && candidate.usable);
      if (wanted) go({ step: 'signin', keyId: wanted.id });
    });
  }, [wantedKey, go]);

  useEffect(() => {
    // A finished or failed sign-in from an earlier visit says nothing about this one.
    void window.electronAPI?.signInStatus().then((now) => {
      if (now.phase === 'waiting' || now.phase === 'checking' || now.phase === 'api-disabled') setStatus(now);
    });
    return window.electronAPI?.onSignInStatus((next) => {
      setStatus(next);
      if (next.phase === 'done') {
        localStorage.removeItem(PROGRESS_KEY);
        addLog('auth', `Channel connected: ${next.channel.title}`, 'User', next.channel.title, 'success');
      }
      if (next.phase === 'error') addLog('auth', `Sign-in failed (${next.code})`, 'User', undefined, 'error');
    });
  }, []);

  const takeKey = useCallback((added: GoogleKey, nextStep: StepId) => {
    setKeys((prev) => [...prev.filter((other) => other.id !== added.id), added]);
    const next: Progress = { step: nextStep, keyId: added.id };
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
    setProgress(next);
    setOpened(null);
    setError(null);
  }, []);

  const addKey = async (input: string | { clientId: string; clientSecret: string }) => {
    const result = await window.electronAPI?.addKey(input);
    if (!result) return;
    if (result.ok) takeKey(result.key, 'api');
    else setError(result.message);
  };

  const chooseFile = async () => {
    setError(null);
    const result = await window.electronAPI?.chooseKeyFile();
    if (!result) return;
    if (!result.ok) setError(result.message);
    else if (result.key) takeKey(result.key, 'api');
  };

  const acceptsFile = !current || current.id === 'key';
  const onDrop = async (event: DragEvent) => {
    event.preventDefault();
    setDropping(false);
    const file = event.dataTransfer.files[0];
    if (!file || !acceptsFile) return;
    if (file.size > 64 * 1024) setError('This is not a Google key file. Choose the JSON file you downloaded from Google Cloud.');
    else await addKey(await file.text());
  };

  const signIn = async () => {
    setError(null);
    const result = await window.electronAPI?.signIn(keyId ?? undefined);
    if (result && !result.ok) setError(result.message);
  };

  const cancelSignIn = () => void window.electronAPI?.cancelSignIn();

  const startOver = () => {
    if (status.phase !== 'idle') cancelSignIn();
    setStatus({ phase: 'idle' });
    go(START);
  };

  const goTo = (step: StepId) => {
    if (status.phase !== 'idle') cancelSignIn();
    setStatus({ phase: 'idle' });
    go({ step });
  };

  const openPage = (url: string) => {
    openExternalLink(url);
    if (current) setOpened(current.id);
  };

  /* ── Left column ──────────────────────────────────────────────────────── */

  const stepAction = (): ReactNode => {
    if (!current) return null;
    const isOpened = opened === current.id;
    const next = STEPS[currentIndex + 1];

    if (current.id === 'signin') {
      return (
        <SignInAction
          status={status}
          onSignIn={signIn}
          onCancel={cancelSignIn}
          onNewKey={() => { cancelSignIn(); setStatus({ phase: 'idle' }); go({ step: 'project', keyId: null }); }}
        />
      );
    }

    if (current.id === 'api') {
      const url = cloudPage(waitingForApi ? status.enableApiUrl : key?.enableApiUrl ?? '/apis/library/youtube.googleapis.com');
      return (
        <>
          {waitingForApi && <p className="mb-4 text-sm text-white">You are signed in. YouTube is still off in your project.</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant={isOpened && !waitingForApi ? 'quiet' : 'accent'} onClick={() => openPage(url)}>Open Google</Button>
            {!waitingForApi && <Button variant={isOpened ? 'accent' : 'quiet'} onClick={() => goTo('signin')}>It’s on, next</Button>}
          </div>
          {waitingForApi && <Waiting>Checking every few seconds. It can take a minute after you press Enable.</Waiting>}
        </>
      );
    }

    if (current.id === 'key') {
      return (
        <>
          <Button variant={isOpened ? 'quiet' : 'accent'} onClick={() => openPage(current.url!)}>Open Google</Button>
          <button
            type="button"
            onClick={chooseFile}
            className={`mt-4 flex w-full cursor-pointer flex-col items-center rounded-card border-2 border-dashed px-4 py-6 text-center transition-colors hover:border-white ${isOpened ? 'border-accent' : 'border-line'}`}
          >
            <span className="text-base font-medium text-white">Drop the file here</span>
            <span className="mt-1 text-sm text-muted">or click to choose it</span>
          </button>
          <PasteKey onAdd={(clientId, clientSecret) => addKey({ clientId, clientSecret })} />
        </>
      );
    }

    return (
      <>
        {current.id === 'branding' && <CopyValues />}
        <div className="flex flex-wrap gap-2">
          <Button variant={isOpened ? 'quiet' : 'accent'} onClick={() => openPage(current.url!)}>Open Google</Button>
          {next && <Button variant={isOpened ? 'accent' : 'quiet'} onClick={() => goTo(next.id)}>Done, next</Button>}
        </div>
      </>
    );
  };

  const done = status.phase === 'done' ? status.channel : null;

  let left: ReactNode;
  if (done) {
    left = (
      <>
        <h1 className="text-4xl font-medium leading-[1.05] tracking-[-0.03em]">{done.title} is connected</h1>
        <p className="mt-4 text-base text-muted">Drop beats and covers, pick release times, and Youpload does the rest from this computer.</p>
        <div className="mt-8 flex flex-col items-start gap-3">
          <Button size="lg" onClick={() => navigate('/menu')}>Open Studio</Button>
          <Button variant="ghost" className="!px-0 !border-transparent hover:!bg-transparent underline underline-offset-4" onClick={startOver}>Add another channel</Button>
        </div>
        <p className="mt-10 border-t border-line-soft pt-6 text-sm text-muted">
          Coming from the old Youpload? Export your templates there, then import them in Settings, Templates.
        </p>
      </>
    );
  } else if (!current) {
    const usable = keys.filter((candidate) => candidate.usable);
    left = (
      <>
        <h1 className="text-4xl font-medium leading-[1.05] tracking-[-0.03em]">{hasChannel ? 'Add a channel' : 'Connect your channel'}</h1>
        <p className="mt-4 text-base text-muted">
          Youpload is free and has no server. It uploads with your own Google key. You create it once in 7 short steps, and it works for personal and brand channels.
        </p>
        {usable.length > 0 && (
          <div className="mt-8">
            <p className="mb-3 text-base font-medium">Use a key you already have</p>
            <div className="space-y-2">
              {usable.map((candidate) => (
                <Choice
                  key={candidate.id}
                  title={candidate.projectId || `Project ${candidate.projectNumber}`}
                  text={candidate.channels.length ? `Used by ${candidate.channels.join(', ')}` : 'Not used yet'}
                  onClick={() => go({ step: 'signin', keyId: candidate.id })}
                />
              ))}
            </div>
          </div>
        )}
        <div className="mt-8 flex flex-col items-start gap-5">
          <Button size="lg" variant={usable.length ? 'quiet' : 'accent'} onClick={() => go({ step: 'project', keyId: null })}>{usable.length ? 'Create a new key' : 'Start'}</Button>
          <button type="button" className={TEXT_LINK} onClick={chooseFile}>I have a key file</button>
        </div>
        {error && <ErrorText>{error}</ErrorText>}
      </>
    );
  } else {
    left = (
      <>
        <ol>
          {STEPS.map((step, i) => {
            const isCurrent = i === currentIndex;
            const isDone = i < currentIndex;
            return (
              <li key={step.id} aria-current={isCurrent ? 'step' : undefined} className="relative flex gap-4 pb-1">
                {i < STEPS.length - 1 && <span aria-hidden="true" className="absolute left-[15px] top-9 bottom-0 w-0.5 bg-raised" />}
                <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-medium tabular-nums ${isCurrent ? 'bg-accent text-ink' : isDone ? 'bg-white text-ink' : 'bg-raised text-muted'}`}>
                  {isDone ? <Check size={16} strokeWidth={3} /> : i + 1}
                </span>
                <div className="min-w-0 flex-1 pb-4">
                  {isCurrent ? (
                    <>
                      <h1 className="text-2xl font-medium leading-9 tracking-[-0.02em]">{step.title}</h1>
                      <p className="mb-5 mt-1 text-base text-muted">{step.text}</p>
                      {stepAction()}
                      {error && <ErrorText>{error}</ErrorText>}
                    </>
                  ) : isDone ? (
                    <button type="button" onClick={() => goTo(step.id)} className="h-9 cursor-pointer text-base text-white hover:underline underline-offset-4">{step.title}</button>
                  ) : (
                    <p className="text-base leading-9 text-subtle">{step.title}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <button type="button" className={`${TEXT_LINK} mt-2 self-start`} onClick={startOver}>Start over</button>
      </>
    );
  }

  return (
    <div
      className="flex h-screen overflow-hidden bg-ink font-sans text-white"
      onDragOver={(event) => { event.preventDefault(); if (acceptsFile) setDropping(true); }}
      onDragLeave={(event) => { if (event.relatedTarget === null) setDropping(false); }}
      onDrop={onDrop}
    >
      <section className="flex w-[430px] shrink-0 flex-col">
        <div style={drag} className="flex shrink-0 items-center justify-between px-9 pb-5 pt-14">
          <Logo size="lg" />
          {hasChannel && !done && (
            <button type="button" style={noDrag} aria-label="Back to Studio" title="Back to Studio" onClick={() => { cancelSignIn(); navigate('/menu'); }} className="grid h-10 w-10 cursor-pointer place-items-center rounded-control text-muted hover:bg-surface hover:text-white">
              <X size={20} />
            </button>
          )}
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-9 pb-9 pt-5">{left}</div>
      </section>

      <section className={`relative m-3 ml-0 flex min-w-0 flex-1 flex-col overflow-hidden rounded-card transition-colors duration-300 ${done ? 'bg-block-mint' : current?.tone ?? 'bg-block-yellow'}`}>
        <div aria-hidden="true" style={drag} className="h-9 shrink-0" />
        <div className="min-h-0 flex-1 px-10 pb-8">
          {done ? <ConnectedPicture title={done.title} thumbnail={done.thumbnail} />
            : current ? <MockTheme><MockBrowser key={current.id} frames={current.frames} /></MockTheme>
              : <StartPicture />}
        </div>
        {dropping && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-accent text-ink">
            <p className="text-5xl font-medium tracking-[-0.03em]">Drop the key file</p>
          </div>
        )}
      </section>
    </div>
  );
}

/* ── Parts ──────────────────────────────────────────────────────────────── */

function ErrorText({ children }: { children: ReactNode }) {
  return <p role="alert" className="mt-4 text-sm leading-relaxed text-danger">{children}</p>;
}

function Waiting({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="mt-4 flex items-start gap-3 text-sm leading-relaxed text-muted">
      <span aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-raised border-t-accent" />
      {children}
    </p>
  );
}

function Choice({ title, text, onClick }: { title: string; text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="block w-full cursor-pointer rounded-card border border-line px-5 py-4 text-left transition-colors hover:border-accent hover:bg-surface">
      <span className="block truncate text-lg font-medium tracking-tight">{title}</span>
      <span className="mt-0.5 block text-sm text-muted">{text}</span>
    </button>
  );
}

function CopyValues() {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef(0);
  const copy = async (value: string) => {
    await window.electronAPI?.clipboardWriteText?.(value);
    setCopied(value);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(null), 2000);
  };
  return (
    <ul className="mb-5 divide-y divide-line-soft rounded-card border border-line">
      {BRANDING_VALUES.map(({ label, value }) => (
        <li key={label} className="flex items-center gap-3 px-4 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-muted">{label}</span>
            <span className="block truncate text-sm text-white" title={value}>{value.replace('https://', '')}</span>
          </span>
          <Button size="sm" variant="quiet" aria-label={`Copy ${label}`} onClick={() => copy(value)}>{copied === value ? 'Copied' : 'Copy'}</Button>
        </li>
      ))}
    </ul>
  );
}

function PasteKey({ onAdd }: { onAdd: (clientId: string, clientSecret: string) => void }) {
  const [open, setOpen] = useState(false);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  if (!open) return <button type="button" className={`${TEXT_LINK} mt-4`} onClick={() => setOpen(true)}>Paste the ID and secret instead</button>;
  const field = 'h-11 w-full rounded-control border border-line bg-inset px-3 text-sm text-white outline-none focus:border-accent';
  return (
    <form className="mt-4 space-y-2" onSubmit={(event) => { event.preventDefault(); onAdd(clientId, clientSecret); }}>
      <input className={field} placeholder="Client ID" aria-label="Client ID" value={clientId} onChange={(e) => setClientId(e.target.value)} autoFocus />
      <input className={field} type="password" placeholder="Client secret" aria-label="Client secret" autoComplete="off" value={clientSecret} onChange={(e) => setClientSecret(e.target.value)} />
      <Button type="submit" size="sm" variant="quiet" disabled={!clientId.trim() || !clientSecret.trim()}>Add key</Button>
    </form>
  );
}

function SignInAction({ status, onSignIn, onCancel, onNewKey }: {
  status: SignInStatus;
  onSignIn: () => void;
  onCancel: () => void;
  onNewKey: () => void;
}) {
  if (status.phase === 'checking') return <Waiting>Google answered. Opening your channel…</Waiting>;
  const waiting = status.phase === 'waiting';
  const keyIsBad = status.phase === 'error' && status.code.startsWith('KEY_');
  return (
    <>
      {status.phase === 'error' && <p role="alert" className="mb-4 text-sm leading-relaxed text-danger">{status.message}</p>}
      <div className="flex flex-wrap gap-2">
        {keyIsBad
          ? <Button variant="accent" onClick={onNewKey}>Add another key</Button>
          : <Button variant={waiting ? 'quiet' : 'accent'} onClick={onSignIn}>{waiting ? 'Open the page again' : status.phase === 'error' ? 'Try again' : 'Sign in with Google'}</Button>}
        {waiting && <Button variant="ghost" className="!border-transparent" onClick={onCancel}>Cancel</Button>}
      </div>
      {waiting && <Waiting>Waiting for you to finish in the browser.</Waiting>}
      {(waiting || status.phase === 'error') && (
        <div className="mt-5 rounded-card border border-line px-4 py-4">
          <p className="text-sm font-medium text-white">Google says “Access blocked”?</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">The key comes from a project that was not set up with these steps.</p>
          <button type="button" className={`${HELP_LINK} mt-3`} onClick={onNewKey}>Create a new key</button>
        </div>
      )}
    </>
  );
}

/** Your computer, your key, your channel: nothing in between. */
function StartPicture() {
  return (
    <div className="grid h-full place-items-center text-ink">
      <div className="w-full max-w-[760px]">
        <div className="relative flex items-center justify-between">
          <span aria-hidden="true" className="absolute inset-x-[90px] top-1/2 h-1 -translate-y-1/2 bg-ink" />
          <span className="relative"><LogoMark height={210} /></span>
          <motion.svg
            aria-hidden="true"
            className="relative"
            width="150"
            height="84"
            viewBox="0 0 150 84"
            initial={{ x: -120 }}
            animate={{ x: 0 }}
            transition={{ duration: 1.1, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            <g fill="#FFFFFF" stroke="#000000" strokeWidth="5" strokeLinejoin="round">
              <path d="M66 34H144V50H132V66H118V50H104V60H90V50H66Z" />
              <circle cx="40" cy="42" r="36" />
              <circle cx="32" cy="42" r="10" fill="#FFE566" />
            </g>
          </motion.svg>
          <span className="relative grid h-[190px] w-[190px] place-items-center rounded-full border-[5px] border-ink bg-white">
            <YoutubeIcon size={120} className="text-[#FF0033]" />
          </span>
        </div>
        <p className="mt-14 text-center text-3xl font-medium leading-tight tracking-[-0.03em] text-balance">
          Your computer, your key, your channel. Nothing in between.
        </p>
      </div>
    </div>
  );
}

function ConnectedPicture({ title, thumbnail }: { title: string; thumbnail: string | null }) {
  return (
    <div className="grid h-full place-items-center">
      <motion.div className="flex items-center" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 16 }}>
        <LogoMark height={240} />
        <span className="-ml-8 rounded-full border-[5px] border-ink">
          <ChannelAvatar src={thumbnail} name={title} className="h-[220px] w-[220px] text-7xl" />
        </span>
      </motion.div>
    </div>
  );
}
