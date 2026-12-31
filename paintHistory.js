// Bounded session-local history. Snapshot only at a user action boundary,
// never for individual pointer moves.
export function createPaintHistory(limit=6){
 const past=[],future=[];
 const push=(stack,s)=>{stack.push(s);if(stack.length>limit)stack.shift();};
 return {
  record(state){push(past,state);future.length=0;},
  undo(current){if(!past.length)return null;push(future,current);return past.pop();},
  redo(current){if(!future.length)return null;push(past,current);return future.pop();},
  clear(){past.length=future.length=0;},
  get canUndo(){return past.length>0;},get canRedo(){return future.length>0;}
 };
}
