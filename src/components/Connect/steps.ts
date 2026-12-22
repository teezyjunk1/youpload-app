import { cloudPage } from '../../utils/googleCloud';
import type { Frame } from './MockBrowser';
import { accountFrame, apiFrames, brandingFrames, consentFrames, keyFrames, projectFrames, publishFrames, signInFrames } from './scenes';

export type StepId = 'project' | 'consent' | 'branding' | 'publish' | 'key' | 'api' | 'signin';

export interface Step {
  id: StepId;
  title: string;
  text: string;
  /** Page in Google Cloud where the step happens. The API page depends on the key, so it is not here. */
  url?: string;
  frames: Frame[];
  /** Flat color behind the film. */
  tone: string;
}

const REPO = 'https://github.com/teezyjunk1/youpload-app';

/** Google asks every published project for these. They point to Youpload's public page. */
export const BRANDING_VALUES = [
  { label: 'Application home page', value: REPO },
  { label: 'Privacy policy link', value: `${REPO}/blob/main/PRIVACY.md` },
  { label: 'Authorized domain', value: 'github.com' },
];

const SAME_ACCOUNT = accountFrame('Choose the same Google account.');

/** One way for every channel, personal or brand: the user's own Google project, published. */
export const STEPS: Step[] = [
  {
    id: 'project',
    title: 'Create a project',
    text: 'It is free and asks for no card. On your first visit Google may ask you to accept its terms or turn on 2-Step Verification.',
    url: cloudPage('/projectcreate'),
    frames: [accountFrame('Choose your Google account.'), ...projectFrames],
    tone: 'bg-block-sky',
  },
  {
    id: 'consent',
    title: 'Describe the app',
    text: 'Four short questions about your project.',
    url: cloudPage('/auth/overview/create'),
    frames: [SAME_ACCOUNT, ...consentFrames],
    tone: 'bg-block-sand',
  },
  {
    id: 'branding',
    title: 'Add the links',
    text: 'Google needs them before it lets you publish.',
    url: cloudPage('/auth/branding'),
    frames: [SAME_ACCOUNT, ...brandingFrames],
    tone: 'bg-block-mint',
  },
  {
    id: 'publish',
    title: 'Publish',
    text: 'Without this Google signs you out every 7 days.',
    url: cloudPage('/auth/audience'),
    frames: [SAME_ACCOUNT, ...publishFrames],
    tone: 'bg-block-yellow',
  },
  {
    id: 'key',
    title: 'Create your key',
    text: 'The file you download here connects Youpload to your project.',
    url: cloudPage('/auth/clients/create'),
    frames: [SAME_ACCOUNT, ...keyFrames],
    tone: 'bg-block-sky',
  },
  {
    id: 'api',
    title: 'Turn on YouTube',
    text: 'New projects start with YouTube switched off.',
    frames: [SAME_ACCOUNT, ...apiFrames],
    tone: 'bg-block-mint',
  },
  {
    id: 'signin',
    title: 'Sign in',
    text: 'Your browser opens and Google asks what Youpload may do. It can upload videos and see your channel, nothing else.',
    frames: signInFrames,
    tone: 'bg-block-yellow',
  },
];
