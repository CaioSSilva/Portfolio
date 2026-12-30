import { inject, Injectable } from '@angular/core';
import { LanguageService } from './language';
import { Theme } from './theme';
import { FileSystem } from './file-system';
import { FileItem } from '../models/file';
import { CommandHandler, CommandResult } from '../models/terminal';
import { ProcessManager } from './process-manager';
import { SystemInfoService } from './system-info';

@Injectable({ providedIn: 'root' })
export class TerminalCommands {
  private readonly lang = inject(LanguageService);
  private readonly theme = inject(Theme);
  private readonly fileSystem = inject(FileSystem);
  private readonly processManager = inject(ProcessManager);
  private readonly systemInfo = inject(SystemInfoService);

  private readonly commandMap: Record<string, CommandHandler> = {
    help: () => this.handleHelp(),
    ls: (args, path) => this.handleLs(path),
    cd: (args, path) => this.handleCd(args, path),
    open: (args, path) => this.handleOpen(args, path),
    date: () => this.handleDate(),
    theme: () => this.handleTheme(),
    clear: () => this.handleClear(),
    about: () => this.handleAbout(),
    neofetch: () => this.handleNeofetch(),
    whoami: () => this.handleWhoAmI(),
  };

  async execute(rawCommand: string, currentPath: string): Promise<CommandResult> {
    const [cmd, ...args] = rawCommand.trim().split(/\s+/);
    const handler = this.commandMap[cmd.toLowerCase()];

    if (!handler) return { output: `${this.lang.t().terminal.notFound} "${cmd}"`, action: 'NONE' };

    if (!this.fileSystem.isLoaded()) await this.fileSystem.ensureLoaded();

    const result = handler(args, currentPath);
    return result instanceof Promise ? await result : result;
  }

  resolvePath(pathStr: string, currentPath: string): string | null {
    if (pathStr === '/') return 'root';
    if (pathStr === '~') return 'home';

    const segments = pathStr.split('/').filter((segment) => segment.length > 0);
    let targetId = pathStr.startsWith('/') ? 'root' : currentPath;

    for (const segment of segments) {
      if (segment === '.') continue;
      if (segment === '..') {
        targetId = this.findParentId(targetId);
        continue;
      }
      const found = this.findChildInDir(targetId, segment);
      if (!found) return null;
      if (found.type !== 'folder') return `NOT_A_DIR:${found.id}`;
      targetId = found.id;
    }
    return targetId;
  }

  private findChildInDir(dirId: string, name: string): FileItem | undefined {
    const translations = this.lang.t().files as Record<string, string>;
    const target = name.toLowerCase();
    return this.fileSystem
      .getChildren(dirId)
      .find(
        (file) =>
          file.id.toLowerCase() === target ||
          file.name.toLowerCase() === target ||
          translations[file.id.toLowerCase()]?.toLowerCase() === target,
      );
  }

  private findParentId(currentId: string): string {
    if (currentId === 'home' || currentId === 'root') return 'root';
    return this.fileSystem.getParentId(currentId) ?? 'root';
  }

  private handleLs(path: string): CommandResult {
    const files = this.fileSystem.getChildren(path);
    if (files.length === 0) return { output: '', action: 'NONE' };

    const fileTranslations = this.lang.t().files;
    const output = files
      .map((file) => {
        const prefix = file.type === 'folder' ? '[DIR] ' : '[FILE] ';
        return `${prefix}${fileTranslations[file.id.toLowerCase()] || file.name}`;
      })
      .join('\n');

    return { output, action: 'NONE' };
  }

  private handleCd(args: string[], currentPath: string): CommandResult {
    const pathArg = args.join(' ');
    if (!pathArg || pathArg === '~') return { output: '', newPath: 'home', action: 'NONE' };

    const targetId = this.resolvePath(pathArg, currentPath);
    const terminal = this.lang.t().terminal;
    if (!targetId) {
      return { output: `${terminal.cdNotFound} ${pathArg}`, action: 'NONE' };
    }
    if (targetId.startsWith('NOT_A_DIR:')) {
      return { output: `${terminal.cdNotDirectory} ${pathArg}`, action: 'NONE' };
    }
    return { output: '', newPath: targetId, action: 'NONE' };
  }

  private handleOpen(args: string[], currentPath: string): CommandResult {
    const terminal = this.lang.t().terminal;
    if (!args.length) return { output: terminal.openMissingArg, action: 'NONE' };
    const { dir, file } = this.parsePath(args.join(' '));
    const targetDir = dir ? this.resolvePath(dir, currentPath) : currentPath;
    if (!targetDir) return { output: `${terminal.openNotFound} ${args.join(' ')}`, action: 'NONE' };
    const node = this.findChildInDir(targetDir, file);
    if (!node || node.type === 'folder') {
      return {
        output: node
          ? `${terminal.openIsDirectory} ${node.name}`
          : `${terminal.openNotFound} ${file}`,
        action: 'NONE',
      };
    }
    this.processManager.openFile(node);
    return { output: `${terminal.opening} ${node.name}...`, action: 'NONE', blurInput: true };
  }

  private parsePath(fullPath: string): { dir: string; file: string } {
    const parts = fullPath.split('/');
    const file = parts.pop() || '';
    return { dir: parts.join('/'), file };
  }

  private handleHelp(): CommandResult {
    const terminal = this.lang.t().terminal;
    const output = Object.entries(terminal.commands)
      .map(([name, desc]) => `${name.padEnd(12)} - ${desc}`)
      .join('\n');
    return { output, action: 'NONE' };
  }

  private handleTheme(): CommandResult {
    this.theme.toggle();
    const modeKey = this.theme.isDarkMode() ? 'dark' : 'light';
    const { terminal, settings } = this.lang.t();
    return {
      output: `${terminal.system.theme}: ${settings.appearance[modeKey]}`,
      action: 'NONE',
    };
  }

  private handleClear(): CommandResult {
    return { action: 'CLEAR_ACTION' };
  }

  private handleDate(): CommandResult {
    const locale = this.lang.currentLang() === 'pt' ? 'pt-BR' : 'en-US';
    return { output: new Date().toLocaleString(locale), action: 'NONE' };
  }

  private handleWhoAmI(): CommandResult {
    const terminal = this.lang.t().terminal;
    const output = [
      `┌──────────────────────────────────────────`,
      `│  ${terminal.whoami.name}: Caio Souza Silva`,
      `│  ${terminal.whoami.role}: ${terminal.whoami.roleValue}`,
      `│  ${terminal.whoami.stack}: Angular`,
      `│  ${terminal.whoami.location}: ${terminal.location}`,
    ].join('\n');
    return { output, action: 'NONE' };
  }

  private handleNeofetch(): CommandResult {
    const logo = [
      '   ./ooooo/.',
      '  /ooooooo/',
      ' oooooooooo',
      ' oooooooooo',
      '  \\ooooooo\\',
      '   .\\ooooo\\.',
    ];
    const system = this.systemInfo.info;
    const labels = this.lang.t().terminal.system;
    const info = [
      'user@caios',
      '----------',
      `${labels.os}: ${system.os}`,
      `${labels.kernel}: ${system.kernel}`,
      `${labels.shell}: Terminal`,
      `${labels.wm}: VWE_UI`,
      `${labels.cpu}: ${system.cpu}`,
      `${labels.memory}: ${system.ram}`,
      `${labels.resolution}: ${system.resolution}`,
    ];
    const output = Array.from({ length: Math.max(logo.length, info.length) }, (_, index) =>
      `${(logo[index] ?? '').padEnd(16)} ${info[index] ?? ''}`.trimEnd(),
    ).join('\n');
    return { output, action: 'NONE' };
  }

  private handleAbout(): CommandResult {
    const { os, kernel } = this.systemInfo.info;
    return { output: `${os}\n${this.lang.t().terminal.system.kernel}: ${kernel}`, action: 'NONE' };
  }
}
