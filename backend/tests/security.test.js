import test from 'node:test'; import assert from 'node:assert/strict';
import {hashPassword,checkPassword,opaqueToken,hashToken} from '../src/security.js';
test('password hashing and verification',()=>{const h=hashPassword('example-long-development-password');assert.equal(checkPassword('example-long-development-password',h),true);assert.equal(checkPassword('incorrect',h),false)});
test('unpredictable opaque tokens and stable SHA-256 digest length',()=>{const a=opaqueToken(),b=opaqueToken();assert.notEqual(a,b);assert.equal(hashToken(a).length,64)});
