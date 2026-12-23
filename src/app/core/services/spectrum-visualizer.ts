import { Injectable } from '@angular/core';

const FALLBACK_BAR_COLOR = '#3584e4';
const MIN_BAR_HEIGHT = 2;

@Injectable()
export class SpectrumVisualizer {
  private frame = 0;

  start(canvas: HTMLCanvasElement, analyser: AnalyserNode): void {
    this.stop();
    const context = canvas.getContext('2d');
    if (!context) return;
    const bins = new Uint8Array(analyser.frequencyBinCount);
    const color =
      getComputedStyle(canvas).getPropertyValue('--color-gnome-blue').trim() || FALLBACK_BAR_COLOR;
    const render = () => {
      analyser.getByteFrequencyData(bins);
      this.drawBars(canvas, context, bins, color);
      this.frame = requestAnimationFrame(render);
    };
    render();
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
  }

  clear(canvas: HTMLCanvasElement): void {
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  }

  private drawBars(
    canvas: HTMLCanvasElement,
    context: CanvasRenderingContext2D,
    bins: Uint8Array,
    color: string,
  ): void {
    const { width, height } = canvas;
    const slot = width / bins.length;
    context.clearRect(0, 0, width, height);
    context.fillStyle = color;
    bins.forEach((value, index) => {
      const barHeight = Math.max(MIN_BAR_HEIGHT, (value / 255) * height);
      context.fillRect(index * slot + 1, height - barHeight, slot - 2, barHeight);
    });
  }
}
