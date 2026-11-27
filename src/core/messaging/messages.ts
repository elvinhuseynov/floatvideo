/**
 * Extension message contracts. Every message crossing a context boundary is
 * validated at the receiving end; unknown or malformed messages are ignored.
 */

const PREFIX = 'floatvideo:';

/** Content script → background: the frame's PiP state changed. */
export interface PipStateMessage {
  type: 'floatvideo:pip-state';
  active: boolean;
}

/** Content script → background: user asked to open settings (e.g. from an in-page prompt). */
export interface OpenSettingsMessage {
  type: 'floatvideo:open-settings';
}

export type ContentToBackgroundMessage = PipStateMessage | OpenSettingsMessage;

/** Background → content script: site access was revoked for these match patterns. */
export interface AccessRevokedMessage {
  type: 'floatvideo:access-revoked';
  origins: string[];
}

export type BackgroundToContentMessage = AccessRevokedMessage;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasType(value: unknown): value is { type: string } & Record<string, unknown> {
  return isRecord(value) && typeof value.type === 'string' && value.type.startsWith(PREFIX);
}

export function isContentToBackgroundMessage(value: unknown): value is ContentToBackgroundMessage {
  if (!hasType(value)) return false;
  switch (value.type) {
    case 'floatvideo:pip-state':
      return typeof value.active === 'boolean' && Object.keys(value).length === 2;
    case 'floatvideo:open-settings':
      return Object.keys(value).length === 1;
    default:
      return false;
  }
}

const MAX_ORIGINS = 1000;

export function isBackgroundToContentMessage(value: unknown): value is BackgroundToContentMessage {
  if (!hasType(value)) return false;
  switch (value.type) {
    case 'floatvideo:access-revoked':
      return (
        Array.isArray(value.origins) &&
        value.origins.length <= MAX_ORIGINS &&
        value.origins.every((o) => typeof o === 'string' && o.length < 512)
      );
    default:
      return false;
  }
}
