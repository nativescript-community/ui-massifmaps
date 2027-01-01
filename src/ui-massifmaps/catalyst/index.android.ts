import type { MassifMap } from '../ui';
import type { CatalystMapOptions } from './index.common';

export * from './index.common';

export const isCatalyst = false;

export function installCatalystMap(map: MassifMap<any>, options?: CatalystMapOptions) {
    return () => {};
}
