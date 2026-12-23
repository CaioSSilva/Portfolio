import { TestBed } from '@angular/core/testing';
import { SpectrumVisualizer } from './spectrum-visualizer';

describe('SpectrumVisualizer', () => {
  let service: SpectrumVisualizer;
  let context: Partial<CanvasRenderingContext2D>;
  let canvas: HTMLCanvasElement;
  let analyser: Partial<AnalyserNode>;

  beforeEach(() => {
    context = { clearRect: vi.fn(), fillRect: vi.fn() };
    canvas = document.createElement('canvas');
    canvas.width = 100;
    canvas.height = 40;
    canvas.getContext = vi.fn().mockReturnValue(context) as typeof canvas.getContext;
    analyser = {
      frequencyBinCount: 4,
      getByteFrequencyData: vi.fn((bins: Uint8Array) => bins.fill(255)),
    };
    vi.stubGlobal('requestAnimationFrame', vi.fn().mockReturnValue(7));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    TestBed.configureTestingModule({ providers: [SpectrumVisualizer] });
    service = TestBed.inject(SpectrumVisualizer);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should draw one bar per frequency bin and schedule the next frame', () => {
    service.start(canvas, analyser as AnalyserNode);
    expect(context.fillRect).toHaveBeenCalledTimes(4);
    expect(requestAnimationFrame).toHaveBeenCalledTimes(1);
  });

  it('should not draw when the canvas has no 2d context', () => {
    canvas.getContext = vi.fn().mockReturnValue(null) as typeof canvas.getContext;
    service.start(canvas, analyser as AnalyserNode);
    expect(analyser.getByteFrequencyData).not.toHaveBeenCalled();
  });

  it('should cancel the scheduled frame on stop', () => {
    service.start(canvas, analyser as AnalyserNode);
    service.stop();
    expect(cancelAnimationFrame).toHaveBeenLastCalledWith(7);
  });

  it('should clear the canvas on clear', () => {
    service.clear(canvas);
    expect(context.clearRect).toHaveBeenCalledWith(0, 0, 100, 40);
  });
});
