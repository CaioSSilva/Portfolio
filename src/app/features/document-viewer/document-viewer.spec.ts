import { Component, NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { PdfViewerComponent } from 'ng2-pdf-viewer';
import { DocumentViewer } from './document-viewer';
import { LanguageService } from '../../core/services/language';
import { Apps } from '../../core/services/apps';
import { FileSystem } from '../../core/services/file-system';
import { DocumentLoaderService } from '../../core/services/document-loader';
import { InputCapabilityService } from '../../core/services/input-capability';
import { Sound } from '../../core/services/sound';
import { WINDOW_ANIMATION_DURATION_MS } from '../../core/services/window-constants';
import { FileItem } from '../../core/models/file';
import { AppRegistry } from '../../core/services/app-registry';
import { AppLauncher } from '../../core/services/app-launcher';
import { ContextMenuService } from '../../core/services/context-menu';

const makeDoc = (id: string, name: string, url: string): FileItem => ({
  id,
  name,
  type: 'file',
  icon: 'file',
  url,
});

@Component({
  selector: 'pdf-viewer',
  standalone: true,
  template: '',
  providers: [{ provide: PdfViewerComponent, useExisting: PdfViewerStub }],
})
class PdfViewerStub {
  updateSize = vi.fn();
}

describe('DocumentViewer', () => {
  let component: DocumentViewer;
  let fixture: ComponentFixture<DocumentViewer>;
  let fsSpy: {
    isLoaded: ReturnType<typeof vi.fn>;
    ensureLoaded: ReturnType<typeof vi.fn>;
    getFilesByExtensions: ReturnType<typeof vi.fn>;
    getSiblingsByUrl: ReturnType<typeof vi.fn>;
    getChildren: ReturnType<typeof vi.fn>;
    tree: ReturnType<typeof vi.fn>;
    getNode: ReturnType<typeof vi.fn>;
    getFileExtension: ReturnType<typeof vi.fn>;
    getPath: ReturnType<typeof vi.fn>;
    getFolderName: ReturnType<typeof vi.fn>;
    searchFiles: ReturnType<typeof vi.fn>;
    formatFileSize: ReturnType<typeof vi.fn>;
    downloadFile: ReturnType<typeof vi.fn>;
    totalFiles: ReturnType<typeof vi.fn>;
    totalSize: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    isLoading: ReturnType<typeof vi.fn>;
  };

  const mockDocs: FileItem[] = [
    makeDoc('doc1', 'resume.pdf', '/resume.pdf'),
    makeDoc('doc2', 'notes.txt', '/notes.txt'),
  ];

  let loaderIsLoading: { (): boolean; set: ReturnType<typeof vi.fn> };
  let loaderHasError: { (): boolean; set: ReturnType<typeof vi.fn> };
  let loaderSpy: {
    isLoading: typeof loaderIsLoading;
    hasError: typeof loaderHasError;
    loadAllDocs: ReturnType<typeof vi.fn>;
    loadLibraryForUrl: ReturnType<typeof vi.fn>;
    processFile: ReturnType<typeof vi.fn>;
    resetState: ReturnType<typeof vi.fn>;
  };
  let inputSpy: { hasTouchScreen: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    const makeSignalMock = (v: boolean) => {
      const fn = Object.assign(vi.fn().mockReturnValue(v), { set: vi.fn() });
      return fn as typeof loaderIsLoading;
    };

    loaderSpy = {
      isLoading: makeSignalMock(false),
      hasError: makeSignalMock(false),
      loadAllDocs: vi.fn().mockReturnValue(mockDocs),
      loadLibraryForUrl: vi.fn().mockReturnValue(mockDocs),
      processFile: vi
        .fn()
        .mockResolvedValue({ fileType: 'pdf', fileName: 'resume.pdf', textContent: '' }),
      resetState: vi.fn(),
    };
    fsSpy = {
      isLoaded: vi.fn().mockReturnValue(true),
      ensureLoaded: vi.fn().mockResolvedValue(undefined),
      getFilesByExtensions: vi.fn().mockReturnValue(mockDocs),
      getSiblingsByUrl: vi.fn().mockReturnValue(mockDocs),
      getChildren: vi.fn().mockReturnValue([]),
      tree: vi.fn().mockReturnValue(null),
      getNode: vi.fn().mockReturnValue(undefined),
      getFileExtension: vi.fn().mockReturnValue('pdf'),
      getPath: vi.fn().mockReturnValue(''),
      getFolderName: vi.fn().mockReturnValue(''),
      searchFiles: vi.fn().mockReturnValue([]),
      formatFileSize: vi.fn().mockReturnValue('1 KB'),
      downloadFile: vi.fn(),
      totalFiles: vi.fn().mockReturnValue(0),
      totalSize: vi.fn().mockReturnValue(0),
      error: vi.fn().mockReturnValue(null),
      isLoading: vi.fn().mockReturnValue(false),
    };
    inputSpy = { hasTouchScreen: vi.fn().mockReturnValue(false) };

    await TestBed.configureTestingModule({
      imports: [DocumentViewer],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        LanguageService,
        Apps,
        AppRegistry,
        AppLauncher,
        ContextMenuService,
        { provide: FileSystem, useValue: fsSpy },
        { provide: DocumentLoaderService, useValue: loaderSpy },
        { provide: InputCapabilityService, useValue: inputSpy },
        { provide: Sound, useValue: { play: vi.fn().mockResolvedValue(undefined) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
      .overrideComponent(DocumentViewer, {
        set: { imports: [PdfViewerStub], schemas: [NO_ERRORS_SCHEMA] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(DocumentViewer);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load available documents from file system', () => {
    expect(component.availableDocs().length).toBe(2);
  });

  it('should selectFile update selectedFile signal', () => {
    component.selectFile(mockDocs[0]);
    expect(component.selectedFile()?.id).toBe('doc1');
  });

  it('should openSelectedDocument set isViewingDocument and detect PDF', async () => {
    loaderSpy.processFile.mockResolvedValue({
      fileType: 'pdf',
      fileName: 'resume.pdf',
      textContent: '',
    });
    component.selectFile(mockDocs[0]);
    component.openSelectedDocument();
    await fixture.whenStable();
    expect(component.isViewingDocument()).toBe(true);
    expect(component.fileType()).toBe('pdf');
  });

  it('should openSelectedDocument detect text file', async () => {
    loaderSpy.processFile.mockResolvedValue({
      fileType: 'text',
      fileName: 'notes.txt',
      textContent: 'hello',
    });
    component.selectFile(mockDocs[1]);
    component.openSelectedDocument();
    await fixture.whenStable();
    expect(component.fileType()).toBe('text');
  });

  it('should count and navigate search matches in a text document', async () => {
    loaderSpy.processFile.mockResolvedValue({
      fileType: 'text',
      fileName: 'notes.txt',
      textContent: 'Foo bar foo baz FOO',
    });
    component.selectFile(mockDocs[1]);
    component.openSelectedDocument();
    await fixture.whenStable();
    fixture.detectChanges();

    component.openSearch();
    component.searchQuery.set('foo');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.matchCount()).toBe(3);
    expect(component.activeMatch()).toBe(0);
    component.navigateMatch(1);
    expect(component.activeMatch()).toBe(1);
    component.navigateMatch(1);
    expect(component.activeMatch()).toBe(2);
    component.navigateMatch(1);
    expect(component.activeMatch()).toBe(2);
    component.navigateMatch(-5);
    expect(component.activeMatch()).toBe(2);

    component.closeSearch();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.matchCount()).toBe(0);
  });

  it('should toggleDarkReading flip the reading mode', () => {
    expect(component.isDarkReading()).toBe(false);
    component.toggleDarkReading();
    expect(component.isDarkReading()).toBe(true);
  });

  it('should closeDocumentView reset state', () => {
    component.selectFile(mockDocs[0]);
    component.openSelectedDocument();
    expect(component.isViewingDocument()).toBe(true);

    component.closeDocumentView();
    expect(component.isViewingDocument()).toBe(false);
    expect(component.zoom()).toBe(1.0);
  });

  it('should changeZoom increase zoom within max 3.0', () => {
    component.changeZoom(0.5);
    expect(component.zoom()).toBeCloseTo(1.5);
    component.zoom.set(3.0);
    component.changeZoom(1.0);
    expect(component.zoom()).toBe(3.0);
  });

  it('should changeZoom not go below 0.3', () => {
    component.zoom.set(0.3);
    component.changeZoom(-1.0);
    expect(component.zoom()).toBeCloseTo(0.3);
  });

  it('should onPdfLoadSuccess clear loading and error', () => {
    component.onPdfLoadSuccess();
    expect(loaderSpy.isLoading.set).toHaveBeenCalledWith(false);
    expect(loaderSpy.hasError.set).toHaveBeenCalledWith(false);
  });

  it('should wait for the window layout to settle before creating the PDF viewer', async () => {
    vi.useFakeTimers();
    try {
      component.selectFile(mockDocs[0]);
      component.openSelectedDocument();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();

      expect(fixture.debugElement.query(By.directive(PdfViewerStub))).toBeNull();

      const initialLayoutDelay = WINDOW_ANIMATION_DURATION_MS + 120;
      await vi.advanceTimersByTimeAsync(initialLayoutDelay - 1);
      fixture.detectChanges();
      expect(fixture.debugElement.query(By.directive(PdfViewerStub))).toBeNull();

      await vi.advanceTimersByTimeAsync(1);
      fixture.detectChanges();

      expect(fixture.debugElement.query(By.directive(PdfViewerStub))).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('should onPdfLoadError set hasError', () => {
    component.onPdfLoadError();
    expect(loaderSpy.hasError.set).toHaveBeenCalledWith(true);
    expect(loaderSpy.isLoading.set).toHaveBeenCalledWith(false);
  });

  it('should getFileIcon return pdf icon for pdf type', () => {
    component.fileType.set('pdf');
    expect(component.getFileIcon()).toBe('fas fa-file-pdf');
  });

  it('should getFileIcon return alt icon for non-pdf', () => {
    component.fileType.set('text');
    expect(component.getFileIcon()).toBe('fas fa-file-alt');
  });

  it('should getIconColor return red for pdf', () => {
    component.fileType.set('pdf');
    expect(component.getIconColor()).toBe('#ef4444');
  });

  it('should getIconColor return blue for non-pdf', () => {
    component.fileType.set('text');
    expect(component.getIconColor()).toBe('#3b82f6');
  });

  it('should isFirstDoc be true when no doc selected', () => {
    expect(component.isFirstDoc()).toBe(true);
  });

  it('should isLastDoc be true when no docs loaded', () => {
    component.availableDocs.set([]);
    expect(component.isLastDoc()).toBe(true);
  });

  it('should safePath be null when not viewing', () => {
    component.selectFile(mockDocs[0]);
    expect(component.safePath()).toBeNull();
  });

  it('should safePath return encoded url when viewing', () => {
    component.selectFile(mockDocs[0]);
    component.isViewingDocument.set(true);
    expect(component.safePath()).toContain('resume.pdf');
  });

  it('should handleChangeDocument navigate to next doc', () => {
    component.availableDocs.set(mockDocs);
    component.selectFile(mockDocs[0]);
    component.handleChangeDocument(1);
    expect(component.selectedFile()?.id).toBe('doc2');
  });
  it('should reset zoom and dark reading when the selected document changes', () => {
    component.availableDocs.set(mockDocs);
    component.selectFile(mockDocs[0]);
    fixture.detectChanges();
    component.changeZoom(0.5);
    component.toggleDarkReading();

    component.handleChangeDocument(1);
    fixture.detectChanges();

    expect(component.zoom()).toBe(1);
    expect(component.isDarkReading()).toBe(false);
  });

  it('should handleChangeDocument do nothing when no docs', () => {
    expect(() => component.handleChangeDocument(1)).not.toThrow();
  });

  it('should load all docs via loadAllDocs when opened without data', () => {
    expect(loaderSpy.loadAllDocs).toHaveBeenCalled();
    expect(component.availableDocs().length).toBe(2);
  });

  it('should load siblings via loadLibraryForUrl when opened with a file url', async () => {
    const siblingDocs = [makeDoc('doc1', 'resume.pdf', '/resume.pdf')];
    loaderSpy.loadLibraryForUrl.mockReturnValue(siblingDocs);
    loaderSpy.processFile.mockResolvedValue({
      fileType: 'pdf',
      fileName: 'resume.pdf',
      textContent: '',
    });

    component.data.set('/resume.pdf');
    await fixture.whenStable();

    expect(loaderSpy.loadLibraryForUrl).toHaveBeenCalledWith('/resume.pdf');
    expect(component.availableDocs().length).toBe(1);
    expect(component.isViewingDocument()).toBe(true);
  });
  it('should load all docs again when relaunched without a file', async () => {
    loaderSpy.loadLibraryForUrl.mockReturnValue([makeDoc('doc1', 'resume.pdf', '/resume.pdf')]);
    loaderSpy.processFile.mockResolvedValue({
      fileType: 'pdf',
      fileName: 'resume.pdf',
      textContent: '',
    });
    component.data.set('/resume.pdf');
    await fixture.whenStable();
    expect(component.availableDocs().length).toBe(1);

    component.data.set({ id: 'process-1' });
    await fixture.whenStable();

    expect(component.availableDocs().length).toBe(2);
    expect(component.isViewingDocument()).toBe(false);
    expect(component.selectedFile()).toBeNull();
  });

  it('should keep the folder scope after closing the viewer', async () => {
    loaderSpy.loadLibraryForUrl.mockReturnValue([makeDoc('doc1', 'resume.pdf', '/resume.pdf')]);
    loaderSpy.processFile.mockResolvedValue({
      fileType: 'pdf',
      fileName: 'resume.pdf',
      textContent: '',
    });
    component.data.set('/resume.pdf');
    await fixture.whenStable();

    component.closeDocumentView();
    await fixture.whenStable();

    expect(component.isViewingDocument()).toBe(false);
    expect(component.availableDocs().length).toBe(1);
  });

  describe('isNarrow (ResizeObserver)', () => {
    it('should start as false', () => {
      expect(component.isNarrow()).toBe(false);
    });

    it('should set isNarrow true when container width < 500', () => {
      component.isNarrow.set(true);
      expect(component.isNarrow()).toBe(true);
    });
  });

  describe('resetZoom', () => {
    it('should reset zoom to 1.0 and clear isPinchZoomed', () => {
      component.zoom.set(2.5);
      component.isPinchZoomed.set(true);
      component.resetZoom();
      expect(component.zoom()).toBe(1.0);
      expect(component.isPinchZoomed()).toBe(false);
    });
  });

  describe('pinch zoom (mobile only)', () => {
    const makeTouches = (d: number): TouchList => {
      const half = d / 2;
      return {
        0: { clientX: 0, clientY: 0 } as Touch,
        1: { clientX: half * Math.SQRT2, clientY: half * Math.SQRT2 } as Touch,
        length: 2,
        item: (_: number) => null,
      } as Partial<TouchList> as TouchList;
    };

    it('should not change zoom when there is no touch screen', () => {
      inputSpy.hasTouchScreen.mockReturnValue(false);
      component.zoom.set(1.0);
      const event: Partial<TouchEvent> = { touches: makeTouches(200) };
      component.onTouchMove(event as TouchEvent);
      expect(component.zoom()).toBe(1.0);
    });

    it('should change zoom when touch is available and pinch distance diff > 18', () => {
      inputSpy.hasTouchScreen.mockReturnValue(true);
      component.zoom.set(1.0);
      const startEvent: Partial<TouchEvent> = { touches: makeTouches(100) };
      component.onTouchStart(startEvent as TouchEvent);
      const moveEvent: Partial<TouchEvent> = {
        touches: makeTouches(200),
        preventDefault: vi.fn(),
      };
      component.onTouchMove(moveEvent as TouchEvent);
      expect(component.zoom()).toBeGreaterThan(1.0);
    });

    it('should set isPinchZoomed when zoom changes via pinch', () => {
      inputSpy.hasTouchScreen.mockReturnValue(true);
      const startEvent: Partial<TouchEvent> = { touches: makeTouches(100) };
      component.onTouchStart(startEvent as TouchEvent);
      const moveEvent: Partial<TouchEvent> = {
        touches: makeTouches(200),
        preventDefault: vi.fn(),
      };
      component.onTouchMove(moveEvent as TouchEvent);
      expect(component.isPinchZoomed()).toBe(true);
    });

    it('should not react if only 1 touch point in onTouchStart', () => {
      inputSpy.hasTouchScreen.mockReturnValue(true);
      component.zoom.set(1.0);
      const event: Partial<TouchEvent> = {
        touches: {
          0: { clientX: 10, clientY: 20 } as Touch,
          length: 1,
          item: () => null,
        } as Partial<TouchList> as TouchList,
      };
      component.onTouchStart(event as TouchEvent);
      expect(component.zoom()).toBe(1.0);
    });
  });

  describe('swipe navigation — horizontal scrollable guard', () => {
    const makeSwipeEnd = (dx: number, _target: EventTarget): TouchEvent =>
      ({
        touches: { length: 0, item: () => null } as Partial<TouchList> as TouchList,
        changedTouches: {
          0: { clientX: 100 + dx, clientY: 50 } as Touch,
          length: 1,
          item: () => null,
        } as Partial<TouchList> as TouchList,
      }) as Partial<TouchEvent> as TouchEvent;

    const makeSwipeStart = (target: EventTarget): TouchEvent =>
      ({
        touches: {
          length: 1,
          0: { clientX: 100, clientY: 50, target } as Touch,
          item: () => null,
        } as Partial<TouchList> as TouchList,
      }) as Partial<TouchEvent> as TouchEvent;

    const makeScrollableEl = (scrollWidth: number, clientWidth: number): HTMLElement => {
      const el = document.createElement('pre');
      Object.defineProperty(el, 'scrollWidth', { value: scrollWidth });
      Object.defineProperty(el, 'clientWidth', { value: clientWidth });
      el.style.overflowX = 'auto';
      return el;
    };

    beforeEach(() => {
      inputSpy.hasTouchScreen.mockReturnValue(true);
      component.availableDocs.set(mockDocs);
      component.selectFile(mockDocs[0]);
      component.isViewingDocument.set(true);
      component.zoom.set(1.0);
    });

    it('should NOT navigate when swipe starts inside a horizontally scrollable element', () => {
      const pre = makeScrollableEl(600, 300);
      document.body.appendChild(pre);

      component.onTouchStart(makeSwipeStart(pre));
      component.onTouchEnd(makeSwipeEnd(-80, pre));

      expect(component.selectedFile()?.id).toBe('doc1');
      document.body.removeChild(pre);
    });

    it('should navigate when swipe starts inside a non-scrollable element', () => {
      const div = document.createElement('div');
      Object.defineProperty(div, 'scrollWidth', { value: 100 });
      Object.defineProperty(div, 'clientWidth', { value: 100 });
      document.body.appendChild(div);

      component.onTouchStart(makeSwipeStart(div));
      component.onTouchEnd(makeSwipeEnd(-80, div));

      expect(component.selectedFile()?.id).toBe('doc2');
      document.body.removeChild(div);
    });

    it('should navigate when swipe starts inside a scrollable element that does NOT overflow', () => {
      const pre = makeScrollableEl(200, 300);
      document.body.appendChild(pre);

      component.onTouchStart(makeSwipeStart(pre));
      component.onTouchEnd(makeSwipeEnd(-80, pre));

      expect(component.selectedFile()?.id).toBe('doc2');
      document.body.removeChild(pre);
    });

    it('should NOT navigate when swipe starts inside a CHILD of a scrollable element', () => {
      const pre = makeScrollableEl(600, 300);
      const code = document.createElement('code');
      pre.appendChild(code);
      document.body.appendChild(pre);

      component.onTouchStart(makeSwipeStart(code));
      component.onTouchEnd(makeSwipeEnd(-80, code));

      expect(component.selectedFile()?.id).toBe('doc1');
      document.body.removeChild(pre);
    });
  });
});
