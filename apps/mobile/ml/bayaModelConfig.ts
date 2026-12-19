import contract from './bayaActiveModel.json';

// One immutable bundle per build. Switching requires a new app session.
export const isV6 = contract.id === 'v6-final';
export const isV5 = contract.id === 'v5-hybrid';
export const BAYA_MODEL_CONFIG = contract;
export const BAYA_RECOGNITION_MODEL_NAME = contract.modelName;
export const BAYA_RECOGNITION_MODEL_VERSION = contract.modelVersion;
export const BAYA_RECOGNITION_MODEL_URL = contract.modelUrl;
export const writingMethod = isV6 ? 'baya_v6' : isV5 ? 'baya_v5' : 'baya_v4';
export const writingFeedbackCode = isV6 || isV5 ? writingMethod + ':' + contract.profile : writingMethod;
