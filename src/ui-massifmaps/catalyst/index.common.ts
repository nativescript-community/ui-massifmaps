/** A point in the view's own coordinates, in dip (UIKit points). */
export interface CatalystMapPoint {
    x: number;
    y: number;
}

/** A place on the map, in degrees. */
export interface CatalystMapPosition {
    latitude: number;
    longitude: number;
}

/** What a two-finger trackpad scroll does: zoom toward the cursor (the web version's wheel), or pan the map. The mouse wheel always zooms. */
export type CatalystMapScrollMode = 'zoom' | 'pan';

type Flag = boolean | (() => boolean);

/**
 * What the module needs of a `@nativescript-community/ui-catalyst` `Catalyst` (its events, as of 1.0): declared here so the module
 * compiles, and is published, with no dependency on that package, which stays an optional peer.
 */
export interface CatalystLike {
    on(event: 'scroll', callback: (event: CatalystScrollEventLike) => void): () => void;
    on(event: 'pinch', callback: (event: CatalystPinchEventLike) => void): () => void;
    on(event: 'rotate', callback: (event: CatalystRotateEventLike) => void): () => void;
    on(event: 'secondaryClick', callback: (event: CatalystClickEventLike) => void): () => void;
    on(event: 'secondaryDrag' | 'modifierDrag', callback: (event: CatalystDragEventLike) => void): () => void;
    detach?(): void;
}
type PhaseLike = 'began' | 'changed' | 'ended';
export interface CatalystModifiersLike {
    shift: boolean;
    alt: boolean;
    ctrl: boolean;
    cmd: boolean;
    capsLock: boolean;
}
export interface CatalystScrollEventLike {
    point: CatalystMapPoint;
    phase: PhaseLike;
    deltaX: number;
    deltaY: number;
    precise: boolean;
}
export interface CatalystPinchEventLike {
    point: CatalystMapPoint;
    phase: PhaseLike;
    scaleDelta: number;
}
export interface CatalystRotateEventLike {
    point: CatalystMapPoint;
    phase: PhaseLike;
    rotationDelta: number;
}
export interface CatalystClickEventLike {
    point: CatalystMapPoint;
    modifiers: CatalystModifiersLike;
}
export interface CatalystDragEventLike {
    point: CatalystMapPoint;
    phase: PhaseLike;
    delta: CatalystMapPoint;
}

/** The data of the `mapSecondaryClicked` event of the map: a right click on Mac Catalyst. */
export interface MapSecondaryClickInfo {
    /** In the map view, dip. */
    point: CatalystMapPoint;
    /** The place under the cursor. */
    position: CatalystMapPosition;
    modifiers: CatalystModifiersLike;
}

/** The name of the event the map raises for a right click (`map.on('mapSecondaryClicked', ...)`), its data a `MapSecondaryClickInfo`. */
export const MapSecondaryClickedEvent = 'mapSecondaryClicked';

export interface CatalystMapOptions {
    /**
     * The `Catalyst` of the map view when the app has one already (to listen to other events of it): the module listens on it. Without it, the module attaches its own
     * (`require('@nativescript-community/ui-catalyst')`) and detaches it on uninstall.
     */
    catalyst?: CatalystLike;
    /** The wheel, the two-finger scroll in `zoom` mode and the pinch zoom the map. Default true. `() => boolean`: read for every event, to switch a gesture off while a mode is on. */
    zoom?: Flag;
    /** Right-button drag, option-drag and the trackpad rotation turn the map. Default true. */
    rotate?: Flag;
    /** Right-button drag and option-drag tilt the map. Default true. */
    tilt?: Flag;
    /** What a two-finger scroll does, default `zoom`. */
    scroll?: CatalystMapScrollMode | (() => CatalystMapScrollMode);
    /** The right button was clicked (pressed and released without moving): `position` is the map place under the cursor. The map raises `mapSecondaryClicked` too. */
    onSecondaryClick?(point: CatalystMapPoint, position: CatalystMapPosition): void;
}

// maplibre's mouse handlers, as the SDK's web map view uses them: degrees and zoom per point
export const ROTATE_SPEED = 0.8;
export const PITCH_SPEED = 0.5;
// nearer the centre than this, the angle swept around it is too unstable to steer by
export const ROTATE_CENTER_THRESHOLD = 100;
export const WHEEL_ZOOM_RATE = 1 / 450;
export const MAX_SCALE_PER_WHEEL_EVENT = 2;
// a wheel notch arrives as a few line-based points, a browser sees about this many pixels for it
export const WHEEL_NOTCH_DELTA = 100;

export function flagValue(flag: Flag | undefined, fallback = true) {
    return typeof flag === 'function' ? flag() : (flag ?? fallback);
}

/** The zoom levels a browser wheel delta (positive zooms out) makes. */
export function wheelDeltaToZoom(delta: number) {
    let scale = MAX_SCALE_PER_WHEEL_EVENT / (1 + Math.exp(-Math.abs(delta * WHEEL_ZOOM_RATE)));
    if (delta > 0) {
        scale = 1 / scale;
    }
    return Math.log2(scale);
}

/**
 * The turn (degrees) of a right-button or option drag from `last` to `point` in a view of `width` x `height`, as the web map view's applyDragRotate:
 * the angle swept around the centre when the pointer is far from it vertically (so the ground under the cursor stays under it), else a horizontal speed.
 */
export function dragRotation(last: CatalystMapPoint, point: CatalystMapPoint, width: number, height: number) {
    const centerX = width / 2;
    const centerY = height / 2;
    if (Math.abs(centerY - last.y) > ROTATE_CENTER_THRESHOLD) {
        const prevX = last.x - centerX;
        const prevY = point.y - centerY;
        const vecX = point.x - centerX;
        const vecY = point.y - centerY;
        return (Math.atan2(prevX * vecY - prevY * vecX, prevX * vecX + prevY * vecY) * 180) / Math.PI;
    }
    return (point.x - last.x) * ROTATE_SPEED * (point.y < centerY ? 1 : -1);
}

/** The tilt (degrees) of a drag step: dragging down tilts up, as the web version. */
export function dragTilt(last: CatalystMapPoint, point: CatalystMapPoint) {
    return (point.y - last.y) * PITCH_SPEED;
}
