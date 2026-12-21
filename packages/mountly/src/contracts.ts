import { createEventBus, type EventBus, type EventMap, type EventValidator } from "./bus.js";

// ---------------------------------------------------------------------------
// Generic typed platform bus — the recommended API
// ---------------------------------------------------------------------------

export interface CreateTypedPlatformBusOptions<TEvents extends EventMap> {
  namespace?: string;
  target?: EventTarget;
  validators?: Partial<{ [K in keyof TEvents]: EventValidator<TEvents[K]> }>;
}

export function createTypedPlatformBus<TEvents extends EventMap>(
  options: CreateTypedPlatformBusOptions<TEvents> = {},
): EventBus<TEvents> {
  return createEventBus<TEvents>({
    namespace: options.namespace ?? "mountly-platform",
    validators: options.validators,
    target: options.target,
  });
}
