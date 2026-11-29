import { initApp } from '@freeappstore/sdk';

/** One SDK instance, shared with Shell and contributor sign-in. */
export const fas = initApp({ appId: 'poetry' });
