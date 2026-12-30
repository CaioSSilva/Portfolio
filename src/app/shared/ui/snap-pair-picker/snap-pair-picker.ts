import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ProcessManager } from '../../../core/services/process-manager';
import { LanguageService } from '../../../core/services/language';
import { ShortcutService } from '../../../core/services/shortcut';

@Component({
  selector: 'app-snap-pair-picker',
  standalone: true,
  templateUrl: './snap-pair-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SnapPairPicker {
  private readonly shortcutService = inject(ShortcutService);
  readonly processManager = inject(ProcessManager);
  readonly lang = inject(LanguageService);
}
