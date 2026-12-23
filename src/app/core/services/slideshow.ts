import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, interval } from 'rxjs';

@Injectable()
export class Slideshow {
  private readonly destroyRef = inject(DestroyRef);

  readonly isRunning = signal(false);

  private subscription = Subscription.EMPTY;

  start(onTick: () => void, intervalMs: number): void {
    this.stop();
    this.isRunning.set(true);
    this.subscription = interval(intervalMs)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(onTick);
  }

  stop(): void {
    this.subscription.unsubscribe();
    this.isRunning.set(false);
  }
}
