/**
 * Lightweight ES6 EventBus to keep game logic, scenes, and UI decoupled.
 */
export class EventBus {
  constructor() {
    this.listeners = new Map();
  }

  on(eventName, callback) {
    if (typeof callback !== 'function') {
      return () => {};
    }
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(callback);
    return () => this.off(eventName, callback);
  }

  once(eventName, callback) {
    if (typeof callback !== 'function') {
      return () => {};
    }
    const wrapper = (payload) => {
      this.off(eventName, wrapper);
      callback(payload);
    };
    return this.on(eventName, wrapper);
  }

  off(eventName, callback) {
    const callbacks = this.listeners.get(eventName);
    if (!callbacks) {
      return;
    }
    callbacks.delete(callback);
    if (callbacks.size === 0) {
      this.listeners.delete(eventName);
    }
  }

  emit(eventName, payload) {
    const callbacks = this.listeners.get(eventName);
    if (!callbacks) {
      return;
    }
    callbacks.forEach((callback) => callback(payload));
  }

  listenerCount(eventName) {
    return this.listeners.get(eventName)?.size ?? 0;
  }

  clear() {
    this.listeners.clear();
  }
}

export const eventBus = new EventBus();
