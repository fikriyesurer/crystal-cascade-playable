/** Every image the game uses. Vite inlines them into the single HTML file at build time. */
import ruby from './assets/img/ruby.png'; import ruby_h from './assets/img/ruby_h.png'; import ruby_v from './assets/img/ruby_v.png';
import sapphire from './assets/img/sapphire.png'; import sapphire_h from './assets/img/sapphire_h.png'; import sapphire_v from './assets/img/sapphire_v.png';
import emerald from './assets/img/emerald.png'; import emerald_h from './assets/img/emerald_h.png'; import emerald_v from './assets/img/emerald_v.png';
import topaz from './assets/img/topaz.png'; import topaz_h from './assets/img/topaz_h.png'; import topaz_v from './assets/img/topaz_v.png';
import amethyst from './assets/img/amethyst.png'; import amethyst_h from './assets/img/amethyst_h.png'; import amethyst_v from './assets/img/amethyst_v.png';
import rainbow from './assets/img/rainbow.png'; import ring from './assets/img/ring.png'; import rays from './assets/img/rays.png'; import star from './assets/img/star.png'; import star_off from './assets/img/star_off.png';
import corner from './assets/img/corner.png'; import bg_p from './assets/img/bg_p.jpg'; import bg_l from './assets/img/bg_l.jpg';
import confetti from './assets/img/confetti.png'; import ribbon from './assets/img/ribbon.png'; import logo from './assets/img/logo.png'; import txt_win from './assets/img/txt_win.png'; import txt_lose from './assets/img/txt_lose.png'; import spark from './assets/img/spark.png'; import dot from './assets/img/dot.png'; import hand from './assets/img/hand.png';

export const IMAGES: Record<string, string> = {
  ruby, ruby_h, ruby_v, sapphire, sapphire_h, sapphire_v, emerald, emerald_h, emerald_v,
  topaz, topaz_h, topaz_v, amethyst, amethyst_h, amethyst_v, rainbow, spark, dot, hand,
  ring, rays, star, corner, bg_p, bg_l, star_off, confetti, ribbon, logo, txt_win, txt_lose,
};
