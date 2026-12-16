import type { Language } from '../language/i18n.types';

export interface WallpaperEntry {
  readonly path: string;
  readonly description: Record<Language, string>;
}

export const DESKTOP_WALLPAPERS: readonly WallpaperEntry[] = [
  {
    path: '/wallpapers/desktop/default.webp',
    description: {
      pt: 'close de teclas de teclado em cinza claro com teclas de destaque vermelhas, azuis, amarelas, verdes, roxas e laranjas (padrão, estático, neutro e colorido)',
      en: 'close-up of keyboard keycaps in light grey with red, blue, yellow, green, purple and orange accent keys (default, static, neutral and colorful)',
    },
  },
  {
    path: '/wallpapers/desktop/nebula.webp',
    description: {
      pt: 'nebulosa espacial com centro azul e borda laranja sobre fundo preto estrelado (estático, escuro)',
      en: 'space nebula with a blue center and orange rim on a black starry background (static, dark)',
    },
  },
  {
    path: '/wallpapers/desktop/sunset.webp',
    description: {
      pt: 'sol laranja brilhante se pondo sobre ondas escuras do mar (estático, quente e claro)',
      en: 'bright orange sun setting over dark sea waves (static, warm and bright)',
    },
  },
];

export const ANIMATED_WALLPAPERS: readonly WallpaperEntry[] = [
  {
    path: '/videos/wallpapers/desktop/landscape.mp4',
    description: {
      pt: 'paisagem estilo Minecraft com lago calmo, ilhas verdes e árvores em névoa suave (animado, calmo, claro)',
      en: 'Minecraft-style landscape with a calm lake, green islands and trees in soft fog (animated, calm, light)',
    },
  },
  {
    path: '/videos/wallpapers/desktop/superman.mp4',
    description: {
      pt: 'silhueta do Superman voando sobre a Terra azul brilhante no espaço (animado, azul, espaço escuro)',
      en: 'Superman silhouette flying above a bright blue Earth in space (animated, blue, dark space)',
    },
  },
  {
    path: '/videos/wallpapers/desktop/su-future.mp4',
    description: {
      pt: 'cena de Steven Universe Future, céu roxo de pôr do sol com um carro passando pelo penhasco de Beach City (animado, roxo, desenho)',
      en: 'Steven Universe Future cartoon scene, purple sunset sky with a car driving past the Beach City cliff (animated, purple, cartoon)',
    },
  },
  {
    path: '/videos/wallpapers/desktop/tokyo.mp4',
    description: {
      pt: 'skyline de Tóquio em estilo anime com nuvens enormes iluminadas e céu azul (animado, claro e vibrante)',
      en: 'anime-style Tokyo skyline with huge bright sunlit clouds and a blue sky (animated, bright and vibrant)',
    },
  },
];

export const MOBILE_WALLPAPERS: readonly string[] = [
  '/wallpapers/mobile/default.webp',
  '/wallpapers/mobile/nebula.webp',
  '/wallpapers/mobile/sunset.webp',
];

const WALLPAPER_SECTION_TEXT: Record<
  Language,
  {
    title: string;
    rules: string;
    images: string;
    videos: string;
    mobile: string;
    mobileNote: string;
  }
> = {
  pt: {
    title: '## Wallpapers Disponíveis',
    rules:
      'Use SOMENTE os caminhos exatos abaixo em set_wallpaper. Nunca invente caminhos. Se o usuário pedir movimento, animação ou wallpaper "vivo", escolha um dos vídeos animados. Se pedir algo claro/vibrante, escolha pelas descrições.',
    images: 'Imagens estáticas (desktop):',
    videos: 'Vídeos animados (desktop):',
    mobile: 'Mobile (estáticos, aplicados automaticamente quando o usuário está no celular):',
    mobileNote: 'mesmos temas dos de desktop',
  },
  en: {
    title: '## Available Wallpapers',
    rules:
      'Use ONLY the exact paths below in set_wallpaper. Never invent paths. If the user asks for movement, animation or "live" wallpapers, pick one of the animated videos. If the user asks for something bright/vibrant, choose by the descriptions.',
    images: 'Static images (desktop):',
    videos: 'Animated videos (desktop):',
    mobile: 'Mobile (static, applied automatically instead when the user is on a phone):',
    mobileNote: 'same themes as the desktop ones',
  },
};

export function buildWallpaperSection(language: Language): string {
  const text = WALLPAPER_SECTION_TEXT[language];
  const lines = (entries: readonly WallpaperEntry[]): string[] =>
    entries.map((entry) => `- ${entry.path}: ${entry.description[language]}`);

  return [
    text.title,
    text.rules,
    text.images,
    ...lines(DESKTOP_WALLPAPERS),
    text.videos,
    ...lines(ANIMATED_WALLPAPERS),
    text.mobile,
    `- ${MOBILE_WALLPAPERS.join(', ')} (${text.mobileNote})`,
  ].join('\n');
}
