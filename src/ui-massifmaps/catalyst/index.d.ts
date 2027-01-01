import type { MassifMap } from '../ui';
import type { CatalystMapOptions } from './index.common';

export * from './index.common';

/** True when the app runs as a Mac Catalyst app: the only place the mouse and trackpad input is installed. */
export const isCatalyst: boolean;

/**
 * Mouse and trackpad input on a map, from `@nativescript-community/ui-catalyst` (an optional peer: install it to use this): the wheel and two-finger scroll zoom
 * toward the cursor (or pan), the trackpad pinches and turns, a right-button drag or option + left-drag turns around the centre and tilts, a right click raises
 * `mapSecondaryClicked` on the map and calls `onSecondaryClick`. A left click and left drag stay the map's own. The same math as the SDK's web map view.
 *
 * Call it with the map (from `mapReady`, or before: it waits for it). Returns the uninstall. Does nothing, and returns a no-op, outside Mac Catalyst (and on Android).
 */
export function installCatalystMap(map: MassifMap<any>, options?: CatalystMapOptions): () => void;
