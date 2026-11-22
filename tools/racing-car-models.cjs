const THREE=require('three');
(async()=>{
const {GLTFExporter}=await import('three/examples/jsm/exporters/GLTFExporter.js');
global.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(b=>{this.result=b;this.onloadend?.()})}readAsDataURL(blob){blob.arrayBuffer().then(b=>{this.result='data:'+blob.type+';base64,'+Buffer.from(b).toString('base64');this.onloadend?.()})}};
const fs=require('fs'); const path=require('path'); const out=process.argv[2] || '/tmp/racing-cars'; fs.mkdirSync(out,{recursive:true});
for(const kind of ['coupe','sedan']){
 const root=new THREE.Group();
 const paint=new THREE.MeshStandardMaterial({color:'#b7c2cc',metalness:.83,roughness:.22});
 const black=new THREE.MeshStandardMaterial({color:'#101317',metalness:.6,roughness:.3});
 const glass=new THREE.MeshStandardMaterial({color:'#17232c',metalness:.75,roughness:.1});
 const red=new THREE.MeshStandardMaterial({color:'#cf2737',metalness:.55,roughness:.28});
 const chrome=new THREE.MeshStandardMaterial({color:'#d9e1e8',metalness:1,roughness:.18});
 const light=new THREE.MeshStandardMaterial({color:kind==='coupe'?'#ffe78f':'#e7f8ff',emissive:kind==='coupe'?'#f3c950':'#bfdfff',emissiveIntensity:2});
 const tail=new THREE.MeshStandardMaterial({color:'#f33a4e',emissive:'#d91223',emissiveIntensity:1.7});
 const mesh=(g,m,x=0,y=0,z=0)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);root.add(o);return o};
 const box=(w,h,d,m,x,y,z)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z);
 // Sculpted body shell with shoulder/hood sections, not a box body.
 const sections=[[-2.25,.73,.47],[-2.05,.9,.64],[-1.55,.96,.77],[-.8,.97,.82],[.65,.96,.81],[1.48,.95,.72],[2.02,.88,.56],[2.22,.76,.47]];
 const positions=[],indices=[];
 for(const [z,w,h] of sections){for(const [x,y] of [[-w,.28],[-w,.48],[-w*.88,h],[0,h+.045],[w*.88,h],[w,.48],[w,.28],[0,.25]])positions.push(x,y,z)}
 for(let s=0;s<sections.length-1;s++)for(let j=0;j<8;j++){let a=s*8+j,b=s*8+(j+1)%8,c=(s+1)*8+j,d=(s+1)*8+(j+1)%8;indices.push(a,c,b,b,c,d)}
 indices.push(0,1,2,0,2,3,0,3,4,0,4,5,0,5,6,0,6,7);let n=(sections.length-1)*8;indices.push(n,n+2,n+1,n,n+3,n+2,n,n+4,n+3,n,n+5,n+4,n,n+6,n+5,n,n+7,n+6);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();mesh(g,paint).name='body-shell';
 // Curved roof/cabin loft.
 const cabin=[[-1.37,.74,.82],[-.68,.64,1.38],[.38,.64,1.4],[1.08,.77,.83]];
 const cp=[],ci=[];for(const [z,w,h]of cabin)cp.push(-w,.76,z,-w,h,z,w,h,z,w,.76,z);
 for(let s=0;s<3;s++)for(let j=0;j<4;j++){let a=s*4+j,b=s*4+(j+1)%4,c=a+4,d=b+4;ci.push(a,c,b,b,c,d)}ci.push(0,1,2,0,2,3,12,14,13,12,15,14);const cg=new THREE.BufferGeometry();cg.setAttribute('position',new THREE.Float32BufferAttribute(cp,3));cg.setIndex(ci);cg.computeVertexNormals();mesh(cg,glass);
 box(1.3,.055,1.05,kind==='coupe'?black:paint,0,1.405,-.12);
 for(const x of [-.67,.67]){box(.055,.54,.045,paint,x,1.06,-.68);box(.045,.56,.05,paint,x,1.08,.25);box(.05,.07,1.85,paint,x,.79,-.12);box(.21,.13,.31,black,x*1.48,.94,.75);}
 box(1.75,.075,4.05,black,0,.25,0);
 for(const z of [-1.42,1.43])for(const x of [-.94,.94]){
  const tire=mesh(new THREE.CylinderGeometry(.39,.39,.24,32),black,x,.39,z);tire.rotation.z=Math.PI/2;tire.name='wheel-'+x+'-'+z;
  const rim=mesh(new THREE.CylinderGeometry(.29,.29,.255,24),chrome,x,.39,z);rim.rotation.z=Math.PI/2;
  const hub=mesh(new THREE.CylinderGeometry(.11,.11,.267,16),black,x,.39,z);hub.rotation.z=Math.PI/2;
  for(let a=0;a<5;a++){const spoke=box(.02,.045,.49,black,x+(x>0?.14:-.14),.39,z);spoke.rotation.x=a*Math.PI/5;}
 }
 if(kind==='coupe'){
  for(const x of [-.27,.27]){box(.36,.43,.07,red,x,.46,2.205);box(.31,.39,.08,black,x,.46,2.245);for(let i=0;i<4;i++)box(.035,.34,.02,chrome,x-.105+i*.07,.46,2.293);const stripe=box(.27,.012,1.14,black,x,.768,1.47);stripe.rotation.x=.17;const edge=box(.028,.014,1.14,red,x+.135,.77,1.47);edge.rotation.x=.17;box(.23,.015,.94,black,x,1.44,-.1);}
  box(1.7,.04,.3,black,0,.85,-2.1);
 }else{box(1.12,.35,.06,black,0,.48,2.205);for(let i=0;i<13;i++)box(.025,.31,.035,chrome,-.51+i*.085,.48,2.25);}
 for(const x of [-.68,.68]){let h=box(.38,.045,.07,light,x,.67,2.105);h.rotation.z=x>0?-.15:.15;box(.4,.055,.07,tail,x,.64,-2.14);box(.38,.19,.08,black,x,.39,2.13);}
 const data=await new GLTFExporter().parseAsync(root,{binary:true});fs.writeFileSync(path.join(out,'ex-'+kind+'.glb'),Buffer.from(data));
}
})();
