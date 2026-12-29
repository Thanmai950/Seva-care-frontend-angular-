import { Component } from '@angular/core';

/** The hospital corridor: painted lines leave the entrance together and turn off at each door. */
@Component({ selector: 'sc-corridor', template: `<svg viewBox="0 0 620 470" preserveAspectRatio="xMidYMin slice" role="img" aria-label="A hospital corridor. Painted floor lines lead to the doctor, the lab, the pharmacy and the way home">
  <rect x="-400" width="1420" height="216" fill="#4C2444" /><rect x="-400" y="216" width="1420" height="404" fill="#5B3153" /><rect x="-400" y="206" width="1420" height="10" fill="#2A0F25" />
  @for (d of doors; track d.label) {<g><rect [attr.x]="d.x + 5" y="16" width="90" height="26" rx="4" fill="#fff" /><text [attr.x]="d.x + 50" y="34" font-size="16" font-weight="600" fill="#231720" text-anchor="middle">{{ d.label }}</text>
    <rect [attr.x]="d.x" y="54" width="100" height="162" fill="#2A0F25" /><rect [attr.x]="d.x + 6" y="60" width="88" height="156" [attr.fill]="$last ? '#FFE9A8' : '#EADFE7'" />
    @if ($last) {<circle [attr.cx]="d.x + 66" cy="104" r="16" fill="#FFC61A" /><path [attr.d]="'M' + (d.x + 6) + ' 176L' + (d.x + 40) + ' 140L' + (d.x + 62) + ' 162L' + (d.x + 94) + ' 132V216H' + (d.x + 6) + 'Z'" fill="#7CB08A" />}
    @else {<rect [attr.x]="d.x + 32" y="76" width="36" height="46" rx="4" fill="#B9A3B3" /><rect [attr.x]="d.x + 80" y="136" width="6" height="26" rx="3" fill="#35152F" />}</g>}
  @for (d of doors; track d.label) {<path [attr.d]="d.line" [attr.stroke]="d.color" [attr.stroke-width]="d.width" fill="none" stroke-linejoin="round" />}</svg>`,
  styles: `:host { display: block; } svg { width: 100%; height: 100%; }` })
export class Corridor {
  protected readonly doors = [
    { x: 40, label: 'Doctor', color: '#5E93F2', line: 'M206 620V340L190 324H106L90 308V216', width: 12 }, { x: 190, label: 'Lab', color: '#B48AF0', line: 'M240 620V216', width: 12 },
    { x: 340, label: 'Pharmacy', color: '#3FC27C', line: 'M274 620V320L290 304H374L390 288V216', width: 12 }, { x: 490, label: 'Way home', color: '#FFC61A', line: 'M314 620V420L334 400H520L540 380V216', width: 20 },
  ];
}
