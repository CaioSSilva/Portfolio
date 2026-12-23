import { Component, inject, input, output, ChangeDetectionStrategy } from '@angular/core';
import { FileItem } from '../../../../core/models/file';
import { FileSystem } from '../../../../core/services/file-system';
import { LanguageService } from '../../../../core/services/language';
import { InputCapabilityService } from '../../../../core/services/input-capability';

@Component({
  selector: 'app-files-list',
  imports: [],
  templateUrl: './list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './list.scss',
})
export class FilesList {
  private readonly inputCapability = inject(InputCapabilityService);
  readonly fileSystem = inject(FileSystem);
  readonly lang = inject(LanguageService);
  readonly files = input<FileItem[]>([]);
  readonly selectedId = input<string | null>(null);
  readonly onSelect = output<string>();
  readonly onNavigate = output<FileItem>();

  onItemClick(event: Event, file: FileItem): void {
    event.stopPropagation();
    this.onSelect.emit(file.id);
    if (this.inputCapability.isTouchActive()) this.onNavigate.emit(file);
  }
}
