import { createContext } from 'react';

// Returning installs can mount the navigator while their saved files are still being checked.
export const LaunchReadyContext = createContext(true);
