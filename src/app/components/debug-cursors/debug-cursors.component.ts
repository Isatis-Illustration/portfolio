import { Component, OnDestroy, signal, ViewEncapsulation } from '@angular/core';
import { MouseTracksComponent } from '../mouse-tracks/mouse-tracks.component';

const KEY = 'debug-cursors';
const SETS = [
  { id: 'cartoon', label: 'Cartoon' },
  { id: 'zampa', label: 'Zampa' },
  { id: 'topo', label: 'Topo' },
];

/**
 * Interruttore per confrontare i tre set di cursori: solo con il server locale (vedi shell), il sito pubblicato
 * non lo scarica. Quello pubblicato è il set in `src/cursors.css`.
 */
@Component({
  selector: 'app-debug-cursors',
  standalone: true,
  imports: [MouseTracksComponent],
  encapsulation: ViewEncapsulation.None,
  templateUrl: './debug-cursors.component.html',
  styleUrl: './debug-cursors.component.css',
})
export class DebugCursorsComponent implements OnDestroy {
  readonly sets = SETS;
  chosen = signal(localStorage.getItem(KEY) ?? 'cartoon');

  constructor() {
    this.apply();
  }

  ngOnDestroy(): void {
    delete document.documentElement.dataset['cursors'];
  }

  choose(id: string): void {
    this.chosen.set(id);
    localStorage.setItem(KEY, id);
    this.apply();
  }

  private apply(): void {
    document.documentElement.dataset['cursors'] = this.chosen();
  }
}
