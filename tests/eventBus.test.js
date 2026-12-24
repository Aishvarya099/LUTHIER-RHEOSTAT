import test from 'node:test';
import assert from 'node:assert/strict';

import { EventBus } from '../src/utils/eventBus.js';

test('EventBus delivers payloads to listeners and returns unsubscribe function', () => {
  const bus = new EventBus();
  const received = [];

  const off = bus.on('ping', (payload) => received.push(payload));
  assert.equal(bus.listenerCount('ping'), 1);

  bus.emit('ping', { value: 1 });
  bus.emit('ping', { value: 2 });
  off();
  bus.emit('ping', { value: 3 });

  assert.deepEqual(received, [{ value: 1 }, { value: 2 }]);
  assert.equal(bus.listenerCount('ping'), 0);
});

test('EventBus.once fires a listener only once', () => {
  const bus = new EventBus();
  const received = [];

  bus.once('ready', (payload) => received.push(payload));
  assert.equal(bus.listenerCount('ready'), 1);

  bus.emit('ready', 'first');
  bus.emit('ready', 'second');

  assert.deepEqual(received, ['first']);
  assert.equal(bus.listenerCount('ready'), 0);
});

test('EventBus ignores non-function listeners and clears all subscriptions', () => {
  const bus = new EventBus();

  const offA = bus.on('evt', null);
  const offB = bus.once('evt', 'not-a-fn');
  assert.equal(bus.listenerCount('evt'), 0);
  assert.doesNotThrow(() => offA());
  assert.doesNotThrow(() => offB());

  bus.on('a', () => {});
  bus.on('b', () => {});
  assert.equal(bus.listenerCount('a'), 1);
  assert.equal(bus.listenerCount('b'), 1);

  bus.clear();
  assert.equal(bus.listenerCount('a'), 0);
  assert.equal(bus.listenerCount('b'), 0);
});

test('EventBus.off safely handles unknown events and listeners', () => {
  const bus = new EventBus();
  assert.doesNotThrow(() => bus.off('missing', () => {}));
  bus.on('evt', () => {});
  assert.doesNotThrow(() => bus.off('evt', () => {}));
  assert.equal(bus.listenerCount('evt'), 1);
});
