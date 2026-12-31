/**
 * The waits behind `camera.flyTo`, `camera.whenStopped` and `map.whenTerrainReady`, against a fake `map.idle`.
 * Run with `npm run typings.api.test` (node strips the types).
 */
import assert from 'node:assert/strict';
import { untilIdle } from '../../src/ui-massifmaps/api/wait.ts';

function fakeIdle() {
    const handlers = new Set();
    return {
        subscribe(handler) {
            handlers.add(handler);
            return { remove: () => handlers.delete(handler) };
        },
        fire() {
            for (const handler of [...handlers]) {
                handler();
            }
        },
        get count() {
            return handlers.size;
        }
    };
}

// ready now: resolved without ever subscribing
{
    const idle = fakeIdle();
    let subscribed = 0;
    const result = await untilIdle(
        (handler) => {
            subscribed++;
            return idle.subscribe(handler);
        },
        () => true
    );
    assert.equal(result, 'done');
    assert.equal(subscribed, 0);
}

// resolves at the first idle that finds it ready, and lets go of the subscription
{
    const idle = fakeIdle();
    let ready = false;
    let nudged = 0;
    const wait = untilIdle(
        idle.subscribe,
        () => ready,
        {},
        () => nudged++
    );
    assert.equal(idle.count, 1);
    assert.equal(nudged, 1, 'a renderer already idle is woken once');
    idle.fire();
    assert.equal(nudged, 2, 'a frame is asked for at each idle that is not ready');
    ready = true;
    idle.fire();
    assert.equal(await wait, 'done');
    assert.equal(idle.count, 0);
    idle.fire();
    assert.equal(nudged, 2, 'nothing runs after it settled');
}

// the timeout settles it, once
{
    const idle = fakeIdle();
    const result = await untilIdle(idle.subscribe, () => false, { timeout: 10 });
    assert.equal(result, 'timeout');
    assert.equal(idle.count, 0);
}

// cancel settles it as cancelled and is idempotent
{
    const idle = fakeIdle();
    const wait = untilIdle(idle.subscribe, () => false, { timeout: 1000 });
    assert.equal(wait.cancel(), true);
    assert.equal(wait.cancel(), false);
    assert.equal(await wait, 'cancelled');
    assert.equal(idle.count, 0);
}

// cancel after it settled changes nothing
{
    const idle = fakeIdle();
    let ready = false;
    const wait = untilIdle(idle.subscribe, () => ready);
    ready = true;
    idle.fire();
    assert.equal(wait.cancel(), false);
    assert.equal(await wait, 'done');
}

// a throwing condition rejects instead of escaping into the native listener
{
    const idle = fakeIdle();
    let broken = false;
    const wait = untilIdle(idle.subscribe, () => {
        if (broken) {
            throw new Error('map is gone');
        }
        return false;
    });
    broken = true;
    idle.fire();
    await assert.rejects(wait, /map is gone/);
    assert.equal(idle.count, 0);
}

// ready between the first check and the subscription is not missed
{
    const idle = fakeIdle();
    let checks = 0;
    const result = await untilIdle(idle.subscribe, () => ++checks > 1);
    assert.equal(result, 'done');
    assert.equal(idle.count, 0);
}

console.log('wait test passed');
