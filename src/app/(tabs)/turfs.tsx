import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';

/** Turfs near me (location, nearest list, turf page with Call) is the plan's phase 3. */
export default function TurfsScreen() {
  return (
    <Screen title="Turfs" subtitle="Turfs near you, with a Call button.">
      <Notice title="Coming soon" body="Turfs near me is being built. It will ask for your location to show the nearest turfs, and still work if you say no." />
    </Screen>
  );
}
