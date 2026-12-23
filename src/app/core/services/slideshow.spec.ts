import { TestBed } from '@angular/core/testing';
import { Slideshow } from './slideshow';

describe('Slideshow', () => {
  let service: Slideshow;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [Slideshow] });
    service = TestBed.inject(Slideshow);
  });

  afterEach(() => {
    service.stop();
    vi.useRealTimers();
  });

  it('should not be running initially', () => {
    expect(service.isRunning()).toBe(false);
  });

  it('should call onTick on every interval while running', () => {
    const onTick = vi.fn();
    service.start(onTick, 1000);
    expect(service.isRunning()).toBe(true);
    vi.advanceTimersByTime(3000);
    expect(onTick).toHaveBeenCalledTimes(3);
  });

  it('should stop ticking after stop()', () => {
    const onTick = vi.fn();
    service.start(onTick, 1000);
    service.stop();
    vi.advanceTimersByTime(3000);
    expect(service.isRunning()).toBe(false);
    expect(onTick).not.toHaveBeenCalled();
  });

  it('should restart cleanly when started twice', () => {
    const first = vi.fn();
    const second = vi.fn();
    service.start(first, 1000);
    service.start(second, 1000);
    vi.advanceTimersByTime(1000);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
