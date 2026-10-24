const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require('@playwright/test');
const root=process.cwd();
const env=fs.readFileSync(path.join(root,'.env.local'),'utf8');
const line=env.split(/\r?\n/).find(x=>/^\s*AUTH_SECRET\s*=/.test(x));
const secret=line?.slice(line.indexOf('=')+1).trim().replace(/^["']|["']$/g,'');
if(!secret)throw new Error('AUTH_SECRET missing');
const b=Buffer.from(JSON.stringify({userId:'blogpilot-visual-review',exp:Date.now()+3600000})).toString('base64url');
const token=b+'.'+crypto.createHmac('sha256',secret).update(b).digest('base64url');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
 await page.context().addCookies([{name:'auth_session',value:token,url:'http://localhost:3000',httpOnly:true,sameSite:'Lax'}]);
 await page.addInitScript(()=>{
  const original=window.fetch.bind(window);
  window.fetch=async(input,init)=>{
   const url=typeof input==='string'?input:(input&&typeof input.url==='string'?input.url:'');
   if(url.endsWith('/api/auth/me')||url.includes('/api/auth/me?')){
    return new Response(JSON.stringify({ok:true,user:{id:'blogpilot-visual-review',email:'visual-review@example.test',name:'Workspace Preview',credits:40,subscription:{plan:'pro',status:'active'}}}),{status:200,headers:{'Content-Type':'application/json'}});
   }
   return original(input,init);
  };
 });
 await page.route('**/api/growth/keywords/score',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data:{keyword:'microbiology research',score:76,metrics:{volume:2500,difficulty:34,cpc:1.45},intent:'informational',provider:'demo'}})}));
 await page.route('**/api/growth/keywords/suggestions',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data:{keyword:'microbiology research',suggestions:['microbiology research topics','microbiology research tools','microbiology research careers']}})}));
 await page.goto('http://localhost:3000/dashboard/keywords',{waitUntil:'domcontentloaded',timeout:120000});
 await page.waitForSelector('.bp-command-topbar',{timeout:45000}).catch(()=>null);
 await page.addStyleTag({content:'nextjs-portal{pointer-events:none!important}'});
 await page.waitForTimeout(1200);
 const expandedWidth = await page.locator('.bp-workspace-sidebar').evaluate(e=>Math.round(e.getBoundingClientRect().width)).catch(()=>null);
 await page.getByRole('button',{name:'Collapse sidebar'}).click();
 await page.waitForTimeout(250);
 const collapsedWidth = await page.locator('.bp-workspace-sidebar').evaluate(e=>Math.round(e.getBoundingClientRect().width)).catch(()=>null);
 await page.getByRole('button',{name:'Expand sidebar'}).click();
 await page.waitForTimeout(250);
 const reExpandedWidth = await page.locator('.bp-workspace-sidebar').evaluate(e=>Math.round(e.getBoundingClientRect().width)).catch(()=>null);
 await page.getByRole('button',{name:'Command Center'}).first().click();
 await page.waitForTimeout(450);
 const commandCenterNavigates = await page.locator('.bp-command-topbar h1').innerText().then(t=>t.includes('Command Center')).catch(()=>false);
 await page.getByRole('button',{name:'Keywords'}).first().click();
 await page.waitForTimeout(450);
 const measure=()=>page.evaluate(()=>{
  const o={};for(const q of ['.blogpilot-workspace-shell','.blogpilot-command-shell','.bp-workspace-sidebar','.bp-command-topbar','.main-scroll','.bp-command-page-wrap','.bp-dashboard-content']){
   const e=document.querySelector(q);if(!e){o[q]=null;continue;}const r=e.getBoundingClientRect(),s=getComputedStyle(e);o[q]={x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height),display:s.display,bg:s.backgroundColor};
  }
  o.viewport={width:innerWidth,height:innerHeight,bodyWidth:document.body.scrollWidth,documentWidth:document.documentElement.scrollWidth};
  o.heading=document.querySelector('h1')?.innerText??null;o.findIdeas=[...document.querySelectorAll('button')].some(e=>e.innerText.includes('Find ideas'));return o;
 });
 const desktop=await measure();await page.screenshot({path:path.join(root,'.zscripts','workspace-redesign-desktop.png')});
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(350);const mobile=await measure();await page.screenshot({path:path.join(root,'.zscripts','workspace-redesign-mobile.png')});
 console.log(JSON.stringify({sidebarInteraction:{expandedWidth,collapsedWidth,reExpandedWidth,commandCenterNavigates},url:page.url(),body:(await page.locator('body').innerText()).slice(0,500),desktop,mobile,errors:errors.slice(0,10)},null,2));await browser.close();
})().catch(e=>{console.error(e.stack||e);process.exit(1)});
