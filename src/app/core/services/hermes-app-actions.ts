import { Injectable, Injector, inject } from '@angular/core';
import { AppRegistry } from './app-registry';
import { ProcessManager } from './process-manager';
import { FileSystem } from './file-system';
import {
  HermesAction,
  OpenAppPayload,
  CloseAppPayload,
  OpenFilePayload,
  MediaSearchPayload,
  FocusAppPayload,
  BrowserOpenUrlPayload,
  BrowserSearchPayload,
  TerminalExecPayload,
  FilesSearchPayload,
  ReadFileContentPayload,
} from '../models/hermes-action';
import { HttpClient } from '@angular/common/http';
import { lastValueFrom } from 'rxjs';
import { HermesChatService } from './hermes-chat';
import { IMAGE_EXTENSIONS, DOC_EXTENSIONS, FileItem } from '../models/file';
import { AppDefinition } from '../models/dock';
import { APP_ALIASES } from '../models/app-aliases';
import { normalizeText } from '../utils/text';

@Injectable({ providedIn: 'root' })
export class HermesAppActionsService {
  private readonly appRegistry = inject(AppRegistry);
  private readonly processManager = inject(ProcessManager);
  private readonly fileSystem = inject(FileSystem);
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);

  async execute(action: HermesAction): Promise<void> {
    switch (action.type) {
      case 'open_app':
        this.openApp(action);
        break;
      case 'close_app':
        this.closeApp(action);
        break;
      case 'open_file':
        this.openFile(action);
        break;
      case 'photos_open_photo':
        await this.openMediaByQuery(action, IMAGE_EXTENSIONS);
        break;
      case 'docs_open_document':
        await this.openMediaByQuery(action, DOC_EXTENSIONS);
        break;
      case 'terminal_exec':
        this.terminalExec(action);
        break;
      case 'files_search':
        this.filesSearch(action);
        break;
      case 'read_file_content':
        await this.readFileContent(action);
        break;
      default:
        this.dispatchWindowOrBrowserAction(action);
    }
  }

  private dispatchWindowOrBrowserAction(action: HermesAction): void {
    switch (action.type) {
      case 'minimize_all':
        this.processManager.minimizeAllVisible();
        break;
      case 'close_all_apps':
        this.closeAllApps();
        break;
      case 'focus_app':
        this.focusApp(action);
        break;
      case 'browser_open_url':
        this.browserOpenUrl(action);
        break;
      case 'browser_search':
        this.browserSearch(action);
        break;
    }
  }

  private resolveApp(appQuery: string | undefined): AppDefinition | undefined {
    const normalized = appQuery?.trim().toLowerCase();
    if (!normalized) return undefined;
    const direct =
      this.appRegistry.getAppById(normalized) ?? this.appRegistry.searchApps(normalized)[0];
    if (direct) return direct;
    const aliasId = APP_ALIASES[normalizeText(normalized)];
    return aliasId ? this.appRegistry.getAppById(aliasId) : undefined;
  }

  private openApp(action: HermesAction): void {
    const payload = action.payload as OpenAppPayload | undefined;
    const app = this.resolveApp(payload?.app);
    if (!app) throw new Error(`App not found: ${payload?.app}`);
    this.processManager.open(app, app.data);
  }

  private closeApp(action: HermesAction): void {
    const payload = action.payload as CloseAppPayload | undefined;
    const app = this.resolveApp(payload?.app);
    const targetId = app?.id ?? payload?.app?.trim();
    if (!targetId) throw new Error('Missing app');
    this.processManager.closeAllInstancesById(targetId);
  }

  private openFile(action: HermesAction): void {
    const payload = action.payload as (OpenFilePayload & { path?: string }) | undefined;
    const url = payload?.url ?? payload?.path;
    if (!url) throw new Error('Missing file info');
    const name = payload?.name || url.split('/').pop() || url;
    this.processManager.openFile({
      id: name,
      name,
      type: 'file',
      icon: 'fas fa-file',
      url,
    });
  }

  private async openMediaByQuery(action: HermesAction, extensions: string[]): Promise<void> {
    const payload = action.payload as MediaSearchPayload | undefined;
    if (!payload?.query) throw new Error('Missing search query');
    await this.fileSystem.ensureLoaded();
    const file = this.findByQuery(payload.query, extensions);
    if (!file) throw new Error(`No file found for: ${payload.query}`);
    this.processManager.openFile(file);
  }

  private findByQuery(query: string, extensions: string[]): FileItem | undefined {
    const exts = new Set(extensions);
    const results = this.fileSystem.searchFiles(query);
    return results.find((fileItem) => exts.has(this.fileSystem.getFileExtension(fileItem.name)));
  }

  private closeAllApps(): void {
    const list = [...this.processManager.processes()];
    list.forEach((proc) => this.processManager.close(proc.id));
  }

  private focusApp(action: HermesAction): void {
    const payload = action.payload as FocusAppPayload | undefined;
    const app = this.resolveApp(payload?.app);
    const targetId = app?.id ?? payload?.app?.trim();
    if (!targetId) throw new Error('Missing app');
    const target = this.processManager.processes().find((proc) => proc.appId === targetId);
    if (target) {
      this.processManager.focus(target.id);
      return;
    }
    if (!app) throw new Error(`App not running: ${targetId}`);
    this.processManager.open(app, app.data);
  }

  private browserOpenUrl(action: HermesAction): void {
    const payload = action.payload as BrowserOpenUrlPayload | undefined;
    if (!payload?.url) throw new Error('Missing url');
    const app = this.appRegistry.getAppById('firefox');
    if (!app) throw new Error('Firefox not found');
    const normalizedUrl = /^https?:\/\//i.test(payload.url)
      ? payload.url
      : `https://${payload.url}`;
    this.processManager.open(app, { url: normalizedUrl });
  }

  private browserSearch(action: HermesAction): void {
    const payload = action.payload as BrowserSearchPayload | undefined;
    if (!payload?.query) throw new Error('Missing search query');
    const app = this.appRegistry.getAppById('firefox');
    if (!app) throw new Error('Firefox not found');
    const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(payload.query)}`;
    this.processManager.open(app, { url: searchUrl });
  }

  private terminalExec(action: HermesAction): void {
    const payload = action.payload as TerminalExecPayload | undefined;
    if (!payload?.command) throw new Error('Missing command');
    const app = this.appRegistry.getAppById('terminal');
    if (!app) throw new Error('Terminal not found');
    this.processManager.open(app, { command: payload.command });
  }

  private filesSearch(action: HermesAction): void {
    const payload = action.payload as FilesSearchPayload | undefined;
    if (!payload?.query) throw new Error('Missing search query');
    const app = this.appRegistry.getAppById('files');
    if (!app) throw new Error('Files not found');
    this.processManager.open(app, { searchQuery: payload.query });
  }

  private async readFileContent(action: HermesAction): Promise<void> {
    const payload = action.payload as (ReadFileContentPayload & { url?: string }) | undefined;
    const path = payload?.path ?? payload?.url;
    if (!path) throw new Error('Missing file path');
    await this.fileSystem.ensureLoaded();
    const content = await lastValueFrom(this.http.get(path, { responseType: 'text' }));
    const chat = this.injector.get(HermesChatService);
    chat.injectSystemMessage(path, content);
  }
}
