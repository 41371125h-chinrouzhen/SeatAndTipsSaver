import test from 'node:test';import assert from 'node:assert/strict';import {calculateTip,splitTips} from '../src/tips.js';
test('no services gives 10%',()=>assert.equal(calculateTip(1,[],32000).percent,10));
test('quick response + two extra duties = 14%',()=>assert.equal(calculateTip(2,[{duties:[1,4,8]}],32000).percent,14));
test('slow response gives 8%',()=>assert.equal(calculateTip(11,[{duties:[1]}],32000).percent,8));
test('extra duty boost capped at 5',()=>assert.equal(calculateTip(2,[{duties:[4,4,4,8,8,9,9]}],10000).percent,17));
test('exact allocation sum with rounding',()=>{let s=splitTips(100,[{waiter_id:'A',duties:[1]},{waiter_id:'B',duties:[2]}]);assert.equal(s.reduce((x,y)=>x+y.amountCents,0),100)});
test('weighted allocation persists when two staff log unequal counts',()=>{let s=splitTips(100,[{waiter_id:'A',duties:[1,2,3]},{waiter_id:'B',duties:[4]}],'duties');assert.deepEqual(s.map(x=>x.amountCents),[75,25])});
