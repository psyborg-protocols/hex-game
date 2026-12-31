// pixel_art_5.js — icons for the next update: the crops, the animals, what only
// one village has, and the tent. Same conventions as parts 1-4: SWEETIE-16
// letters, light from the top left, outline added automatically by pcanvas.

export const PART5 = {
  campfire: (p) => {
    // three branches crossed over embers, a ring of stones in front
    p.diag(3, 12, 10, 5, 'r'); p.diag(12, 12, 5, 5, 'o');
    p.ellipse(8, 7, 3, 4, 'o');
    p.ellipse(8, 8, 2, 3, 'y');
    p.px(8, 2, 'o'); p.px(8, 3, 'o'); p.px(8, 8, 'w'); p.px(8, 9, 'w');
    p.rect(2, 12, 3, 2, 'x'); p.rect(6, 13, 4, 2, 'x'); p.rect(11, 12, 3, 2, 's');
    p.px(2, 12, 'w'); p.px(6, 13, 'w');
  },
  beans: (p) => {
    // a split pod with four red beans in it
    p.diag(3, 11, 10, 4, 'G'); p.diag(4, 12, 12, 4, 'G'); p.diag(3, 12, 5, 13, 't');
    p.diag(5, 13, 13, 5, 't');
    p.px(12, 3, 'g'); p.px(13, 3, 'g'); p.px(3, 11, 'g'); p.px(4, 10, 'g');
    p.rect(5, 10, 2, 2, 'r'); p.rect(7, 8, 2, 2, 'r'); p.rect(9, 6, 2, 2, 'r');
    p.px(5, 10, 'o'); p.px(7, 8, 'o'); p.px(9, 6, 'o');
  },
  pumpkin: (p) => {
    p.ellipse(8, 9, 6, 4, 'o');
    p.ellipse(8, 9, 3, 4, 'o');
    p.vline(5, 6, 7, 'r'); p.vline(11, 6, 7, 'r'); p.vline(8, 6, 8, 'r');
    p.rect(3, 7, 2, 3, 'y'); p.px(6, 6, 'y'); p.px(6, 7, 'y');
    p.rect(8, 2, 2, 3, 'G'); p.px(10, 2, 'G'); p.px(8, 2, 'g');
    p.hline(5, 13, 7, 'r');
  },
  honey: (p) => {
    // a clay jar of it, one drip down the side
    p.rect(4, 6, 9, 8, 'o'); p.rect(3, 7, 11, 5, 'o');
    p.rect(4, 3, 9, 3, 'y'); p.hline(5, 3, 5, 'w');
    p.vline(6, 6, 4, 'y'); p.vline(7, 6, 2, 'y'); p.vline(10, 6, 3, 'y'); p.px(6, 10, 'y');
    p.rect(11, 7, 3, 5, 'r'); p.rect(10, 12, 3, 2, 'r'); p.hline(4, 13, 8, 'r');
    p.vline(3, 8, 3, 'y');
  },
  egg: (p) => {
    p.ellipse(8, 9, 4, 5, 'w');
    p.ellipse(8, 5, 2, 2, 'w');
    p.rect(9, 9, 3, 4, 'x'); p.rect(7, 13, 4, 1, 'x');
    p.px(6, 6, 'y'); p.px(5, 9, 'y'); p.px(8, 10, 'y');
  },
  lime: (p) => {
    // a heap of white lime with a wooden scoop in it
    p.pyramid(7, 5, 13, 'w');
    p.rect(8, 9, 5, 5, 'x'); p.px(9, 8, 'x'); p.px(13, 13, 'x');
    p.diag(9, 6, 13, 2, 'o'); p.diag(10, 6, 14, 2, 'r');
    p.px(4, 12, 'c'); p.px(6, 10, 'c');
  },
  cake: (p) => {
    // a round cake with honey running down it
    p.ellipse(8, 6, 6, 2, 'y');
    p.rect(2, 6, 13, 6, 'o');
    p.ellipse(8, 6, 6, 2, 'y');
    p.hline(3, 12, 11, 'r');
    p.vline(4, 8, 3, 'y'); p.vline(8, 8, 2, 'y'); p.vline(11, 8, 3, 'y');
    p.px(6, 5, 'w'); p.px(7, 5, 'w');
    p.rect(12, 8, 2, 4, 'r');
    p.px(8, 3, 'r'); p.px(9, 3, 'r');
  },
  broth: (p) => {
    // a bowl, green, with steam
    p.rect(2, 8, 12, 2, 's'); p.ellipse(8, 11, 5, 3, 's');
    p.rect(3, 7, 10, 2, 'G'); p.hline(4, 7, 5, 'g');
    p.rect(3, 9, 2, 3, 'x'); p.px(2, 8, 'x');
    p.px(5, 5, 'w'); p.px(6, 4, 'w'); p.px(5, 3, 'w');
    p.px(10, 5, 'w'); p.px(9, 4, 'w'); p.px(10, 3, 'w');
    p.px(10, 7, 't'); p.px(11, 7, 't');
  },
  tent: (p) => {
    // hides over crossed poles
    p.pyramid(8, 4, 13, 'o');
    p.diag(8, 4, 2, 13, 'y');
    p.rect(10, 9, 4, 5, 'r'); p.px(9, 7, 'r'); p.px(9, 8, 'r'); p.px(10, 8, 'r');
    p.rect(7, 9, 3, 5, 'd'); p.px(8, 8, 'd');
    p.diag(8, 4, 6, 2, 'r'); p.diag(8, 4, 10, 2, 'r');
  },
  hen: (p) => {
    p.ellipse(7, 9, 5, 3, 'w');
    p.rect(9, 4, 4, 5, 'w');
    p.rect(1, 5, 2, 4, 'w'); p.px(3, 6, 'w');
    p.rect(9, 2, 3, 2, 'r');
    p.px(13, 6, 'y'); p.px(14, 6, 'y'); p.px(12, 8, 'r');
    p.px(11, 5, 'd');
    p.rect(4, 8, 5, 2, 'x'); p.hline(4, 12, 6, 'x');
    p.vline(6, 13, 2, 'o'); p.vline(9, 13, 2, 'o');
  },
  skep: (p) => {
    // a coiled straw hive with a dark door
    p.ellipse(8, 6, 4, 3, 'y');
    p.rect(3, 6, 11, 7, 'y');
    p.hline(4, 5, 9, 'o'); p.hline(3, 8, 11, 'o'); p.hline(3, 11, 11, 'o');
    p.rect(12, 6, 2, 7, 'o'); p.rect(12, 9, 2, 2, 'r');
    p.rect(7, 10, 3, 3, 'd');
    p.rect(2, 13, 13, 1, 'r');
    p.px(14, 3, 'y'); p.px(13, 2, 'w');
  },
  net: (p) => {
    p.rect(2, 3, 12, 1, 'o');
    for (const [x0, y0, x1, y1] of [[2, 4, 11, 13], [6, 4, 13, 11], [10, 4, 13, 7], [13, 4, 4, 13], [9, 4, 3, 10], [5, 4, 2, 7]]) p.diag(x0, y0, x1, y1, 'x');
    p.px(2, 12, 's'); p.px(13, 12, 's'); p.px(7, 13, 's'); p.px(8, 14, 's');
    p.px(2, 2, 'y'); p.px(7, 2, 'y'); p.px(13, 2, 'y');
  },
  coop: (p) => {
    p.rect(3, 6, 10, 6, 'o');
    p.pyramid(8, 1, 5, 'r');
    p.rect(2, 5, 12, 1, 'r');
    p.rect(3, 6, 3, 6, 'y');
    p.rect(6, 7, 4, 5, 'd');
    p.rect(7, 9, 2, 2, 'w'); p.px(8, 8, 'r');
    p.rect(3, 12, 2, 3, 'r'); p.rect(11, 12, 2, 3, 'r');
    p.diag(6, 12, 8, 14, 'o');
    p.rect(11, 6, 2, 6, 'r');
  },
  staff: (p) => {
    p.diag(3, 14, 12, 5, 'o'); p.diag(4, 14, 13, 5, 'r');
    p.rect(11, 2, 3, 3, 'o'); p.px(11, 2, 'y'); p.px(12, 2, 'y'); p.px(14, 3, 'r');
    p.px(8, 9, 'y'); p.px(9, 9, 'y'); p.px(7, 9, 'y');
  },
  yew_bow: (p) => {
    // a long bow of seasoned yew: pale sapwood outside, a dark wrapped grip
    const limb = [[8, 0], [6, 1], [5, 2], [4, 3], [3, 4], [3, 5], [2, 6], [2, 7]];
    for (const [x, y] of limb) { p.rect(x, y, 2, 1, 'y'); p.px(x, y, 'w'); }
    for (const [x, y] of limb) { p.rect(x, 15 - y, 2, 1, 'y'); p.px(x, 15 - y, 'w'); }
    p.rect(2, 5, 2, 6, 'p'); p.px(2, 6, 'r'); p.px(2, 8, 'r');
    p.vline(10, 1, 14, 'x');
  },
  boar: (p) => {
    p.ellipse(8, 8, 6, 4, 'p'); p.rect(1, 7, 4, 4, 'p');
    p.hline(5, 3, 7, 'd'); p.hline(4, 5, 8, 'r');
    p.px(1, 11, 'w'); p.px(2, 10, 'w'); p.px(3, 7, 'y');
    p.vline(5, 12, 2, 'd'); p.vline(7, 12, 2, 'd'); p.vline(11, 12, 2, 'd'); p.vline(13, 12, 2, 'd');
  },
  deer: (p) => {
    p.ellipse(8, 9, 4, 2, 'o'); p.rect(10, 4, 3, 5, 'o'); p.rect(12, 4, 3, 2, 'o');
    p.px(10, 2, 'r'); p.px(9, 1, 'r'); p.px(12, 2, 'r'); p.px(13, 1, 'r'); p.px(11, 3, 'r');
    p.px(12, 4, 'd'); p.px(4, 8, 'w');
    p.vline(5, 11, 4, 'r'); p.vline(7, 11, 4, 'r'); p.vline(10, 11, 4, 'r'); p.vline(12, 11, 4, 'r');
    p.hline(5, 8, 5, 'y');
  },
  insight: (p) => {
    // a small light over an open hand
    p.circle(8, 5, 3, 'y'); p.px(7, 4, 'w'); p.px(8, 4, 'w');
    p.px(8, 0, 'c'); p.px(3, 5, 'c'); p.px(13, 5, 'c'); p.px(4, 1, 'c'); p.px(12, 1, 'c');
    p.rect(4, 11, 9, 2, 'o'); p.rect(5, 13, 7, 1, 'r'); p.px(3, 10, 'o'); p.px(13, 10, 'o'); p.px(4, 11, 'y');
  },
  footprint: (p) => {
    p.ellipse(8, 10, 3, 4, 'x'); p.rect(4, 3, 2, 3, 'x'); p.rect(7, 2, 2, 3, 'x'); p.rect(10, 3, 2, 3, 'x');
    p.rect(9, 11, 2, 3, 's');
  },
};
