import asyncio, sys
from playwright.async_api import async_playwright
f, out = sys.argv[1], sys.argv[2]
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for (w,h,tag) in [(400,860,'p'),(860,400,'l')]:
      pg = await b.new_page(viewport={'width':w,'height':h}, device_scale_factor=2)
      errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
      await pg.goto('file://'+f); await pg.wait_for_timeout(300); await pg.evaluate("(()=>{const s=__dbg.scene.getScene('game');s.time.timeScale=6;s.tweens.timeScale=6})()"); await pg.wait_for_timeout(900); await pg.screenshot(path=f'{out}_{tag}_0.png')
      await pg.wait_for_timeout(5000); await pg.screenshot(path=f'{out}_{tag}_1.png')
      if tag=='p':
        sc = await pg.evaluate("(()=>{const s=__dbg.scene.getScene('game');return [s.bx,s.by,s.cs,window.devicePixelRatio]})()")
        bx,by,cs,d=sc; t=[2,5,2,6] if 'A' in out else [2,3,2,4]
        x1=(bx+(t[0]+.5)*cs)/2; y1=(by+(t[1]+.5)*cs)/2; x2=(bx+(t[2]+.5)*cs)/2; y2=(by+(t[3]+.5)*cs)/2
        await pg.mouse.move(x1,y1); await pg.mouse.down(); await pg.mouse.move(x2,y2,steps=6); await pg.mouse.up()
        await pg.wait_for_timeout(350); await pg.screenshot(path=f'{out}_{tag}_2.png')
        await pg.wait_for_timeout(6000); await pg.screenshot(path=f'{out}_{tag}_3.png')
        await pg.evaluate("__dbg.scene.getScene('game').finish(true)"); await pg.wait_for_timeout(9000); await pg.screenshot(path=f'{out}_{tag}_4.png')
      print(tag, errs[:4]); await pg.close()
    await b.close()
asyncio.run(main())
