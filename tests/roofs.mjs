// no part of a gable roof may hang below the ceiling inside the house
const B='../js/';const {roof}=await import(B+'side.js');const o=await import(B+'outline.js');
const mk=(rs)=>{const f=rs.map((r,i)=>({x:r[0],y:r[1],w:r[2],h:r[3],kind:'bed',key:'r'+i,floor:0}));return {free:true,w:Math.max(...f.map(r=>r.x+r.w)),h:Math.max(...f.map(r=>r.y+r.h)),floors:[f],plot:{w:20,h:20},doors:[],windows:[]}};
let n=0,bad=0;const T=[[[0,0,6,5],[0,5,6,1.4],[0,6.4,2.2,3.3],[2.2,6.4,2.2,2.4]],[[0,0,8,4],[0,4,3,5]],[[0,0,3,9],[3,3,6,3]],[[0,0,9,3],[3,3,3,3],[0,6,9,3]]];
for(const t of T){const p=mk(t);for(const q of o.roofs(p).at(-1).rects)for(const f of roof(p,'farm',0,()=>{},q,false)){if(f.g[0]!=='r')continue;const[a,b,,d]=f.p;for(let u=.02;u<1;u+=.04)for(let v=.005;v<1;v+=.02){const P=[0,1,2].map(i=>a[i]+(b[i]-a[i])*u+(d[i]-a[i])*v);n++;if(P[2]<.1&&o.covers(p,0,P[0],P[1]))bad++}}}
console.log(n,'points,',bad,'inside a room');
process.exit(bad ? 1 : 0);
