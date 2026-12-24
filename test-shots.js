// random-action stress test
module.exports = async (win, dir, app) => {
  const js = c => win.webContents.executeJavaScript(c);
  win.webContents.on('console-message', e => console.log('renderer:', e.message.slice(0, 200)));
  const fuzz = `(async(seconds)=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),R=Math.random,st=()=>window.slime.state();
    const ev=(t,x,y,b=1,btn=0)=>dispatchEvent(new MouseEvent(t,{clientX:x,clientY:y,button:btn,buttons:b}));
    const bad={},count={},note=(k,d)=>{if(!bad[k])bad[k]={n:0,first:d};bad[k].n++};
    const check=(act)=>{const s=st();if(![s.x,s.y,s.s].every(Number.isFinite))note('nan',act);
      else if(s.x<-80||s.x>innerWidth+80||s.y<-80||s.y>innerHeight+80)note('offscreen',act+' '+JSON.stringify(s))};
    const t0=Date.now();
    while(Date.now()-t0<seconds*1000){
      const a=['throw','catch','click','lost','side','size','right','idle','crawl','corner','carryOut','noMoveHold','double'][R()*13|0];count[a]=(count[a]||0)+1;
      const s=st(),x=s.x,y=Math.max(5,Math.min(innerHeight-5,s.y-30)),tx=R()*innerWidth,ty=R()*innerHeight;
      const grab=async(n,outside)=>{window.slime.test({over:true});ev('mousedown',x,y);for(let i=1;i<=n;i++){const gx=outside?(tx-innerWidth/2)*4:x+(tx-x)*i/n,gy=outside?(ty-innerHeight/2)*4:y+(ty-y)*i/n;ev('mousemove',gx,gy);await w(8+R()*30);check(a)}};
      if(a==='throw'){await grab(1+R()*8|0);ev('mouseup',tx,ty,0)}
      if(a==='catch'){await grab(5);ev('mouseup',tx,ty,0);await w(R()*500);const q=st();window.slime.test({over:true});ev('mousedown',q.x,q.y-30);await w(R()*200);if(R()<.5)ev('mousemove',tx,ty);ev('mouseup',tx,ty,0)}
      if(a==='click'){window.slime.test({over:true});ev('mousedown',x,y);await w(R()*100);ev('mouseup',x,y,0)}
      if(a==='double'){window.slime.test({over:true});ev('mousedown',x,y);ev('mousedown',x,y);await grab(3);ev('mouseup',tx,ty,0);ev('mouseup',tx,ty,0)}
      if(a==='lost'){await grab(4);if(R()<.5)ev('mousemove',tx,ty,0);else window.slime.test({cursor:{x:(tx+300)%innerWidth,y:(ty+200)%innerHeight}});await w(900);if(st().free){await w(2500);if(st().free)note('stuck after lost release',JSON.stringify(st()))}}
      if(a==='side')window.slime.test({side:R()*4|0});
      if(a==='size')window.slime.test({size:[50,70,100][R()*3|0]});
      if(a==='right'){window.slime.test({over:true});ev('mousedown',x,y,2,2);ev('mouseup',x,y,0,2);if(!s.free&&st().free)note('right click lifts','')}
      if(a==='idle')window.slime.test({mode:'idle'});
      if(a==='crawl'){window.slime.test({mode:'crawl',dir:R()<.5?-1:1});await w(R()*1500)}
      if(a==='corner'){window.slime.test({s:[0,innerWidth,innerWidth+innerHeight,2*innerWidth+innerHeight][R()*4|0]+R()*300-150});await w(200);if(R()<.7){await grab(4);ev('mouseup',tx,ty,0)}}
      if(a==='carryOut'){await grab(5,true);ev('mouseup',tx,ty,0)}
      if(a==='noMoveHold'){window.slime.test({over:true});ev('mousedown',x,y);await w(700);ev('mouseup',x,y,0)}
      await w(R()*400);check(a);
    }
    await w(5000);if(st().free)note('never lands',JSON.stringify(st()));
    return JSON.stringify({count,bad,final:st()})})`;
  console.log('fuzz', await js(`${fuzz}(150)`));
  console.log('resize test');
  for (const [w, h] of [[1024, 600], [1366, 800], [700, 500], [1366, 800]]) {
    await js(`window.slime.test({side:${Math.random() * 4 | 0}})`);
    win.setResizable(true); win.setBounds({ x: 0, y: 0, width: w, height: h });
    await new Promise(r => setTimeout(r, 800));
    console.log(w, h, await js('JSON.stringify([innerWidth,innerHeight,window.slime.state()])'));
  }
  console.log('fuzz-small', await js(`(async()=>{window.slime.test({size:100});return await ${fuzz}(40)})()`));
  app.quit();
};
