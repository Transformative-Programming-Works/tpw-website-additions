'use client';

import { createContext } from 'react';

// null means standalone; an embedded account is supplied only after server verification.
export const EmbedAccountContext = createContext(null);
