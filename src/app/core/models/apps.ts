import { LanguageService } from '../services/language';
import { AppDefinition } from './dock';
import { AUDIO_EXTENSIONS, DOC_EXTENSIONS, IMAGE_EXTENSIONS } from './file';

export interface AppRegistry {
  files: AppDefinition;
  firefox: AppDefinition;
  terminal: AppDefinition;
  settings: AppDefinition;
  about: AppDefinition;
  photos: AppDefinition;
  documents: AppDefinition;
  musics: AppDefinition;
  systemMonitor: AppDefinition;
  hermes: AppDefinition;
  [key: string]: AppDefinition | undefined;
}

export const getInstalledApps = (lang: LanguageService): AppRegistry => {
  return {
    files: {
      id: 'files',
      title: lang.t().apps.files,
      icon: 'fas fa-folder',
      color: '#3584e4',
      component: null as never,
      loadComponent: () => import('../../features/files/files').then((m) => m.Files),
    },
    firefox: {
      id: 'firefox',
      title: lang.t().apps.firefox,
      icon: 'fab fa-firefox-browser',
      color: '#ff7139',
      component: null as never,
      loadComponent: () => import('../../features/browser/browser').then((m) => m.Browser),
    },
    terminal: {
      id: 'terminal',
      title: lang.t().apps.terminal,
      icon: 'fas fa-terminal',
      color: '#77767b',
      component: null as never,
      loadComponent: () => import('../../features/terminal/terminal').then((m) => m.Terminal),
    },
    settings: {
      id: 'settings',
      title: lang.t().apps.settings,
      icon: 'fas fa-cog',
      color: '#FE6F5E',
      component: null as never,
      loadComponent: () =>
        import('../../features/settings/settings').then((m) => m.SettingsComponent),
    },
    about: {
      id: 'about',
      title: lang.t().apps.about,
      icon: 'fas fa-user',
      color: '#6f42c1',
      component: null as never,
      loadComponent: () =>
        import('../../features/about-project/about-project').then((m) => m.AboutProject),
    },
    photos: {
      id: 'photos',
      title: lang.t().apps.photos,
      icon: 'fas fa-image',
      color: '#4a90e2',
      component: null as never,
      loadComponent: () =>
        import('../../features/image-viewer/image-viewer').then((m) => m.ImageViewer),
      handle: IMAGE_EXTENSIONS,
      resetOnLaunch: true,
    },
    documents: {
      id: 'documents',
      title: lang.t().apps.documents,
      icon: 'fas fa-file',
      color: '#e01b24',
      component: null as never,
      loadComponent: () =>
        import('../../features/document-viewer/document-viewer').then((m) => m.DocumentViewer),
      handle: DOC_EXTENSIONS,
      resetOnLaunch: true,
    },
    musics: {
      id: 'musics',
      title: lang.t().apps.musics,
      icon: 'fas fa-music',
      color: '#0077b6',
      component: null as never,
      loadComponent: () => import('../../features/musics/musics').then((m) => m.Musics),
      handle: AUDIO_EXTENSIONS,
    },
    systemMonitor: {
      id: 'systemMonitor',
      title: lang.t().apps.systemMonitor,
      icon: 'fas fa-chart-pie',
      color: '#9AB973',
      component: null as never,
      loadComponent: () =>
        import('../../features/system-monitor/system-monitor').then((m) => m.SystemMonitor),
    },
    hermes: {
      id: 'hermes',
      title: lang.t().apps.hermes,
      icon: 'fas fa-square-h',
      color: '#00916E',
      component: null as never,
      loadComponent: () => import('../../features/hermes/hermes').then((m) => m.Hermes),
    },
  };
};
