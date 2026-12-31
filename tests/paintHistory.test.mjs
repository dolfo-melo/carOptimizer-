import test from 'node:test';
import assert from 'node:assert/strict';
import {createPaintHistory} from '../paintHistory.js';
test('reverting color and undo/redo preserves selection and protected details',()=>{
 const history=createPaintHistory(),mask=new Uint8Array([255,0]),protection=new Uint8Array([0,255]);
 const painted={color:'#0284c7',mask,protection},reverted={...painted,color:null};
 history.record(painted);assert.equal(history.canUndo,true);assert.equal(history.canRedo,false);
 const recovered=history.undo(reverted);assert.deepEqual(recovered,painted);assert.equal(history.canRedo,true);
 assert.deepEqual(history.redo(recovered),reverted);
});
test('undo branch and model reset clear redo history',()=>{
 const history=createPaintHistory();history.record(1);assert.equal(history.undo(2),1);
 history.record(1);assert.equal(history.canRedo,false);history.clear();assert.equal(history.undo(3),null);
});
test('history bounds memory to six action snapshots',()=>{
 const history=createPaintHistory(6);for(let i=0;i<10;i++)history.record(i);
 let current=10;for(let i=9;i>=4;i--){current=history.undo(current);assert.equal(current,i);}
 assert.equal(history.canUndo,false);assert.equal(history.undo(current),null);
});
