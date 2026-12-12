import { Redirect } from 'expo-router';

import { useApp } from '@/state/AppStateProvider';

/** Entry: onboarding once (finished or skipped), then home. */
export default function Index() {
  const { state } = useApp();
  return <Redirect href={state.onboarded ? '/home' : '/onboarding'} />;
}
