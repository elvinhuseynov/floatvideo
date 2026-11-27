import { webPatterns } from './patterns';

/** Path of the content script inside the built extension (an unlisted WXT script). */
export const CONTENT_SCRIPT_FILE = '/video-agent.js';
export const CONTENT_SCRIPT_ID = 'floatvideo-video-agent';

/** Minimal surface of `chrome.permissions` used here. */
export interface PermissionsApi {
  getAll(): Promise<{ origins?: string[] }>;
  request(p: { origins: string[] }): Promise<boolean>;
  remove(p: { origins: string[] }): Promise<boolean>;
  contains(p: { origins: string[] }): Promise<boolean>;
}

interface RegisteredScript {
  id: string;
  matches?: string[];
}

/** Minimal surface of `chrome.scripting` used here. */
export interface ScriptingRegistrationApi {
  getRegisteredContentScripts(filter?: { ids?: string[] }): Promise<RegisteredScript[]>;
  registerContentScripts(scripts: ContentScriptRegistration[]): Promise<void>;
  updateContentScripts(scripts: ContentScriptRegistration[]): Promise<void>;
  unregisterContentScripts(filter?: { ids?: string[] }): Promise<void>;
}

export interface ContentScriptRegistration {
  id: string;
  js: string[];
  matches: string[];
  allFrames: boolean;
  matchOriginAsFallback: boolean;
  runAt: 'document_idle';
  persistAcrossSessions: boolean;
}

export type SyncResult =
  | { action: 'registered' | 'updated'; matches: string[] }
  | { action: 'unregistered' | 'unchanged'; matches: string[] };

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((x) => s.has(x));
}

/**
 * Keeps site access (Chrome host permissions) and the dynamically registered
 * content script in sync. Chrome is the source of truth for what was granted;
 * nothing is cached in the (ephemeral) service worker.
 */
export class PermissionManager {
  constructor(
    private readonly permissions: PermissionsApi,
    private readonly scripting: ScriptingRegistrationApi,
  ) {}

  async grantedOrigins(): Promise<string[]> {
    const all = await this.permissions.getAll();
    return webPatterns(all.origins);
  }

  /** Must be called from a user gesture (button click) in an extension page. */
  request(origins: string[]): Promise<boolean> {
    return this.permissions.request({ origins });
  }

  remove(origins: string[]): Promise<boolean> {
    return this.permissions.remove({ origins });
  }

  async hasAccessTo(url: string): Promise<boolean> {
    try {
      const u = new URL(url);
      return await this.permissions.contains({ origins: [`${u.protocol}//${u.hostname}/*`] });
    } catch {
      return false;
    }
  }

  /** Registers, updates or removes the content script to match granted origins. */
  async syncContentScripts(): Promise<SyncResult> {
    const matches = await this.grantedOrigins();
    const existing = await this.scripting.getRegisteredContentScripts({ ids: [CONTENT_SCRIPT_ID] });
    const current = existing.find((s) => s.id === CONTENT_SCRIPT_ID);

    if (matches.length === 0) {
      if (current) {
        await this.scripting.unregisterContentScripts({ ids: [CONTENT_SCRIPT_ID] });
        return { action: 'unregistered', matches };
      }
      return { action: 'unchanged', matches };
    }

    const registration: ContentScriptRegistration = {
      id: CONTENT_SCRIPT_ID,
      js: [CONTENT_SCRIPT_FILE],
      matches,
      allFrames: true,
      matchOriginAsFallback: true,
      runAt: 'document_idle',
      persistAcrossSessions: true,
    };

    if (!current) {
      await this.scripting.registerContentScripts([registration]);
      return { action: 'registered', matches };
    }
    if (sameSet(current.matches ?? [], matches)) return { action: 'unchanged', matches };
    await this.scripting.updateContentScripts([registration]);
    return { action: 'updated', matches };
  }
}
