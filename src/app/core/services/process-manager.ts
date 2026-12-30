import { computed, effect, inject, Injectable, signal, Type, untracked } from '@angular/core';
import { uuid } from '../utils/uuid';
import { AppBase, Base, ProcessData } from '../models/base';
import { AppDefinition } from '../models/dock';
import { Process } from '../models/process';
import { LanguageService } from './language';
import { FileSystem } from './file-system';
import { AUDIO_EXTENSIONS, FileItem } from '../models/file';
import { NotificationService } from './notification';
import { AppRegistry } from './app-registry';
import { WindowSnapLayout } from '../models/desktop';

@Injectable({ providedIn: 'root' })
export class ProcessManager {
  private readonly lang = inject(LanguageService);
  private readonly fileSystem = inject(FileSystem);
  private readonly notifications = inject(NotificationService);
  private readonly appRegistry = inject(AppRegistry);

  readonly processes = signal<Process[]>([]);
  readonly snapPairRequest = signal<{
    sourceProcessId: string;
    targetLayout: WindowSnapLayout;
  } | null>(null);
  private readonly topOverlapCounter = signal<number>(0);
  private readonly bottomOverlapCounter = signal<number>(0);

  readonly isTopBarHidden = computed(() => this.topOverlapCounter() > 0);
  readonly isDockHidden = computed(() => this.bottomOverlapCounter() > 0);
  readonly hasActiveProcesses = computed(() => this.processes().length > 0);
  readonly snapPairCandidates = computed(() => {
    const request = this.snapPairRequest();
    if (!request) return [];
    const processes = this.processes();
    const source = processes.find((process) => process.id === request.sourceProcessId);
    if (!source || source.isMinimized) return [];
    return processes
      .filter((process) => {
        if (process.id === request.sourceProcessId) return false;
        return this.windowSnapHandlers.get(process.id)?.canPair() ?? false;
      })
      .sort((first, second) => second.zIndex - first.zIndex);
  });
  readonly activeProcessId = computed(() => {
    let topId: string | null = null;
    let topZ = -1;
    for (const proc of this.processes()) {
      if (!proc.isMinimized && proc.zIndex > topZ) {
        topZ = proc.zIndex;
        topId = proc.id;
      }
    }
    return topId;
  });

  private globalCascadeIndex = 0;
  private minimizedByShowDesktopIds = new Set<string>();
  private readonly windowSnapHandlers = new Map<
    string,
    {
      snap: (layout: WindowSnapLayout) => void;
      canPair: () => boolean;
      prepareRestore: () => void;
    }
  >();

  constructor() {
    effect(() => {
      if (this.snapPairRequest() && this.snapPairCandidates().length === 0) {
        this.dismissSnapPairing();
      }
    });
  }

  open(app: AppDefinition, data?: ProcessData): void {
    const existing = untracked(() => this.processes().find((proc) => proc.appId === app.id));
    if (existing) {
      const nextData = data ?? (app.resetOnLaunch ? { id: existing.id } : undefined);
      if (nextData) {
        this.processes.update((current) =>
          current.map((proc) => (proc.id === existing.id ? { ...proc, data: nextData } : proc)),
        );
      }
      this.focus(existing.id);
      return;
    }
    if (app.loadComponent) {
      app.loadComponent().then((resolved) => {
        this.addProcess(app, resolved as AppBase['component'], data);
      });
    } else {
      this.addProcess(app, app.component, data);
    }
  }

  forceOpen(app: AppDefinition, data?: ProcessData): void {
    if (app.loadComponent) {
      app.loadComponent().then((resolved) => {
        this.addProcess(app, resolved as AppBase['component'], data);
      });
    } else {
      this.addProcess(app, app.component, data);
    }
  }

  private addProcess(app: AppBase, component: AppBase['component'], data?: ProcessData): void {
    const id = this.generateId();
    const current = untracked(() => this.processes());
    let maxZ = 100;
    for (const item of current) {
      if (item.zIndex > maxZ) maxZ = item.zIndex;
    }
    this.processes.update((list) => [
      ...list,
      {
        ...app,
        component,
        appId: app.id,
        id,
        isMaximized: false,
        isMinimized: false,
        zIndex: maxZ + 1,
        cascadeIndex: this.globalCascadeIndex++,
        data: data || { id },
      },
    ]);
  }

  openFile(node: FileItem): void {
    if (!node.url) return;

    const extension = this.fileSystem.getFileExtension(node.name);
    const handler = this.appRegistry.findHandlerForExtension(extension);

    if (handler) {
      this.handleAudioSingleton(extension, handler.id);
      this.open(handler, { url: node.url, title: node.name });
    } else {
      this.showNoHandlerError();
    }
  }

  private handleAudioSingleton(extension: string, musicAppId: string): void {
    if (!AUDIO_EXTENSIONS.includes(extension)) return;
    const existing = untracked(() => this.processes().find((proc) => proc.appId === musicAppId));
    if (existing) this.close(existing.id);
  }

  close(processId: string): void {
    if (this.snapPairRequest()?.sourceProcessId === processId) {
      this.dismissSnapPairing();
    }
    this.processes.update((current) => current.filter((proc) => proc.id !== processId));
  }

  closeAllInstancesById(appId: string): void {
    const request = this.snapPairRequest();
    if (
      request &&
      this.processes().some((proc) => proc.id === request.sourceProcessId && proc.appId === appId)
    ) {
      this.dismissSnapPairing();
    }
    this.processes.update((current) => current.filter((proc) => proc.appId !== appId));
  }

  focus(processId: string): void {
    this.prepareWindowRestore(processId);
    this.processes.update((current) => {
      let maxZ = 0;
      let target: Process | undefined;
      for (const item of current) {
        if (item.zIndex > maxZ) maxZ = item.zIndex;
        if (item.id === processId) target = item;
      }
      if (target && target.zIndex === maxZ && !target.isMinimized) return current;

      return current.map((item) =>
        item.id === processId ? { ...item, zIndex: maxZ + 1, isMinimized: false } : item,
      );
    });
  }

  registerWindowSnapHandler(
    processId: string,
    snap: (layout: WindowSnapLayout) => void,
    canPair: () => boolean = () => true,
    prepareRestore: () => void = () => undefined,
  ): () => void {
    this.windowSnapHandlers.set(processId, { snap, canPair, prepareRestore });
    return () => this.windowSnapHandlers.delete(processId);
  }

  private prepareWindowRestore(processId: string): void {
    const process = this.processes().find((item) => item.id === processId);
    if (process?.isMinimized) this.windowSnapHandlers.get(processId)?.prepareRestore();
  }

  requestSnapPairing(sourceProcessId: string, targetLayout: WindowSnapLayout): void {
    const hasCandidate = this.processes().some((process) => {
      if (process.id === sourceProcessId) return false;
      return this.windowSnapHandlers.get(process.id)?.canPair() ?? false;
    });
    if (!hasCandidate) {
      this.dismissSnapPairing();
      return;
    }
    this.snapPairRequest.set({ sourceProcessId, targetLayout });
  }

  chooseSnapPairCandidate(processId: string): void {
    const request = this.snapPairRequest();
    const candidate = this.processes().find((process) => process.id === processId);
    const handler = this.windowSnapHandlers.get(processId);
    if (!request || !candidate || !handler?.canPair()) return;

    this.snapPairRequest.set(null);
    this.focus(processId);
    handler.snap(request.targetLayout);
  }

  dismissSnapPairing(): void {
    this.snapPairRequest.set(null);
  }

  toggleMinimize(processId: string): void {
    this.prepareWindowRestore(processId);
    if (this.snapPairRequest()?.sourceProcessId === processId) {
      this.dismissSnapPairing();
    }
    this.processes.update((current) => {
      let maxZ = 0;
      for (const item of current) {
        if (item.zIndex > maxZ) maxZ = item.zIndex;
      }
      return current.map((proc) => {
        if (proc.id !== processId) return proc;
        const willMinimize = !proc.isMinimized;
        return {
          ...proc,
          isMinimized: willMinimize,
          zIndex: willMinimize ? proc.zIndex : maxZ + 1,
        };
      });
    });
  }

  minimizeAllVisible(): void {
    this.processes.update((current) =>
      current.map((proc) => (proc.isMinimized ? proc : { ...proc, isMinimized: true })),
    );
  }

  toggleShowDesktop(): void {
    const current = this.processes();
    if (current.length === 0) return;

    const visible = current.filter((proc) => !proc.isMinimized);
    if (visible.length > 0) {
      this.dismissSnapPairing();
      this.minimizedByShowDesktopIds = new Set(visible.map((proc) => proc.id));
      this.minimizeAllVisible();
      return;
    }

    this.restoreMinimizedWindows(current);
  }

  private restoreMinimizedWindows(current: Process[]): void {
    const idsToRestore = this.minimizedByShowDesktopIds;
    const hasMatchingSaved = current.some((proc) => idsToRestore.has(proc.id));
    for (const proc of current) {
      if (!hasMatchingSaved || idsToRestore.has(proc.id)) {
        this.prepareWindowRestore(proc.id);
      }
    }
    this.processes.update((list) =>
      list.map((proc) =>
        !hasMatchingSaved || idsToRestore.has(proc.id) ? { ...proc, isMinimized: false } : proc,
      ),
    );
    this.minimizedByShowDesktopIds.clear();
  }

  updateTopOverlap(isOverlapping: boolean): void {
    this.topOverlapCounter.update((count) => (isOverlapping ? count + 1 : Math.max(0, count - 1)));
  }

  updateBottomOverlap(isOverlapping: boolean): void {
    this.bottomOverlapCounter.update((count) =>
      isOverlapping ? count + 1 : Math.max(0, count - 1),
    );
  }

  private generateId(): string {
    return uuid();
  }

  private showNoHandlerError(): void {
    const errors = this.lang.t().errors;
    this.notifications.show({
      title: errors.systemError,
      message: errors.noFileHandler,
      icon: 'fas fa-circle-exclamation',
    });
  }

  hasActiveProcessesById(appId: string): boolean {
    return this.processes().some((proc) => proc.appId === appId);
  }

  isActiveComponent(component: Type<Base>): boolean {
    const activeId = this.activeProcessId();
    if (!activeId) return false;
    return this.processes().some((proc) => proc.id === activeId && proc.component === component);
  }
}
