import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Gemini } from './gemini';
import { LanguageService } from './language';
import { FileSystem } from './file-system';
import { Settings } from './settings';
import { FileItem } from '../models/file';
import { environment } from '../../../environments/environment';

function createTextStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

describe('Gemini', () => {
  let service: Gemini;
  let langService: LanguageService;
  let fetchMock: ReturnType<typeof vi.fn>;
  let settingsSpy: { geminiModel: ReturnType<typeof signal<string>> };
  let fileSystemSpy: {
    isLoaded: ReturnType<typeof signal<boolean>>;
    allFiles: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    settingsSpy = {
      geminiModel: signal('gemini-2.5-flash'),
    };

    fileSystemSpy = {
      isLoaded: signal(false),
      allFiles: vi.fn().mockReturnValue([] as FileItem[]),
    };

    TestBed.configureTestingModule({
      providers: [
        Gemini,
        LanguageService,
        { provide: Settings, useValue: settingsSpy },
        { provide: FileSystem, useValue: fileSystemSpy },
      ],
    });

    service = TestBed.inject(Gemini);
    langService = TestBed.inject(LanguageService);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('generateResponse', () => {
    it('sends POST payload and returns generated text', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ text: 'Mocked Hermes response' }),
      });

      const response = await service.generateResponse('Hello Hermes', '');

      expect(response).toBe('Mocked Hermes response');
      expect(fetchMock).toHaveBeenCalledWith(
        environment.geminiApiUrl,
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
      expect(sentBody).toMatchObject({
        prompt: 'Hello Hermes',
        history: '',
        model: 'gemini-2.5-flash',
        stream: false,
      });
    });

    it('includes fileData and history in payload', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ text: 'Image description' }),
      });

      const response = await service.generateResponse('Describe this image', 'Previous context', {
        mimeType: 'image/png',
        b64: 'base64data==',
      });

      expect(response).toBe('Image description');
      const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
      expect(sentBody.history).toBe('Previous context');
      expect(sentBody.fileData).toEqual({
        mimeType: 'image/png',
        b64: 'base64data==',
      });
    });

    it('returns empty string when response text is missing', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({}),
      });

      const response = await service.generateResponse('Hello', '');
      expect(response).toBe('');
    });

    it('throws when response is not ok', async () => {
      fetchMock.mockResolvedValue({
        ok: false,
        status: 500,
      });

      await expect(service.generateResponse('Hello', '')).rejects.toThrow(
        'Failed to generate response: 500',
      );
    });
  });

  describe('generateResponseStream', () => {
    it('streams chunks and invokes onChunk progressively', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        body: createTextStream(['Hello ', 'World!']),
      });

      const chunks: string[] = [];
      const response = await service.generateResponseStream(
        'Stream test',
        '',
        undefined,
        (text) => {
          chunks.push(text);
        },
      );

      expect(response).toBe('Hello World!');
      expect(chunks).toEqual(['Hello ', 'Hello World!']);

      const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
      expect(sentBody.stream).toBe(true);
    });

    it('throws when stream response is not ok or has no body', async () => {
      fetchMock.mockResolvedValue({
        ok: false,
        status: 502,
        body: null,
      });

      await expect(
        service.generateResponseStream('Stream test', '', undefined, () => {}),
      ).rejects.toThrow('Failed to stream response: 502');
    });
  });

  describe('system instruction and file index', () => {
    beforeEach(() => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ text: 'ok' }),
      });
    });

    it('uses Portuguese system instruction when language is pt', async () => {
      langService.setLanguage('pt');
      await service.generateResponse('Olá', '');

      const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
      expect(sentBody.systemInstruction).toContain('Você é Hermes');
    });

    it('uses English system instruction when language is en', async () => {
      langService.setLanguage('en');
      await service.generateResponse('Hello', '');

      const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
      expect(sentBody.systemInstruction).toContain('You are Hermes');
    });

    it('does not call allFiles when filesystem is not loaded', async () => {
      fileSystemSpy.isLoaded.set(false);
      await service.generateResponse('test', '');

      expect(fileSystemSpy.allFiles).not.toHaveBeenCalled();
    });

    it('appends file index to systemInstruction when filesystem is loaded', async () => {
      langService.setLanguage('pt');
      fileSystemSpy.isLoaded.set(true);
      fileSystemSpy.allFiles.mockReturnValue([
        {
          id: 'doc1',
          name: 'Resume.pdf',
          type: 'file',
          icon: '',
          url: '/data/root/home/documents/Resume.pdf',
        },
      ]);

      await service.generateResponse('test', '');

      expect(fileSystemSpy.allFiles).toHaveBeenCalled();
      const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
      expect(sentBody.systemInstruction).toContain(
        '- Resume.pdf: /data/root/home/documents/Resume.pdf',
      );
    });
  });

  describe('listModels', () => {
    it('returns models returned by the API', async () => {
      const apiModels = [
        {
          name: 'gemini-2.0-flash-lite',
          displayName: 'Gemini 2.0 Flash Lite',
          description: 'Fast and efficient',
        },
        {
          name: 'gemini-1.5-pro',
          displayName: 'Gemini 1.5 Pro',
          description: 'Powerful model',
        },
      ];

      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ models: apiModels }),
      });

      const models = await service.listModels();
      expect(fetchMock).toHaveBeenCalledWith(environment.geminiApiUrl);
      expect(models).toEqual(apiModels);
    });

    it('throws when fetch response is not ok', async () => {
      fetchMock.mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({}),
      });

      await expect(service.listModels()).rejects.toThrow('Failed to list models: 403');
    });

    it('returns empty array when models list is empty or missing', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({}),
      });

      const models = await service.listModels();
      expect(models).toEqual([]);
    });
  });
});
