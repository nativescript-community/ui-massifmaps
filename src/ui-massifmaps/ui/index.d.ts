import { EventData, ImageSource, Style, View } from '@nativescript/core';
import { ClickType, DefaultLatLonKeys, GenericMapPos, MapBounds, ScreenBounds, ScreenPos } from '../core';
import { Layer } from '../layers';
import { Projection } from '../projections';
import { FogOptions, LightOptions, MapOptions, SkyOptions, TerrainOptions } from '../components';
import { PostProcessEffect } from '../renderers';
import { BaseNative } from '../BaseNative';

export enum RenderProjectionMode {
    RENDER_PROJECTION_MODE_PLANAR,
    RENDER_PROJECTION_MODE_SPHERICAL
}
export enum PanningMode {
    PANNING_MODE_FREE,
    PANNING_MODE_STICKY,
    PANNING_MODE_STICKY_FINAL
}
export const MapReadyEvent: 'mapReady';
/**
 * Once per movement, after it has ended (animations, fingers, inertia). Not fired when the camera
 * did not move. The one to hang a data refresh on.
 */
export const MapStableEvent: 'mapStable';
/**
 * Fires when the renderer has nothing left to draw. Tiles may still be loading - this is the end
 * of the frame queue, not of the data.
 */
export const MapIdleEvent: 'mapIdle';
/**
 * Fires on every camera change, whatever caused it. Well above frame rate during a drag, so it
 * is the wrong place to refresh anything - use `mapStable` for that.
 */
export const MapMovedEvent: 'mapMoved';
export const MapClickedEvent: 'mapClicked';
export const MapInteractionEvent: 'mapInteraction';
/**
 * Fires, from the first `mapIdle` after a layout, once the renderer draws at the size the view was
 * laid out to: a fit made on `layoutChanged` is computed on the old size. `data` is that size, in
 * pixels. Needs the map events (surface API); on Android the renderer is read through the object API.
 */
export const MapResizedEvent: 'mapResized';

export interface MapInfo {}

/** The camera pulls back over long distances and comes down at the target. Omitted fields keep their current value. */
export interface FlyToOptions {
    zoom?: number;
    bearing?: number;
    tilt?: number;
    /** extra height at the middle of the flight, in metres - the camera climbs over the way there */
    climbHeight?: number;
    /** milliseconds; 0 lets the SDK derive the duration from the length of the path */
    duration?: number;
}

export type MapMoveReason = 'gesture' | 'animation' | 'api';

export interface MapGestureInfo extends MapInfo {
    /**
     * `gesture` for a drag, pinch, wheel or the inertia after one; `animation` for a frame of a
     * flight or any move given a duration; `api` for a call that took effect immediately.
     */
    reason: MapMoveReason;
    /** @deprecated Use `reason === 'gesture'`. */
    userAction: boolean;
}

export interface MapInteractionInfo extends MapGestureInfo {
    interaction: {
        isAnimationStarted: boolean;
        isPanAction: boolean;
        isRotateAction: boolean;
        isTiltAction: boolean;
        isZoomAction: boolean;
    };
}

export interface MapClickInfo<T = DefaultLatLonKeys> extends MapInfo {
    android?: any;
    ios?: any;
    clickInfo: {
        duration: number;
    };
    clickType: ClickType;
    position: GenericMapPos<T>;
}

export interface MapEventData extends EventData {
    data?: MapInfo;
}
export interface MapPosEventData<T = DefaultLatLonKeys> extends EventData {
    MapPos: GenericMapPos<T>;
}

export interface MapMovedEventData extends MapEventData {
    data: MapGestureInfo;
}

export interface MapStableEventData extends MapEventData {
    data: MapGestureInfo;
}

export interface MapInteractionEventData extends MapEventData {
    data: MapInteractionInfo;
}

export interface MapClickedEventData extends MapEventData {
    data: MapClickInfo;
}

export interface MapReadyEventData extends MapEventData {}
export interface MapIdleEventData extends MapEventData {}
export interface MapResizedEventData extends MapEventData {
    data: { width: number; height: number };
}

// Same types under the event-constant names, so `import { MapStableEvent }` gives both the event
// string and the handler argument type.
export interface MapReadyEvent extends MapReadyEventData {}
export interface MapIdleEvent extends MapIdleEventData {}
export interface MapResizedEvent extends MapResizedEventData {}
export interface MapMovedEvent extends MapMovedEventData {}
export interface MapStableEvent extends MapStableEventData {}
export interface MapInteractionEvent extends MapInteractionEventData {}
export interface MapClickedEvent extends MapClickedEventData {}

export interface MassifMapEventMap {
    mapReady: MapReadyEvent;
    mapIdle: MapIdleEvent;
    mapMoved: MapMovedEvent;
    mapStable: MapStableEvent;
    mapInteraction: MapInteractionEvent;
    mapClicked: MapClickedEvent;
    mapResized: MapResizedEvent;
}

export { MapOptions };

export class Layers<T = any> extends BaseNative<T, any> {
    count(): number;
    insert(index: number, layer: Layer<any, any>): void;
    removeAll(layers: Layer<any, any>[]): boolean;
    remove(layer: Layer<any, any>): boolean;
    add(layer: Layer<any, any>): void;
    set(index: number, layer: Layer<any, any>): void;
    get(index: number): Layer<any, any>;
    addAll(layers: Layer<any, any>[]): void;
    setAll(layers: Layer<any, any>[]): void;
    getAll(): Layer<any, any>[];
    clear(): void;
}

interface MassifMapStyle extends Style {
    zoom: number;
    focusPos: GenericMapPos;
    bearing: number;
    minZoom: number;
    maxZoom: number;
    tilt: number;
    restrictedPanning: boolean;
}

export class MassifMap<T = DefaultLatLonKeys> extends View {
    public static mapReadyEvent = 'mapReady';
    public static mapStableEvent = 'mapStable';
    public static mapIdleEvent = 'mapIdle';
    public static mapMovedEvent = 'mapMoved';
    public static mapInteractionEvent = 'mapInteraction';
    public static mapClickedEvent = 'mapClicked';
    public static mapResizedEvent = 'mapResized';

    /**
     * Whether every native listener the plugin installs hops to the main thread and waits before
     * calling JS (default true): the SDK calls back from threads with no JS runtime.
     */
    public static setRunOnMainThread(value: boolean);

    /** Called on map load; only needed to change the options afterwards. */
    enableFacadeEvents(eventOptions?: { [event in keyof MassifMapEventMap]?: { throttle?: number; debounce?: number; projection?: string } }): void;

    /** Set before the map loads (e.g. from markup), or pass to `enableFacadeEvents` afterwards. */
    eventOptions: { [event in keyof MassifMapEventMap]?: { throttle?: number; debounce?: number; projection?: string } };
    public projection: Projection;
    focusPos: GenericMapPos<T>;
    zoom: number;
    bearing: number;
    tilt: number;
    restrictedPanning: boolean;
    /**
     * For a map inside something that scrolls: a drag that starts on the map moves the map, not the
     * parent (Android: the parents may not intercept the touch; iOS: the scroll views above are
     * switched off for the length of the touch).
     */
    claimTouches: boolean;
    /**
     * Stops the map drawing, `onPause` of the native view on Android. The plugin does it itself when the view
     * unloads; this is for a view that is hidden without unloading (a collapsed tab). A map paused stays so when its view
     * loads. iOS: no-op, its surface goes with its window.
     */
    paused: boolean;
    pause(): void;
    resume(): void;
    readonly mapView: any;
    readonly metersPerPixel: number;

    addLayer(layer: Layer<any, any>, index?: number);
    removeLayer(layer: Layer<any, any>);
    removeAllLayers(layers: Layer<any, any>[]);
    getLayers(): Layers<any>;
    screenToMap(pos: ScreenPos | any): GenericMapPos<T>;
    mapToScreen(pos: GenericMapPos<T> | any): ScreenPos;
    sendEvent(eventName: string, data?);
    fromNativeMapPos(position: any): GenericMapPos<T>;
    /** wrapped and cached; null until the map is ready */
    getOptions(): MapOptions;
    getTerrainOptions(): TerrainOptions;
    setTerrainOptions(terrain: TerrainOptions): void;
    getSkyOptions(): SkyOptions;
    setSkyOptions(sky: SkyOptions): void;
    getLightOptions(): LightOptions;
    setLightOptions(light: LightOptions): void;
    getFogOptions(): FogOptions;
    setFogOptions(fog: FogOptions): void;
    /** full-screen shader run on the finished frame; null takes it off again */
    getPostProcessEffect(): PostProcessEffect;
    setPostProcessEffect(effect: PostProcessEffect): void;

    flyTo(position: GenericMapPos<T>, options?: FlyToOptions): void;
    /** 0..1 while a flight is running, -1 when there is none */
    getFlightProgress(): number;
    isFlightActive(): boolean;
    stopFlight(): void;

    getZoom(): number;
    setZoom(value: number, target: number | GenericMapPos<T>, duration?: number);
    setMapRotation(value: number, target: number | GenericMapPos<T>, duration?: number);
    setBearing(value: number, duration?: number);
    setTilt(value: number, duration?: number);
    setFocusPos(value: GenericMapPos<T>, duration?: number);
    getFocusPos(): GenericMapPos<T>;
    getMapBounds(): MapBounds<T>;
    moveToFitBounds(mapBounds: MapBounds<T>, screenBounds: ScreenBounds, integerZoom: boolean, resetRotation: boolean, resetTilt: boolean, durationSeconds: number);

    requestRedraw();
    clearAllCaches();
    clearPreloadingCaches();
    cancelAllTasks();
    captureRendering(wait?: boolean): Promise<ImageSource>;

    on<K extends keyof MassifMapEventMap>(event: K, callback: (args: MassifMapEventMap[K]) => void, thisArg?: any): void;
    on(event: string, callback: (args: EventData) => void, thisArg?: any): void;

    once<K extends keyof MassifMapEventMap>(event: K, callback: (args: MassifMapEventMap[K]) => void, thisArg?: any): void;
    once(event: string, callback: (args: EventData) => void, thisArg?: any): void;

    off<K extends keyof MassifMapEventMap>(event: K, callback?: (args: MassifMapEventMap[K]) => void, thisArg?: any): void;
    off(event: string, callback?: (args: EventData) => void, thisArg?: any): void;
}
