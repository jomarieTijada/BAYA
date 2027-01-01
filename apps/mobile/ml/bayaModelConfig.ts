import contract from './bayaActiveModel.json';

// One immutable bundle per build. Switching requires a new app session.
export const isV7 = contract.id === 'v7a-standard';
export const isV8 = contract.id === 'v8';
export const isV8Review = isV8 && contract.profile === 'F-review-1';
export const vectorCapture = isV7 || isV8;
export const isV6 = contract.id === 'v6-final';
export const isV5 = contract.id === 'v5-hybrid';
export const BAYA_MODEL_CONFIG = contract;
export const BAYA_RECOGNITION_MODEL_NAME = contract.modelName;
export const BAYA_RECOGNITION_MODEL_VERSION = contract.modelVersion;
export const BAYA_RECOGNITION_MODEL_URL = contract.modelUrl;
export const writingMethod = isV8 ? 'baya_v8' : isV7 ? 'baya_v7a' : isV6 ? 'baya_v6' : isV5 ? 'baya_v5' : 'baya_v4';
export const writingFeedbackCode = vectorCapture || isV6 || isV5 ? writingMethod + ':' + contract.profile : writingMethod;
