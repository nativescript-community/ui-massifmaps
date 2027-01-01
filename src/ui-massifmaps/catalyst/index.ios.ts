import type { MassifMap } from '../ui';
import { toNativeMapVec, toNativeScreenPos } from '../core';
import {
    CatalystDragEventLike,
    CatalystLike,
    CatalystMapOptions,
    CatalystMapPoint,
    CatalystMapPosition,
    MapSecondaryClickedEvent,
    WHEEL_NOTCH_DELTA,
    dragRotation,
    dragTilt,
    flagValue,
    wheelDeltaToZoom
} from './index.common';

export * from './index.common';

// isMacCatalystApp is not always in the runtime metadata: fall back to the KVC key
function detectCatalyst() {
    try {
        const info = NSProcessInfo.processInfo;
        return typeof info.macCatalystApp === 'boolean' ? info.macCatalystApp : !!info.valueForKey('macCatalystApp');
    } catch (error) {
        return false;
    }
}
export const isCatalyst = detectCatalyst();

/** What the gestures do to the map: the same calls as the SDK's web map view, on the native map view. */
function cameraActions(map: MassifMap<any>, nativeView: UIView) {
    // the SDK's screen positions are pixels, UIKit reports points
    const pixels = (point: CatalystMapPoint) => {
        const scale = nativeView.contentScaleFactor;
        return { x: point.x * scale, y: point.y * scale };
    };
    const positionAt = (point: CatalystMapPoint) => map.screenToMap(pixels(point)) as unknown as CatalystMapPosition;
    return {
        positionAt,
        zoom(delta: number, point: CatalystMapPoint) {
            const native = map.mapView as any;
            if (native.onWheelZoomXY) {
                // the SDK's wheel zoom holds the ground under the cursor still when tilted or over terrain, setZoom with a target does not
                const { x, y } = pixels(point);
                native.onWheelZoomXY(delta, x, y);
            } else {
                map.setZoom(map.getZoom() + delta, positionAt(point) as any, 0);
            }
        },
        rotate(degrees: number) {
            map.mapView.rotateDurationSeconds(degrees, 0);
        },
        tilt(degrees: number) {
            map.mapView.tiltDurationSeconds(degrees, 0);
        },
        // the ground under the cursor follows the fingers
        pan(dx: number, dy: number, point: CatalystMapPoint) {
            const native = map.mapView;
            const anchor = pixels(point);
            const delta = pixels({ x: dx, y: dy });
            const from = native.screenToMap(toNativeScreenPos(anchor));
            const to = native.screenToMap(toNativeScreenPos({ x: anchor.x + delta.x, y: anchor.y + delta.y }));
            native.panDurationSeconds(toNativeMapVec({ x: from.getX() - to.getX(), y: from.getY() - to.getY(), z: 0 }), 0);
        }
    };
}

/**
 * Mouse and trackpad input on a map (see `index.d.ts`). `@nativescript-community/ui-catalyst` reports plain events; what they do is decided here, with the SDK's own calls.
 */
export function installCatalystMap(map: MassifMap<any>, options: CatalystMapOptions = {}) {
    if (!isCatalyst) {
        return () => {};
    }
    const offs: (() => void)[] = [];
    let ownCatalyst: CatalystLike | null = null;
    let cancelled = false;

    const install = () => {
        const nativeView: UIView = map.nativeViewProtected;
        if (cancelled || !(nativeView instanceof UIView) || !map.mapView) {
            return;
        }
        let catalyst = options.catalyst;
        if (!catalyst) {
            try {
                const { Catalyst } = require('@nativescript-community/ui-catalyst');
                catalyst = ownCatalyst = Catalyst.attach(map) as CatalystLike;
            } catch (error) {
                console.warn('ui-massifmaps/catalyst: @nativescript-community/ui-catalyst is needed, add it to the app', error);
                return;
            }
        }
        const camera = cameraActions(map, nativeView);

        // WebMapView.OnWheel: delta is a browser wheel delta, positive zooms out
        const zoomByWheelDelta = (delta: number, point: CatalystMapPoint) => {
            if (flagValue(options.zoom)) {
                camera.zoom(wheelDeltaToZoom(delta), point);
            }
        };

        // rotates around the centre and tilts, as the web map view's applyDragRotate
        const dragRotate = ({ delta, point }: CatalystDragEventLike) => {
            const last = { x: point.x - delta.x, y: point.y - delta.y };
            const { height, width } = nativeView.bounds.size;
            if (flagValue(options.rotate)) {
                camera.rotate(dragRotation(last, point, width, height));
            }
            if (flagValue(options.tilt)) {
                camera.tilt(dragTilt(last, point));
            }
        };

        offs.push(
            catalyst.on('scroll', ({ deltaX, deltaY, phase, point, precise }) => {
                if (phase !== 'changed') {
                    return;
                }
                if (!precise) {
                    // a mouse wheel notch, against the content like a browser wheel delta: a notch is the SDK's size, not the translation's
                    if (deltaY !== 0) {
                        zoomByWheelDelta(Math.sign(-deltaY) * WHEEL_NOTCH_DELTA, point);
                    }
                    return;
                }
                const mode = typeof options.scroll === 'function' ? options.scroll() : (options.scroll ?? 'zoom');
                if (mode === 'pan') {
                    camera.pan(deltaX, deltaY, point);
                } else if (deltaY !== 0) {
                    zoomByWheelDelta(-deltaY, point);
                }
            }),
            // a trackpad pinch never reaches the map as touches on Mac
            catalyst.on('pinch', ({ phase, point, scaleDelta }) => {
                if (phase === 'changed' && scaleDelta > 0 && flagValue(options.zoom)) {
                    camera.zoom(Math.log2(scaleDelta), point);
                }
            }),
            catalyst.on('rotate', ({ phase, rotationDelta }) => {
                if (phase === 'changed' && flagValue(options.rotate)) {
                    camera.rotate((rotationDelta * 180) / Math.PI);
                }
            }),
            // a right-drag rotates and tilts from where the button went down
            catalyst.on('secondaryDrag', (event) => {
                if (event.phase !== 'ended') {
                    dragRotate(event);
                }
            }),
            // alt-drag rotates and tilts too, as Apple Maps: a left-drag without it stays the map's own pan
            catalyst.on('modifierDrag', (event) => {
                if (event.phase === 'changed') {
                    dragRotate(event);
                }
            }),
            // a right-click is the place's action
            catalyst.on('secondaryClick', ({ modifiers, point }) => {
                const position = camera.positionAt(point);
                if (!position || !Number.isFinite(position.latitude) || !Number.isFinite(position.longitude)) {
                    return;
                }
                map.sendEvent(MapSecondaryClickedEvent, { point, position, modifiers });
                options.onSecondaryClick?.(point, position);
            })
        );
    };

    if ((map as any).mapReady) {
        install();
    } else {
        const onReady = () => install();
        map.once('mapReady', onReady);
        offs.push(() => map.off('mapReady', onReady));
    }
    return () => {
        cancelled = true;
        for (const off of offs.splice(0)) {
            off();
        }
        ownCatalyst?.detach?.();
        ownCatalyst = null;
    };
}
