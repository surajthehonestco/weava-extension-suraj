import { Injectable } from '@angular/core';

export type Highlight = {
  id: string;
  text: string;
  url: string;
  color: string;
  createdAt: number;
  note?: string; // Optional note for annotation
};

@Injectable({ providedIn: 'root' })
export class LocalDataService {
  private KEY = 'highlights';

  private area(): chrome.storage.StorageArea | null {
    try {
      // @ts-ignore
      return typeof chrome !== 'undefined' && chrome?.storage?.local ? chrome.storage.local : null;
    } catch {
      return null;
    }
  }

  // Get all highlights stored in Chrome Local Storage
  async getAll(): Promise<Highlight[]> {
    const a = this.area();
    if (a) {
      return new Promise<Highlight[]>((resolve) => {
        a.get([this.KEY], (res: { [k: string]: unknown }) => {
          resolve((res?.[this.KEY] as Highlight[]) ?? []);
        });
      });
    }
    return JSON.parse(localStorage.getItem(this.KEY) || '[]');
  }

  private async setAll(items: Highlight[]): Promise<void> {
    const a = this.area();
    if (a) {
      return new Promise<void>((resolve) => a.set({ [this.KEY]: items }, () => resolve()));
    }
    localStorage.setItem(this.KEY, JSON.stringify(items));
  }

  // Update the note for a specific highlight
  async updateNote(id: string, note: string): Promise<void> {
    const items = await this.getAll();
    const idx = items.findIndex(h => h.id === id);
    if (idx >= 0) {
      items[idx] = { ...items[idx], note };
      await this.setAll(items);
    }
  }

  // Clear all highlights
  async clear(): Promise<void> {
    await this.setAll([]);
  }
}
