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

// Flood fill only a connected neighborhood around a lens, not every similar
// pixel across the atlas. The radius limits leakage into neighboring islands.
export function localProtection(data,w,h,x,y,radius,tolerance=35){
 const sx=Math.max(0,Math.min(w-1,Math.floor(x*w))),sy=Math.max(0,Math.min(h-1,Math.floor(y*h))),start=sy*w+sx;
 const out=new Uint8ClampedArray(w*h*4),seen=new Uint8Array(w*h),queue=new Int32Array(w*h);let head=0,tail=0;
 const seed=start*4,limit=Math.max(10,Math.min(100,tolerance))*2.55,r2=radius*radius;
 const push=i=>{if(!seen[i]){seen[i]=1;queue[tail++]=i;}};
 push(start);
 while(head<tail){
  const i=queue[head++],px=i%w,py=Math.floor(i/w),j=i*4;
  if((px-sx)**2+(py-sy)**2>r2||data[j+3]<15||Math.hypot(data[j]-data[seed],data[j+1]-data[seed+1],data[j+2]-data[seed+2])>limit)continue;
  out[j]=out[j+1]=out[j+2]=out[j+3]=255;
  if(px>0)push(i-1);if(px+1<w)push(i+1);if(py>0)push(i-w);if(py+1<h)push(i+w);
 }
 return out;
}
export function effectiveMask(paint,protect,whole=false){
 if(paint.length!==protect.length)throw Error('Máscaras com dimensões diferentes.');
 const out=new Uint8ClampedArray(paint.length);
 for(let i=0;i<out.length;i+=4){out[i]=out[i+1]=out[i+2]=255;out[i+3]=Math.round((whole?255:paint[i+3])*(1-protect[i+3]/255));}
 return out;
}
export function grayscaleMask(alpha){
 const out=new Uint8ClampedArray(alpha.length);
 for(let i=0;i<out.length;i+=4){out[i]=out[i+1]=out[i+2]=alpha[i+3];out[i+3]=255;}
 return out;
}
