import { Component, OnInit, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { LocalDataService, Highlight } from './services/local-data.service';

@Component({
  selector: 'app-root',
  standalone: true,
  // CommonModule provides NgIf/NgFor; DatePipe is used in the template.
  imports: [CommonModule, DatePipe],
  templateUrl: './app.html',
  styleUrls: ['./app.scss']
})
export class AppComponent implements OnInit {
  highlights = signal<Highlight[]>([]);
  loading = signal(true);

  constructor(private store: LocalDataService) {}

  async ngOnInit() {
    const items = await this.store.getAll();
    this.highlights.set(items);
    this.loading.set(false);

    // Live refresh when background saves a new highlight
    // @ts-ignore
    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      // @ts-ignore
      chrome.runtime.onMessage.addListener((msg: any) => {
        if (msg?.type === 'HIGHLIGHTS_UPDATED') {
          this.store.getAll().then(list => this.highlights.set(list));
        }
      });
    }
  }

  async clear() {
    await this.store.clear();
    this.highlights.set([]);
  }
}
