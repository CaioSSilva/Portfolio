import { Injectable, inject } from '@angular/core';
import { LanguageService } from './language';
import { HermesAppActionsService } from './hermes-app-actions';
import { HermesSystemActionsService } from './hermes-system-actions';
import { HermesMediaActionsService } from './hermes-media-actions';
import { HermesInfoActionsService } from './hermes-info-actions';
import {
  HermesAction,
  HermesActionType,
  JsonValue,
  SetLanguagePayload,
  ParseActionResult,
} from '../models/hermes-action';

const APP_ACTION_TYPES = new Set<HermesActionType>([
  'open_app',
  'close_app',
  'open_file',
  'photos_open_photo',
  'docs_open_document',
  'minimize_all',
  'close_all_apps',
  'focus_app',
  'browser_open_url',
  'browser_search',
  'terminal_exec',
  'files_search',
  'read_file_content',
]);

const MEDIA_ACTION_TYPES = new Set<HermesActionType>([
  'music_play_pause',
  'music_next',
  'music_prev',
  'music_stop',
  'music_play_track',
  'music_set_volume',
  'music_toggle_mute',
  'music_seek',
  'music_get_current',
]);

const SYSTEM_ACTION_TYPES = new Set<HermesActionType>([
  'set_theme',
  'toggle_theme',
  'set_wallpaper',
  'set_dock_size',
  'set_desktop_size',
  'toggle_sounds',
  'play_sound',
  'toggle_auto_hide_dock',
  'toggle_tips',
  'toggle_agent_mode',
  'toggle_voice_feedback',
  'show_system_tip',
  'clear_notifications',
  'toggle_notification_panel',
  'show_notification',
]);

const ACTION_TAG_REGEX =
  /(?:```[\w-]*\s*)?`?<!--\s*caios:action:?\s*([\s\S]*?)\s*-->`?(?:\s*```)?/gi;
const INCOMPLETE_ACTION_TAG_REGEX = /(?:```[\w-]*\s*)?`?<!--\s*caios:action[\s\S]*$/i;

@Injectable({ providedIn: 'root' })
export class HermesActionService {
  private readonly lang = inject(LanguageService);
  private readonly appActions = inject(HermesAppActionsService);
  private readonly systemActions = inject(HermesSystemActionsService);
  private readonly mediaActions = inject(HermesMediaActionsService);
  private readonly infoActions = inject(HermesInfoActionsService);

  parseActions(text: string): ParseActionResult {
    const actions: HermesAction[] = [];
    const withoutCompleteTags = text.replace(ACTION_TAG_REGEX, (_, jsonStr: string) => {
      const parsed = this.tryParseAction(jsonStr);
      if (parsed) {
        actions.push(parsed);
      }
      return '';
    });

    const cleanText = withoutCompleteTags
      .replace(INCOMPLETE_ACTION_TAG_REGEX, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    return { cleanText, actions };
  }

  async execute(action: HermesAction): Promise<void> {
    if (!action?.type) return;

    try {
      await this.dispatchAction(action);
    } catch {
      const errors = this.lang.t().errors;
      this.infoActions.showError(errors.systemError, errors.actionExecutionFailed);
    }
  }

  private parseJsonLenient(rawJson: string): Record<string, JsonValue> | null {
    const sanitized = rawJson.trim().replace(/,\s*([}\]])/g, '$1');
    try {
      return JSON.parse(sanitized) as Record<string, JsonValue>;
    } catch {
      try {
        return JSON.parse(sanitized.replace(/'/g, '"')) as Record<string, JsonValue>;
      } catch {
        return null;
      }
    }
  }

  private tryParseAction(rawJson: string): HermesAction | null {
    const parsed = this.parseJsonLenient(rawJson);
    if (!parsed || typeof parsed['type'] !== 'string') return null;

    const type = parsed['type'].trim().toLowerCase() as HermesActionType;
    const existingPayload = parsed['payload'];

    if (existingPayload && typeof existingPayload === 'object') {
      return { type, payload: existingPayload as HermesAction['payload'] };
    }

    const rest: Record<string, JsonValue> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (key !== 'type' && key !== 'payload') {
        rest[key] = value;
      }
    }

    return { type, payload: Object.keys(rest).length > 0 ? rest : undefined };
  }

  private async dispatchAction(action: HermesAction): Promise<void> {
    if (APP_ACTION_TYPES.has(action.type)) {
      await this.appActions.execute(action);
      return;
    }
    if (MEDIA_ACTION_TYPES.has(action.type)) {
      await this.mediaActions.execute(action);
      return;
    }
    if (SYSTEM_ACTION_TYPES.has(action.type)) {
      this.systemActions.execute(action);
      return;
    }

    if (action.type === 'get_system_status') {
      this.infoActions.getSystemStatus();
      return;
    }
    if (action.type === 'set_language') {
      this.setLanguageAction(action);
      return;
    }
    throw new Error(`Unknown action type: ${action.type}`);
  }

  private setLanguageAction(action: HermesAction): void {
    const payload = action.payload as SetLanguagePayload | undefined;
    const rawLang = typeof payload?.lang === 'string' ? payload.lang.trim().toLowerCase() : '';
    const normalized = rawLang.startsWith('pt') ? 'pt' : rawLang.startsWith('en') ? 'en' : null;
    if (!normalized) throw new Error('Invalid language');
    this.lang.setLanguage(normalized);
  }
}
