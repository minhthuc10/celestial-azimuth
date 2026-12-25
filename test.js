// test.js — chạy: node test.js   (đối chiếu ví dụ mẫu trong Meeus "Astronomical Algorithms")
const A = require('./astro.js');
let fail = 0;
function check(label, got, exp, tolDeg) {
  let d = got - exp; if (d > 180) d -= 360; if (d < -180) d += 360;
  const ok = Math.abs(d) <= tolDeg;
  if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}: got ${got.toFixed(5)} exp ${exp.toFixed(5)} diff ${(d * 3600).toFixed(1)}"`);
}
const T = jde => (jde - 2451545) / 36525;

// Sun — Meeus ex.25.a: 1992-10-13 0h TD, JDE 2448908.5 → RA 198.38083°, Dec −7.78507°
let s = A.sun(T(2448908.5));
check('Sun RA', s.ra, 198.38083, 0.002); check('Sun Dec', s.dec, -7.78507, 0.002);

// Moon — Meeus ex.47.a: 1992-04-12 0h TD, JDE 2448724.5 → RA 134.688470°, Dec 13.768368°, Δ 368409.7 km
let m = A.moon(T(2448724.5));
check('Moon RA', m.ra, 134.688470, 0.02); check('Moon Dec', m.dec, 13.768368, 0.02);
console.log('     Moon dist', m.distKm.toFixed(1), 'exp 368409.7 ; HP', (m.hp * 60).toFixed(2), "'");

// Venus — Meeus ex.33.a: 1992-12-20 0h TD, JDE 2448976.5 → RA 21h04m41.454s = 316.172725°, Dec −18°53′16.84″
let v = A.planet('venus', 2448976.5);
check('Venus RA', v.ra, 316.172725, 0.03); check('Venus Dec', v.dec, -18.888011, 0.03);

// Star — Meeus ex.23.a: θ Persei, 2028-11-13.19 TD (JDE 2462088.69) → α 41.5599583°, δ 49.3520694°
// μα = +0.03425 s/yr (toạ độ) → μα* = 0.03425*15000*cos(49.2284667°) mas/yr
const pmra = 0.03425 * 15000 * Math.cos(49.2284667 * Math.PI / 180);
let st = A.starApparent(41.0499417, 49.2284667, pmra, -89.5, 2462088.69);
check('θ Per RA', st.ra, 41.5599583, 0.0005); check('θ Per Dec', st.dec, 49.3520694, 0.0005);

// GMST — Meeus ex.12.b: 1987-04-10 19h21m00s UT → GMST 8h34m57.0896s = 128.737873°
const jd = 2446896.30625, nut0 = { dpsi: 0, eps: 23.44 };
check('GMST', A.gast(jd, nut0), 128.737873, 0.0001);

// Kiểm tra bảng sao với SHA/Dec làm tròn của Wikipedia "List of stars for navigation" (±1.5°)
const WIKI = { 1:[358,29],2:[354,-42],3:[350,56],4:[349,-18],5:[336,-57],6:[328,23],7:[316,-40],8:[315,4],9:[309,50],10:[291,16],11:[282,-8],12:[281,46],13:[279,6],14:[279,29],15:[276,-1],16:[271,7],17:[264,-53],18:[259,-17],19:[256,-29],20:[245,5],21:[244,28],22:[234,-59],23:[223,-43],24:[222,-70],25:[218,-9],26:[208,12],27:[194,62],28:[183,15],29:[176,-17],30:[174,-63],31:[172,-57],32:[167,56],33:[159,-11],34:[153,49],35:[149,-60],36:[149,-36],37:[146,19],38:[140,-61],39:[138,-16],40:[137,74],41:[127,27],42:[113,-26],43:[108,-69],44:[103,-16],45:[97,-37],46:[96,13],47:[91,51],48:[84,-34],49:[81,39],50:[76,-26],51:[63,9],52:[54,-57],53:[50,45],54:[34,10],55:[28,-47],56:[16,-30],57:[14,15],0:[319,89] };
const jdeNow = A.jdFromDate(new Date(Date.UTC(2002, 0, 1)));
let bad = 0;
for (const s of A.STARS) {
  const p = A.starApparent(s[3], s[4], s[5], s[6], jdeNow);
  const [sha, dec] = WIKI[s[0]];
  let dS = ((360 - p.ra) - sha + 540) % 360 - 180;
  if (s[0] === 0) dS = 0; // Polaris: SHA biến thiên mạnh, bỏ qua
  if (Math.abs(dS) > 1.5 || Math.abs(p.dec - dec) > 1.0) { bad++; console.log('STAR MISMATCH', s[1], (360 - p.ra).toFixed(2), p.dec.toFixed(2), 'wiki', sha, dec); }
}
console.log(bad ? `FAIL ${bad} sao lệch` : `OK   ${A.STARS.length} sao khớp bảng Wikipedia`);
if (bad) fail++;

// Đối chiếu JPL Horizons (airless, topocentric) — [body, JD UT, lon E, lat, Az, El] lấy ngày 2026-12-22
const HZ = [
  ['sun',2461397.0,106.7,10.75,248.781923,-19.795481],['sun',2461500.3,-40.5,-35.2,288.691299,15.200379],['sun',2462100.75,150,52,236.568759,-1.225843],
  ['moon',2461397.0,106.7,10.75,63.795169,41.332703],['moon',2461500.3,-40.5,-35.2,267.056418,-1.205406],['moon',2462100.75,150,52,132.116402,25.803843],
  ['venus',2461397.0,106.7,10.75,261.990835,-65.320861],['venus',2461500.3,-40.5,-35.2,259.133196,-0.973100],['venus',2462100.75,150,52,263.700229,-9.888737],
  ['mars',2461397.0,106.7,10.75,60.067696,-47.453766],['mars',2461500.3,-40.5,-35.2,60.495553,9.721162],['mars',2462100.75,150,52,311.990615,-20.110043],
  ['jupiter',2461397.0,106.7,10.75,64.411654,-36.294753],['jupiter',2461500.3,-40.5,-35.2,58.034503,13.383129],['jupiter',2462100.75,150,52,279.032838,-15.188327],
  ['saturn',2461397.0,106.7,10.75,224.029937,76.439344],['saturn',2461500.3,-40.5,-35.2,289.897788,18.355232],['saturn',2462100.75,150,52,83.369837,8.766524]
];
for (const [b, jd, lon, lat, az, el] of HZ) {
  const r = A.compute(b, new Date((jd - 2440587.5) * 86400000), lat, lon);
  const tol = b === 'moon' ? 0.05 : 0.03; // độ
  check(`${b} Zn @${jd}`, r.zn, az, tol / Math.cos(el * Math.PI / 180));
  check(`${b} Hc @${jd}`, r.hc, el, tol);
}

// Sai số la bàn
console.log('Error Zn 125.4 / brg 124.9 =', A.compassError(125.4, 124.9).toFixed(1), '(kỳ vọng +0.5 = E)');
console.log('Error Zn 0.3 / brg 359.8 =', A.compassError(0.3, 359.8).toFixed(1), '(kỳ vọng +0.5 = E)');
// Giới hạn sai số la bàn — [loại, Error, vĩ độ, vượt?, giới hạn]
for (const [ty, e, la, over, lim] of [['gyro', 0.7, 0, false, 0.75], ['gyro', -0.8, 0, true, 0.75], ['gyro', 1.4, -60, false, 1.5], ['gyro', 3, 61, false, null],
  ['gyro', 0.754, 0, false, 0.75], ['gyro', 0.756, 0, true, 0.75], ['mag', 5.004, 10, false, 5], ['mag', 5, 10, false, 5], ['mag', -5.1, 10, true, 5], ['mag', 6, 70, true, 5]]) {
  const r = A.compassLimit(ty, e, la);
  const ok = r.over === over && (lim === null ? r.limit === null : Math.abs(r.limit - lim) < 1e-6); if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} giới hạn ${ty} error ${e} lat ${la}: ${r.over ? 'vượt' : 'không vượt'}`);
}
// Mặt Trời mọc/lặn so với USNO (aa.usno.navy.mil, lấy 2026-12-23) — [ngày địa phương, lat, lon, múi giờ, mọc, lặn]
const hm = ms => new Date(ms + 30000).toISOString().slice(11, 16);
for (const [d, la, lo, z, rise, set] of [['2026-12-23', 10.75, 106.7, 7, '06:07', '17:37'], ['2026-06-21', 51.4779, 0, 0, '03:43', '20:21'], ['2026-12-23', -33.87, 151.21, 10, '04:42', '19:06'], ['2027-12-01', 66, 25, 2, '10:06', '14:12']]) {
  const s = A.sunRiseSet(Date.parse(d) - z * 36e5, la, lo), got = hm(s.rise + z * 36e5) + ' ' + hm(s.set + z * 36e5);
  const ok = got === rise + ' ' + set; if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} mọc/lặn ${d} ${la},${lo}: ${got} (USNO ${rise} ${set})`);
}

// ΔT (TT − UT) theo polynomial của NASA / Espenak & Meeus — kiểm tra các mốc năm và kiểu Date
for (const [y, exp] of [[1950, 29.07], [1975, 45.45], [2000, 63.86], [2010, 66.70], [2026.5, 75.38], [2050, 93.00], [2100, 202.74]]) {
  const got = A.deltaT(y), ok = Math.abs(got - exp) <= 0.02;
  if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ΔT(${y}): got ${got.toFixed(2)}s exp ${exp.toFixed(2)}s`);
}
{
  const got = A.deltaT(new Date(Date.UTC(2000, 0, 15))), ok = Math.abs(got - 63.87) <= 0.05;
  if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ΔT(Date 2000-01-15): got ${got.toFixed(2)}s`);
}

// Số phiên bản phải giống nhau ở 3 chỗ, nếu không app offline hỏng hoặc thanh cập nhật hiện hoài
const fs = require('fs'), rd = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
const vs = [rd('sw.js').match(/VERSION = 'azimuth-v(\d+)'/)[1], rd('index.html').match(/APP_VER = 'azimuth-v(\d+)'/)[1], rd('index.html').match(/astro\.js\?v=(\d+)"/)[1]];
if (new Set(vs).size > 1) fail++;
console.log(`${new Set(vs).size > 1 ? 'FAIL' : 'OK  '} phiên bản sw.js / APP_VER / ?v= : ${vs.join(' / ')}`);

console.log(fail ? `\n${fail} FAIL` : '\nTẤT CẢ ĐẠT');
process.exit(fail ? 1 : 0);
