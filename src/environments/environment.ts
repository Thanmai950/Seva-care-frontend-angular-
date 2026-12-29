import type { Type } from '@angular/core';
import { HttpTransport, type Transport } from '../app/core/api';

export const environment: { preview: boolean; transport: Type<Transport> } = { preview: false, transport: HttpTransport };
