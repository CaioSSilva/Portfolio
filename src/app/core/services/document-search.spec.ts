import { TestBed } from '@angular/core/testing';
import { DocumentSearch } from './document-search';

class HighlightStub {
  priority = 0;
  readonly ranges: Range[];
  constructor(...ranges: Range[]) {
    this.ranges = ranges;
  }
}

describe('DocumentSearch', () => {
  let service: DocumentSearch;
  let container: HTMLElement;
  let highlights: Map<string, HighlightStub>;

  beforeEach(() => {
    highlights = new Map();
    vi.stubGlobal('CSS', { highlights });
    vi.stubGlobal('Highlight', HighlightStub);
    container = document.createElement('div');
    container.innerHTML = '<p>Foo bar foo</p><p>baz FOO</p>';
    TestBed.configureTestingModule({});
    service = TestBed.inject(DocumentSearch);
  });

  afterEach(() => {
    delete (Range.prototype as Partial<Range>).getBoundingClientRect;
    vi.unstubAllGlobals();
  });

  it('should count case-insensitive matches across text nodes', () => {
    expect(service.find(container, 'foo')).toBe(3);
  });

  it('should return zero when nothing matches', () => {
    expect(service.find(container, 'qux')).toBe(0);
  });

  it('should register all matches and the active one as highlights', () => {
    service.find(container, 'foo');
    service.highlight(1, container);
    expect(highlights.get('doc-search')?.ranges.length).toBe(3);
    expect(highlights.get('doc-search-active')?.ranges.length).toBe(1);
    expect(highlights.get('doc-search-active')?.priority).toBe(1);
  });

  it('should remove highlights on clear', () => {
    service.find(container, 'foo');
    service.highlight(0, container);
    service.clear();
    expect(highlights.size).toBe(0);
  });

  it('should not highlight when the active index has no match', () => {
    service.find(container, 'qux');
    service.highlight(0, container);
    expect(highlights.size).toBe(0);
  });

  it('should scroll the container so the active match is centered', () => {
    Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ top: 300, height: 20 }),
    });
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      height: 200,
    } as DOMRect);
    container.scrollBy = vi.fn();
    service.find(container, 'foo');
    service.highlight(0, container);
    expect(container.scrollBy).toHaveBeenCalledWith({ top: 110 });
  });
});
