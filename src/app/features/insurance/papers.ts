import { Component, computed, input, signal } from '@angular/core';
import { doer, load } from '../../core/load';
import { lower } from '../../core/format';
import { UI, View } from '../../ui';

export const PAPER: Record<string, string> = { insurance_card: 'Insurance card', id_proof: 'Photo ID', doctor_letter: 'Doctor’s letter', employee_card: 'Employee card', old_report: 'Old report', other: 'Other paper' };
export const PAPER_OPTIONS = Object.entries(PAPER) as [string, string][];
export const paperList = (kinds: readonly string[]) => kinds.map(k => lower(PAPER[k])).join(', ');

/** A photo from the phone, made small enough to send on a slow line and still easy to read. */
export async function shrink(file: File, size = 1800, clear = 0.75): Promise<{ mime: 'image/jpeg'; data: string }> {
  const img = await createImageBitmap(file), k = Math.min(1, size / Math.max(img.width, img.height)), canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * k); canvas.height = Math.round(img.height * k);
  const pen = canvas.getContext('2d')!; pen.fillStyle = '#fff'; pen.fillRect(0, 0, canvas.width, canvas.height); pen.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { mime: 'image/jpeg', data: canvas.toDataURL('image/jpeg', clear).split(',')[1] };
}

/** Photos of cards, letters and reports. `fresh` asks for a new one even if there is one already. */
@Component({ selector: 'sc-papers', imports: [UI], host: { class: 'stack tight' }, template: `
  @for (k of rows(); track k.kind) {<div class="row between wrap"><div class="row tight"><sc-icon [name]="k.have ? 'check' : 'file'" [size]="20" [class.good]="k.have" /><p class="w5">{{ k.name }}</p></div>
    <div class="row tight">@if (k.have; as id) {<button sc="quiet" [attr.aria-label]="'View ' + k.name" (click)="show(id)">View</button>}<button sc="quiet" icon="camera" [busy]="do.busy()" [attr.aria-label]="(k.have ? 'Replace' : 'Add photo') + ': ' + k.name" (click)="pick.click()">{{ k.have ? 'Replace' : 'Add photo' }}</button><input #pick type="file" accept="image/*" hidden [attr.aria-label]="'Photo of ' + k.name" (change)="add(k.kind, pick)" /></div></div>}
  @if (do.error()) {<sc-notice>{{ do.error() }}</sc-notice>}
  @if (view(); as v) {<sc-sheet heading="Document" (closed)="view.set(null)"><img [src]="v" alt="Uploaded document" /></sc-sheet>}`, styles: `img { width: 100%; max-height: 60vh; object-fit: contain; }` })
export class Papers extends View {
  readonly patientId = input.required<string>(); readonly kinds = input<readonly string[]>(['insurance_card', 'id_proof']); readonly fresh = input(false);
  private readonly got = load('docs.list', () => ({ patientId: this.patientId() })); protected readonly do = doer(); protected readonly view = signal<string | null>(null);
  protected readonly rows = computed(() => this.kinds().map(kind => ({ kind, name: PAPER[kind], have: this.fresh() ? null : this.got.data()?.find(d => d.kind === kind)?.id as string ?? null })));
  protected async add(kind: string, box: HTMLInputElement) {
    const file = box.files?.[0]; box.value = '';
    if (!file) return;
    const small = await shrink(file).catch(() => null);
    if (!small) { this.do.error.set('This file could not be read as a photo. Choose a JPG, PNG or WebP photo'); return; }
    await this.do.run('docs.add', { patientId: this.patientId(), kind: kind as any, ...small }, `${PAPER[kind]} added`);
  }
  protected show(id: string) { this.app.call('docs.get', { id }).then(d => this.view.set(`data:${d.mime};base64,${d.data}`), e => this.do.error.set(e.message)); }
}
