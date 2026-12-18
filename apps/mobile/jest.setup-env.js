global.__DEV__ = true;

globalThis.crypto ??= require('node:crypto').webcrypto;
