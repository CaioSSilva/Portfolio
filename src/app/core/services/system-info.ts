import { Injectable, inject } from '@angular/core';
import { ScreenService } from './screen';
import { SystemInfo } from '../models/setting';
import { APP_VERSION } from '../version';

export type { SystemInfo };

const BROWSER_PATTERNS: [string, RegExp][] = [
  ['Edge', /\b(?:Edg|EdgA|EdgiOS)\/(\d+)/],
  ['Opera', /\bOPR\/(\d+)/],
  ['Firefox', /\b(?:Firefox|FxiOS)\/(\d+)/],
  ['Chrome', /\b(?:Chrome|CriOS)\/(\d+)/],
  ['Safari', /\bVersion\/(\d+).*\bSafari\//],
];

function detectBrowser(userAgent: string): string {
  for (const [name, pattern] of BROWSER_PATTERNS) {
    const match = pattern.exec(userAgent);
    if (match) return `${name} ${match[1]}`;
  }
  return 'Modern Browser';
}

interface UserAgentData {
  getHighEntropyValues(hints: string[]): Promise<{ architecture?: string; bitness?: string }>;
}

function formatArchitecture(architecture?: string, bitness?: string): string | null {
  if (!architecture) return null;
  const is64 = bitness === '64';
  if (architecture === 'arm') return is64 ? 'arm64' : 'arm';
  if (architecture === 'x86') return is64 ? 'x86_64' : 'x86';
  return architecture;
}

@Injectable({ providedIn: 'root' })
export class SystemInfoService {
  private readonly screen = inject(ScreenService);

  readonly info: SystemInfo = {
    os: `Cai_OS ${APP_VERSION}`,
    kernel: APP_VERSION,
    arch: typeof navigator !== 'undefined' ? navigator.platform : 'x86_64',
    cpu:
      typeof navigator !== 'undefined' && navigator.hardwareConcurrency
        ? navigator.hardwareConcurrency
        : '—',
    ram:
      typeof navigator !== 'undefined' && 'deviceMemory' in navigator
        ? `≈ ${(navigator as Navigator & { deviceMemory?: number }).deviceMemory} GB`
        : '—',
    resolution:
      typeof window !== 'undefined' && window.screen
        ? `${window.screen.width} × ${window.screen.height}`
        : '—',
    language: typeof navigator !== 'undefined' ? navigator.language : 'pt-BR',
    browser: typeof navigator !== 'undefined' ? detectBrowser(navigator.userAgent) : '—',
  };

  constructor() {
    this.resolveArchitecture();
  }

  private resolveArchitecture(): void {
    if (typeof navigator === 'undefined') return;
    const userAgentData = (navigator as Navigator & { userAgentData?: UserAgentData })
      .userAgentData;
    userAgentData
      ?.getHighEntropyValues(['architecture', 'bitness'])
      .then(({ architecture, bitness }) => {
        const arch = formatArchitecture(architecture, bitness);
        if (arch) this.info.arch = arch;
      })
      .catch(() => {});
  }
}
