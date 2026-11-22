// Input limits shared by front-end forms. They mirror the server's LIMITS in
// server/server.js; the server enforces them again on every request.
export const LIST_NAME_MAX_LENGTH = 20;
export const LIST_DESCRIPTION_MAX_LENGTH = 500;
export const MAX_LISTS_PER_USER = 20;
export const REVIEW_COMMENT_MAX_LENGTH = 500;

// Account limits, matching server/utils/validation.js.
export const EMAIL_MAX_LENGTH = 254;
export const NICKNAME_MAX_LENGTH = 20;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;

// IUCN Red List categories accepted by the bird search (same as the server).
export const IUCN_CODES = ["LC", "NT", "VU", "EN", "CR", "EW", "EX", "DD", "NE"];
