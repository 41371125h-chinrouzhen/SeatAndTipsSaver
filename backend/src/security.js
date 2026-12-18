import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
export const opaqueToken=()=>randomBytes(32).toString('base64url');
export const hashToken=s=>createHash('sha256').update(s).digest('hex');
export function hashPassword(pass){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(pass,salt,64).toString('hex')}
export function checkPassword(pass,record){try{const [salt,stored]=record.split(':');const actual=scryptSync(pass,salt,64),expected=Buffer.from(stored,'hex');return actual.length===expected.length&&timingSafeEqual(actual,expected)}catch{return false}}
