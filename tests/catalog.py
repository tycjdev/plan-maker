"""Makes the pictures of the catalog with the app's own 3D view. Needs the app on port 8170 and Chrome. Usage: catalog.py [houses|styles|parts|furniture ...], or furniture:sofa,desk for some pieces, or furniture:new for those without a picture."""
import base64, io, json, sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
HOME = Path(__file__).resolve().parent.parent; OUT = HOME / 'catalog'; OUT.mkdir(exist_ok=True); U = 'http://127.0.0.1:8170/'; want = sys.argv[1:] or ['houses', 'styles', 'parts', 'furniture']; some = next((a.split(':')[1].split(',') for a in want if a.startswith('furniture:')), []); want += ['furniture'] if some else []
DEMO = '#plot=20x24&beds=3&baths=2&floors=1&rooms=1&look=modern&plan=1'
def keep(name, url, w, h):
    im = Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))).convert('RGB'); k = max(w / im.width, h / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); x, y = (im.width - w) // 2, (im.height - h) // 2; im.crop((x, y, x + w, y + h)).save(OUT / f'{name}.jpg', quality=84, optimize=True)
TOOLS = r"""
window.kit=async()=>{const P=planMaker,st=P.stage,Y=await import('/js/style.js'),H=await import('/js/house3d.js'),T=await import('/vendor/three.js'),F=await import('/js/furniture.js'),pc=await import('/js/pieces.js');
 const p=()=>P.plan(),cam=(x,y,h,tx,ty,th,fov,out=false,floor=0)=>({id:9,x,y,h,floor,out,fov,yaw:Math.atan2(-(tx-x),-(ty-y)),pitch:Math.atan2(th-h,Math.hypot(tx-x,ty-y))});
 const snap=(look,c)=>{st.show(p(),look,{keep:true});st.setShot(c);if(st.mode!=='photo')st.look('photo');st.setShot(c);return st.picture()};
 const street=()=>{const q=p(),t=q.floors.length,d=Math.max(q.w,q.h*.8)*.95+4+t*2.6,s=q.car&&q.car.x>0?-1:1;return cam(q.w/2+s*d*.62,q.h+d*.98,2.2+t*1.55,q.w/2,q.h*.55,1.2+t*1.05,38,true)};
 return {P,st,Y,H,T,F,pc,p,cam,snap,street}};
"""
with sync_playwright() as w:
    b = w.chromium.launch(channel='chrome', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); g = b.new_page(viewport={'width': 1700, 'height': 1000}); g.on('pageerror', lambda e: print('ERROR', e)); g.goto(U + DEMO); g.wait_for_function('window.planMaker?.S.plans.length'); g.add_script_tag(content=TOOLS); g.evaluate("planMaker.see({mode:'3d',list:false,details:false})"); g.set_viewport_size({'width': 1120, 'height': 760}); g.wait_for_timeout(500)
    if 'houses' in want:
        for h in json.loads(g.evaluate("import('/js/houses.js').then(m=>JSON.stringify(m.HOUSES))")):
            url = g.evaluate("""async h=>{const k=await kit(),{design,BRIEF}=await import('/js/plan.js'),{checker,ready}=await import('/js/model.js');const l=design({...BRIEF,...h.brief},checker(h.brief.size??1),{seed:1}).plans;planMaker.S.plans=l;planMaker.S.pick=h.pick;ready(l[h.pick]);k.st.setHour(15.5);return k.snap(k.Y.cleanLook(h.style),k.street())}""", h); keep('house-' + h['id'], url, 560, 350)
        g.goto('about:blank'); g.goto(U + DEMO); g.wait_for_function('window.planMaker?.S.plans.length'); g.add_script_tag(content=TOOLS); g.evaluate("planMaker.see({mode:'3d',list:false,details:false})"); g.wait_for_timeout(500)
    J = lambda body: g.evaluate("async()=>{const k=await kit(),{Y,p,cam,snap,street}=k,L=(base,parts={})=>Y.cleanLook({base,parts});" + body + "}")
    if 'styles' in want:
        for n, u in J("return Object.keys(Y.STYLES).map(s=>['style-'+s,snap(L(s),street())])"): keep(n, u, 560, 390)
    if 'parts' in want:
        FRONT = "const q=p(),d=q.doors.find(d=>d.front),fx=d.pos+d.width/2,win=q.windows.filter(w=>w.side==='street').sort((a,b)=>b.width*(b.top-b.sill)-a.width*(a.top-a.sill))[0],wx=win.pos+win.width/2,B=k=>({slim:'modern',flat:'modern'}[k]??'farm'),"
        jobs = [FRONT + "up=cam(q.w*1.25,q.h+9,6.5,q.w/2,q.h*.45,3.2,40,true);return Object.keys(Y.ROOFS).map(k=>['roof-'+k,snap(L(B(k),{roof:k,wall:'white'}),up)]).concat(Object.keys(Y.ROOFING).map(k=>['roofing-'+k,snap(L('farm',{roof:'hip',wall:'white',roofing:k}),cam(q.w*.72,q.h+5,5.2,q.w*.45,q.h*.5,3.6,34,true))]))",
                FRONT + "c=cam(q.w+4.2,q.h+4.6,1.9,q.w-1.6,q.h-.6,1.5,40,true),keys=Object.keys(Y.WALLS);return keys.map(k=>['wall-'+k,snap(L('modern',{wall:k,accent:''}),c)])",
                FRONT + "c=cam(q.w+7.5,q.h-1,2.3,q.w,q.h*.5,1.5,46,true);return ['',...Object.keys(Y.WALLS)].map(k=>['accent-'+(k||'same'),snap(L('modern',{accent:k,roof:'slim'}),c)])",
                FRONT + "c=cam(fx+.5,q.h+3.4,1.55,fx,q.h,1.35,42,true);return Object.keys(Y.FRONT).map(k=>['front-'+k,snap(L('modern',{front:k,wall:'white'}),c)])",
                FRONT + "c=cam(wx+.6,q.h+2.6,1.75,wx,q.h,1.72,40,true);return Object.keys(Y.WINDOWS).map(k=>['windows-'+k,snap(L('modern',{windows:k,wall:'white'}),c)])",
                "const q=p(),I=k.F.furnish(q),c=I.find(i=>i.t==='counter'&&i.main),n={garden:[0,1],street:[0,-1],left:[1,0],right:[-1,0]}[c.side],cx=c.x+c.w/2,cy=c.y+c.h/2,r=q.floors[0].find(r=>r.key===c.room),D=Math.min(3.1,(n[0]?r.w:r.h)-.8),s=[n[1],n[0]],e=cam(cx+n[0]*D-s[0]*.9,cy+n[1]*D-s[1]*.9,1.5,cx,cy,1.15,64);return Object.keys(Y.KITCHENS).map(k=>['kitchen-'+k,snap(L('modern',{kitchen:k}),e)])",
                "const q=p(),I=k.F.furnish(q),r=q.floors[0].filter(r=>r.kind==='bath'||r.kind==='ensuite').sort((a,b)=>b.w*b.h-a.w*a.h)[0],c=I.find(i=>i.t==='basin'&&i.room===r.key),cx=c.x+c.w/2,cy=c.y+c.h/2,d=q.doors.find(d=>d.into===r.key),fx=d.v?d.at:d.pos+d.width/2,fy=d.v?d.pos+d.width/2:d.at,e=cam(fx,fy,1.6,cx,cy,.8,68);return Object.keys(Y.BATHS).map(k=>['bath-'+k,snap(L('modern',{bath:k}),e)])",
                "const q=p(),l=q.floors[0].find(r=>r.kind==='living'),e=cam(l.x+.5,l.y+l.h-.5,1.6,l.x+l.w*.62,l.y+l.h*.4,.35,66);return Object.keys(k.H.FLOORS).map(x=>{const Lk=k.Y.styleOf(L('modern'));return ['floor-'+x,snap({...Lk,floor:x},e)]})",
                "const q=p(),d=q.doors.find(d=>!d.front&&!d.glass&&q.floors[0].find(r=>r.key===d.into)?.kind.match(/bed|master/)),m=d.pos+d.width/2,r=q.floors[0].find(r=>r.key===d.into),s=d.v?(r.x+r.w/2>d.at?1:-1):(r.y+r.h/2>d.at?1:-1),e=d.v?cam(d.at+s*2.5,m+.5,1.5,d.at,m,1.1,58):cam(m+.5,d.at+s*2.5,1.5,m,d.at,1.1,58);return Object.keys(Y.INSIDE).map(k=>['inside-'+k,snap(L('modern',{inside:k}),e)])"]
        for j in jobs:
            for n, u in J(j): keep(n, u, 360, 250)
    if 'furniture' in want:
        for n, u in J("""const {T,H,pc}=k,gl=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});gl.setSize(720,500);gl.toneMapping=T.ACESFilmicToneMapping;gl.shadowMap.enabled=true;const env=new T.PMREMGenerator(gl).fromScene(new T.RoomEnvironment(),.04).texture;
          return Object.entries(pc.CATALOG).filter(([t])=>!SOME.length||SOME.includes(t)).map(([t,[,w,h]])=>{const sc=new T.Scene();sc.background=new T.Color('#c9d2e0');sc.environment=env;sc.environmentIntensity=.4;const s=new T.DirectionalLight('#fff3df',2);s.position.set(3,6,5);s.castShadow=true;s.shadow.mapSize.set(2048,2048);Object.assign(s.shadow.camera,{left:-4,right:4,top:4,bottom:-4});sc.add(s);const r={key:'0-0',kind:'living',x:0,y:0,w:8,h:8,floor:0,name:'x'},f={look:'modern',w:8,h:8,floors:[[r]],doors:[],windows:[],walls:[],items:[{t,id:1,floor:0,room:'0-0',side:'garden',w,h,x:0,y:0,ax:['l',0],ay:['t',0],main:t==='counter'}]};const g=H.furniture(f,0,0);sc.add(g);const box=new T.Box3().setFromObject(g),c=box.getCenter(new T.Vector3()),z=box.getSize(new T.Vector3()),R=z.length()/2;const fl=new T.Mesh(new T.PlaneGeometry(400,400),new T.MeshStandardMaterial({color:'#c3ccda'}));fl.rotation.x=-Math.PI/2;fl.position.y=-.001;fl.receiveShadow=true;sc.add(fl);const cam=new T.PerspectiveCamera(28,1.44,.1,400);cam.position.set(c.x+R*1.9,c.y+R*1.5,c.z+R*3.1).sub(c).multiplyScalar(1.12).add(c);cam.lookAt(c);gl.render(sc,cam);return ['furniture-'+t,gl.domElement.toDataURL()]})""".replace('SOME', json.dumps([k for k in J("return Object.keys(k.pc.CATALOG)") if not (OUT / f'furniture-{k}.jpg').exists()] or ['-'] if some == ['new'] else some))): keep(n, u, 360, 250)
    b.close(); print(len(list(OUT.glob('*.jpg'))), 'pictures', round(sum(f.stat().st_size for f in OUT.glob('*.jpg')) / 1e6, 1), 'MB')
