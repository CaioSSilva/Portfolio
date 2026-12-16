import { Component, inject, computed, ChangeDetectionStrategy } from '@angular/core';
import { AudioPlayer } from '../../core/services/audio-player';
import { LanguageService } from '../../core/services/language';
import { parseTrackMetadata } from '../../core/utils/music';
import { Apps } from '../../core/services/apps';

@Component({
  selector: 'app-now-playing-widget',
  standalone: true,
  imports: [],
  templateUrl: './now-playing-widget.html',
  styleUrl: './now-playing-widget.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NowPlayingWidget {
  private readonly apps = inject(Apps);
  readonly player = inject(AudioPlayer);
  readonly lang = inject(LanguageService);

  private readonly trackMetadata = computed(() => parseTrackMetadata(this.player.currentTrack()));
  readonly displayTitle = computed(() => {
    const meta = this.trackMetadata();
    return meta.artist ? `${meta.title} · ${meta.artist}` : meta.title;
  });

  openPlayer(): void {
    const app = this.apps.appsDefinition().find((appDef) => appDef.id === 'musics');
    if (app) this.apps.openApp(app);
  }
}
