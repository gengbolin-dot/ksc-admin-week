import { randomUUID } from 'node:crypto';

/**
 * 生成带前缀的业务 ID，例如 act_1a2b3c4d。
 * @param {string} prefix
 */
export function newId(prefix) {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
}
