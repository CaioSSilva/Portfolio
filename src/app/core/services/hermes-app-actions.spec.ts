import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HermesAppActionsService } from './hermes-app-actions';
import { AppRegistry } from './app-registry';
import { ProcessManager } from './process-manager';
import { FileSystem } from './file-system';
import { HermesChatService } from './hermes-chat';
import { FileItem } from '../models/file';
import { Process } from '../models/process';
import { signal } from '@angular/core';

describe('HermesAppActionsService', () => {
  let service: HermesAppActionsService;
  let httpMock: HttpTestingController;
  let appRegistrySpy: {
    getAppById: ReturnType<typeof vi.fn>;
    searchApps: ReturnType<typeof vi.fn>;
  };
  let processManagerSpy: {
    open: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
    closeAllInstancesById: ReturnType<typeof vi.fn>;
    openFile: ReturnType<typeof vi.fn>;
    minimizeAllVisible: ReturnType<typeof vi.fn>;
    focus: ReturnType<typeof vi.fn>;
    processes: ReturnType<typeof signal<Process[]>>;
  };
  let fileSystemSpy: {
    ensureLoaded: ReturnType<typeof vi.fn>;
    searchFiles: ReturnType<typeof vi.fn>;
    getFileExtension: ReturnType<typeof vi.fn>;
  };
  let chatSpy: { injectSystemMessage: ReturnType<typeof vi.fn> };

  const mockPhoto: FileItem = {
    id: 'photo1',
    name: 'sunset.webp',
    type: 'file',
    icon: 'fas fa-image',
    url: '/data/photos/sunset.webp',
  };

  const mockDoc: FileItem = {
    id: 'doc1',
    name: 'resume.pdf',
    type: 'file',
    icon: 'fas fa-file',
    url: '/data/documents/resume.pdf',
  };

  beforeEach(() => {
    appRegistrySpy = {
      getAppById: vi.fn(),
      searchApps: vi.fn().mockReturnValue([]),
    };
    processManagerSpy = {
      open: vi.fn(),
      close: vi.fn(),
      closeAllInstancesById: vi.fn(),
      openFile: vi.fn(),
      minimizeAllVisible: vi.fn(),
      focus: vi.fn(),
      processes: signal<Process[]>([]),
    };
    fileSystemSpy = {
      ensureLoaded: vi.fn().mockResolvedValue(undefined),
      searchFiles: vi.fn(),
      getFileExtension: vi.fn(),
    };
    chatSpy = { injectSystemMessage: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        HermesAppActionsService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppRegistry, useValue: appRegistrySpy },
        { provide: ProcessManager, useValue: processManagerSpy },
        { provide: FileSystem, useValue: fileSystemSpy },
        { provide: HermesChatService, useValue: chatSpy },
      ],
    });

    service = TestBed.inject(HermesAppActionsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('open_app', () => {
    it('opens the app via processManager when found by id', async () => {
      const mockApp = { id: 'terminal', title: 'Terminal', data: { id: '1' } };
      appRegistrySpy.getAppById.mockReturnValue(mockApp);

      await service.execute({ type: 'open_app', payload: { app: 'terminal' } });

      expect(appRegistrySpy.getAppById).toHaveBeenCalledWith('terminal');
      expect(processManagerSpy.open).toHaveBeenCalledWith(mockApp, mockApp.data);
    });

    it('resolves the app by title via searchApps when id is not found', async () => {
      const mockApp = { id: 'musics', title: 'Músicas', data: undefined };
      appRegistrySpy.getAppById.mockReturnValue(undefined);
      appRegistrySpy.searchApps.mockReturnValue([mockApp]);

      await service.execute({ type: 'open_app', payload: { app: 'Músicas' } });

      expect(appRegistrySpy.searchApps).toHaveBeenCalledWith('músicas');
      expect(processManagerSpy.open).toHaveBeenCalledWith(mockApp, undefined);
    });

    it('resolves a synonym alias to the app id', async () => {
      const mockApp = { id: 'firefox', title: 'Firefox', data: undefined };
      appRegistrySpy.getAppById.mockImplementation((id: string) =>
        id === 'firefox' ? mockApp : undefined,
      );

      await service.execute({ type: 'open_app', payload: { app: 'Navegador' } });

      expect(processManagerSpy.open).toHaveBeenCalledWith(mockApp, undefined);
    });

    it('resolves an accented synonym alias to the app id', async () => {
      const mockApp = { id: 'documents', title: 'Documentos', data: undefined };
      appRegistrySpy.getAppById.mockImplementation((id: string) =>
        id === 'documents' ? mockApp : undefined,
      );

      await service.execute({ type: 'open_app', payload: { app: 'currículo' } });

      expect(processManagerSpy.open).toHaveBeenCalledWith(mockApp, undefined);
    });

    it('rejects when app payload is missing', async () => {
      await expect(service.execute({ type: 'open_app', payload: {} })).rejects.toThrow(
        'App not found: undefined',
      );
    });

    it('rejects when app is not found in registry', async () => {
      appRegistrySpy.getAppById.mockReturnValue(undefined);
      await expect(
        service.execute({ type: 'open_app', payload: { app: 'ghost' } }),
      ).rejects.toThrow('App not found: ghost');
    });
  });

  describe('close_app', () => {
    it('closes all instances by app id', async () => {
      await service.execute({ type: 'close_app', payload: { app: 'terminal' } });
      expect(processManagerSpy.closeAllInstancesById).toHaveBeenCalledWith('terminal');
    });

    it('rejects when app payload is missing', async () => {
      await expect(service.execute({ type: 'close_app', payload: {} })).rejects.toThrow(
        'Missing app',
      );
    });
  });

  describe('window management actions', () => {
    it('minimize_all calls minimizeAllVisible', async () => {
      await service.execute({ type: 'minimize_all' });
      expect(processManagerSpy.minimizeAllVisible).toHaveBeenCalled();
    });

    it('close_all_apps closes all processes', async () => {
      processManagerSpy.processes.set([
        { id: 'proc-1', appId: 'terminal' } as Process,
        { id: 'proc-2', appId: 'files' } as Process,
      ]);

      await service.execute({ type: 'close_all_apps' });
      expect(processManagerSpy.close).toHaveBeenCalledWith('proc-1');
      expect(processManagerSpy.close).toHaveBeenCalledWith('proc-2');
    });

    it('focus_app focuses existing process', async () => {
      processManagerSpy.processes.set([{ id: 'proc-1', appId: 'terminal' } as Process]);

      await service.execute({ type: 'focus_app', payload: { app: 'terminal' } });
      expect(processManagerSpy.focus).toHaveBeenCalledWith('proc-1');
    });

    it('focus_app opens app when not running but registered', async () => {
      const mockTerminal = { id: 'terminal', title: 'Terminal', data: undefined };
      processManagerSpy.processes.set([]);
      appRegistrySpy.getAppById.mockReturnValue(mockTerminal);

      await service.execute({ type: 'focus_app', payload: { app: 'terminal' } });
      expect(processManagerSpy.open).toHaveBeenCalledWith(mockTerminal, undefined);
    });

    it('focus_app rejects when app is not running and not registered', async () => {
      processManagerSpy.processes.set([]);
      appRegistrySpy.getAppById.mockReturnValue(undefined);

      await expect(
        service.execute({ type: 'focus_app', payload: { app: 'ghost' } }),
      ).rejects.toThrow('App not running: ghost');
    });

    it('focus_app rejects when app payload is missing', async () => {
      await expect(service.execute({ type: 'focus_app', payload: {} })).rejects.toThrow(
        'Missing app',
      );
    });
  });

  describe('browser actions', () => {
    it('browser_open_url opens firefox with given url', async () => {
      const mockFirefox = { id: 'firefox', title: 'Firefox' };
      appRegistrySpy.getAppById.mockReturnValue(mockFirefox);

      await service.execute({ type: 'browser_open_url', payload: { url: 'https://github.com' } });
      expect(processManagerSpy.open).toHaveBeenCalledWith(mockFirefox, {
        url: 'https://github.com',
      });
    });

    it('browser_open_url prepends https when protocol is omitted', async () => {
      const mockFirefox = { id: 'firefox', title: 'Firefox' };
      appRegistrySpy.getAppById.mockReturnValue(mockFirefox);

      await service.execute({ type: 'browser_open_url', payload: { url: 'github.com' } });
      expect(processManagerSpy.open).toHaveBeenCalledWith(mockFirefox, {
        url: 'https://github.com',
      });
    });

    it('browser_open_url rejects when url is missing', async () => {
      await expect(service.execute({ type: 'browser_open_url', payload: {} })).rejects.toThrow(
        'Missing url',
      );
    });

    it('browser_search opens firefox with google search url', async () => {
      const mockFirefox = { id: 'firefox', title: 'Firefox' };
      appRegistrySpy.getAppById.mockReturnValue(mockFirefox);

      await service.execute({ type: 'browser_search', payload: { query: 'angular signals' } });
      expect(processManagerSpy.open).toHaveBeenCalledWith(mockFirefox, {
        url: 'https://www.google.com/search?q=angular%20signals',
      });
    });

    it('browser_search rejects when query is missing', async () => {
      await expect(service.execute({ type: 'browser_search', payload: {} })).rejects.toThrow(
        'Missing search query',
      );
    });
  });

  describe('open_file', () => {
    it('opens the file via processManager', async () => {
      await service.execute({
        type: 'open_file',
        payload: { name: 'Resume.pdf', url: '/data/Resume.pdf' },
      });

      expect(processManagerSpy.openFile).toHaveBeenCalledWith({
        id: 'Resume.pdf',
        name: 'Resume.pdf',
        type: 'file',
        icon: 'fas fa-file',
        url: '/data/Resume.pdf',
      });
    });

    it('derives file name from path when name is omitted', async () => {
      await service.execute({
        type: 'open_file',
        payload: { path: '/data/notes.md' } as never,
      });

      expect(processManagerSpy.openFile).toHaveBeenCalledWith({
        id: 'notes.md',
        name: 'notes.md',
        type: 'file',
        icon: 'fas fa-file',
        url: '/data/notes.md',
      });
    });

    it('rejects when both url and path are missing', async () => {
      await expect(service.execute({ type: 'open_file', payload: { name: 'x' } })).rejects.toThrow(
        'Missing file info',
      );
    });
  });

  describe('photos_open_photo', () => {
    it('finds and opens the photo via processManager', async () => {
      fileSystemSpy.searchFiles.mockReturnValue([mockPhoto]);
      fileSystemSpy.getFileExtension.mockReturnValue('webp');

      await service.execute({ type: 'photos_open_photo', payload: { query: 'sunset' } });
      expect(processManagerSpy.openFile).toHaveBeenCalledWith(mockPhoto);
    });

    it('rejects when query is missing', async () => {
      await expect(service.execute({ type: 'photos_open_photo', payload: {} })).rejects.toThrow(
        'Missing search query',
      );
    });
  });

  describe('docs_open_document', () => {
    it('finds and opens the document via processManager', async () => {
      fileSystemSpy.searchFiles.mockReturnValue([mockDoc]);
      fileSystemSpy.getFileExtension.mockReturnValue('pdf');

      await service.execute({ type: 'docs_open_document', payload: { query: 'resume' } });
      expect(processManagerSpy.openFile).toHaveBeenCalledWith(mockDoc);
    });

    it('rejects when query is missing', async () => {
      await expect(service.execute({ type: 'docs_open_document', payload: {} })).rejects.toThrow(
        'Missing search query',
      );
    });
  });

  describe('terminal_exec', () => {
    it('opens terminal with the given command as data', async () => {
      const mockTerminal = { id: 'terminal', title: 'Terminal' };
      appRegistrySpy.getAppById.mockReturnValue(mockTerminal);

      await service.execute({ type: 'terminal_exec', payload: { command: 'neofetch' } });
      expect(processManagerSpy.open).toHaveBeenCalledWith(mockTerminal, { command: 'neofetch' });
    });

    it('rejects when command is missing', async () => {
      await expect(service.execute({ type: 'terminal_exec', payload: {} })).rejects.toThrow(
        'Missing command',
      );
    });

    it('rejects when terminal app is not registered', async () => {
      appRegistrySpy.getAppById.mockReturnValue(undefined);
      await expect(
        service.execute({ type: 'terminal_exec', payload: { command: 'ls' } }),
      ).rejects.toThrow('Terminal not found');
    });
  });

  describe('files_search', () => {
    it('opens files with the given search query as data', async () => {
      const mockFiles = { id: 'files', title: 'Files' };
      appRegistrySpy.getAppById.mockReturnValue(mockFiles);

      await service.execute({ type: 'files_search', payload: { query: 'project' } });
      expect(processManagerSpy.open).toHaveBeenCalledWith(mockFiles, { searchQuery: 'project' });
    });

    it('rejects when query is missing', async () => {
      await expect(service.execute({ type: 'files_search', payload: {} })).rejects.toThrow(
        'Missing search query',
      );
    });

    it('rejects when files app is not registered', async () => {
      appRegistrySpy.getAppById.mockReturnValue(undefined);
      await expect(
        service.execute({ type: 'files_search', payload: { query: 'test' } }),
      ).rejects.toThrow('Files not found');
    });
  });

  describe('read_file_content', () => {
    it('ensures filesystem is loaded and fetches content', async () => {
      const promise = service.execute({
        type: 'read_file_content',
        payload: { path: '/data/notes.md' },
      });

      await Promise.resolve();

      expect(fileSystemSpy.ensureLoaded).toHaveBeenCalled();
      const req = httpMock.expectOne('/data/notes.md');
      req.flush('# Notes\nHello world');

      await promise;
      expect(chatSpy.injectSystemMessage).toHaveBeenCalledWith(
        '/data/notes.md',
        '# Notes\nHello world',
      );
    });

    it('rejects when path and url are missing', async () => {
      await expect(service.execute({ type: 'read_file_content', payload: {} })).rejects.toThrow(
        'Missing file path',
      );
    });
  });
});
