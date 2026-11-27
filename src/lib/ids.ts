import crypto from "node:crypto";

export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
