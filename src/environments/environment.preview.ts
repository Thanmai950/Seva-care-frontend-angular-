import type { Type } from '@angular/core';
import type { Transport } from '../app/core/api';
import { PreviewTransport } from '../app/core/preview-transport';

export const environment: { preview: boolean; transport: Type<Transport> } = { preview: true, transport: PreviewTransport };
