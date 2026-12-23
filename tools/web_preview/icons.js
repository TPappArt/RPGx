// RPGx Lab: small drawn item icons (inline SVG) for the bag, the potion slots, the trader and the
// HUD. Owner, 2026-10-17: "add the icons some details so that helmet looks like a helmet, pants
// like pants". Every armour piece has its slot's shape, drawn a little differently per set (leather
// cap and laced boots, an iron kettle hat and mail, steel plate with brass trim); every weapon its
// own shape; the potions three different bottles in their colour; the creature materials what they
// are. Unknown items fall back to a plain swatch.
// No rendering here beyond building SVG text: run `node tools/web_preview/test_icons.js`.
(function (root) {
  'use strict';
  const C = root.RPGxCombat || require('./combat.js');
  const ITEMS = C.DATA.items;

  // fill, dark line, trim
  const SET = {
    cloth: { f: '#5b4a8c', d: '#231a3c', t: '#d1a84e', l: '#7c68b4' },     // (round 14b)
    leather: { f: '#8d5e39', d: '#3a2414', t: '#c99a5c', l: '#a9744a' },
    iron: { f: '#7c7f86', d: '#2b2d31', t: '#a6a9b0', l: '#999ca3' },
    steel: { f: '#c5c9d1', d: '#474b54', t: '#d6a24c', l: '#e2e5ea' },
    plain: { f: '#a9b2ad', d: '#3b4441', t: '#cfd6d2', l: '#c2cac6' },
  };
  const METAL = '#cdd2da', METAL_D = '#4b505a', WOOD = '#8f5d34', WOOD_D = '#3d2613', GLASS = '#e9f1f3';

  const path = (d, fill, stroke, w = 1.2, extra = '') =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"${extra}/>`;
  const line = (d, stroke, w = 1, extra = '') =>
    `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"${extra}/>`;
  const dot = (cx, cy, r, fill, stroke = 'none', w = 0) =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"${stroke !== 'none' ? ` stroke="${stroke}" stroke-width="${w}"` : ''}/>`;
  const turn = (deg, body) => `<g transform="rotate(${deg} 16 16)">${body}</g>`;
  const wrap = (body, cls) => `<svg class="ico${cls ? ' ' + cls : ''}" viewBox="0 0 32 32" aria-hidden="true"><g filter="url(#paint)">${body}</g></svg>`;     // (round 42: the painted finish: page.html)
  const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');

  // ---------------------------------------------------------------- armour, one shape per slot
  const ARMOUR = {
    helmet(set, c) {
      const dome = 'M8 19.5 C8 11.5 11.5 7 16 7 C20.5 7 24 11.5 24 19.5 Z';
      if (set === 'leather') {
        return path(dome, c.f, c.d) +
          path('M8.6 19.5 V24.5 Q10 26 11.6 24.6 V19.5 Z', c.f, c.d, 1.1) + path('M23.4 19.5 V24.5 Q22 26 20.4 24.6 V19.5 Z', c.f, c.d, 1.1) +
          path('M7.4 17.4 H24.6 V20.4 H7.4 Z', c.l, c.d, 1.1) + line('M9 18.9 H23', c.d, 0.7, ' stroke-dasharray="1.2 1.3"') +
          line('M16 7.4 V17', c.d, 0.8) + line('M11.5 9.8 Q13 13 12.4 17', c.d, 0.6, ' opacity="0.6"');
      }
      if (set === 'cloth') {              // a hood (round 14b)
        return path('M16 4.6 C21.6 6 24.6 11.6 24.2 21 Q22 25.4 19.4 25.6 Q20.2 18 16 13.4 Q11.8 18 12.6 25.6 Q10 25.4 7.8 21 C7.4 11.6 10.4 6 16 4.6 Z', c.f, c.d) +
          path('M12.6 25.6 Q11.8 18 16 13.4 Q20.2 18 19.4 25.6 Q16 23.6 12.6 25.6 Z', '#1a1426', c.d, 0.8) + line('M16 4.8 Q19.8 7.6 21.2 12', c.t, 0.8, ' opacity="0.8"');
      }
      if (set === 'iron') {
        return path(dome, c.f, c.d) + line('M16 7.3 V18', c.l, 1.2) +
          path('M3.2 20 Q16 25 28.8 20 Q26 17.6 16 17.6 Q6 17.6 3.2 20 Z', c.f, c.d, 1.2) +
          dot(10.6, 16.2, 0.8, c.d) + dot(13.2, 16.6, 0.8, c.d) + dot(18.8, 16.6, 0.8, c.d) + dot(21.4, 16.2, 0.8, c.d) +
          line('M11 9.6 Q13.5 8 16 8', c.l, 0.9, ' opacity="0.8"');
      }
      return path('M15.2 3.4 Q20.5 2.6 21.6 8.2 L16.6 8.4 Z', c.t, c.d, 1) +                        // crest
        path('M8 20 C8 11.5 11.5 7.4 16 7.4 C20.5 7.4 24 11.5 24 20 V24 Q16 29 8 24 Z', c.f, c.d) +
        path('M8.2 16.6 H23.8 V18.4 H8.2 Z', c.t, c.d, 0.8) +
        line('M10.2 20.6 H14.7 M17.3 20.6 H21.8', '#1b1d22', 1.7) + line('M16 18.4 V26.5', c.d, 1.3) +
        line('M11.6 10 Q13.6 8.6 16 8.6', '#ffffff', 0.9, ' opacity="0.7"');
    },
    chest(set, c) {
      const body = 'M10.5 6 L13.4 5.4 Q16 8.6 18.6 5.4 L21.5 6 L26.6 9.6 L24.6 14.4 L22.6 13.2 V26 Q16 28.2 9.4 26 V13.2 L7.4 14.4 L5.4 9.6 Z';
      if (set === 'leather') {
        return path(body, c.f, c.d) + line('M14.4 7.6 L17.6 10.2 M17.6 7.6 L14.4 10.2 M14.6 10.6 L17.4 12.6', c.t, 0.8) +
          line('M7.2 9 L21.8 22.6', c.d, 1.6, ' opacity="0.55"') +
          path('M9.4 21 H22.6 V23.4 H9.4 Z', '#5a3a22', c.d, 0.9) + path('M14.8 20.6 H17.2 V23.8 H14.8 Z', c.t, c.d, 0.7);
      }
      if (set === 'cloth') {              // a robe with a sash (round 14b)
        return path('M10.5 6 L13.4 5.4 Q16 8.6 18.6 5.4 L21.5 6 L26.6 9.6 L24.6 14.4 L22.6 13.2 L24 28 Q16 30 8 28 L9.4 13.2 L7.4 14.4 L5.4 9.6 Z', c.f, c.d) +
          line('M16 8 V28.6', c.t, 1) + path('M9.2 15.6 H22.8 V18 H9.2 Z', c.t, c.d, 0.8) + line('M19 18 L20.6 23', c.t, 0.9);
      }
      if (set === 'iron') {
        let mail = '';
        for (let y = 13.5; y < 25; y += 2.4) mail += line(`M10.4 ${y} Q11.6 ${y + 1} 12.8 ${y} Q14 ${y + 1} 15.2 ${y} Q16.4 ${y + 1} 17.6 ${y} Q18.8 ${y + 1} 20 ${y} Q21.2 ${y + 1} 21.8 ${y}`, c.d, 0.55, ' opacity="0.65"');
        return path(body, c.f, c.d) + mail +
          path('M5.4 9.6 Q5.6 5.8 10.6 6 L11 11.8 Q8 12 5.4 9.6 Z', c.l, c.d, 1) + path('M26.6 9.6 Q26.4 5.8 21.4 6 L21 11.8 Q24 12 26.6 9.6 Z', c.l, c.d, 1) +
          path('M9.4 22.6 H22.6 V24.6 H9.4 Z', '#5a3a22', c.d, 0.8);
      }
      return path(body, c.f, c.d) + line('M16 10 V26.4', c.d, 0.9) +
        line('M10.8 15.4 Q13.4 17.6 16 15.6 Q18.6 17.6 21.2 15.4', c.d, 0.8) + line('M11.4 10.4 Q13 12 12.4 14', '#ffffff', 0.9, ' opacity="0.7"') +
        path('M13.2 5.6 Q16 9.2 18.8 5.6 L19.6 6.6 Q16 11 12.4 6.6 Z', c.t, c.d, 0.7) +
        path('M5.4 9.6 Q5.6 5.6 10.8 5.8 L11.2 9 Q8.4 9.2 7 11.4 Z', c.l, c.d, 0.9) + path('M26.6 9.6 Q26.4 5.6 21.2 5.8 L20.8 9 Q23.6 9.2 25 11.4 Z', c.l, c.d, 0.9) +
        path('M9.4 23.2 H22.6 V25.2 H9.4 Z', c.t, c.d, 0.8);
    },
    gloves(set, c) {
      const hand = 'M10.6 28 V18.6 L8.3 13.8 Q7.7 12 9.3 11.5 Q10.6 11.2 11.3 12.6 L12.8 15.4 V8.8 Q12.8 7.3 14.1 7.3 Q15.4 7.3 15.4 8.8 V14 V7.6 Q15.4 6.1 16.7 6.1 Q18 6.1 18 7.6 V14 V8.6 Q18 7.1 19.3 7.1 Q20.6 7.1 20.6 8.6 V14.6 V10.9 Q20.6 9.6 21.8 9.6 Q23 9.6 23 10.9 V19 Q23 23 20.6 25 V28 Z';
      let out = path(hand, c.f, c.d) + path('M10.2 24.4 H21 V28.4 H10.2 Z', set === 'steel' ? c.t : c.l, c.d, 1);
      if (set === 'leather') out += line('M12.8 12 H15.4 M15.4 11 H18 M18 11.6 H20.6', c.d, 0.6, ' opacity="0.6"') + line('M11.4 26.4 H19.8', c.d, 0.6, ' stroke-dasharray="1 1.2"');
      if (set === 'cloth') out += line('M11.2 15.5 L21.4 19.5 M11.2 19.5 L21.4 23.2', c.t, 0.7, ' opacity="0.7"');      // wrapped bands (round 14b)
      if (set === 'iron') out += line('M12.8 11 H15.4 M15.4 10.2 H18 M18 11 H20.6 M20.6 13 H23 M12.8 13.4 H15.4 M15.4 12.6 H18 M18 13.4 H20.6', c.d, 0.6) + dot(12.4, 26.4, 0.6, c.d) + dot(18.8, 26.4, 0.6, c.d);
      if (set === 'steel') out += path('M12.6 15.6 H23 V19.2 Q18 20.6 12.6 19.2 Z', c.l, c.d, 0.8) + line('M12.8 10.6 H15.4 M15.4 9.8 H18 M18 10.6 H20.6', c.d, 0.6);
      return out;
    },
    legs(set, c) {
      let out = path('M8.4 5.4 H23.6 L24.6 27.6 H18 L16 13.6 L14 27.6 H7.4 Z', c.f, c.d) +
        path('M8.3 5.2 H23.7 V8.4 H8.3 Z', set === 'steel' ? c.t : '#5a3a22', c.d, 0.9);
      if (set === 'leather') out += line('M16 8.4 V13', c.d, 0.8) + line('M11.6 9.5 L10.6 27 M20.4 9.5 L21.4 27', c.d, 0.6, ' stroke-dasharray="1.2 1.2" opacity="0.7"');
      if (set === 'iron') out += path('M9 15.6 Q11 13.8 13 15.6 Q13.4 18.6 11 19.8 Q8.6 18.6 9 15.6 Z', c.l, c.d, 0.9) + path('M19 15.6 Q21 13.8 23 15.6 Q23.4 18.6 21 19.8 Q18.6 18.6 19 15.6 Z', c.l, c.d, 0.9) +
        line('M8 23 H14.2 M17.8 23 H24.2', c.d, 0.6, ' opacity="0.7"');
      if (set === 'steel') out += path('M8.8 15 Q11 13 13.4 15 Q13.8 18.4 11.1 19.8 Q8.4 18.4 8.8 15 Z', c.l, c.d, 0.9) + path('M18.6 15 Q21 13 23.2 15 Q23.6 18.4 20.9 19.8 Q18.2 18.4 18.6 15 Z', c.l, c.d, 0.9) +
        dot(11.1, 16.6, 0.8, c.t) + dot(20.9, 16.6, 0.8, c.t) + line('M9.2 11 H14.6 M17.4 11 H22.8', c.d, 0.6);
      return out;
    },
    boots(set, c) {
      let out = path('M10 4.6 H18 V17.4 L24.8 20.4 Q27.6 21.6 27.6 24.6 V26.6 H9 V23.4 Q10 20 10 17 Z', c.f, c.d) +
        line('M9.2 25 H27.4', '#24170c', 2.2);
      if (set === 'leather') out += path('M9.4 4.4 H18.6 V8.2 H9.4 Z', c.l, c.d, 0.9) + line('M12 10 L16 11.4 M16 11.4 L12 13 M12 13 L16 14.4 M16 14.4 L12 16', c.t, 0.8);
      if (set === 'iron') out += path('M10.6 9 H17.4 V16.8 Q14 18.2 10.6 16.8 Z', c.l, c.d, 0.9) + dot(12, 10.4, 0.6, c.d) + dot(16, 10.4, 0.6, c.d) + path('M20 19.6 Q24.6 20.4 26 22.6', 'none', c.d, 0.6);
      if (set === 'steel') out += path('M9.6 4.4 H18.4 V7.2 H9.6 Z', c.t, c.d, 0.8) + path('M10.6 8.6 H17.4 V17 Q14 18.6 10.6 17 Z', c.l, c.d, 0.9) +
        path('M19.6 19.4 Q25.6 20 27 23.4 L20.6 23.6 Z', c.l, c.d, 0.8);
      return out;
    },
  };

  // ---------------------------------------------------------------- weapons
  const WEAPON = {
    sword: () => turn(45, path('M16 2.6 L17.7 5.2 V19.2 H14.3 V5.2 Z', METAL, METAL_D) + line('M16 5.6 V18.4', METAL_D, 0.6) +
      path('M10.4 19.2 H21.6 V21.2 H10.4 Z', '#b88a3e', '#4a3412', 1) + path('M15 21.2 H17 V26.6 H15 Z', '#5a3a24', WOOD_D, 1) + dot(16, 28, 1.7, '#b88a3e', '#4a3412', 1)),
    dagger: () => turn(45, path('M16 6 L17.6 9 V19.4 H14.4 V9 Z', METAL, METAL_D) + line('M16 9.4 V18.6', METAL_D, 0.6) +
      path('M12 19.4 H20 V21 H12 Z', '#8d6a3a', '#3e2b10', 1) + path('M15 21 H17 V25.4 H15 Z', '#5a3a24', WOOD_D, 1) + dot(16, 26.6, 1.3, '#8d6a3a', '#3e2b10', 0.9)),
    axe: () => turn(20, path('M15 4 H17 V29.4 H15 Z', WOOD, WOOD_D) + path('M17 5.2 Q25.6 5.4 26.8 12.4 Q25.6 19 17 17.2 Z', METAL, METAL_D) +
      line('M24.4 6.6 Q26.4 12 24.6 17.6', '#ffffff', 0.9, ' opacity="0.7"') + path('M15 8.4 L11 10.4 L15 12.6 Z', METAL, METAL_D, 1) + line('M14.6 19.6 H17.4 M14.6 21.4 H17.4', WOOD_D, 0.8)),
    mace: () => turn(40, path('M15 13 H17 V29.4 H15 Z', WOOD, WOOD_D) + path('M16 2 L17.4 4.6 H14.6 Z', METAL, METAL_D, 0.9) +
      path('M16 4 L21 6 L22.4 10.6 L21 15 L16 17 L11 15 L9.6 10.6 L11 6 Z', METAL, METAL_D) + line('M16 4.4 V16.6 M10 10.6 H22 M12 6.6 L20 14.6 M20 6.6 L12 14.6', METAL_D, 0.6) +
      line('M14.6 23 H17.4 M14.6 25 H17.4', WOOD_D, 0.8)),
    spear: () => turn(40, path('M15.3 10 H16.7 V30.4 H15.3 Z', WOOD, WOOD_D, 1) + path('M16 1.4 Q20 6.4 16 11.4 Q12 6.4 16 1.4 Z', METAL, METAL_D) +
      line('M16 2.6 V10.4', METAL_D, 0.6) + path('M14.7 10.8 H17.3 V13 H14.7 Z', '#b88a3e', '#4a3412', 0.8)),
    hammer: () => turn(30, path('M15 11.4 H17 V29.6 H15 Z', WOOD, WOOD_D) + path('M8.4 4.6 H23.6 V11.6 H8.4 Z', METAL, METAL_D) +
      path('M7 5.6 H8.4 V10.6 H7 Z', METAL_D, METAL_D, 0.6) + path('M23.6 5.6 H25 V10.6 H23.6 Z', METAL_D, METAL_D, 0.6) +
      path('M14.2 4.6 H17.8 V11.6 H14.2 Z', '#b88a3e', '#4a3412', 0.8) + line('M14.6 22 H17.4 M14.6 24 H17.4', WOOD_D, 0.8)),
    bow: () => line('M10.6 2.8 Q24.4 16 10.6 29.2', WOOD_D, 3.4) + line('M10.6 2.8 Q24.4 16 10.6 29.2', WOOD, 2.2) +
      line('M10.6 3.2 V28.8', '#e9e2cf', 0.7) + path('M15.4 13.4 L17.4 13.4 L17.4 18.6 L15.4 18.6 Z', '#5a3a24', WOOD_D, 0.7) +
      line('M5 22 L26 9.6', '#d8c9a8', 0.9) + path('M26 9.6 L23.2 9.8 L24.6 11.8 Z', METAL, METAL_D, 0.6),
    crossbow: () => path('M14.6 9 H17.4 V29 H14.6 Z', WOOD, WOOD_D) + line('M4.6 13.4 Q16 6 27.4 13.4', METAL_D, 3) + line('M4.6 13.4 Q16 6 27.4 13.4', METAL, 1.8) +
      line('M4.8 13.6 L16 17.4 L27.2 13.6', '#e9e2cf', 0.7) + line('M16 3.2 V17', METAL_D, 1.1) + path('M16 1.8 L17.4 4.4 H14.6 Z', METAL, METAL_D, 0.7) +
      path('M14.6 21 L13 23.6 L14.6 24 Z', METAL_D, METAL_D, 0.6),
    staff: () => path('M15.2 9 H16.8 V30.4 H15.2 Z', WOOD, WOOD_D, 1) + line('M16 9.4 C9.6 9.6 9.2 2.4 15 2.4 C19.4 2.4 20 7.4 16.6 7.8', WOOD_D, 2.6) +
      line('M16 9.4 C9.6 9.6 9.2 2.4 15 2.4 C19.4 2.4 20 7.4 16.6 7.8', WOOD, 1.4) + dot(14.4, 5.8, 2.3, '#f2a646', '#8a4a10', 0.8) + dot(13.8, 5.2, 0.7, '#fff3cf'),
    wand: () => turn(40, path('M15.4 10 H16.6 V29 H15.4 Z', '#4a2f1b', '#21140a', 0.8) + path('M16 2.4 L18.2 6.6 L16 10.6 L13.8 6.6 Z', '#9fd7f2', '#2c6a8a', 0.9) +
      line('M16 3.8 V9.2', '#ffffff', 0.6, ' opacity="0.8"') + line('M15 24 H17 M15 26 H17', '#b88a3e', 0.8)) +
      line('M23.6 5 V8.4 M21.9 6.7 H25.3', '#bfe6ff', 0.8) + line('M7 21.4 V23.6 M5.9 22.5 H8.1', '#bfe6ff', 0.7),
    gun: () => path('M4.2 11.6 H21.6 V17.4 H4.2 Z', '#5d626c', '#24272c') + path('M2.8 10.6 H5.8 V18.4 H2.8 Z', '#8f949e', '#24272c', 1) +
      line('M9 11.6 V17.4 M14 11.6 V17.4', '#b88a3e', 1.1) + path('M19.6 14 L28.6 22.2 L25.6 25.8 L17.4 17.4 Z', WOOD, WOOD_D) +
      path('M18.4 17.4 L17.6 21.2 L19.6 21.2 L20.2 18.6 Z', '#24272c', '#24272c', 0.6) + line('M5.6 12.8 H20.4', '#ffffff', 0.7, ' opacity="0.35"'),
  };

  // ---------------------------------------------------------------- potions (bottle shape per kind)
  function potion(kind, liquid) {
    if (kind === 'ironskin_tonic') {
      return path('M13.5 6 H18.5 V11 H13.5 Z', GLASS, '#6d7a80', 0.9) + path('M13 3.4 H19 V6.2 H13 Z', WOOD, WOOD_D, 0.9) +
        path('M10 11 H22 Q23 11 23 12 V27 Q23 28 22 28 H10 Q9 28 9 27 V12 Q9 11 10 11 Z', GLASS, '#4f5b61', 1.2) +
        path('M10.2 15.4 H21.8 V26.8 H10.2 Z', liquid, 'none', 0) +
        path('M13 18 H19 V21.6 Q16 24.6 13 21.6 Z', '#e7ebef', '#3b4246', 0.8) + line('M11 12.4 V26', '#ffffff', 0.8, ' opacity="0.6"');
    }
    if (kind === 'swiftwind_brew') {
      return path('M14.2 5.8 H17.8 V9.4 H14.2 Z', GLASS, '#6d7a80', 0.9) + path('M13.8 3.2 H18.2 V6 H13.8 Z', WOOD, WOOD_D, 0.9) +
        path('M13 9.2 H19 V25 Q19 29 16 29 Q13 29 13 25 Z', GLASS, '#4f5b61', 1.2) +
        path('M13.4 13.6 H18.6 V25 Q18.6 28.4 16 28.4 Q13.4 28.4 13.4 25 Z', liquid, 'none', 0) + line('M14.3 10.6 V25.4', '#ffffff', 0.7, ' opacity="0.6"') +
        line('M21.4 12.4 Q25.6 12.6 25.4 15.2 Q25.2 17 23.2 16.6', '#bfe6dd', 1.1) + line('M21.6 19.6 Q26.8 19.6 26.6 22.6', '#bfe6dd', 1.1) + line('M5.6 15 Q8.6 14.6 10.6 16', '#bfe6dd', 1);
    }
    return path('M14 5 H18 V11 H14 Z', GLASS, '#6d7a80', 0.9) + path('M13.6 2.8 H18.4 V5.6 H13.6 Z', WOOD, WOOD_D, 0.9) +
      dot(16, 19.4, 8.6, GLASS, '#4f5b61', 1.2) + path('M8.1 20 A7.9 7.9 0 0 0 23.9 20 Q16 17.4 8.1 20 Z', liquid, 'none', 0) +
      dot(16, 22.6, 4.6, liquid) + line('M10.6 16 Q11.6 13 14 12.2', '#ffffff', 1, ' opacity="0.7"');
  }

  // ---------------------------------------------------------------- creature materials
  const MATERIAL = {
    moss_plate: () => path('M16 4 L26.2 9.6 V21.6 L16 27.6 L5.8 21.6 V9.6 Z', '#8e8b6c', '#3b3a28') + line('M16 4.6 V15.6 L26 21.4 M16 15.6 L6 21.4', '#3b3a28', 0.7, ' opacity="0.6"') +
      path('M7 10.2 Q10 6.4 14 7.6 Q17 5.8 20 8 Q24 7.6 25 10.4 Q21 12.6 16 11.6 Q11 13 7 10.2 Z', '#6f9a3c', '#355218', 0.8),
    crag_horn: () => path('M7 27 C5.6 15.6 12 6.6 23.4 4.8 C26 4.4 27 6.6 24.8 7.6 C17.2 11.2 13.4 17.4 13.4 27 Z', '#cdb68f', '#4f3f26') +
      line('M9.4 19.6 L13.8 20.4 M10.6 14.6 L15 16 M13.2 10.4 L17.2 12.4 M17 7.4 L20.4 9.6', '#4f3f26', 0.7, ' opacity="0.7"'),
    thorn_pelt: () => path('M9 6 Q16 8.4 23 6 L26.2 11 Q24.2 16 26.2 21 L22.2 27 Q16 24.8 9.8 27 L5.8 21 Q7.8 16 5.8 11 Z', '#6a5140', '#2e2016') +
      line('M10 11 L12.4 9 M13.6 10.6 L16 8.4 M17.2 10.6 L19.6 8.6 M20.8 11 L23 9.2', '#c9b48a', 1) + line('M11 15.6 Q16 18 21 15.6 M11.4 20.2 Q16 22.4 20.6 20.2', '#2e2016', 0.7, ' opacity="0.6"'),
    shard_crystal: () => path('M16 2.8 L20.4 11 L18.4 27.6 H13.6 L11.6 11 Z', '#a7b3f6', '#3b4596') + path('M16 2.8 L16 27.6 H13.6 L11.6 11 Z', '#8794e6', 'none', 0) +
      path('M10.6 13 L13 18.4 L12 27.6 H8.6 L7.4 18 Z', '#c3cbff', '#3b4596', 1) + path('M21.6 15.4 L24.6 19.4 L23.4 27.6 H20.4 L19.6 19.6 Z', '#c3cbff', '#3b4596', 1) +
      line('M5.4 27.8 H26.6', '#3b4596', 1.2),
    greyhorn_horn: () => line('M6 26 C4 14.6 12 5 22 5.6 C28.4 6 29.2 13 24 15.2 C20 16.8 17.8 12.4 21 10.6', '#433628', 5) +
      line('M6 26 C4 14.6 12 5 22 5.6 C28.4 6 29.2 13 24 15.2 C20 16.8 17.8 12.4 21 10.6', '#ddd2bd', 3.2) +
      line('M7.6 20 L10.6 21 M8.6 14.6 L11.8 16.2 M11.8 9.6 L14.2 12 M17.4 6.6 L18.4 9.4 M23.6 6.8 L22.6 9.4', '#6c5a42', 0.8),
  };

  // 2026-10-26: the dungeon beasts' trophies
  Object.assign(MATERIAL, {
    bramble_fang: () => path('M11 4.6 Q20.6 6 22.4 15.4 Q23.6 22.6 18.2 28.4 Q19.2 21.4 16.6 16 Q14.2 11 9.6 8.6 Q8.6 6 11 4.6 Z', '#efe5cf', '#4d3f2a') +
      path('M9.6 8.6 Q8.6 6 11 4.6 Q13.4 6 13.2 8.4 Q11.2 9.4 9.6 8.6 Z', '#8a5a3a', '#4d3f2a', 0.9) +
      line('M14.4 9.4 Q19.6 12.4 20 19.6', '#ffffff', 0.9, ' opacity="0.7"') +
      path('M23.4 12 L27 10.6 L24.2 13.6 Z', '#5d7a32', '#2e3f14', 0.7) + path('M6.4 17 L4.4 20.4 L7.8 18.6 Z', '#5d7a32', '#2e3f14', 0.7) +
      path('M7.6 21.6 Q9 26.6 13.6 27.6', 'none', '#5d7a32', 1.6),
    barrow_shell: () => path('M16 4.4 L25.8 10 V21.4 L16 27.4 L6.2 21.4 V10 Z', '#7b7a68', '#353427') +
      path('M16 9.4 L21.2 12.4 V18.6 L16 21.6 L10.8 18.6 V12.4 Z', '#8f8d77', '#353427', 0.9) +
      line('M16 4.6 V9.4 M25.6 10.2 L21.2 12.4 M25.6 21.2 L21.2 18.6 M16 27.2 V21.6 M6.4 21.2 L10.8 18.6 M6.4 10.2 L10.8 12.4', '#353427', 0.8) +
      path('M6.6 10.6 Q8.4 6.6 12.6 7.4 Q14.4 5.6 16.4 6.8 Q13.6 9.6 10.4 9.4 Q8.4 11.6 6.6 10.6 Z', '#6f9a3c', '#355218', 0.7) +
      path('M19 23.6 Q22 21.4 25.4 21.6 Q24.4 24.2 21.4 25.4 Z', '#6f9a3c', '#355218', 0.7) + dot(13.4, 15.4, 1.1, '#5f5d4c') + dot(19, 16.4, 0.8, '#5f5d4c'),
    silt_tooth: () => path('M9 7.4 Q16 3.6 23 7.4 Q24.6 12.6 22 16 L20.6 26.6 Q19.4 28.4 18 26.4 L16.4 19.4 H15.6 L14 26.4 Q12.6 28.4 11.4 26.6 L10 16 Q7.4 12.6 9 7.4 Z', '#e6d391', '#5a4a1c') +
      line('M11.4 9 Q16 6.6 20.6 9', '#fff6d2', 1, ' opacity="0.8"') + line('M10.6 15.4 Q16 17.4 21.4 15.4', '#a88f45', 0.8) +
      dot(23.6, 24, 1.2, '#4f6a4a') + dot(7.4, 22, 0.9, '#4f6a4a'),
    amber_shard: () => path('M18.8 3 L23.4 9.4 L15.4 28.6 L11 27.4 L14.6 9.6 Z', '#e8a23a', '#6a3c0c') +
      path('M18.8 3 L23.4 9.4 L18 22 L16.8 9.8 Z', '#f6c56a', 'none', 0) + line('M17.6 8 L15 25', '#fff0c8', 0.8, ' opacity="0.8"') +
      path('M14.6 9.6 L11 27.4 L8.4 26.4 L12 11.6 Z', '#b9741f', '#6a3c0c', 0.8) + dot(19.6, 13.6, 0.9, '#fff3d6'),
    dune_carapace: () => path('M16 3.6 Q26.6 6.4 26.6 16 Q26.6 25 16 28.4 Q5.4 25 5.4 16 Q5.4 6.4 16 3.6 Z', '#c9a46a', '#5a4021') +
      line('M16 4.4 V27.6', '#5a4021', 1) + line('M8.2 11 Q12 13 15.4 12.4 M23.8 11 Q20 13 16.6 12.4 M7.2 18.4 Q11.4 20 15.4 19.4 M24.8 18.4 Q20.6 20 16.6 19.4', '#8a6a3c', 0.8) +
      line('M10.4 6.8 Q8 10.4 8.4 15', '#f2dcae', 1, ' opacity="0.8"'),
    queen_crystal: () => path('M16 1.8 L21.4 9.4 L19.4 29 H12.6 L10.6 9.4 Z', '#9fe6f4', '#1f5d7a') + path('M16 1.8 L21.4 9.4 L19.4 29 H16 Z', '#d2f6fc', 'none', 0) +
      line('M10.6 9.4 L16 12 L21.4 9.4 M16 12 V29', '#1f5d7a', 0.7) +
      path('M8.6 15 L11.2 19.2 L10.4 29 H7 L6.2 19.4 Z', '#7fd2e6', '#1f5d7a', 0.9) + path('M23.4 17 L25.8 20.6 L25 29 H21.8 L21.2 20.6 Z', '#7fd2e6', '#1f5d7a', 0.9) +
      line('M4.4 29 H27.6', '#1f5d7a', 1.2) + dot(18.6, 6.6, 0.9, '#ffffff'),
    slag_plate: () => path('M6 8.4 L13 4.6 L25.4 6.6 L27.4 17.6 L22.4 27 L9.6 27.6 L4.6 18.4 Z', '#3a3330', '#141110') +
      line('M9 12 L14 15.6 L12.4 21.4 M14 15.6 L20.6 13 L24.4 16.8 M20.6 13 L18.6 8.4 M12.4 21.4 L18.6 24', '#ff8a2a', 1.4) +
      line('M9 12 L14 15.6 L12.4 21.4 M14 15.6 L20.6 13 L24.4 16.8 M20.6 13 L18.6 8.4 M12.4 21.4 L18.6 24', '#ffd27a', 0.5) +
      line('M8 9.4 Q12 6.4 16 6.6', '#6a605a', 0.9),
  });

  // round 13: the raid's trophies (the Sealed Rift)
  Object.assign(MATERIAL, {
    rift_horn: () => line('M6 26 C4 14.6 12 5 22 5.6 C28.4 6 29.2 13 24 15.2 C20 16.8 17.8 12.4 21 10.6', '#1c1726', 5) +
      line('M6 26 C4 14.6 12 5 22 5.6 C28.4 6 29.2 13 24 15.2 C20 16.8 17.8 12.4 21 10.6', '#4a4458', 3.2) +
      line('M7.4 21 C7 15 11 9.6 17 7.2', '#b98cff', 1.1) + dot(23.6, 9.8, 1.1, '#d9c2ff'),
    hesks_brand: () => line('M7 26 L19.4 13.6', '#4d3a2a', 2.6) + line('M7 26 L19.4 13.6', '#8a6a48', 1.2) +
      path('M18 9.6 L24.6 6 L27.4 12.4 L22.4 16.6 Z', '#3d3640', '#121014', 1.1) + path('M20.6 10.6 L24 9 L25.2 12 L22.6 13.8 Z', '#ff7a3a', 'none', 0) +
      line('M21.4 10.4 L24.6 12.6', '#2a1a10', 0.9),
    mother_crystal: () => path('M16 2.4 L22.4 10.4 L19.6 29 H12.4 L9.6 10.4 Z', '#a88bff', '#3c2378') + path('M16 2.4 L22.4 10.4 L19.6 29 H16 Z', '#d6c6ff', 'none', 0) +
      line('M9.6 10.4 L16 13.4 L22.4 10.4 M16 13.4 V29', '#3c2378', 0.7) +
      path('M7.4 17 L10.4 21 L9.6 29 H6.2 L5.2 21.4 Z', '#7a5ad8', '#3c2378', 0.9) + path('M24.6 18 L27.2 21.6 L26.4 29 H23 L22.4 21.6 Z', '#7a5ad8', '#3c2378', 0.9) +
      line('M4 29 H28', '#3c2378', 1.2) + dot(18.8, 7, 0.9, '#ffffff'),
    maw_tooth: () => path('M12 4.4 Q19 3.6 21.4 6.4 Q22.4 15 18.4 28.4 Q16.4 29.4 15.6 27.6 Q12.6 17 10.4 8 Q10.4 5.4 12 4.4 Z', '#e9e6dc', '#2a2c33') +
      path('M12 4.4 Q19 3.6 21.4 6.4 Q16 8.4 11 6.6 Z', '#1c2028', '#0c0e12', 0.8) + line('M14 10 Q16.6 18 17.4 25', '#ffffff', 0.9, ' opacity="0.7"'),
    seers_veil: () => path('M4.6 11 Q16 5.6 27.4 11 L26.4 16.4 Q16 12 5.6 16.4 Z', '#3a2c5a', '#140e22', 1.1) +
      path('M6 15.6 L5.2 26.6 L8.4 22 L10.4 27.4 L11.6 16.6 Z', '#2c2246', '#140e22', 0.8) + path('M20.4 16.6 L21.6 27.4 L23.6 22 L26.8 26.6 L26 15.6 Z', '#2c2246', '#140e22', 0.8) +
      line('M8.6 11.6 Q16 8.8 23.4 11.6', '#b98cff', 0.9) + dot(12.4, 12.6, 1.0, '#d9c2ff') + dot(19.6, 12.6, 1.0, '#d9c2ff'),
    borer_plate: () => path('M16 3.6 Q26.6 6.4 26.6 16 Q26.6 25 16 28.4 Q5.4 25 5.4 16 Q5.4 6.4 16 3.6 Z', '#221c2c', '#0a080e') +
      line('M16 4.4 V27.6', '#7a4ad8', 1.2) + line('M8.2 11 Q12 13 15.4 12.4 M23.8 11 Q20 13 16.6 12.4 M7.2 18.4 Q11.4 20 15.4 19.4 M24.8 18.4 Q20.6 20 16.6 19.4', '#4a3a66', 0.8) +
      line('M10.4 6.8 Q8 10.4 8.4 15', '#8a7aa8', 1, ' opacity="0.8"'),
    shade_ember: () => dot(16, 16, 11.4, '#140e1e', '#b98cff', 1.0) +
      path('M16 6 Q20.4 11 19.6 16.6 Q19 22.4 16 26 Q12.4 21.4 12.8 16.4 Q13.2 10.6 16 6 Z', '#05030a', '#7a4ad8', 1.0) +
      dot(14.6, 14.4, 1.0, '#d9c2ff') + dot(17.4, 14.4, 1.0, '#d9c2ff') + line('M9 9.4 Q7 13 7.6 17', '#7a4ad8', 0.8, ' opacity="0.7"'),
  });

  // 2026-10-26 (round 13): the world bosses' trophies
  Object.assign(MATERIAL, {
    mirefang_scale: () => path('M16 3.4 Q26.4 7.4 25.6 17 Q24.6 25.4 16 28.6 Q7.4 25.4 6.4 17 Q5.6 7.4 16 3.4 Z', '#26321f', '#0c120a') +
      path('M16 6.6 Q22.4 9.6 22 16.4 Q21.4 22.6 16 25.2 Z', '#33432a', 'none', 0) +
      line('M16 5 V26.8', '#5c6b3e', 1.1) + line('M10 11.6 L22 10.4 M9 17.6 L23 16.4', '#8f9a76', 0.8, ' opacity="0.8"') +
      line('M11.2 7.6 Q9 11 9.2 15.4', '#a8b38c', 0.9, ' opacity="0.7"'),
    hollow_crown: () => path('M4.6 21.4 Q6 12.4 16 11.2 Q26 12.4 27.4 21.4 L24.4 26.6 H7.6 Z', '#b88a42', '#4f3814') +
      line('M8.4 17 L11.6 25.6 M16 12 V26 M23.6 17 L20.4 25.6', '#4f3814', 0.8, ' opacity="0.7"') +
      path('M7 16 Q10 11.8 15 12.6 Q20 11 25 15.6 Q19.4 17.6 15.6 16.6 Q11 18.4 7 16 Z', '#6f9a3c', '#355218', 0.8) +
      line('M18.6 13.6 V6.6', '#5a3e24', 1.6) + dot(18.6, 6.2, 3.6, '#4f8a34', '#24461a', 0.8) + dot(15.6, 8.4, 2.4, '#63a03e', '#24461a', 0.7),
    red_horn: () => line('M6 26 C4 14.6 12 5 22 5.6 C28.4 6 29.2 13 24 15.2 C20 16.8 17.8 12.4 21 10.6', '#5a1f10', 5) +
      line('M6 26 C4 14.6 12 5 22 5.6 C28.4 6 29.2 13 24 15.2 C20 16.8 17.8 12.4 21 10.6', '#e0784a', 3.2) +
      line('M7.6 20 L10.6 21 M8.6 14.6 L11.8 16.2 M11.8 9.6 L14.2 12 M17.4 6.6 L18.4 9.4 M23.6 6.8 L22.6 9.4', '#8a3218', 0.8) +
      line('M7 22.6 C6.4 16 10 10.4 15 8', '#ffd0a6', 0.8, ' opacity="0.7"'),
    storm_pouch: () => path('M11 5 Q16 3.4 21 5 Q27.4 12 25.4 20 Q23.4 28 16 28.4 Q8.6 28 6.6 20 Q4.6 12 11 5 Z', '#8fb8e6', '#28406a') +
      path('M11 5 Q16 3.4 21 5 L19.4 8 Q16 7 12.6 8 Z', '#4b5a78', '#28406a', 0.8) +
      path('M17.6 10.4 L12.6 18 H16.2 L13.6 25.4 L20.4 16 H16.8 L19.4 10.4 Z', '#fff5b0', '#a08a20', 0.8) +
      line('M9.4 12.6 Q8 17 9.6 21.6', '#e6f2ff', 1, ' opacity="0.7"'),
  });

  // ---------------------------------------------------------------- talents, abilities, trees (2026-10-26)
  // Owner: "Add some icons throughout the game to talents in particular." Each ability and passive
  // has its own picture on a tile in its tree's colour (Melee ember, Ranged moss, Magic night blue);
  // abilities reuse the weapon drawings so a Whirlwind shows the sword it comes from.
  const TILE = {
    melee: { bg: '#5a2618', hi: '#7a3722', d: '#250f08', ink: '#ffd8a6', glow: '#ff9a4a' },
    ranged: { bg: '#2b4220', hi: '#3f5f2c', d: '#111b0b', ink: '#eaf4c6', glow: '#c8e66a' },
    magic: { bg: '#262b5c', hi: '#373f86', d: '#0f1236', ink: '#dbe0ff', glow: '#8fd4ff' },
    // round 21: two trees a path, the damage tree in the path's colour, the survival tree in a cooler one of its own
    bulwark: { bg: '#3a3f4a', hi: '#525a68', d: '#15181e', ink: '#e4e8f0', glow: '#ffcf6a' },
    warden: { bg: '#4a3a22', hi: '#6a5432', d: '#1c140a', ink: '#f3e6c6', glow: '#9fe07a' },
    spellward: { bg: '#1d4a52', hi: '#2a6670', d: '#0a1d21', ink: '#d6f6ff', glow: '#9ff0ff' },
  };
  Object.assign(TILE, { berserker: TILE.melee, sharpshooter: TILE.ranged, stormcaller: TILE.magic });
  const tileOf = (tree) => TILE[tree] || TILE.melee;
  const at = (sc, x, y, body, deg = 0) => `<g transform="translate(${x} ${y}) rotate(${deg}) scale(${sc}) translate(-16 -16)">${body}</g>`;
  const tile = (t) => `<rect x="1.4" y="1.4" width="29.2" height="29.2" rx="6.5" fill="${t.bg}" stroke="${t.d}" stroke-width="1.2"/>` +
    `<path d="M2.4 9.4 Q2.4 2.4 9.4 2.4 H22.6 Q29.6 2.4 29.6 9.4 V11.6 Q16 7.2 2.4 11.6 Z" fill="${t.hi}" opacity="0.85"/>`;
  const arrowHead = (x, y, deg, fill, stroke) => `<g transform="translate(${x} ${y}) rotate(${deg})">${path('M0 -2.6 L2.6 1.8 H-2.6 Z', fill, stroke, 0.7)}</g>`;
  // an arrow from (x1,y1) to (x2,y2), head at the far end
  function arrow(x1, y1, x2, y2, shaft, head, d) {
    const deg = Math.atan2(x2 - x1, -(y2 - y1)) * 180 / Math.PI;
    return line(`M${x1} ${y1} L${x2} ${y2}`, d, 2.4) + line(`M${x1} ${y1} L${x2} ${y2}`, shaft, 1.2) + arrowHead(x2, y2, deg, head, d) +
      at(1, x1, y1, line('M16 16 L14.4 18.6 M16 16 L17.6 18.6', '#e9e2cf', 1), deg);
  }
  const bolt = (d, fill, stroke, w = 0.9) => path(d, fill, stroke, w);
  // a small shield, a heart, a drop of blood, a cross of light (round 21's survival abilities and passives)
  const shield = (x, y, sc, fill, stroke) => at(sc, x, y, path('M16 4.4 L25.4 7.8 V15 Q25.4 23 16 27.6 Q6.6 23 6.6 15 V7.8 Z', fill, stroke, 1.3) +
    path('M16 8 L22 10.2 V15 Q22 20.4 16 23.6 Z', '#ffffff', 'none', 0, ' opacity="0.18"'));
  const heart = (x, y, sc, fill, stroke) => at(sc, x, y, path('M16 26 Q5 18.6 5.6 11.6 Q6.4 6.4 11.2 6.4 Q14.4 6.4 16 9.6 Q17.6 6.4 20.8 6.4 Q25.6 6.4 26.4 11.6 Q27 18.6 16 26 Z', fill, stroke, 1.2));
  const drop = (x, y, sc, fill, stroke) => at(sc, x, y, path('M16 4 Q24 15.4 24 20 Q24 27.4 16 27.4 Q8 27.4 8 20 Q8 15.4 16 4 Z', fill, stroke, 1.2));
  const ringOf = (r, t, w = 1.6, extra = '') => dot(16, 16, r, 'none', t.glow, w) + extra;
  const spark4 = (x, y, r, fill) => path(`M${x} ${y - r} L${x + r * 0.28} ${y - r * 0.28} L${x + r} ${y} L${x + r * 0.28} ${y + r * 0.28} L${x} ${y + r} L${x - r * 0.28} ${y + r * 0.28} L${x - r} ${y} L${x - r * 0.28} ${y - r * 0.28} Z`, fill, 'none', 0);
  const ABILITY = {
    // ---- round 46: each path's first skill has its own picture
    r42_shoulder: (t) => shield(18, 16, 0.7, '#b0b6c0', t.d) + line('M2.6 10 H9 M1.8 16 H7.6 M2.6 22 H9', t.glow, 1.7) + spark4(27, 7, 3.4, '#ffe27a'),
    r42_heelshot: (t) => at(0.6, 10, 12, WEAPON.bow(), 0) + line('M12 14 L25 25', t.ink, 1.7) + arrowHead(26, 26, 135, t.ink, t.d) + spark4(24, 11, 3.2, t.glow),
    r42_force: (t) => [6, 10, 14].map((r, k) => line(`M${8 + k * 6} ${16 - r} Q${14 + k * 6} 16 ${8 + k * 6} ${16 + r}`, k === 2 ? t.ink : t.glow, 1.9)).join(''),
    // ---- round 21: the new trees' abilities
    lunge: (t) => at(0.82, 18, 15, WEAPON.spear(), 45) + line('M3 20 H11 M4 24 H12 M6 16 H12', t.glow, 1.3, ' opacity="0.85"'),
    riposte: (t) => at(0.62, 15, 17, WEAPON.sword(), -20) + [6, 12, 18].map((y) => line(`M20 ${y} L28 ${y - 3}`, t.glow, 1.3)).join(''),
    rending_chop: (t) => at(0.64, 14, 15, WEAPON.axe(), 10) + drop(24, 22, 0.32, '#d2342a', '#5a0f0a') + drop(20, 27, 0.22, '#d2342a', '#5a0f0a'),
    concussive_blow: (t) => at(0.62, 13, 15, WEAPON.mace(), 20) + spark4(24, 9, 5, t.glow) + spark4(26, 20, 3.4, '#ffe27a'),
    skullcracker: (t) => at(0.66, 14, 13, WEAPON.hammer(), 200) + line('M8 27 Q16 20.6 24 27', t.glow, 1.6) + spark4(16, 24, 3.2, '#ffe27a'),
    bladestorm: (t) => [0, 120, 240].map((a) => at(0.46, 16 + Math.sin(a * Math.PI / 180) * 6.6, 16 - Math.cos(a * Math.PI / 180) * 6.6, WEAPON.sword(), a + 45)).join('') +
      line('M5 16 A11 11 0 0 1 16 5', t.glow, 1.3) + line('M27 16 A11 11 0 0 1 16 27', t.glow, 1.3),
    bash: (t) => shield(12, 16, 0.62, '#8a919c', t.d) + spark4(24, 12, 5, t.glow) + line('M19 17 L25 19 M19 21 L24 25', t.ink, 1.2),
    stand_fast: (t) => shield(16, 16, 0.78, '#b0b6c0', t.d) + line('M4.6 9 L8 12 M27.4 9 L24 12 M4.6 23 L8 20 M27.4 23 L24 20', t.glow, 1.6),
    bloodthirst: (t) => at(0.6, 14, 16, WEAPON.sword(), 30) + drop(24, 21, 0.4, '#d2342a', '#5a0f0a') + heart(9, 25, 0.26, '#ff6a6a', '#5a0f0a'),
    last_stand: (t) => dot(16, 16, 11.4, t.glow, 'none', 0, ) + heart(16, 16.6, 0.6, '#ff6a6a', '#5a0f0a') +
      line('M16 2.6 V7 M16 25 V29.4 M2.6 16 H7 M25 16 H29.4', '#ffffff', 1.3, ' opacity="0.8"'),
    piercing_arrow: (t) => arrow(4, 28, 28, 4, '#c99a5c', '#cdd2da', t.d) + dot(12, 20, 3.4, 'none', t.glow, 1.2) + dot(20, 12, 3.4, 'none', t.glow, 1.2),
    slug_shot: (t) => at(0.56, 10, 20, WEAPON.gun(), 45) + dot(23, 9, 3.2, '#3b3d42', '#111', 1) + line('M14 18 L20.6 11.4', t.glow, 1.4),
    dagger_flurry: (t) => [-24, 0, 24].map((a) => at(0.55, 16 + a * 0.22, 16, WEAPON.dagger(), 45 + a)).join('') + line('M5 27 H27', t.glow, 1.2),
    rain_of_arrows: (t) => [8, 14, 20, 26].map((x, i) => arrow(x - 3, 3 + i * 1.4, x, 22 + (i % 2) * 2, '#c99a5c', '#cdd2da', t.d)).join('') +
      line('M4 28.4 H28', t.glow, 1.2),
    shadow_strike: (t) => at(0.62, 21, 13, WEAPON.dagger(), 90) + line('M3 18 H14 M5 22 H15 M7 14 H14', t.glow, 1.2, ' opacity="0.8"'),
    kill_shot: (t) => dot(17.4, 14.6, 8.4, 'none', t.ink, 1.3) + line('M17.4 3.6 V7.6 M17.4 21.6 V25.6 M6.4 14.6 H10.4 M24.4 14.6 H28.4', t.ink, 1.2) +
      dot(17.4, 14.6, 3, '#d2342a', '#5a0f0a', 0.8) + arrow(4.4, 27.6, 15.6, 16.4, '#c99a5c', '#cdd2da', t.d),
    pinning_shot: (t) => arrow(4, 6, 20, 22, '#c99a5c', '#cdd2da', t.d) + line('M12 26 H28 M16 22.6 L20 26 L24 22.6', t.glow, 1.4),
    thorn_trap: (t) => [0, 60, 120, 180, 240, 300].map((a) => at(1, 16, 16, path('M16 3.6 L18 10 H14 Z', '#c9b48a', t.d, 0.8), a)).join('') +
      dot(16, 16, 4.4, '#6a5140', t.d, 1),
    siphon_shot: (t) => arrow(5, 26, 24, 7, '#c99a5c', '#cdd2da', t.d) + heart(9, 9, 0.3, '#ff6a6a', '#5a0f0a') + line('M12 12 Q16 18 22 20', t.glow, 1, ' stroke-dasharray="1.6 1.6"'),
    static_field: (t) => ringOf(11, t, 1.4) + bolt('M17 6 L12 15 H16 L13 26 L21 13 H17 L20 6 Z', '#fff6b8', '#8a7a2c'),
    ring_of_fire: (t) => ringOf(11, t, 2.4) + dot(16, 16, 11, 'none', '#ffd27a', 0.8) +
      [0, 72, 144, 216, 288].map((a) => at(1, 16, 16, path('M16 2.6 Q19 6 16 8.6 Q13 6 16 2.6 Z', '#f6a33a', 'none', 0), a)).join(''),
    obliterate: (t) => dot(16, 16, 9, '#5a6bd8', t.d, 1) + dot(16, 16, 5, '#e6ecff') + spark4(16, 16, 13, t.glow) + dot(16, 16, 2.4, '#ffffff'),
    frost_nova: (t) => ringOf(11, t, 1.4) + [0, 60, 120].map((a) => at(1, 16, 16, line('M16 5 V27 M13 8 L16 11 L19 8 M13 24 L16 21 L19 24', '#e6f8ff', 1.3), a)).join(''),
    arcane_ward: (t) => ringOf(12, t, 1.2) + shield(16, 16, 0.62, '#7fd6e6', t.d) + spark4(16, 15, 3.6, '#ffffff'),
    drain_life: (t) => dot(9, 9, 4.6, '#7a2a6a', t.d, 1) + heart(23, 23, 0.34, '#ff6a6a', '#5a0f0a') +
      line('M12 12 Q14 22 20 21', t.glow, 1.4, ' stroke-dasharray="2 1.4"') + arrowHead(20.4, 21, 100, t.glow, t.d),
    whirlwind: (t) => at(0.62, 16, 16.4, WEAPON.sword()) +
      line('M6.4 18.6 A10 10 0 0 1 21.6 7.6', t.glow, 1.8) + arrowHead(22, 7.8, 70, t.glow, t.d) +
      line('M25.6 13.4 A10 10 0 0 1 10.4 24.4', t.glow, 1.8) + arrowHead(10, 24.2, 250, t.glow, t.d),
    earthshaker: (t) => at(0.66, 15.4, 12.6, WEAPON.hammer(), 205) +
      line('M4.4 25.6 H27.6', t.d, 2.6) + line('M4.4 25.6 H27.6', '#a88a62', 1.4) +
      line('M16 25.6 L14.2 29 M11.4 25.6 L8.6 28.8 M20.6 25.6 L23.4 28.8', t.glow, 1.1) +
      line('M7 21 L4.6 18.6 M25 21 L27.4 18.6 M10 19.4 L9 16.8 M22 19.4 L23 16.8', t.ink, 1),
    shockwave: (t) => at(0.6, 16, 16, WEAPON.mace()) +
      line('M7.2 10.6 Q3.8 16 7.2 21.4 M24.8 10.6 Q28.2 16 24.8 21.4', t.glow, 1.6) +
      line('M10 12.6 Q8.2 16 10 19.4 M22 12.6 Q23.8 16 22 19.4', t.ink, 1.1),
    cleave: (t) => path('M4.6 23.4 Q15 2.6 27.6 18.6 Q15.6 9.6 4.6 23.4 Z', t.glow, 'none', 0, ' opacity="0.85"') + at(0.62, 17, 17.4, WEAPON.axe()),
    fan_of_blades: (t) => [-40, 0, 40].map((a) => at(0.62, 16 + Math.sin(a * Math.PI / 180) * 6, 18.4 - Math.cos(a * Math.PI / 180) * 6, WEAPON.dagger(), a - 45)).join('') +
      line('M5.4 27.4 Q16 21.4 26.6 27.4', t.glow, 1.4),
    spear_sweep: (t) => line('M4.6 22.6 A12.4 12.4 0 0 1 27.4 22.6', t.glow, 2.2) + line('M8 25.6 A9 9 0 0 1 24 25.6', t.ink, 1, ' opacity="0.7"') +
      at(0.86, 16, 16, WEAPON.spear(), 50),
    execute: (t) => at(0.7, 16, 13.4, WEAPON.sword(), 135) +
      line('M16 24.4 L12.6 27.8 M16 24.4 L19.4 27.8 M16 24.4 V29', t.glow, 1.3) + path('M23.6 18 Q25.6 21.6 23.6 22.6 Q21.6 21.6 23.6 18 Z', '#d2342a', '#5a0f0a', 0.7),
    volley: (t) => arrow(6.6, 26.4, 13.6, 5.4, '#c99a5c', '#cdd2da', t.d) + arrow(6.6, 26.4, 21.4, 8.4, '#c99a5c', '#cdd2da', t.d) +
      arrow(6.6, 26.4, 26.4, 16.4, '#c99a5c', '#cdd2da', t.d),
    bolt_spray: (t) => [[14.6, 6.4], [21.6, 9.6], [26, 16.6]].map(([x, y]) => arrow(8.6 + (x - 8.6) * 0.35, 24 + (y - 24) * 0.35, x, y, '#8a8f99', '#cdd2da', t.d)).join('') +
      at(0.5, 9.6, 23.4, WEAPON.crossbow(), 45),
    scatter_blast: (t) => path('M13.6 14.4 L28.6 7.4 V24.6 Z', t.glow, 'none', 0, ' opacity="0.5"') +
      [[19, 12.6], [23.4, 10.6], [26.6, 13.6], [21.4, 16.2], [25.6, 18.6], [19.6, 19.6], [24.6, 22.4]].map(([x, y]) => dot(x, y, 1.2, '#2b2d31', t.ink, 0.6)).join('') +
      at(0.62, 9, 17.6, WEAPON.gun(), 0),
    aimed_shot: (t) => dot(17.4, 14.6, 8.4, 'none', t.ink, 1.3) + dot(17.4, 14.6, 4.4, 'none', t.glow, 1.1) +
      line('M17.4 3.6 V7.6 M17.4 21.6 V25.6 M6.4 14.6 H10.4 M24.4 14.6 H28.4', t.ink, 1.2) + arrow(4.4, 27.6, 17.4, 14.6, '#c99a5c', '#cdd2da', t.d),
    chain_lightning: (t) => bolt('M5 7.4 L12.4 14 L10 15.6 L16.6 20.4 L14.4 21.6 L23.4 27.4 L17.6 19.4 L19.6 18.4 L13.4 12.6 L15.4 11.4 Z', '#bfe6ff', '#2c6a8a') +
      bolt('M15.4 11.4 L23.4 6.6 L21.6 9.6 L27.4 8.4', 'none', '#bfe6ff', 1.4) + dot(5, 7.4, 1.8, t.glow) + dot(23.4, 27.4, 1.8, t.glow) + dot(27.4, 8.4, 1.6, t.glow),
    fireball: (t) => path('M4.4 27.6 Q9.6 17.4 14.4 14.6 Q12.4 20.4 14.6 22.6 Q8.6 23.4 4.4 27.6 Z', '#f2a646', 'none', 0, ' opacity="0.85"') +
      path('M7.4 24.6 Q12 19.6 15.4 18.4', 'none', '#ffd27a', 1.2) + dot(19.6, 12.4, 7.2, '#e8642a', '#7a2a0c', 1) + dot(19.2, 12.8, 4.6, '#f6a33a') +
      dot(18.4, 13.6, 2.4, '#fff0b8') + path('M19.6 5.2 Q23.6 6.6 24.6 9.6 Q22.4 7.6 19.6 7.4 Z', '#ffd27a', 'none', 0),
    lightning_strike: (t) => path('M7.4 11.4 Q6 6.4 11.4 6.4 Q12.6 2.6 17.4 3.4 Q21.6 2.4 23 6.6 Q27.6 6.6 26.6 11 Q26 12.6 23.4 12.6 H9.6 Q7.6 12.6 7.4 11.4 Z', '#5d6280', '#22253c') +
      bolt('M15.6 12.6 L12.4 20 L15.6 20 L13 28.6 L20.4 17.6 L17 17.6 L19.4 12.6 Z', '#fff6b8', '#8a7a2c') + line('M8.4 28.6 H23.6', t.glow, 1, ' opacity="0.7"'),
    meteor: (t) => path('M27.6 4.4 Q20.6 9 14.6 14.4 Q20.4 13.4 23.6 15 Q22.4 9.6 27.6 4.4 Z', '#f2a646', 'none', 0, ' opacity="0.9"') +
      path('M24.4 6.4 Q19 10.6 15.4 14.6', 'none', '#ffd27a', 1.2) +
      path('M8.4 15.6 L13.6 13.4 L18.4 16.6 L18.6 22 L14 26 L8.6 24.6 L6.2 19.6 Z', '#6a5a4c', '#2a2018') + line('M9.6 18.6 L13 17.4 M12.6 22.4 L15.6 20.4', '#2a2018', 0.8) +
      line('M8.6 17 L12.4 15', '#ffb86a', 1, ' opacity="0.8"'),
  };
  const PASSIVE = {
    melee_heavy: (t) => at(0.78, 15.4, 16.6, ARMOUR.gloves('steel', SET.steel)) + path('M23.6 4.4 L27.4 8.6 H25 V12 H22.2 V8.6 H19.8 Z', t.glow, t.d, 0.7),
    melee_arcs: (t) => line('M7.4 21.6 A10 10 0 1 1 22.4 24.4', t.glow, 2.2) + arrowHead(22.6, 24.2, 120, t.glow, t.d) +
      line('M16 11.4 V20.6 M11.4 16 H20.6', t.ink, 2),
    melee_edge: (t) => at(0.82, 16, 16, WEAPON.sword()) + path('M22.2 6.2 L23.4 9.6 L26.8 10.8 L23.4 12 L22.2 15.4 L21 12 L17.6 10.8 L21 9.6 Z', '#ffffff', t.glow, 0.6),
    ranged_steady: (t) => at(0.74, 14.4, 16, WEAPON.bow()) + line('M22.6 11.6 L25.4 16 L22.6 20.4 M25.6 11.6 L28.4 16 L25.6 20.4', t.glow, 1.3),
    ranged_quick: (t) => [8.6, 15.4, 22.2].map((y) => arrow(5.6, y + 4, 21, y - 3.4, '#c99a5c', '#cdd2da', t.d)).join('') +
      line('M24.4 6 H28.4 M25.6 9.4 H28.6', t.glow, 1, ' opacity="0.8"'),
    ranged_marksman: (t) => dot(15, 17, 10, '#e9e2cf', t.d, 1) + dot(15, 17, 6.8, '#c8483a', t.d, 0.8) + dot(15, 17, 3.6, '#e9e2cf', t.d, 0.8) +
      dot(15, 17, 1.2, '#c8483a') + arrow(28.4, 4.4, 15.6, 16.4, '#c99a5c', '#cdd2da', t.d),
    magic_focus: (t) => line('M16 2.8 V7 M16 25 V29.2 M2.8 16 H7 M25 16 H29.2 M6.6 6.6 L9.6 9.6 M22.4 22.4 L25.4 25.4 M25.4 6.6 L22.4 9.6 M9.6 22.4 L6.6 25.4', t.glow, 1.1, ' opacity="0.8"') +
      dot(16, 16, 7.4, '#5a7ae0', '#1a2466', 1.1) + dot(16, 16, 4.6, '#9fc0ff') + dot(14.4, 14, 1.6, '#ffffff'),
    magic_overflow: (t) => line('M16 16.4 Q16 13.4 18.6 14 Q21.6 15 20.6 18.4 Q19 22.6 14.4 21.6 Q9 20.2 9.6 14.6 Q10.6 8.4 17 8 Q24.6 8 25.6 15.6', t.glow, 1.8) +
      arrowHead(25.4, 16.2, 175, t.glow, t.d) + dot(8, 24.6, 1.3, t.ink) + dot(24.6, 25.4, 1, t.ink) + dot(6.6, 8.4, 1, t.ink),
    magic_cataclysm: (t) => path('M16 2.6 L18.8 11 L27.4 8.4 L21.4 15 L29 19.6 L20 19.6 L21.4 28.4 L16 21.6 L10.6 28.4 L12 19.6 L3 19.6 L10.6 15 L4.6 8.4 L13.2 11 Z', '#f2a646', '#7a2a0c', 1) +
      dot(16, 16.2, 3.8, '#fff0b8', '#e8642a', 0.8),
  };
  const TREE = {
    melee: (t) => at(0.78, 16, 16, WEAPON.sword()) + `<g transform="translate(32 0) scale(-1 1)">${at(0.78, 16, 16, WEAPON.sword())}</g>`,
    ranged: (t) => at(0.82, 15, 16, WEAPON.bow()),
    magic: (t) => path('M16 3 L18.4 13.6 L29 16 L18.4 18.4 L16 29 L13.6 18.4 L3 16 L13.6 13.6 Z', t.ink, t.d, 0.9) + dot(16, 16, 2.6, t.glow) +
      path('M24.4 4.6 L25.2 7 L27.6 7.8 L25.2 8.6 L24.4 11 L23.6 8.6 L21.2 7.8 L23.6 7 Z', t.glow, 'none', 0) +
      path('M7.6 21.4 L8.2 23.2 L10 23.8 L8.2 24.4 L7.6 26.2 L7 24.4 L5.2 23.8 L7 23.2 Z', t.glow, 'none', 0),
  };
  // round 21: the six trees' own pictures (the damage trees keep the path's)
  Object.assign(TREE, {
    berserker: TREE.melee, sharpshooter: TREE.ranged, stormcaller: TREE.magic,
    bulwark: (t) => shield(16, 16, 0.86, '#9aa0a8', t.d) + line('M16 9 V23 M10 14 H22', t.glow, 1.6),
    warden: (t) => path('M16 4 Q27 10 24 22 Q16 28 8 22 Q5 10 16 4 Z', '#6a9a4a', t.d, 1.1) + line('M16 7 V25 M16 13 L21 10 M16 18 L11 15', '#2a4a1e', 1) +
      arrow(5, 27, 13, 19, '#c99a5c', '#cdd2da', t.d),
    spellward: (t) => dot(16, 16, 11.6, 'none', t.glow, 1.2) + dot(16, 16, 7.6, 'none', t.ink, 0.9) +
      [0, 90, 180, 270].map((a) => at(1, 16, 16, path('M16 3.6 L17.4 6.6 H14.6 Z', t.glow, 'none', 0), a)).join('') + spark4(16, 16, 4.6, '#ffffff'),
  });
  // a passive's picture by what it does (round 21: the many new ones), unless it has its own (PASSIVE)
  function passiveBody(talent, t) {
    if (PASSIVE[talent.id]) return PASSIVE[talent.id](t);
    return passiveDrawn(talent, t) + passivePips(talent, t);
  }
  // pips in the corner, one for each place down its tree it stands in its row of four, so no two look alike
  function passivePips(talent, t) {
    const T = C.DATA.talents, tree = Object.keys(T.trees).find((k) => T.trees[k].talents.includes(talent));
    const i = tree ? T.trees[tree].talents.indexOf(talent) : 0;
    return Array.from({ length: (i % 4) + 1 }, (_, k) => dot(5.4 + k * 3.2, 27, 1.1, t.ink)).join('') + (i >= 4 ? line('M4.6 29.6 H' + (5 + Math.floor(i / 4) * 4), t.glow, 1) : '');
  }
  function passiveDrawn(talent, t) {
    const e = talent.effects || {};
    const up = arrowHead(25.4, 7.4, 0, t.glow, t.d) + line('M25.4 9 V14', t.glow, 1.4);
    if (e.boost) {
      const T = C.DATA.talents, tree = Object.keys(T.trees).find((k) => T.trees[k].talents.includes(talent));
      const abil = tree && T.trees[tree].talents.filter((x) => x.kind !== 'passive')[e.boost.ability - 1];
      const form = abil && Object.values(abil.forms)[0];
      return at(0.72, 14, 17, ABILITY[form] ? ABILITY[form](t) : TREE.melee(t)) + (e.boost.refund ? line('M20 26 A6 6 0 1 0 26 20', t.glow, 1.6) + arrowHead(26, 20, 0, t.glow, t.d) : up);
    }
    if (e.health) return heart(16, 17, 0.72, '#ff6a6a', '#5a0f0a') + up;
    if (e.taken) return shield(16, 16, 0.78, '#9aa0a8', t.d);
    if (e.lifesteal) return drop(12, 15, 0.56, '#d2342a', '#5a0f0a') + heart(22, 22, 0.32, '#ff6a6a', '#5a0f0a');
    if (e.crit) return spark4(16, 16, 11, t.glow) + spark4(16, 16, 5.4, '#ffffff');
    if (e.rate) return line('M7 9 L14 16 L7 23 M15 9 L22 16 L15 23', t.glow, 2.2) + line('M23 9 L28 16 L23 23', t.ink, 1.2, ' opacity="0.7"');
    // more damage: the tree's own weapon with an arrow up
    const T = C.DATA.talents, tree = Object.keys(T.trees).find((k) => T.trees[k].talents.includes(talent));
    return at(0.72, 13.4, 17.6, (TREE[tree] || TREE.melee)(t)) + up;
  }
  const treeOfAbility = (id) => {
    if (id === 'r42_heelshot') return 'sharpshooter';
    if (id === 'r42_force') return 'stormcaller';
    const T = C.DATA.talents;
    for (const [tid, tr] of Object.entries(T ? T.trees : {})) for (const tal of tr.talents) if (tal.forms && Object.values(tal.forms).includes(id)) return tid;
    return C.DATA.specials && C.DATA.specials[id] && /bolt|volley|scatter|shot/.test(id) ? 'ranged' : /lightning|fire|meteor/.test(id) ? 'magic' : 'melee';
  };
  // An ability's icon (an id from combat_data "specials": whirlwind, execute, meteor, ...).
  function abilityIcon(id, cls) {
    const tree = treeOfAbility(id), t = tileOf(tree);
    return wrap(tile(t) + (ABILITY[id] ? ABILITY[id](t) : (TREE[tree] || TREE.melee)(t)), cls);
  }
  // A talent's icon: an ability talent shows its ability with `weaponId` (or the tree's first weapon).
  function talentIcon(talent, tree, weaponId, cls) {
    const t = tileOf(tree);
    if (talent.kind !== 'passive' && talent.forms) {
      const form = talent.forms[weaponId] || Object.values(talent.forms)[0];
      return wrap(tile(t) + (ABILITY[form] ? ABILITY[form](t) : (TREE[tree] || TREE.melee)(t)), cls);
    }
    return wrap(tile(t) + passiveBody(talent, t), cls);
  }
  // A tree's own icon (the Talents card's tabs).
  function treeIcon(tree, cls) { const t = tileOf(tree); return wrap(tile(t) + (TREE[tree] || TREE.melee)(t), cls); }

  // ---------------------------------------------------------------- the boss bar, stats, quests (2026-10-26)
  const MECH = {
    shell: () => path('M16 3.4 L26.4 7.6 V15.4 Q26.4 23.6 16 28.6 Q5.6 23.6 5.6 15.4 V7.6 Z', '#9aa0a8', '#2b2d31', 1.4) + path('M16 7 L22.6 9.6 V15.2 Q22.6 20.8 16 24.4 Q9.4 20.8 9.4 15.2 V9.6 Z', '#c5c9d1', 'none', 0),
    open: () => path('M15 3.6 L5.6 7.6 V15.4 Q5.6 23.6 14.4 28.2 L12.6 21 L16.4 16.6 L13 11.4 Z', '#9aa0a8', '#2b2d31', 1.3) +
      path('M18.4 3.8 L26.4 7.6 V15.4 Q26.4 23.4 18.4 27.6 L20.6 21.6 L17.6 16.8 L20.6 11.6 Z', '#9aa0a8', '#2b2d31', 1.3) + line('M16.8 4 L16.4 28', '#ffb03a', 1.4),
    bristle: () => dot(16, 16, 6.6, '#6a5140', '#2e2016', 1.2) +
      [0, 45, 90, 135, 180, 225, 270, 315].map((a) => at(1, 16, 16, path('M16 4 L17.8 9.6 H14.2 Z', '#c9b48a', '#2e2016', 0.7), a)).join(''),
    under: () => path('M3.6 24.4 Q9 16.4 16 16.4 Q23 16.4 28.4 24.4 Z', '#a88a62', '#4a3412', 1.2) + line('M16 3.6 V12.4', '#ffd27a', 2) +
      path('M11.6 9.6 L16 14.4 L20.4 9.6', 'none', '#ffd27a', 2) + line('M7.6 27.6 H24.4', '#4a3412', 1),
    stunned: () => [[16, 6.6], [25.4, 17.6], [7.4, 18.4]].map(([x, y]) => path(`M${x} ${y - 4.4} L${x + 1.3} ${y - 1.3} L${x + 4.4} ${y} L${x + 1.3} ${y + 1.3} L${x} ${y + 4.4} L${x - 1.3} ${y + 1.3} L${x - 4.4} ${y} L${x - 1.3} ${y - 1.3} Z`, '#ffe27a', '#6a4a0c', 0.8)).join('') +
      line('M8 25.4 Q16 30 24 25.4', '#ffe27a', 1.2, ' opacity="0.7"'),
    guard: () => line('M6 4 L26 28 M26 4 L6 28', '#b88a3e', 1.8) + path('M16 7.4 L23.4 10.4 V16 Q23.4 22 16 25.6 Q8.6 22 8.6 16 V10.4 Z', '#7c7f86', '#2b2d31', 1.3) +
      line('M12.4 13.6 L16 16.6 L19.6 13.6', '#d6a24c', 1.4),
    // round 13: warded by its pylons; up in the air
    ward: () => dot(16, 16, 11.6, 'none', '#8fd8ff', 1.4) + dot(16, 16, 8.6, 'none', '#8fd8ff', 0.8) +
      path('M16 5.6 L20 12.6 L18.6 25.6 H13.4 L12 12.6 Z', '#9fe6f4', '#1f5d7a', 1) + line('M16 6.6 V25', '#ffffff', 0.6, ' opacity="0.7"'),
    aloft: () => path('M16 13 Q10.4 6.4 3.4 9.6 Q8.6 11.4 9.6 15.6 Q12.6 13.6 16 16.4 Q19.4 13.6 22.4 15.6 Q23.4 11.4 28.6 9.6 Q21.6 6.4 16 13 Z', '#9aa6be', '#2b3448', 1.1) +
      path('M11.4 23.4 L16 18.6 L20.6 23.4', 'none', '#ffd27a', 1.8) + path('M11.4 28 L16 23.2 L20.6 28', 'none', '#ffd27a', 1.4),
    // round 38: a raised shield (hit it from behind: the arrow round it); mending (a green drop and its plus); a grip
    // that drains you (a dark chain); vanished (a puff of smoke)
    shield: () => path('M16 3.4 L25.6 7 V14.6 Q25.6 23.2 16 28 Q6.4 23.2 6.4 14.6 V7 Z', '#8fa6c8', '#1f2b3d', 1.4) +
      path('M16 7.6 L21.8 9.8 V14.8 Q21.8 20 16 23.4 Z', '#c8d8f0', 'none', 0) + path('M27.4 22 Q29.6 27.6 23.6 29.4', 'none', '#ffd27a', 1.6) + path('M22.6 27.4 L23.6 29.4 L25.8 28.6', 'none', '#ffd27a', 1.4),
    mend: () => path('M16 3.6 Q24.4 13.6 24.4 19.2 Q24.4 27.6 16 27.6 Q7.6 27.6 7.6 19.2 Q7.6 13.6 16 3.6 Z', '#5ed47a', '#174a24', 1.4) +
      line('M16 14.4 V23.4 M11.5 18.9 H20.5', '#eaffef', 2.2),
    tether: () => [[9, 23], [16, 16], [23, 9]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5.2" ry="3" transform="rotate(-45 ${x} ${y})" fill="none" stroke="#b78cff" stroke-width="2.2"/>`).join('') +
      dot(6, 26, 2.4, '#ff6b5a', '#5a1410', 0.8),
    vanish: () => dot(11, 18, 6, '#7a6a94', '#2e2440', 1) + dot(20, 15, 7, '#8e7eaa', '#2e2440', 1) + dot(17, 22, 5.6, '#6a5a84', '#2e2440', 1) +
      line('M22 25.6 L27 29', '#ffd27a', 1.4) + line('M24.8 21.6 L29.4 22.6', '#ffd27a', 1.4),
  };
  function mechanicIcon(kind, cls) { return MECH[kind] ? wrap(MECH[kind](), 'mech' + (cls ? ' ' + cls : '')) : ''; }
  // Phase n of a boss fight's `of` (2, or 3 for the raid's last): a mark for each, the reached ones lit.
  function phaseIcon(n, cls, of = 2) {
    const w = of > 2 ? 4.4 : 6, xs = of > 2 ? [6, 16, 26] : [10, 22];
    const pip = (x, on) => path(`M${x} 8.6 L${x + w} 16 L${x} 23.4 L${x - w} 16 Z`, on ? '#ff8a4a' : 'none', on ? '#5a1c08' : '#ff8a4a', 1.4);
    return n ? wrap(xs.map((x, i) => pip(x, n >= i + 1)).join(''), 'phase' + (cls ? ' ' + cls : '')) : '';
  }
  const STAT = {
    // a flexed arm: upper arm along the bottom, forearm up, the fist at the top
    str: () => path('M3.6 27.6 V20.4 Q9.6 17 14.4 19 Q15.4 14.6 18.6 11.6 L17.6 8.4 Q18 4.4 22.4 4.4 Q27 4.6 27.2 8.6 Q27.2 12 24 12.8 L23.8 17 Q25.4 23.4 20.4 26.4 Q16.4 28.4 11.6 27.6 Z', '#d9a36a', '#4a2a12') +
      line('M14.4 19 Q17.6 18.4 19.6 21.4', '#4a2a12', 0.9) + line('M20 8.6 H25 M20.4 10.6 H24.6', '#4a2a12', 0.7) + line('M6 21.4 Q10 19.6 13 20.4', '#f3cfa0', 0.9, ' opacity="0.8"'),
    agi: () => path('M24.6 4.4 Q11.6 7.4 8.6 22.6 L6.4 27.6 L9.6 24.6 Q24.4 21.6 24.6 4.4 Z', '#cfe3d4', '#2a4a36') + line('M23 6.6 L9 24.6', '#2a4a36', 0.9) +
      line('M20.4 11 L15.4 11.6 M22 14.6 L13.4 15.6 M20.6 18.6 L11.4 19.4', '#2a4a36', 0.7, ' opacity="0.7"'),
    int: () => path('M4.4 8.4 Q10 6.4 16 9.4 V27 Q10 24.4 4.4 26.4 Z', '#e9e2cf', '#3a3424') + path('M27.6 8.4 Q22 6.4 16 9.4 V27 Q22 24.4 27.6 26.4 Z', '#d9d0b8', '#3a3424') +
      line('M7 12.6 Q10.4 11.6 13.6 13 M7 16.4 Q10.4 15.4 13.6 16.8 M18.4 13 Q21.6 11.6 25 12.6 M18.4 16.8 Q21.6 15.4 25 16.4', '#8a7f62', 0.8) +
      path('M16 1.6 L17.4 4.6 L20.4 6 L17.4 7.4 L16 10.4 L14.6 7.4 L11.6 6 L14.6 4.6 Z', '#8fd4ff', '#2c6a8a', 0.6),
  };
  function statIcon(stat, cls) { return STAT[stat] ? wrap(STAT[stat](), cls) : ''; }
  // What a quest asks: defeat, reach, clear (a dungeon) or talk; `main` marks the story.
  const GOAL = {
    defeat: () => at(0.8, 16, 16, WEAPON.sword()) + `<g transform="translate(32 0) scale(-1 1)">${at(0.8, 16, 16, WEAPON.dagger())}</g>`,
    reach: () => path('M16 29 Q7 18.6 7 12.4 Q7 3.6 16 3.6 Q25 3.6 25 12.4 Q25 18.6 16 29 Z', '#d6a24c', '#4a3412') + dot(16, 12.4, 3.6, '#fff3d6', '#4a3412', 1),
    clear: () => path('M5 28 V14 Q5 4.4 16 4.4 Q27 4.4 27 14 V28 Z', '#7c7568', '#2b2721') + path('M10 28 V15.6 Q10 9.6 16 9.6 Q22 9.6 22 15.6 V28 Z', '#1d1a16', '#2b2721', 0.9) +
      dot(16, 19.4, 3, '#e9e2cf') + dot(14.8, 19, 0.8, '#1d1a16') + dot(17.2, 19, 0.8, '#1d1a16') + line('M14.8 22.6 H17.2', '#e9e2cf', 1.2),
    talk: () => path('M5 7 Q5 4.4 7.6 4.4 H24.4 Q27 4.4 27 7 V18.4 Q27 21 24.4 21 H14 L8.6 26.6 V21 H7.6 Q5 21 5 18.4 Z', '#e9e2cf', '#3a3424') +
      dot(11, 12.8, 1.4, '#3a3424') + dot(16, 12.8, 1.4, '#3a3424') + dot(21, 12.8, 1.4, '#3a3424'),
    // (round 18) find something: a hand over a bundle; bring someone: two figures; bring things: a basket
    find: () => path('M8 26 Q6 18 11 15 H21 Q26 18 24 26 Z', '#c99a5a', '#4a3412') + path('M12 15 Q16 9 20 15', 'none', '#4a3412', 1.4) + dot(16, 8, 3.4, '#ffd27a', '#6a4a0c', 1),
    escort: () => dot(11, 8, 3.2, '#e9e2cf', '#3a3424', 1) + path('M6 27 V18 Q6 13 11 13 Q16 13 16 18 V27 Z', '#9fb4c8', '#3a3424') +
      dot(21.5, 10, 2.8, '#e9e2cf', '#3a3424', 1) + path('M17 27 V19.6 Q17 15 21.5 15 Q26 15 26 19.6 V27 Z', '#c8a46a', '#3a3424'),
    bring: () => path('M6 13 H26 L23.6 27 H8.4 Z', '#b98a52', '#4a3412') + path('M9 13 Q16 3 23 13', 'none', '#4a3412', 1.6) + line('M8 18 H24 M8.6 22.4 H23.4', '#4a3412', 1),
    // (round 36) defend a place: a shield; hold a spot: a banner over its ring; chase a thief: a bag on the run; rescue:
    // a broken chain; a Rift Trial: the rift's ring
    defend: () => path('M16 3.6 L26.4 7.4 V15 Q26.4 24 16 28.6 Q5.6 24 5.6 15 V7.4 Z', '#9fb4c8', '#26323e') + path('M16 7.2 L22.6 9.6 V15 Q22.6 21.4 16 24.6 Z', '#c8d6e2', 'none', 0),
    hold: () => path('M4.6 25.4 Q16 20.6 27.4 25.4 Q16 30.2 4.6 25.4 Z', '#e8b452', '#5a3a0c', 1.1) + line('M11 25 V4.6', '#4a3412', 2.2) +
      path('M11.6 5 H24.6 L21.4 9.4 L24.6 13.8 H11.6 Z', '#c8483a', '#4a1a12', 1),
    chase: () => line('M3.6 11 H10.4 M2.6 16 H9.4 M3.6 21 H10.4', '#7a6a52', 1.6) + path('M12 26.6 Q10 18 14.6 14.6 L13.4 10.6 Q19 8.4 24.6 10.6 L23.4 14.6 Q28 18 26 26.6 Z', '#c2a170', '#4a3412') +
      line('M14.4 12.2 Q19 13.6 23.6 12.2', '#4a3412', 1.1) + dot(19, 20.4, 2.2, '#ffd27a', '#6a4a0c', 0.9),
    rescue: () => path('M3.8 18.6 a5.4 5.4 0 0 1 9.6 -4.6 l1.2 2.2', 'none', '#5a6470', 3) + path('M28.2 13.4 a5.4 5.4 0 0 1 -9.6 4.6 l-1.2 -2.2', 'none', '#5a6470', 3) +
      line('M15.6 6 L14.4 10.4 M19.4 7.4 L17.4 11 M12.4 21.6 L14.4 25.6', '#ffd27a', 1.5),
    trial: () => dot(16, 16, 11, '#3a1460', '#c89cff', 2.2) + dot(16, 16, 6.4, '#9a5cff', 'none', 0) + dot(16, 16, 2.6, '#f0e2ff', 'none', 0),
    main: () => path('M16 3 L19.6 11.4 L28.6 12 L21.6 17.8 L23.8 26.6 L16 21.8 L8.2 26.6 L10.4 17.8 L3.4 12 L12.4 11.4 Z', '#ffd27a', '#6a4a0c', 1.1),
  };
  function goalIcon(kind, cls) { return GOAL[kind] ? wrap(GOAL[kind](), cls) : ''; }
  // Round 21b: the two bags (the bag window's tabs) and the toolseller's bigger bag.
  const satchel = (fill, dark) => path('M5 13 Q5 10.4 7.6 10.4 H24.4 Q27 10.4 27 13 V25.4 Q27 28 24.4 28 H7.6 Q5 28 5 25.4 Z', fill, dark) +
    path('M11 10.4 Q11 4.6 16 4.6 Q21 4.6 21 10.4', 'none', dark, 1.6) +
    path('M5.4 12.4 Q16 20 26.6 12.4 V15.6 Q16 22.4 5.4 15.6 Z', '#00000022', 'none', 0) +
    path('M13.6 16.6 H18.4 V21 H13.6 Z', '#d6b25a', '#4a3412', 0.9);
  const BAG = {
    bag: () => satchel('#9a6a3a', '#3a2412'),
    mats: () => path('M8 28 Q4.4 26 5.6 19 Q6.8 12.6 11.4 10.4 L10 6.6 Q16 4.4 22 6.6 L20.6 10.4 Q25.2 12.6 26.4 19 Q27.6 26 24 28 Z', '#c2a170', '#4a3412') +
      line('M10.6 8.4 Q16 10 21.4 8.4', '#4a3412', 1.2) + line('M11 19.6 L21 15.4', '#4a2c14', 3.2) + line('M11 19.6 L21 15.4', '#a0703c', 1.8) +
      dot(14.6, 23.2, 2.2, '#8a9096', '#2c3438', 0.9) + dot(19.4, 23.6, 1.8, '#c98a4a', '#5a3412', 0.9),
    big_bag: () => satchel('#7a4f2a', '#2a180a') + dot(25, 7, 5, '#ffd27a', '#6a4a0c', 1) + line('M25 4.4 V9.6 M22.4 7 H27.6', '#6a4a0c', 1.6),
  };
  function bagIcon(kind, cls) { return BAG[kind] ? wrap(BAG[kind](), cls) : ''; }

  // Round 42: the page's own buttons, as painted things.
  const UI = {
    menu: () => path('M13.6 3.4 H18.4 L19.2 7 L22.4 8.6 L25.6 6.6 L28.6 10.2 L26.4 13.2 L27.2 16.6 L30 18.6 L28 23 L24.4 22.6 L21.8 25 L21.8 28.6 H17 L15.6 25.4 L12 25 L9 27.4 L5.2 24.4 L6.4 21 L4.6 17.8 L1.8 16 L3.4 11.4 L7 11.4 L9.4 8.4 L9.2 5 Z', '#9aa7c4', '#2a3350', 1.2) + dot(16, 16, 5.4, '#2a3350') + dot(16, 16, 3.4, '#f2b547', '#7b4516', 1),
    person: () => path('M6.4 14.6 Q6.4 4.4 16 4.4 Q25.6 4.4 25.6 14.6 V22.6 L20.4 28 H11.6 L6.4 22.6 Z', '#a9b4cc', '#2a3350', 1.3) + path('M8 13 H24 V17.2 H18 V25.6 H14 V17.2 H8 Z', '#1a2138') + path('M14.4 1.8 H17.6 V12.4 H14.4 Z', '#e8553a', '#6a1a10', 1) + path('M6.4 11.6 H25.6 V13.4 H6.4 Z', '#f2b547'),
    talents: () => path('M4 7.6 L15 5.2 V26.4 L4 28 Z', '#7a4fd0', '#2b1560', 1.2) + path('M28 7.6 L17 5.2 V26.4 L28 28 Z', '#8f63e6', '#2b1560', 1.2) + path('M15 5.2 H17 V27.6 H15 Z', '#4b2a94') + path('M16 8.4 L18.6 13.6 L24.2 14.4 L20.2 18.4 L21.2 24 L16 21.4 L10.8 24 L11.8 18.4 L7.8 14.4 L13.4 13.6 Z', '#ffd257', '#8a4d0c', 1),
    map: () => path('M3.4 8 L11.6 5 L20.4 8 L28.6 5 V24.6 L20.4 27.6 L11.6 24.6 L3.4 27.6 Z', '#f1dfae', '#6a4a1c', 1.2) + path('M11.6 5 L20.4 8 V27.6 L11.6 24.6 Z', '#d9bf83') + path('M4.6 19 Q9 14.4 13 18.4 T21.4 17.4 L27.4 20', 'none', '#4aa3c9', 2) + path('M20 15.6 Q15.6 10.2 15.6 7 Q15.6 2.8 20 2.8 Q24.4 2.8 24.4 7 Q24.4 10.2 20 15.6 Z', '#e8452f', '#6a1a10', 1) + dot(20, 7, 1.6, '#fff1d8'),
    build: () => turn(-38, path('M14.2 12 H17.8 V29.6 H14.2 Z', '#b0743a', '#4a2a10', 1.1) + path('M6.4 4.4 H23.4 L26.6 8 L23.4 12.6 H6.4 Z', '#b7c1d6', '#2a3350', 1.3) + path('M12.8 4.4 H19.2 V12.6 H12.8 Z', '#f2b547', '#7b4516', 1)),
    attack: () => turn(45, path('M12.6 8 L16 2 L19.4 8 V20 H12.6 Z', '#e4ebf6', '#39435f', 1.2) + path('M16 2 L19.4 8 V20 H16 Z', '#aeb9d2') + path('M8.6 19.4 H23.4 V22.8 H8.6 Z', '#ffc845', '#7b4516', 1.1) + path('M14.2 22.8 H17.8 V28.4 H14.2 Z', '#8a4a24', '#3d1d0a', 1) + dot(16, 29.4, 2.2, '#ffc845', '#7b4516', 1)),
    parry: () => path('M16 2.8 L27 6.8 V15 Q27 24.4 16 29.4 Q5 24.4 5 15 V6.8 Z', '#5f86d8', '#1c2850', 1.4) + path('M16 2.8 L27 6.8 V15 Q27 24.4 16 29.4 Z', '#4467b4') + path('M16 7.6 L19 13 L25 14 L20.6 18 L21.6 24 L16 21 L10.4 24 L11.4 18 L7 14 L13 13 Z', '#ffdf7a', '#8a4d0c', 1),
    dash: () => path('M12 5 H19.4 V16.4 L27.4 20 Q29.6 21.4 29.2 25.4 H11 Q12.6 20 12 16 Z', '#c4763a', '#43200c', 1.3) + path('M11.2 24.4 H29.4 V27.6 H11.2 Z', '#4a2a16') + path('M11.4 3.6 H20 V8 H11.4 Z', '#ffc845', '#7b4516', 1) + path('M12 11 Q5 10 1.8 5.6 Q1.6 10 4 12 Q2.8 12.4 2.4 12.2 Q3.4 16 7 16.6 Q6.6 17.4 5.8 17.8 Q9 19.6 12.4 17.6 Z', '#f4f8ff', '#5a6a94', 1),
    jump: () => path('M16 2.4 L27.6 13.6 H21 V20.4 H11 V13.6 H4.4 Z', '#f4ffd8', '#2f5a1c', 1.4) + path('M11 22.8 H21 V25.2 H11 Z', '#ffdf7a', '#7b4516', 0.9) + path('M12.4 27 H19.6 V29 H12.4 Z', '#ffdf7a', '#7b4516', 0.9),
  };
  function uiIcon(kind, cls) { return UI[kind] ? wrap(UI[kind](), cls) : ''; }
  function swatch(color) { return `<rect x="7" y="7" width="18" height="18" rx="3" fill="${color}" stroke="#2b2b2b" stroke-width="1.2"/>`; }

  // The icon for an item id (an <svg> string).
  function itemIcon(id, cls) {
    const it = ITEMS[id];
    if (!it) return wrap(swatch('#888'), cls);
    if (it.kind === 'armour' && ARMOUR[it.slot]) return wrap(ARMOUR[it.slot](it.set, SET[it.set] || SET.plain), cls);
    if (it.kind === 'weapon' && WEAPON[it.weapon]) return wrap(WEAPON[it.weapon](), cls);
    if (it.kind === 'consumable') return wrap(potion(id, it.color ? hex(it.color) : '#c8483a'), cls);
    if (it.kind === 'tool' && TOOL[id]) return wrap(TOOL[id](), cls);
    if (MATERIAL[id]) return wrap(MATERIAL[id](), cls);
    return wrap(swatch(it.color ? hex(it.color) : '#999'), cls);
  }

  // round 16: the tools (they never wear out) and what you gather with them
  const TOOL = {
    builders_hammer: () => line('M7.4 27.4 L19.6 11.6', '#3a2412', 4.2) + line('M7.4 27.4 L19.6 11.6', '#a8743e', 2.4) +
      path('M14.6 6.4 L22.8 2.8 L28.6 11.4 L20.6 15.4 Z', '#8f9aa2', '#2c3438') + path('M14.6 6.4 L22.8 2.8 L24.2 4.8 L16 8.6 Z', '#c4ccd2', 'none', 0) +
      line('M18.6 8.8 L22 13.8', '#2c3438', 0.8),
    wood_axe: () => line('M8.6 28.4 L21.4 7', '#3a2412', 4.2) + line('M8.6 28.4 L21.4 7', '#b07a40', 2.4) +
      path('M17.2 9.6 Q19 3.4 26.4 3.2 Q28.8 9.6 23.4 14.2 Z', '#9aa5ad', '#2c3438') + line('M19.6 5.2 Q24.6 3 26.8 4.6', '#e6edf2', 1.1) +
      path('M18.6 10.4 L21.8 6.4 L23.6 7.8 L20.4 11.8 Z', '#5b646b', 'none', 0),
    pickaxe: () => line('M9.4 28.6 L19.2 9.4', '#3a2412', 4.2) + line('M9.4 28.6 L19.2 9.4', '#a8743e', 2.4) +
      path('M4.6 9.4 Q12 2.4 20.4 6.6 Q27.6 8.6 29.4 16.6 Q24 11.4 19.6 10.6 Q12.4 7.4 4.6 9.4 Z', '#8f9aa2', '#2c3438') +
      line('M8.6 7.6 Q13.6 4.8 19 7.2', '#c4ccd2', 0.9),
  };
  Object.assign(MATERIAL, {
    wood: () => path('M4.6 19.6 L21.6 13.2 L24.4 20.6 L7.4 27 Z', '#9a6a3a', '#3e2612') + path('M8.4 11.4 L25.4 5 L28.2 12.4 L11.2 18.8 Z', '#a8743e', '#3e2612') +
      dot(6, 23.3, 3.9, '#e2c08a', '#3e2612', 1) + dot(6, 23.3, 1.7, 'none', '#a9824c', 0.7) +
      dot(9.8, 15.1, 3.9, '#e8ca94', '#3e2612', 1) + dot(9.8, 15.1, 1.7, 'none', '#a9824c', 0.7),
    stone: () => path('M4.4 26.4 L6.6 16.4 L16.4 14.6 L18.2 25 Z', '#9a968e', '#3a3732') + path('M14.8 26.6 L16 15.4 L26.8 13.8 L28 25.2 Z', '#8a867e', '#3a3732') +
      path('M9.4 15 L11.4 5.6 L21 4.8 L22.2 14 Z', '#aeaaa2', '#3a3732') + line('M11.6 7.2 L19.8 6.6', '#d6d2ca', 0.9),
    copper_ore: () => path('M4.6 22.4 L8.4 9.6 L19 4.6 L27.4 11.6 L26.6 23.6 L15.4 28 Z', '#76716a', '#2f2c28') +
      path('M10 12.6 L14.4 10 L16.6 14 L12 16.8 Z', '#3fae8c', '#1d5a46', 0.8) + path('M18.4 17.6 L23 15.2 L24.2 19.6 L19.8 21.4 Z', '#3fae8c', '#1d5a46', 0.8) +
      dot(17.6, 9.4, 1.5, '#e8964a', '#7a3e14', 0.6) + dot(10.4, 21.6, 1.3, '#e8964a', '#7a3e14', 0.6) + dot(22.4, 10.8, 1, '#f2b26a'),
    iron_ore: () => path('M4.6 22.4 L8.4 9.6 L19 4.6 L27.4 11.6 L26.6 23.6 L15.4 28 Z', '#5a5552', '#242120') +
      path('M9.6 13 L15.2 10.4 L16.8 15.6 L11.2 17.6 Z', '#9a4a2e', '#4a1e10', 0.8) + path('M17.6 18 L23.6 16 L24.4 21.2 L18.6 22.6 Z', '#a8532f', '#4a1e10', 0.8) +
      dot(20.8, 9.6, 1.4, '#c06a3e') + dot(9.6, 21.8, 1.1, '#c06a3e'),
  });

  // 2026-10-26: the two legendaries have their own pictures (the staff's coal, the cannon's lightning)
  const LEGEND = {
    cinderwake: () => line('M16 9.4 L15.4 30.4', '#2a1408', 3.2) + line('M16 9.4 L15.4 30.4', '#6a3a1c', 1.8) +
      line('M14 24 H17.4 M14.2 26.6 H17.2', '#d6a24c', 1) +
      path('M16 2 Q21.6 5 20.2 10.6 Q18.6 13.4 16 13.4 Q13.4 13.4 11.8 10.6 Q10.4 5 16 2 Z', '#ff7a2a', '#7a2a0c', 1) +
      path('M16 4.4 Q19 6.6 18.4 9.8 Q17.4 11.4 16 11.4 Q14.6 11.4 13.6 9.8 Q13 6.6 16 4.4 Z', '#ffd27a', 'none', 0) +
      dot(16, 9, 1.6, '#fff3cf') + line('M9 6.4 Q7.4 4.4 8.6 2.6 M23 6.4 Q24.6 4.4 23.4 2.6 M11 14 Q8.8 14.4 7.6 16.4', '#ff9a4a', 1, ' opacity="0.85"'),
    thunderhead: () => WEAPON.gun() + path('M21.4 2.4 L17.6 8.6 L20.4 8.6 L16.8 14.4 L23.4 6.6 L20.6 6.6 L23.6 2.4 Z', '#bfe6ff', '#2c6a8a', 0.8) +
      dot(4.2, 14.4, 1.6, '#7fd4ff') + line('M2 11 L4.2 14.4 L1.6 17.4', '#bfe6ff', 0.9),
  };
  // The icon for an item as it is (a bag entry, loot item or id): a legendary has its own.
  // Round 14 (owner: "Put a little star icon for +1 and 2 stars on the icons"): gold stars in the top
  // right corner of a better-made piece's icon, one for +1, two for +2.
  function star(cx, cy, r) {
    const pts = [];
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r;
      pts.push(`${(cx + Math.cos(a) * rr).toFixed(2)} ${(cy + Math.sin(a) * rr).toFixed(2)}`);
    }
    return path('M' + pts.join(' L') + ' Z', '#ffd24a', '#5a3a00', 0.9);
  }
  function starsFor(u) { return u >= 2 ? star(27, 5, 4.2) + star(19.4, 5, 4.2) : u >= 1 ? star(27, 5, 4.2) : ''; }
  function iconOf(x, cls) {
    const leg = x && typeof x === 'object' && x.leg;
    const u = x && typeof x === 'object' ? Math.max(0, Math.min(2, Math.floor(Number(x.u) || 0))) : 0;
    const svg = leg && LEGEND[leg] ? wrap(LEGEND[leg](), cls ? cls + ' legend' : 'legend') : itemIcon(typeof x === 'string' ? x : x && x.id, cls);
    // (round 18: a named weapon: its base weapon's icon with a small engraved rune in the bottom-left corner)
    const rune = leg && !LEGEND[leg] ? path('M3.4 22.6 L6.6 19.4 L9.8 22.6 L6.6 25.8 Z', '#e9d6a6', '#3a2a12', 0.9) + line('M6.6 20.8 L6.6 24.4 M5 22.6 L8.2 22.6', '#3a2a12', 0.8) : '';
    const extra = (u ? starsFor(u) : '') + rune;
    return extra ? svg.replace(/<\/svg>$/, `<g class="up">${extra}</g></svg>`) : svg;
  }

  // A faint outline for an empty slot: 'helmet' … 'boots', 'weapon' or 'potion'.
  function slotIcon(slot) {
    if (ARMOUR[slot]) return wrap(ARMOUR[slot]('plain', SET.plain), 'ghost');
    if (slot === 'weapon') return wrap(WEAPON.sword(), 'ghost');
    return wrap(potion('healing_draught', '#9aa3a0'), 'ghost');
  }

  const api = { itemIcon, iconOf, slotIcon, abilityIcon, talentIcon, treeIcon, mechanic: mechanicIcon, phase: phaseIcon, statIcon, goalIcon, bagIcon, uiIcon,
    SHAPES: { armour: Object.keys(ARMOUR), weapons: Object.keys(WEAPON), materials: Object.keys(MATERIAL), tools: Object.keys(TOOL), abilities: Object.keys(ABILITY),
      // (round 21: every passive is drawn by what it does, passiveBody)
      passives: Object.keys(PASSIVE).concat(Object.values((C.DATA.talents || { trees: {} }).trees).flatMap((tr) => tr.talents.filter((t) => t.kind === 'passive').map((t) => t.id))), trees: Object.keys(TREE), legendaries: Object.keys(LEGEND), mechanics: Object.keys(MECH), stats: Object.keys(STAT), goals: Object.keys(GOAL), bags: Object.keys(BAG) } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPGxIcons = api;
})(typeof window !== 'undefined' ? window : globalThis);
