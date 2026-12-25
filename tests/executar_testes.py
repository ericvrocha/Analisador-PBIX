import json,glob,os
from playwright.sync_api import sync_playwright
import pathlib
APP=(pathlib.Path(__file__).resolve().parents[1]/'src'/'analisador-pbix.html').as_uri()
JS="""()=>{const out=[];let cat='';document.querySelectorAll('#out > h2, #out > .f').forEach(e=>{if(e.tagName==='H2')cat=e.textContent.trim();else out.push({cat,sev:e.className.replace('f ','').trim(),t:e.querySelector('b').textContent.trim(),d:(e.querySelector('p')||{textContent:''}).textContent})});
 const c=document.querySelector('#out .card');return {score:+document.querySelector('.ring div').textContent,label:c.querySelector('b').textContent,verdict:(c.innerText.match(/Sugestão: [^\\n]*/)||[''])[0],f:out}}"""
res={}
with sync_playwright() as p:
    b=p.chromium.launch();errs=[]
    for f in sorted(glob.glob('files/*')):
        pg=b.new_page(viewport={'width':1200,'height':700},device_scale_factor=1.6);pg.on('pageerror',lambda e:errs.append(str(e)[:150]))
        pg.goto(APP);pg.set_input_files('#fi',f);pg.wait_for_timeout(1500)
        n=os.path.basename(f);res[n]=pg.evaluate(JS)
        if n[:2] in('A1','L2'):
            pg.evaluate("window.scrollTo(0,0)");pg.screenshot(path='shot_'+n[:2]+'.png',clip={'x':222,'y':150,'width':978,'height':270})
        pg.close()
    b.close()
json.dump(res,open('results.json','w'),ensure_ascii=False,indent=1)
for n,r in res.items(): print(n,r['score'],r['verdict'],len(r['f']))
print('erros',errs)
