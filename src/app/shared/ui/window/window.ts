import {
  Component,
  ElementRef,
  HostListener,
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
  readonly lang = inject(LanguageService);
  readonly windowService = inject(WindowService);
  readonly inputCapability = inject(InputCapabilityService);
  readonly process = input.required<Process>();
  readonly windowFrame = viewChild.required<ElementRef<HTMLElement>>('windowFrame');

  ngAfterViewInit(): void {
    this.windowService.init(this.windowFrame().nativeElement, this.process());
  }

  @HostListener('window:keydown', ['$event'])
  onWindowKeydown(event: KeyboardEvent): void {
    this.windowService.handleWindowShortcut(event);
  }
}
