import type { CSSProperties, ReactNode } from 'react';
import { GoogleIcon, YoutubeIcon } from '../ui/icons';
import type { Frame } from './MockBrowser';
import { useMock } from './mockTheme';

// Drawings of Google's pages in the order the user meets them, checked against
// the live pages on 2026-12-22. Titles, labels, buttons and their order match;
// long help texts are shortened. When Google changes a page, change it here.

const CONSOLE = 'console.cloud.google.com';
const SIGN_IN_URL = 'accounts.google.com';
const EMAIL = 'you@gmail.com';
const APP = 'youpload';

/* ── Google Cloud: pieces ───────────────────────────────────────────────── */

const NAV = ['Overview', 'Branding', 'Audience', 'Clients', 'Data Access', 'Verification Center', 'Settings'];

function Console({ active, title, back, project = APP, children, overlay }: {
  /** Selected item of the "Google Auth Platform" menu; pages outside it have no menu. */
  active?: string;
  title: string;
  back?: boolean;
  project?: string | null;
  children: ReactNode;
  overlay?: ReactNode;
}) {
  const c = useMock();
  return (
    <div className="flex h-full flex-col text-[15px]">
      <div className="flex h-12 shrink-0 items-center gap-4 px-5">
        <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4"><path d="M3 6h18M3 12h18M3 18h18" /></svg>
        <span className="text-[17px] font-medium">Google Cloud</span>
        {project && (
          <span data-t="project" className="flex h-8 items-center gap-2 rounded-[14px] px-3.5 font-medium" style={{ border: `1.5px solid ${c.primary}` }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="7" cy="5" r="4" /><circle cx="17" cy="12" r="4" /><circle cx="7" cy="19" r="4" /></svg>
            {project}
          </span>
        )}
        <span className="h-8 min-w-0 flex-1 truncate rounded-[10px] px-4 text-[13px] leading-8" style={{ background: c.search, color: c.soft }}>Search (/) for resources, docs, products, and more</span>
        <span className="h-7 w-7 rounded-full" style={{ background: '#8CC8FF' }} />
      </div>
      <div className="flex min-h-0 flex-1">
        {active && (
          <div className="w-[200px] shrink-0 pr-3 pt-3">
            <p className="truncate px-5 pb-3 text-[16px]">Google Auth Platform</p>
            <ul style={{ color: c.soft }}>
              {NAV.map((item) => (
                <li key={item} className="rounded-r-[8px] py-1.5 pl-5" style={item === active ? { background: c.tint, color: c.text, boxShadow: `inset 4px 0 0 ${c.soft}` } : undefined}>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className={`min-w-0 flex-1 overflow-hidden rounded-tl-[18px] px-8 pt-4 ${active ? '' : 'ml-3'}`} style={{ background: c.panel }}>
          <p className="flex items-center gap-4 pb-1 text-[17px] font-medium">
            {back && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={c.primary} strokeWidth="2.4"><path d="M20 12H5m6-7l-7 7 7 7" /></svg>}
            {title}
          </p>
          {children}
        </div>
      </div>
      {overlay && <div className="absolute inset-0 grid place-items-center" style={{ background: c.scrim }}>{overlay}</div>}
    </div>
  );
}

/** Google Cloud's button: filled for the main action, outlined for the rest. */
function Btn({ t, children, filled, off }: { t?: string; children: ReactNode; filled?: boolean; off?: boolean }) {
  const c = useMock();
  const style: CSSProperties = filled
    ? { background: c.primary, color: c.onPrimary }
    : { border: `1.5px solid ${c.line}`, color: off ? c.line : c.primary };
  return <span data-t={t} className="inline-flex h-9 items-center rounded-[11px] px-4 text-[14px] font-medium" style={style}>{children}</span>;
}

function Section({ children, t }: { children: ReactNode; t?: string }) {
  return <p data-t={t} className="mt-5 w-fit rounded-[6px] text-[20px] leading-tight">{children}</p>;
}

function Note({ children }: { children: ReactNode }) {
  const c = useMock();
  return <p className="mt-1 w-[480px] text-[13px] leading-snug" style={{ color: c.soft }}>{children}</p>;
}

function Field({ t, label, value, hint, list }: { t?: string; label: string; value?: ReactNode; hint?: string; list?: boolean }) {
  const c = useMock();
  return (
    <div className="mt-4 w-[480px]">
      <div data-t={t} className="relative flex h-11 items-center justify-between rounded-[10px] px-3.5" style={{ border: `1.5px solid ${c.line}` }}>
        {value && <span className="absolute -top-2.5 left-2.5 px-1 text-[12px] leading-5" style={{ background: c.panel, color: c.soft }}>{label}</span>}
        <span className={typeof value === 'object' ? '' : 'truncate'} style={value ? undefined : { color: c.soft }}>{value || label}</span>
        {list && <span className="h-0 w-0 border-x-[5px] border-t-[6px] border-x-transparent" style={{ borderTopColor: c.text }} />}
      </div>
      {hint && <p className="ml-3.5 mt-1 text-[12px]" style={{ color: c.soft }}>{hint}</p>}
    </div>
  );
}

/** An email the field already took: Google turns it into a chip after Enter. */
function Chip({ children }: { children: ReactNode }) {
  const c = useMock();
  return <span className="rounded-full px-3 py-1 text-[14px] font-medium" style={{ border: `1.5px solid ${c.line}` }}>{children} ✕</span>;
}

function Box({ on }: { on?: boolean }) {
  const c = useMock();
  return (
    <span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[3px]" style={on ? { background: c.primary, color: c.onPrimary } : { border: `2px solid ${c.soft}` }}>
      {on && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4"><path d="M5 13l4 4L19 7" /></svg>}
    </span>
  );
}

function Radio({ t, on, off, title, children }: { t?: string; on?: boolean; off?: boolean; title: string; children: ReactNode }) {
  const c = useMock();
  return (
    <div data-t={t} className="flex w-[480px] items-start gap-3 rounded-[8px]" style={off ? { opacity: 0.55 } : undefined}>
      <span className="mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full" style={{ border: `2px solid ${on ? c.primary : c.soft}` }}>
        {on && <span className="h-2 w-2 rounded-full" style={{ background: c.primary }} />}
      </span>
      <span>
        <span className="block font-medium leading-snug">{title}</span>
        <span className="block text-[13px] leading-snug" style={{ color: c.soft }}>{children}</span>
      </span>
    </div>
  );
}

/* ── Choosing the account ───────────────────────────────────────────────── */

function Account({ t, letter, name, detail, color }: { t?: string; letter: string; name: string; detail: string; color: string }) {
  const c = useMock();
  return (
    <div style={{ borderBottom: `1px solid ${c.line}` }}>
      <div data-t={t} className="flex items-center gap-3.5 rounded-[8px] px-2 py-3">
        <span className="grid h-8 w-8 place-items-center rounded-full font-medium text-ink" style={{ background: color }}>{letter}</span>
        <span>
          <span className="block font-medium leading-tight">{name}</span>
          <span className="block text-[13px]" style={{ color: c.soft }}>{detail}</span>
        </span>
      </div>
    </div>
  );
}

function OtherAccount() {
  const c = useMock();
  return <p className="px-2 py-3.5 pl-[54px] font-medium" style={{ borderBottom: `1px solid ${c.line}` }}>Use another account</p>;
}

/** Google's sign-in card. Signing in to an app has a "Sign in with Google" line, signing in to Google itself has not. */
function SignInCard({ title, app, note, children }: { title: string; app?: boolean; note?: ReactNode; children: ReactNode }) {
  const c = useMock();
  return (
    <div className="grid h-full place-items-center overflow-hidden text-[15px]" style={{ background: c.signInPage, color: c.signInText }}>
      <div className="w-[810px] rounded-[26px] pb-9" style={{ background: c.signInCard }}>
        {app
          ? <p className="flex items-center gap-2.5 px-8 py-3.5 text-[14px]" style={{ borderBottom: `1px solid ${c.line}` }}><GoogleIcon size={18} /> Sign in with Google</p>
          : <p className="px-8 pt-8"><GoogleIcon size={34} /></p>}
        <div className="grid grid-cols-2 gap-8 px-8 pt-7">
          <div>
            <h3 className="text-[31px] leading-tight">{title}</h3>
            {note && <div className="mt-3">{note}</div>}
          </div>
          <div>{children}</div>
        </div>
      </div>
    </div>
  );
}

function Link({ children }: { children: ReactNode }) {
  const c = useMock();
  return <span className="font-medium" style={{ color: c.signIn }}>{children}</span>;
}

/** Every Google Cloud link asks for the account first, see utils/googleCloud. */
export const accountFrame = (caption: string): Frame => ({
  url: SIGN_IN_URL,
  screen: (
    <SignInCard title="Choose an account">
      <Account t="account" letter="Y" name="You" detail={EMAIL} color="#8CC8FF" />
      <OtherAccount />
    </SignInCard>
  ),
  target: 'account',
  caption,
});

/* ── 1. Project ─────────────────────────────────────────────────────────── */

function NewProject({ named }: { named?: boolean }) {
  return (
    <Console title="New Project" project={null}>
      <div className="mt-5" />
      <Field t="name" label="Project name *" value={named ? APP : 'My Project 58213'} hint="Project ID: it cannot be changed later." />
      <Field label="Organization *" value="No organization" hint="Select an organization to attach it to a project." list />
      <Field label="Parent resource *" value="No organization" hint="Select the organization or folder" />
      <div className="mt-5 flex gap-2.5"><Btn t="create" filled>Create</Btn><Btn>Cancel</Btn></div>
    </Console>
  );
}

const PROJECT_URL = `${CONSOLE}/projectcreate`;

export const projectFrames: Frame[] = [
  { url: PROJECT_URL, screen: <NewProject />, target: 'name', caption: 'Change the project name to youpload.' },
  { url: PROJECT_URL, screen: <NewProject named />, target: 'create', caption: 'Press Create and wait about ten seconds.' },
];

/* ── 2. Project configuration ───────────────────────────────────────────── */

const CONFIG_STEPS = ['App Information', 'Audience', 'Contact Information', 'Finish'];

function ProjectConfig({ step, children }: { step: number; children?: ReactNode }) {
  const c = useMock();
  return (
    <Console active="Overview" title="Project configuration">
      <ol className="mt-3">
        {CONFIG_STEPS.map((label, i) => (
          <li key={label} className="pb-2.5">
            <div className="flex items-center gap-3">
              <span className="grid h-5 w-5 place-items-center rounded-full text-[12px] font-medium" style={i <= step ? { background: c.primary, color: c.onPrimary } : { background: c.soft, color: c.panel }}>
                {i < step ? '✓' : i + 1}
              </span>
              <span className="text-[18px]">{label}</span>
            </div>
            {i === step && <div className="ml-8 pb-1">{children}</div>}
          </li>
        ))}
      </ol>
      <div className="mt-1 flex gap-2.5"><Btn t="create" filled>Create</Btn><Btn>Cancel</Btn></div>
    </Console>
  );
}

const CONFIG_URL = `${CONSOLE}/auth/overview/create`;
const Next = () => <div className="mt-3"><Btn t="next">Next</Btn></div>;

const AppInformation = () => (
  <ProjectConfig step={0}>
    <div data-t="info" className="w-[480px]">
      <Field label="App name *" value={APP} />
      <Field label="User support email *" value={EMAIL} list />
    </div>
    <Next />
  </ProjectConfig>
);

export const consentFrames: Frame[] = [
  { url: CONFIG_URL, screen: <AppInformation />, target: 'project', caption: 'Check the top: it says youpload. If not, click it and choose youpload.' },
  { url: CONFIG_URL, screen: <AppInformation />, target: 'info', caption: 'Type youpload, choose your email, press Next.' },
  {
    url: CONFIG_URL,
    screen: (
      <ProjectConfig step={1}>
        <div className="mt-2 space-y-2">
          <Radio off title="Internal">Only available to users within your organization.</Radio>
          <Radio t="external" on title="External">Available to any test user with a Google Account. Your app will start in testing mode…</Radio>
        </div>
        <Next />
      </ProjectConfig>
    ),
    target: 'external',
    caption: 'Choose External, press Next.',
  },
  {
    url: CONFIG_URL,
    screen: (
      <ProjectConfig step={2}>
        <Field t="contact" label="Email addresses *" value={<Chip>{EMAIL}</Chip>} hint="These email addresses are for Google to notify you about any changes to your project." />
        <Next />
      </ProjectConfig>
    ),
    target: 'contact',
    caption: 'Type your email, press Enter, then Next.',
  },
  {
    url: CONFIG_URL,
    screen: (
      <ProjectConfig step={3}>
        <div data-t="agree" className="mt-2 flex w-fit items-center gap-3 rounded-[6px]"><Box on /> I agree to the Google API Services: User Data Policy.</div>
        <div className="mt-3"><Btn>Continue</Btn></div>
      </ProjectConfig>
    ),
    target: 'agree',
    caption: 'Tick the agreement, press Continue.',
  },
  { url: CONFIG_URL, screen: <ProjectConfig step={4} />, target: 'create', caption: 'Press Create.' },
];

/* ── 3. Branding ────────────────────────────────────────────────────────── */

const HOME_PAGE = 'https://github.com/teezyjunk1/youpload-app';
const BRANDING_URL = `${CONSOLE}/auth/branding`;

const BrandingTop = () => (
  <Console active="Branding" title="Branding">
    <Section>App information</Section>
    <Field label="App name *" value={APP} />
    <Field label="User support email *" value={EMAIL} list />
    <Section>App logo</Section>
    <Note>This is your logo. It helps people recognize your app and is displayed on the OAuth consent screen.</Note>
    <Field label="Logo file to upload" />
    <Section t="domain">App domain</Section>
    <Note>To protect you and your users, Google only allows apps using OAuth to use Authorized Domains.</Note>
  </Console>
);

function BrandingDomain({ domain }: { domain?: 'missing' | 'added' }) {
  const c = useMock();
  return (
    <Console active="Branding" title="Branding">
      <Section>App domain</Section>
      <div data-t="links" className="w-[480px]">
        <Field label="Application home page" value={HOME_PAGE} />
        <Field label="Application privacy policy link" value={`${HOME_PAGE}/blob/main/PRIVACY.md`} />
      </div>
      <Field label="Application terms of service link" />
      <p className="mt-5 font-medium">Authorized domains</p>
      <Note>When a domain is used on the consent screen or in an OAuth client’s configuration, it must be pre-registered here.</Note>
      {domain === 'added'
        ? <Field t="github" label="Authorized domain 1 *" value="github.com" />
        : <p className="mt-3 text-[13px]" style={{ color: c.alert }}>Missing domain: github.com</p>}
      <div className="mt-3"><Btn t="add">+ Add domain</Btn></div>
    </Console>
  );
}

const BrandingBottom = () => (
  <Console active="Branding" title="Branding">
    <p className="mt-5 font-medium">Authorized domains</p>
    <Field label="Authorized domain 1 *" value="github.com" />
    <div className="mt-3"><Btn>+ Add domain</Btn></div>
    <Section>Developer contact information</Section>
    <Field label="Email addresses *" value={<Chip>{EMAIL}</Chip>} hint="These email addresses are for Google to notify you about any changes to your project." />
    <div className="mt-6 flex gap-2.5"><Btn t="save" filled>Save</Btn><Btn>Discard changes</Btn></div>
  </Console>
);

export const brandingFrames: Frame[] = [
  { url: BRANDING_URL, screen: <BrandingTop />, target: 'domain', caption: 'Scroll down to App domain. Leave the logo empty.' },
  { url: BRANDING_URL, screen: <BrandingDomain />, target: 'links', caption: 'Paste the first two values from the left.' },
  { url: BRANDING_URL, screen: <BrandingDomain domain="missing" />, target: 'add', caption: 'Press Add domain.' },
  { url: BRANDING_URL, screen: <BrandingDomain domain="added" />, target: 'github', caption: 'Paste github.com.' },
  { url: BRANDING_URL, screen: <BrandingBottom />, target: 'save', caption: 'Scroll to the bottom and press Save.' },
];

/* ── 4. Publishing ──────────────────────────────────────────────────────── */

function Audience({ live, overlay }: { live?: boolean; overlay?: ReactNode }) {
  return (
    <Console active="Audience" title="Audience" overlay={overlay}>
      <Section>Publishing status</Section>
      <p data-t="status" className="mt-4 w-fit rounded-[6px] font-medium">{live ? 'In production' : 'Testing'}</p>
      <div className="mt-2.5"><Btn t="publish">{live ? 'Back to testing' : 'Publish app'}</Btn></div>
      <Section>User type</Section>
      <p className="mt-4 font-medium">External</p>
      <div className="mt-2.5"><Btn off>Make internal</Btn></div>
      <Section>OAuth user cap</Section>
      <Note>{live ? 'The user cap limits the number of users that can grant permission to your app…' : 'While publishing status is set to "Testing", only test users are able to access the app…'}</Note>
    </Console>
  );
}

function PublishDialog() {
  const c = useMock();
  return (
    <div className="w-[470px] rounded-[14px] p-6" style={{ background: c.panel }}>
      <p className="text-[19px]">Push to production?</p>
      <p className="mt-3 text-[14px]">Your app will be available to any user with a Google Account.</p>
      <p className="mt-2 text-[14px]">If your app’s configuration has more than 10 domains, has a logo, or requests sensitive or restricted scopes, you will need to submit for verification.</p>
      <div className="mt-5 flex justify-end gap-2.5"><Btn>Cancel</Btn><Btn t="confirm">Confirm</Btn></div>
    </div>
  );
}

const AUDIENCE_URL = `${CONSOLE}/auth/audience`;

export const publishFrames: Frame[] = [
  { url: AUDIENCE_URL, screen: <Audience />, target: 'publish', caption: 'Press Publish app.' },
  { url: AUDIENCE_URL, screen: <Audience overlay={<PublishDialog />} />, target: 'confirm', caption: 'Press Confirm. You don’t need to submit anything: the app is only for you.' },
  { url: AUDIENCE_URL, screen: <Audience live />, target: 'status', caption: 'Done when it says “In production”.' },
];

/* ── 5. Key ─────────────────────────────────────────────────────────────── */

const CLIENT_TYPES = ['Web application', 'Android', 'Chrome Extension', 'iOS', 'TVs and Limited Input devices', 'Desktop app'];
const CLIENT_URL = `${CONSOLE}/auth/clients/create`;

function NewClient({ open, overlay }: { open?: boolean; overlay?: ReactNode }) {
  const c = useMock();
  return (
    <Console active="Clients" title="Create OAuth client ID" back overlay={overlay}>
      <Note>A client ID is used to identify a single app to Google’s OAuth servers. If your app runs on multiple platforms, each will need its own client ID.</Note>
      <Field label="Application type *" value={open ? ' ' : 'Desktop app'} list />
      {open ? (
        <ul className="relative -mt-7 ml-2 w-[464px] rounded-[10px] py-1.5" style={{ background: c.page, boxShadow: '0 3px 10px rgb(0 0 0 / 0.3)' }}>
          {CLIENT_TYPES.map((type) => <li key={type} data-t={type === 'Desktop app' ? 'type' : undefined} className="mx-1.5 rounded-[6px] px-3 py-2">{type}</li>)}
        </ul>
      ) : (
        <>
          <Field label="Name *" value="Desktop client 1" hint="The name of your OAuth 2.0 client." />
          <div className="mt-5 flex items-center gap-3"><Box /> Use this client for an AI-powered agent</div>
          <p className="mt-5 text-[14px]">Note: It may take 5 minutes to a few hours for settings to take effect</p>
          <div className="mt-3 flex gap-2.5"><Btn t="create" filled>Create</Btn><Btn>Cancel</Btn></div>
        </>
      )}
    </Console>
  );
}

function KeyDialog() {
  const c = useMock();
  return (
    <div className="w-[470px] rounded-[14px] p-6" style={{ background: c.panel }}>
      <p className="text-[19px]">OAuth client created</p>
      {['Client ID', 'Client secret'].map((label, i) => (
        <div key={label} className="mt-4">
          <p className="text-[13px]" style={{ color: c.soft }}>{label}</p>
          <span className="mt-1.5 block h-3 rounded-full" style={{ background: c.line, width: i ? 190 : 340 }} />
        </div>
      ))}
      <p className="mt-4 text-[13px]" style={{ color: c.soft }}>Status</p>
      <p className="text-[14px]">Enabled</p>
      <div className="mt-4">
        <Btn t="download">
          <svg className="mr-2" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M12 4v11m-5-5l5 5 5-5M5 20h14" /></svg>
          Download JSON
        </Btn>
      </div>
      <p className="mt-3 text-right font-medium" style={{ color: c.primary }}>OK</p>
    </div>
  );
}

/** The browser's own list of downloads, with the key file in it. */
function Downloaded({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <div className="absolute right-4 top-3 w-[330px] rounded-[14px] border-2 border-ink bg-surface p-4 text-white">
        <p className="text-[13px] text-muted">Downloads</p>
        <div data-t="file" className="mt-2 flex items-center gap-3 rounded-[8px]">
          <span className="grid h-11 w-9 shrink-0 place-items-center rounded-[5px] bg-accent font-mono text-[11px] font-medium text-ink">{'{ }'}</span>
          <span className="min-w-0 truncate text-[15px]">client_secret_1234.json</span>
        </div>
      </div>
    </>
  );
}

export const keyFrames: Frame[] = [
  { url: CLIENT_URL, screen: <NewClient open />, target: 'type', caption: 'Open Application type and choose Desktop app.' },
  { url: CLIENT_URL, screen: <NewClient />, target: 'create', caption: 'Leave the rest as it is. Press Create.' },
  { url: CLIENT_URL, screen: <NewClient overlay={<KeyDialog />} />, target: 'download', caption: 'Scroll down and press Download JSON. It wakes up after a few seconds.' },
  { url: CLIENT_URL, screen: <Downloaded><NewClient overlay={<KeyDialog />} /></Downloaded>, target: 'file', caption: 'Drag the file into Youpload.' },
];

/* ── 6. YouTube Data API ────────────────────────────────────────────────── */

function YoutubeLogo() {
  return (
    <span className="relative h-[76px] w-[76px] shrink-0">
      <span className="absolute inset-[24px] bg-white" />
      <YoutubeIcon size={76} className="relative text-[#DB3B2B]" />
    </span>
  );
}

function ApiPage() {
  const c = useMock();
  return (
    <Console title="Product details" back>
      <div className="mt-5 flex gap-6 pl-6">
        <YoutubeLogo />
        <div>
          <p className="text-[22px] leading-tight">YouTube Data API v3</p>
          <p className="mt-1.5 text-[14px] underline" style={{ color: c.primary }}>Google</p>
          <p className="mt-4 w-[430px] text-[14px]" style={{ color: c.soft }}>The YouTube Data API v3 is an API that provides access to YouTube data, such as videos, playlists,…</p>
          <div className="mt-6 flex items-center gap-2.5"><Btn t="enable" filled>Enable</Btn><Btn>Try this API ↗</Btn></div>
        </div>
      </div>
      <p className="mt-10 flex gap-10 pl-6 text-[14px] font-medium">{['Overview', 'Documentation', 'Support', 'Related Products'].map((tab) => <span key={tab}>{tab}</span>)}</p>
    </Console>
  );
}

/** Google opens this page by itself once the API is on. */
function ApiEnabled() {
  const c = useMock();
  return (
    <Console title="API/Service Details" back>
      <div className="mt-5 flex gap-6 pl-6">
        <YoutubeLogo />
        <div>
          <p className="text-[22px] leading-tight">YouTube Data API v3</p>
          <p className="mt-2 w-[430px] text-[14px]" style={{ color: c.soft }}>The YouTube Data API v3 is an API that provides access to YouTube data, such as videos, playlists, and channels.</p>
          <p className="mt-3 text-[14px]">By Google</p>
        </div>
      </div>
      <div className="mt-7 flex gap-5 pl-6 text-[14px]">
        {[['Service name', 'youtube.googleapis.com'], ['Type', 'Public API'], ['Status', 'Enabled']].map(([label, value]) => (
          <div key={label} className="pl-4" style={{ borderLeft: `1px solid ${c.line}` }}>
            <div data-t={label === 'Status' ? 'enabled' : undefined} className="rounded-[6px]">
              <p className="font-medium">{label}</p>
              <p className="mt-1.5">{value}</p>
            </div>
          </div>
        ))}
      </div>
    </Console>
  );
}

export const apiFrames: Frame[] = [
  { url: `${CONSOLE}/apis/library/youtube.googleapis.com`, screen: <ApiPage />, target: 'enable', caption: 'Press Enable.' },
  { url: `${CONSOLE}/apis/api/youtube.googleapis.com`, screen: <ApiEnabled />, target: 'enabled', caption: 'YouTube is on. Come back to Youpload.' },
];

/* ── 7. Signing in ──────────────────────────────────────────────────────── */

const ToApp = () => <p>to continue to <Link>{APP}</Link></p>;

function Pill({ t, children, filled, wide }: { t?: string; children: ReactNode; filled?: boolean; wide?: boolean }) {
  const c = useMock();
  return (
    <span
      data-t={t}
      className={`inline-flex h-10 items-center justify-center rounded-full px-6 text-[14px] font-medium ${wide ? 'flex-1' : ''}`}
      style={filled ? { background: c.signIn, color: c.signInCard } : { border: `1px solid ${c.soft}`, color: c.signIn }}
    >
      {children}
    </span>
  );
}

function Unverified() {
  const c = useMock();
  return (
    <div className="grid h-full place-items-center text-[14px]" style={{ background: c.signInPage, color: c.signInText }}>
      <div className="w-[810px] rounded-[26px] px-8 py-9" style={{ background: c.signInCard }}>
        <svg width="42" height="38" viewBox="0 0 24 22" fill="#B3261E"><path d="M12 0L24 22H0Z" /><path d="M11 8h2v7h-2zM11 17h2v2h-2z" fill="#FFFFFF" /></svg>
        <div className="mt-5 grid grid-cols-2 gap-8">
          <h3 className="text-[31px] leading-tight">Google hasn’t verified this app</h3>
          <div>
            <p>The app is requesting access to some sensitive info in your Google Account. Until the developer (<Link>{EMAIL}</Link>) verifies this app with Google, you shouldn’t use it.</p>
            <div className="mt-5 rounded-[10px] px-5 py-4" style={{ background: c.warning, color: c.alert }}>
              <p>Continue only if you understand the risks and trust the developer ({EMAIL}).</p>
              <span data-t="unsafe" className="mt-3 inline-block rounded-[4px] font-medium underline">Go to {APP} (unsafe)</span>
            </div>
            <div className="mt-8 flex justify-end"><Pill filled>Back to safety</Pill></div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Permissions({ on }: { on?: boolean }) {
  const c = useMock();
  return (
    <>
      <p className="text-[17px]">Select what <Link>{APP}</Link> can access</p>
      <div className="py-3.5" style={{ borderBottom: `1px solid ${c.line}` }}>
        <span data-t="all" className="inline-flex items-center gap-3.5 rounded-[6px]"><Box on={on} /> Select all</span>
      </div>
      {['Manage your YouTube videos.', 'View your YouTube account.'].map((right) => (
        <div key={right} className="flex items-center gap-3 py-2.5" style={{ borderBottom: `1px solid ${c.line}` }}>
          <YoutubeIcon size={20} className="shrink-0 text-[#DB3B2B]" />
          <span className="flex-1">{right}<span className="block text-[13px]"><Link>See access details</Link></span></span>
          <Box on={on} />
        </div>
      ))}
    </>
  );
}

function ConsentTop() {
  const c = useMock();
  return (
    <SignInCard
      app
      title={`${APP} wants access to your Google Account`}
      note={<p className="flex items-center gap-2.5 text-[14px] font-medium"><span className="grid h-6 w-6 place-items-center rounded-full bg-block-mint text-ink">B</span> Your beats</p>}
    >
      <p className="mb-5 rounded-[10px] px-5 py-3.5 text-[13px] leading-snug" style={{ background: c.caution }}>
        This app hasn’t been verified by Google. You should continue only if you know and trust this app developer.
      </p>
      <Permissions />
    </SignInCard>
  );
}

/** The same card scrolled to its end. */
function ConsentBottom() {
  const c = useMock();
  return (
    <div className="flex h-full justify-center text-[14px]" style={{ background: c.signInPage, color: c.signInText }}>
      <div className="mb-10 grid w-[810px] grid-cols-2 gap-8 rounded-b-[26px] px-8 pb-9 pt-5" style={{ background: c.signInCard }}>
        <span />
        <div>
          <Permissions on />
          <p className="mt-6 text-[17px]">Make sure you trust {APP}</p>
          <p className="mt-2 text-[13px] leading-snug" style={{ color: c.soft }}>Review {APP}’s Privacy Policy and Terms of Service to understand how {APP} will process and protect your data.</p>
          <div className="mt-8 flex gap-2.5"><Pill wide>Cancel</Pill><Pill t="continue" wide>Continue</Pill></div>
        </div>
      </div>
    </div>
  );
}

export const signInFrames: Frame[] = [
  {
    url: SIGN_IN_URL,
    screen: (
      <SignInCard app title="Choose an account" note={<ToApp />}>
        <Account t="account" letter="Y" name="You" detail={EMAIL} color="#8CC8FF" />
        <OtherAccount />
      </SignInCard>
    ),
    target: 'account',
    caption: 'Choose the Google account your channel is in.',
  },
  {
    url: SIGN_IN_URL,
    screen: (
      <SignInCard app title="Choose your account or a brand account" note={<ToApp />}>
        <Account letter="Y" name="You" detail={EMAIL} color="#8CC8FF" />
        <Account t="brand" letter="B" name="Your beats" detail="YouTube" color="#7FE0C4" />
      </SignInCard>
    ),
    target: 'brand',
    caption: 'Choose the channel. With a single channel Google skips this page.',
  },
  { url: SIGN_IN_URL, screen: <Unverified />, target: 'unsafe', caption: 'This is your own app, so it is safe. Press the link in the red box.' },
  { url: SIGN_IN_URL, screen: <ConsentTop />, target: 'all', caption: 'Tick “Select all”. No such box? You gave access before, go on.' },
  { url: SIGN_IN_URL, screen: <ConsentBottom />, target: 'continue', caption: 'Scroll down and press Continue.' },
];
