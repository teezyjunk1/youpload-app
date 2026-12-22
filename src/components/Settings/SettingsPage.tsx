import { useState, useEffect } from 'react';
import { ENTER, ENTER_Y } from '@youpload/shared/client/components/ui/motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { PageHeader, Tabs } from '@youpload/shared/client/components/ui/PageHeader';
import { ChannelSettings } from './ChannelSettings';
import { UploadDefaults } from './UploadDefaults';
import { TemplateSettings } from './TemplateSettings';
import { motion, AnimatePresence } from 'framer-motion';

type SettingsTab = 'channels' | 'upload defaults' | 'templates';

const SETTINGS_TABS = [
  { value: 'channels', label: 'Channels' },
  { value: 'upload defaults', label: 'Upload defaults' },
  { value: 'templates', label: 'Templates' },
] as const;

const TAB_PARAM: Record<SettingsTab, string> = {
  channels: 'channels',
  'upload defaults': 'defaults',
  templates: 'templates',
};

function getTabFromLocation(search: string, hash: string): SettingsTab {
  const params = new URLSearchParams(search);
  const tabParam = params.get('tab');
  if (tabParam === 'templates' || hash === '#templates') return 'templates';
  if (tabParam === 'defaults' || tabParam === 'upload defaults' || hash === '#defaults') return 'upload defaults';
  return 'channels';
}

export function SettingsPage() {
  const location = useLocation();
  const [tab, setTab] = useState<SettingsTab>(() => getTabFromLocation(location.search, location.hash));
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tabParam = params.get('tab');
    if (tabParam === 'templates' || location.hash === '#templates') {
      setTab('templates');
    } else if (tabParam === 'defaults' || tabParam === 'upload defaults' || location.hash === '#defaults') {
      setTab('upload defaults');
    } else if (tabParam === 'channels') {
      setTab('channels');
    }
  }, [location.search, location.hash]);

  const selectTab = (t: SettingsTab) => {
    setTab(t);
    // Keep the tab in the URL so it survives reloads and can be linked to.
    navigate({ search: `?tab=${TAB_PARAM[t]}` }, { replace: true });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: ENTER_Y }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={ENTER}
      className="w-full"
    >
      <PageHeader title="Settings" description="Your channels, release schedule, video quality and templates.">
        <Tabs
          label="Settings sections"
          tabs={SETTINGS_TABS}
          value={tab}
          onChange={selectTab}
        />
      </PageHeader>

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
        >
          {tab === 'channels' && <ChannelSettings />}
          {tab === 'upload defaults' && <UploadDefaults />}
          {tab === 'templates' && <TemplateSettings />}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}
