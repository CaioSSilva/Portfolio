import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FilesList } from './list';
import { FileSystem } from '../../../../core/services/file-system';
import { LanguageService } from '../../../../core/services/language';
import { InputCapabilityService } from '../../../../core/services/input-capability';
import { FileItem } from '../../../../core/models/file';
import { signal } from '@angular/core';
import { outputToObservable } from '@angular/core/rxjs-interop';

const folder: FileItem = { id: 'docs', name: 'Documents', type: 'folder', icon: 'folder' };
const file: FileItem = { id: 'readme', name: 'readme.txt', type: 'file', icon: 'file', size: 512 };

describe('FilesList', () => {
  let component: FilesList;
  let fixture: ComponentFixture<FilesList>;
  let fsMock: { isLoaded: ReturnType<typeof signal>; formatFileSize: ReturnType<typeof vi.fn> };
  let isTouchActive: ReturnType<typeof signal<boolean>>;

  beforeEach(async () => {
    fsMock = {
      isLoaded: signal(true),
      formatFileSize: vi.fn().mockReturnValue('512 B'),
    };
    isTouchActive = signal(false);

    await TestBed.configureTestingModule({
      imports: [FilesList],
      providers: [
        { provide: FileSystem, useValue: fsMock },
        LanguageService,
        { provide: InputCapabilityService, useValue: { isTouchActive } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FilesList);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('files input defaults to empty array', () => {
    expect(component.files()).toEqual([]);
  });

  it('selectedId input defaults to null', () => {
    expect(component.selectedId()).toBeNull();
  });

  it('files input reflects provided value', () => {
    fixture.componentRef.setInput('files', [folder, file]);
    fixture.detectChanges();
    expect(component.files().length).toBe(2);
  });

  it('selectedId input reflects provided value', () => {
    fixture.componentRef.setInput('selectedId', 'readme');
    fixture.detectChanges();
    expect(component.selectedId()).toBe('readme');
  });

  it('onNavigate output emits FileItem', () => {
    let emitted: FileItem | undefined;
    outputToObservable(component.onNavigate).subscribe((v) => (emitted = v));
    component.onNavigate.emit(folder);
    expect(emitted).toBe(folder);
  });

  it('onSelect output emits string id', () => {
    let emitted: string | undefined;
    outputToObservable(component.onSelect).subscribe((v) => (emitted = v));
    component.onSelect.emit('docs');
    expect(emitted).toBe('docs');
  });

  it('onItemClick only selects when the mouse is the active input', () => {
    const selected: string[] = [];
    const navigated: FileItem[] = [];
    outputToObservable(component.onSelect).subscribe((v) => selected.push(v));
    outputToObservable(component.onNavigate).subscribe((v) => navigated.push(v));

    component.onItemClick(new Event('click'), folder);

    expect(selected).toEqual(['docs']);
    expect(navigated).toEqual([]);
  });

  it('onItemClick selects and opens in a single tap when touch is the active input', () => {
    isTouchActive.set(true);
    const selected: string[] = [];
    const navigated: FileItem[] = [];
    outputToObservable(component.onSelect).subscribe((v) => selected.push(v));
    outputToObservable(component.onNavigate).subscribe((v) => navigated.push(v));

    component.onItemClick(new Event('click'), file);

    expect(selected).toEqual(['readme']);
    expect(navigated).toEqual([file]);
  });

  it('onItemClick stops event propagation', () => {
    const event = new Event('click');
    const stopSpy = vi.spyOn(event, 'stopPropagation');
    component.onItemClick(event, folder);
    expect(stopSpy).toHaveBeenCalled();
  });
});
