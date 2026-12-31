// Small, deterministic CPU routines shared by the mobile editor and tests.
export function fitSize(width,height,limit){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)throw Error('Dimensões de textura inválidas.');
 const r=limit?Math.min(1,limit/Math.max(width,height)):1;
 return [Math.max(1,Math.round(width*r)),Math.max(1,Math.round(height*r))];
}
export function luminance(r,g,b){return (r*.2126+g*.7152+b*.0722)/255;}
export function sampleMask(data,rgb,tolerance,out=new Uint8ClampedArray(data.length)){
 // Euclidean RGB distance; feather transition avoids hard halos. Alpha is the mask.
 const limit=Math.max(5,Math.min(100,tolerance))*2.55,soft=Math.max(5,limit*.25);
 for(let i=0;i<data.length;i+=4){
  const distance=Math.hypot(data[i]-rgb[0],data[i+1]-rgb[1],data[i+2]-rgb[2]);
  const factor=Math.max(0,Math.min(1,(limit-distance)/soft));
  out[i]=out[i+1]=out[i+2]=255;out[i+3]=Math.round(data[i+3]*factor);
 }
 return out;
}
export function maskReference(data,mask){
 let sum=0,weight=0;
 for(let i=0;i<data.length;i+=4){const w=luminance(mask[i],mask[i+1],mask[i+2])*mask[i+3]/255;if(!w||!data[i+3])continue;sum+=luminance(data[i],data[i+1],data[i+2])*w;weight+=w;}
 return weight?sum/weight:null;
}
export function uvPlan(groups,limit=2500){
 const total=groups.reduce((a,g)=>a+Math.floor(g.count/3),0),step=Math.max(1,Math.ceil(total/limit));let offset=0;
 return groups.map(group=>{const count=Math.floor(group.count/3),first=(step-offset%step)%step;offset+=count;return {...group,count,first,step};});
}
