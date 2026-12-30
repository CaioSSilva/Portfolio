import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { ShortcutService } from '../../core/services/shortcut';

@Component({
  selector: 'app-window-switcher',
  standalone: true,
  imports: [],
  templateUrl: './window-switcher.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './window-switcher.scss',
})
export class WindowSwitcher {
  private readonly shortcutService = inject(ShortcutService);

  readonly isVisible = this.shortcutService.switcherVisible;
  readonly selectedIndex = this.shortcutService.switcherSelectedIndex;
  readonly processes = this.shortcutService.switcherProcesses;

  confirmSelection(): void {
    this.shortcutService.confirmSwitcherSelection();
  }

  selectAndFocus(index: number): void {
    this.shortcutService.selectAndFocusSwitcher(index);
  }
}
