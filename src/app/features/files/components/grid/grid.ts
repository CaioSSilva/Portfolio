import { Component, inject, input, output, ChangeDetectionStrategy } from '@angular/core';
import { FileItem, IMAGE_EXTENSIONS } from '../../../../core/models/file';
import { LanguageService } from '../../../../core/services/language';
import { InputCapabilityService } from '../../../../core/services/input-capability';

@Component({
  selector: 'app-files-grid',
  imports: [],
  templateUrl: './grid.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './grid.scss',
})
export class FilesGrid {
  private readonly inputCapability = inject(InputCapabilityService);
  readonly lang = inject(LanguageService);
  readonly files = input<FileItem[]>([]);
  readonly selectedId = input<string | null>(null);
  readonly gridSize = input<number>(110);
  readonly onSelect = output<string>();
  readonly onNavigate = output<FileItem>();

  private readonly imageExtensions = IMAGE_EXTENSIONS;

  isImage(fileName: string): boolean {
    const extension = fileName.split('.').pop()?.toLowerCase() || '';
    return this.imageExtensions.includes(extension);
  }

  onItemClick(event: Event, file: FileItem): void {
    event.stopPropagation();
    this.onSelect.emit(file.id);
    if (this.inputCapability.isTouchActive()) this.onNavigate.emit(file);
  }
}
