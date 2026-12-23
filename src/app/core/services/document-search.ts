import { Injectable } from '@angular/core';

const SEARCH_HIGHLIGHT = 'doc-search';
const SEARCH_ACTIVE_HIGHLIGHT = 'doc-search-active';

@Injectable({ providedIn: 'root' })
export class DocumentSearch {
  private ranges: Range[] = [];

  find(container: HTMLElement, query: string): number {
    this.ranges = [];
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      this.collectRanges(node as Text, query);
    }
    return this.ranges.length;
  }

  highlight(activeIndex: number, container: HTMLElement): void {
    this.removeHighlights();
    const current = this.ranges[activeIndex];
    if (!current) return;
    this.scrollToRange(current, container);
    if (!this.supportsHighlights()) return;
    const active = new Highlight(current);
    active.priority = 1;
    CSS.highlights.set(SEARCH_HIGHLIGHT, new Highlight(...this.ranges));
    CSS.highlights.set(SEARCH_ACTIVE_HIGHLIGHT, active);
  }

  clear(): void {
    this.ranges = [];
    this.removeHighlights();
  }

  private collectRanges(node: Text, query: string): void {
    const text = node.data.toLowerCase();
    for (let at = text.indexOf(query); at !== -1; at = text.indexOf(query, at + query.length)) {
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + query.length);
      this.ranges.push(range);
    }
  }

  private scrollToRange(range: Range, container: HTMLElement): void {
    const rect = range.getBoundingClientRect?.();
    if (!rect) return;
    const containerRect = container.getBoundingClientRect();
    const offset = rect.top - containerRect.top - (containerRect.height - rect.height) / 2;
    container.scrollBy({ top: offset });
  }

  private supportsHighlights(): boolean {
    return typeof CSS !== 'undefined' && 'highlights' in CSS;
  }

  private removeHighlights(): void {
    if (!this.supportsHighlights()) return;
    CSS.highlights.delete(SEARCH_HIGHLIGHT);
    CSS.highlights.delete(SEARCH_ACTIVE_HIGHLIGHT);
  }
}
