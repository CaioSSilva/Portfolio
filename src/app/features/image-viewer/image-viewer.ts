import {
  Component,
  signal,
  HostListener,
  inject,
  effect,
  computed,
  untracked,
  viewChild,
  ElementRef,
  ChangeDetectionStrategy,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Base } from '../../core/models/base';
import { Apps } from '../../core/services/apps';
import { LanguageService } from '../../core/services/language';
import { FileSystem } from '../../core/services/file-system';
import { NotificationService } from '../../core/services/notification';
import { ProcessManager } from '../../core/services/process-manager';
import { Slideshow } from '../../core/services/slideshow';
import { FileItem, IMAGE_EXTENSIONS } from '../../core/models/file';

export type ImageFilter = 'none' | 'grayscale' | 'sepia' | 'contrast' | 'invert';

export const IMAGE_FILTER_CSS: Record<ImageFilter, string> = {
  none: 'none',
  grayscale: 'grayscale(1)',
  sepia: 'sepia(1)',
  contrast: 'contrast(1.6)',
  invert: 'invert(1)',
};

export const SLIDESHOW_INTERVAL_MS = 3000;

@Component({
  selector: 'app-image-viewer',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [Slideshow],
  templateUrl: './image-viewer.html',
})
export class ImageViewer extends Base {
  private readonly apps = inject(Apps);
  private readonly fileSystem = inject(FileSystem);
  private readonly notifications = inject(NotificationService);
  private readonly processManager = inject(ProcessManager);
  private readonly slideshow = inject(Slideshow);
  readonly lang = inject(LanguageService);

  readonly availableImages = signal<FileItem[]>([]);
  readonly selectedFile = signal<FileItem | null>(null);
  readonly isLoading = signal(true);
  readonly hasError = signal(false);
  readonly isViewingImage = signal(false);

  readonly zoom = signal(1);
  readonly rotation = signal(0);
  readonly position = signal({ x: 0, y: 0 });
  readonly isDragging = signal(false);

  readonly filters = Object.keys(IMAGE_FILTER_CSS) as ImageFilter[];
  readonly filter = signal<ImageFilter>('none');
  readonly isSlideshow = this.slideshow.isRunning;
  readonly isInfoVisible = signal(false);
  readonly naturalSize = signal<{ width: number; height: number } | null>(null);

  readonly selImage = viewChild<ElementRef<HTMLImageElement>>('selImage');

  readonly safeUrl = computed(() => {
    const selectedFile = this.selectedFile();
    const isViewing = this.isViewingImage();

    if (selectedFile?.url && isViewing) {
      return encodeURI(selectedFile.url).replace(/#/g, '%23');
    }
    return null;
  });

  private readonly selectedFileId = computed(() => this.selectedFile()?.id);

  private readonly currentImageIndex = computed(() => {
    const images = this.availableImages();
    const currentFile = this.selectedFile();
    if (!currentFile || images.length === 0) return -1;
    return images.findIndex((img) => img.id === currentFile.id);
  });

  readonly filterCss = computed(() => IMAGE_FILTER_CSS[this.filter()]);

  readonly imagePosition = computed(() => this.currentImageIndex() + 1);

  readonly imageFormat = computed(
    () => this.selectedFile()?.name.split('.').pop()?.toUpperCase() ?? '',
  );

  readonly isFirstImage = computed(() => this.currentImageIndex() <= 0);

  readonly isLastImage = computed(() => {
    const images = this.availableImages();
    const index = this.currentImageIndex();
    if (images.length === 0) return true;
    return index >= images.length - 1;
  });

  private startPan = { x: 0, y: 0 };
  private touchStartX = 0;
  private touchStartY = 0;
  private pinchStartDistance = 0;
  private pinchLastStepDistance = 0;
  private pinchLastStepTime = 0;
  private lastData: unknown = undefined;
  private isScopedToFolder = false;

  constructor() {
    super();

    effect(() => {
      this.selectedFileId();
      untracked(() => {
        this.reset();
        this.filter.set('none');
      });
    });

    effect(() => {
      this.fileSystem.ensureLoaded();
      if (!this.fileSystem.isLoaded()) return;

      const rawData = this.data();
      if (rawData === this.lastData) return;
      this.lastData = rawData;

      const url = !rawData ? null : typeof rawData === 'string' ? rawData : (rawData.url ?? null);

      if (url) {
        this.isScopedToFolder = true;
        this.loadGalleryForUrl(url);
      } else if (rawData || !this.isScopedToFolder) {
        this.isScopedToFolder = false;
        this.isViewingImage.set(false);
        this.selectedFile.set(null);
        this.loadAllImages();
      }
    });
  }

  private loadAllImages(): void {
    try {
      this.availableImages.set(this.fileSystem.getFilesByExtensions(IMAGE_EXTENSIONS));
    } catch {
      this.notifications.show({
        title: this.lang.t().errors.systemError,
        message: this.lang.t().errors.failedToLoadImages,
        icon: 'fas fa-image',
      });
      this.hasError.set(true);
    } finally {
      this.isLoading.set(false);
    }
  }

  private loadGalleryForUrl(url: string): void {
    try {
      const images = this.fileSystem.getSiblingsByUrl(url, IMAGE_EXTENSIONS);
      this.availableImages.set(images);
      this.selectMatchingImage(images, url);
    } catch {
      this.notifications.show({
        title: this.lang.t().errors.systemError,
        message: this.lang.t().errors.failedToLoadImages,
        icon: 'fas fa-image',
      });
      this.hasError.set(true);
    } finally {
      this.isLoading.set(false);
    }
  }

  private selectMatchingImage(images: FileItem[], url: string): void {
    const matchingImage = images.find((img) => img.url === url);
    if (matchingImage) {
      if (matchingImage.id !== this.selectedFile()?.id) this.selectedFile.set(matchingImage);
      this.isViewingImage.set(true);
    }
  }

  selectFile(file: FileItem): void {
    this.selectedFile.set(file);
  }

  handleChangeImage(delta: number): void {
    const images = this.availableImages();
    const currentIndex = this.currentImageIndex();

    if (currentIndex === -1 || images.length === 0) return;

    const newIndex = (currentIndex + delta + images.length) % images.length;
    this.selectedFile.set(images[newIndex]);
  }

  openSelectedImage(): void {
    const file = this.selectedFile();
    if (file?.url) {
      this.isViewingImage.set(true);
    }
  }

  closeImageView(): void {
    this.slideshow.stop();
    this.filter.set('none');
    this.isInfoVisible.set(false);
    this.isViewingImage.set(false);
    this.data.set(null);
    this.reset();
  }

  goToFiles(): void {
    const filesApp = this.apps.appsRegistry().files;
    if (filesApp) this.apps.openApp(filesApp);
  }

  handleZoomIn(): void {
    this.updateZoom(0.2);
  }

  handleZoomOut(): void {
    this.updateZoom(-0.2);
  }

  private updateZoom(delta: number): void {
    if (this.isSlideshow()) return;
    this.zoom.update((zoom) => {
      const next = Math.min(Math.max(zoom + delta, 0.5), 5);
      if (next <= 1) this.position.set({ x: 0, y: 0 });
      return next;
    });
  }

  handleRotate(): void {
    if (this.isSlideshow()) return;
    this.rotation.update((rot) => (rot + 90) % 360);
  }

  reset(): void {
    this.zoom.set(1);
    this.rotation.set(0);
    this.position.set({ x: 0, y: 0 });
  }

  toggleSlideshow(): void {
    if (this.isSlideshow()) {
      this.slideshow.stop();
      return;
    }
    if (this.availableImages().length < 2) return;
    this.reset();
    this.filter.set('none');
    this.isInfoVisible.set(false);
    this.slideshow.start(() => this.handleChangeImage(1), SLIDESHOW_INTERVAL_MS);
  }

  setFilter(filter: ImageFilter): void {
    if (this.isSlideshow()) return;
    this.filter.set(filter);
  }

  onImageLoad(event: Event): void {
    const image = event.target as HTMLImageElement;
    this.naturalSize.set({ width: image.naturalWidth, height: image.naturalHeight });
    this.isLoading.set(false);
  }

  onMouseDown(event: MouseEvent): void {
    if (this.zoom() <= 1) return;
    event.preventDefault();
    this.isDragging.set(true);
    this.startPan = {
      x: event.clientX - this.position().x,
      y: event.clientY - this.position().y,
    };
  }

  @HostListener('document:mousemove', ['$event'])
  onMouseMove(event: MouseEvent): void {
    if (!this.isDragging()) return;
    this.position.set({
      x: event.clientX - this.startPan.x,
      y: event.clientY - this.startPan.y,
    });
  }

  @HostListener('document:mouseup')
  onMouseUp(): void {
    this.isDragging.set(false);
  }

  private getPinchDistance(touches: TouchList): number {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  onTouchStart(event: TouchEvent): void {
    if (event.touches.length === 2) {
      this.isDragging.set(false);
      const pinchDistance = this.getPinchDistance(event.touches);
      this.pinchStartDistance = pinchDistance;
      this.pinchLastStepDistance = pinchDistance;
      this.pinchLastStepTime = 0;
      return;
    }
    if (event.touches.length !== 1) return;
    const touch = event.touches[0];
    this.touchStartX = touch.clientX;
    this.touchStartY = touch.clientY;
    if (this.zoom() > 1) {
      this.isDragging.set(true);
      this.startPan = {
        x: touch.clientX - this.position().x,
        y: touch.clientY - this.position().y,
      };
    }
  }

  onTouchMove(event: TouchEvent): void {
    if (event.touches.length === 2) {
      this.handlePinchMove(event);
      return;
    }
    if (event.touches.length === 1 && this.zoom() > 1 && this.isDragging()) {
      event.preventDefault();
      const touch = event.touches[0];
      this.position.set({ x: touch.clientX - this.startPan.x, y: touch.clientY - this.startPan.y });
    }
  }

  private handlePinchMove(event: TouchEvent): void {
    event.preventDefault();
    const now = Date.now();
    if (now - this.pinchLastStepTime < 120) return;
    const distance = this.getPinchDistance(event.touches);
    const diff = distance - this.pinchLastStepDistance;
    if (Math.abs(diff) > 18) {
      this.updateZoom(diff > 0 ? 0.2 : -0.2);
      this.pinchLastStepDistance = distance;
      this.pinchLastStepTime = now;
    }
  }

  onTouchEnd(event: TouchEvent): void {
    this.isDragging.set(false);
    if (event.touches.length > 0) return;
    if (this.zoom() > 1) return;

    const touch = event.changedTouches[0];
    const dx = touch.clientX - this.touchStartX;
    const dy = touch.clientY - this.touchStartY;

    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40) {
      if (dx < 0 && !this.isLastImage()) {
        this.handleChangeImage(1);
      } else if (dx > 0 && !this.isFirstImage()) {
        this.handleChangeImage(-1);
      }
    }
  }

  @HostListener('wheel', ['$event'])
  onWheel(event: WheelEvent): void {
    if (!this.selectedFile() || !this.isViewingImage()) return;
    event.preventDefault();
    this.updateZoom(event.deltaY > 0 ? -0.1 : 0.1);
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (!this.selectedFile() || !this.isViewingImage()) return;
    if (!this.processManager.isActiveComponent(ImageViewer)) return;

    if (event.key === 'ArrowLeft' && !this.isFirstImage()) {
      event.preventDefault();
      this.handleChangeImage(-1);
    } else if (event.key === 'ArrowRight' && !this.isLastImage()) {
      event.preventDefault();
      this.handleChangeImage(1);
    }
  }
}
