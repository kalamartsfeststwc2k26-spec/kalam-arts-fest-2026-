import test from 'node:test';
import assert from 'node:assert/strict';
import { distinguishResultOptions } from '../src/lib/resultSelectorOptions.js';

test('keeps IDs as values and distinguishes duplicate names without accessing extra data', () => {
  const options = distinguishResultOptions([{id:'uuid-one',name:'Amina'}, {id:'uuid-two',name:'amina'}, {id:'uuid-three',name:'Binu'}], item => item.name);
  assert.deepEqual(options, [{value:'uuid-one',label:'Amina · ID: uuid-one'}, {value:'uuid-two',label:'amina · ID: uuid-two'}, {value:'uuid-three',label:'Binu'}]);
});
test('normalizes equivalent Unicode and handles an empty list', () => {
  const options = distinguishResultOptions([{id:'a',name:'é'}, {id:'b',name:'e\u0301'}], item => item.name);
  assert.match(options[0].label, /ID: a/);
  assert.match(options[1].label, /ID: b/);
  assert.deepEqual(distinguishResultOptions(null, item => item.name), []);
});
