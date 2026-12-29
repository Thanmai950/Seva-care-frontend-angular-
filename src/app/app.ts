import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Session } from './core/session';

@Component({ selector: 'sc-root', imports: [RouterOutlet], template: `<router-outlet /><div class="toast" role="status">@if (session.toast(); as m) {<p>{{ m }}</p>}</div>` })
export class App { protected readonly session = inject(Session); }
