import {
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  viewChild,
  AfterViewInit,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Process } from '../../../core/models/process';
import { WindowService } from '../../../core/services/window';
import { LanguageService } from '../../../core/services/language';
import { InputCapabilityService } from '../../../core/services/input-capability';
import { ShortcutService } from '../../../core/services/shortcut';

@Component({
  selector: 'app-window',
  standalone: true,
  imports: [CommonModule],
  providers: [WindowService],
  templateUrl: './window.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './window.scss',
})
export class Window implements AfterViewInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly shortcutService = inject(ShortcutService);
  readonly lang = inject(LanguageService);
  readonly windowService = inject(WindowService);
  readonly inputCapability = inject(InputCapabilityService);
  readonly process = input.required<Process>();
  readonly windowFrame = viewChild.required<ElementRef<HTMLElement>>('windowFrame');

  ngAfterViewInit(): void {
    const process = this.process();
    this.windowService.init(this.windowFrame().nativeElement, process);
    const unregister = this.shortcutService.registerWindowHandler(process.id, (event) =>
      this.windowService.handleWindowShortcut(event),
    );
    this.destroyRef.onDestroy(unregister);
  }
}
