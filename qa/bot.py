"""Plays a whole session with the hint moves and checks the board/sprite consistency after every move."""
import asyncio, sys, json
from playwright.async_api import async_playwright
f = sys.argv[1]
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=1)
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    await pg.goto('file://'+f); await pg.wait_for_timeout(300)
    await pg.evaluate("(()=>{const s=__dbg.scene.getScene('game');s.time.timeScale=6;s.tweens.timeScale=6})()"); await pg.wait_for_timeout(4500)
    moves=0; bad_total=0
    while moves < 20:
      r = await pg.evaluate("""(async()=>{const s=__dbg.scene.getScene('game'); if(s.state==='end') return {end:true};
        if(s.state!=='play') return {wait:s.state};
        const h = s.hintMove(); s.touch(); await s.trySwap({x:h[0],y:h[1]},{x:h[2],y:h[3]});
        const bad=[]; s.board.cells.forEach((g,i)=>{const sp=s.sprites.get(g.id); const x=i%7,y=Math.floor(i/7);
          if(!sp||Math.abs(sp.x-s.cx(x))>1||Math.abs(sp.y-s.cy(y))>1||sp.alpha<0.9||sp.scaleX<0.01) bad.push([x,y]);});
        return {bad:bad.length, collected:s.collected, moves:s.moves, state:s.state};})()""")
      if r.get('end'): break
      if 'wait' in r: await pg.wait_for_timeout(300); continue
      moves+=1; bad_total+=r['bad']; print(r)
    await pg.wait_for_timeout(4000)
    ended = await pg.evaluate("__dbg.scene.getScene('game').state")
    print('RESULT', json.dumps({'moves_played':moves,'bad_sprites':bad_total,'state':ended,'errors':errs[:3]}))
    await b.close()
asyncio.run(main())
