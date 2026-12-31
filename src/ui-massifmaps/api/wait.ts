import type { CancellablePromise, Subscription } from './index.common';

/** How a wait ended: the condition held, `timeout` ran out first, or `cancel()` was called. Never a rejection. */
export type WaitResult = 'done' | 'timeout' | 'cancelled';

export interface WaitOptions {
    /** Milliseconds before the wait gives up and resolves `'timeout'`; none by default. */
    timeout?: number;
}

/**
 * Resolves once `ready()` holds, checking it now and on each `map.idle`: the renderer goes idle when it has
 * nothing left to draw, which is when a flight has landed or a tile wait has ended. `nudge` runs once at the start
 * and on each idle that finds it not ready, for a wait only a further frame can end.
 */
export function untilIdle(subscribeIdle: (handler: () => void) => Subscription, ready: () => boolean, options: WaitOptions = {}, nudge?: () => void): CancellablePromise<WaitResult> {
    let finish: (result: WaitResult) => boolean = () => false;
    const promise = new Promise<WaitResult>((resolve, reject) => {
        let finished = false;
        // eslint-disable-next-line prefer-const -- read by `end` before the subscription exists
        let subscription: Subscription | undefined;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const end = () => {
            finished = true;
            subscription?.remove();
            if (timer !== undefined) {
                clearTimeout(timer);
            }
        };
        finish = (result) => {
            if (finished) {
                return false;
            }
            end();
            resolve(result);
            return true;
        };
        const check = (kick: boolean) => {
            try {
                if (ready()) {
                    finish('done');
                } else if (kick) {
                    nudge?.();
                }
            } catch (e) {
                // an exception through the native listener aborts the process
                if (!finished) {
                    end();
                    reject(e);
                }
            }
        };
        check(false);
        if (finished) {
            return;
        }
        subscription = subscribeIdle(() => check(true));
        if (options.timeout !== undefined) {
            timer = setTimeout(() => finish('timeout'), options.timeout);
        }
        // ready between the first check and the subscription, and a renderer already idle sends no event to wake this
        check(true);
    }) as CancellablePromise<WaitResult>;
    promise.cancel = () => finish('cancelled');
    return promise;
}
