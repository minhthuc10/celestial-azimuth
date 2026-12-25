/* astro.js — Engine thiên văn cho app Phương vị thiên thể (offline, không thư viện ngoài)
 * Nguồn thuật toán:
 *  - Jean Meeus, "Astronomical Algorithms" 2nd ed.: ch.12 (sidereal time), ch.21 (precession),
 *    ch.22 (nutation, low precision), ch.23 (nutation/aberration of stars), ch.25 (Sun), ch.47 (Moon, rút gọn).
 *  - Paul Schlyter, "How to compute planetary positions" (Venus, Mars, Jupiter, Saturn + nhiễu động Jupiter/Saturn).
 *  - Fred Espenak & Jean Meeus (NASA GSFC), "Polynomial Expressions for Delta T (ΔT)" (eclipse.gsfc.nasa.gov/SEcat5/deltatpoly.html).
 *  - Toạ độ sao J2000 + chuyển động riêng: Wikidata (P6257/P6258/P10752/P10751, nguồn gốc Hipparcos/SIMBAD);
 *    Adhara lấy từ Wikipedia (Epsilon Canis Majoris).
 */
(function (root) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const sin = x => Math.sin(x * D2R), cos = x => Math.cos(x * D2R), tan = x => Math.tan(x * D2R);
  const asin = x => Math.asin(Math.max(-1, Math.min(1, x))) * R2D;
  const atan2 = (y, x) => Math.atan2(y, x) * R2D;
  const norm360 = x => ((x % 360) + 360) % 360;

  /* ---------- Thời gian & ΔT = TT − UT (NASA / Espenak & Meeus) ---------- */
  const jdFromDate = d => d.getTime() / 86400000 + 2440587.5;
  function deltaT(dateOrYear) {
    const y = dateOrYear instanceof Date
      ? dateOrYear.getUTCFullYear() + (dateOrYear.getUTCMonth() + 0.5) / 12
      : +dateOrYear;
    let t, u;
    if (y < -500) {
      u = (y - 1820) / 100;
      return -20 + 32 * u * u;
    } else if (y < 500) {
      u = y / 100;
      return 10583.6 - 1014.41 * u + 33.78311 * u ** 2 - 5.952053 * u ** 3
        - 0.1798452 * u ** 4 + 0.022174192 * u ** 5 + 0.0090316521 * u ** 6;
    } else if (y < 1600) {
      u = (y - 1000) / 100;
      return 1574.2 - 556.01 * u + 71.23472 * u ** 2 + 0.319781 * u ** 3
        - 0.8503463 * u ** 4 - 0.005050998 * u ** 5 + 0.0083572073 * u ** 6;
    } else if (y < 1700) {
      t = y - 1600;
      return 120 - 0.9808 * t - 0.01532 * t * t + t * t * t / 7129;
    } else if (y < 1800) {
      t = y - 1700;
      return 8.83 + 0.1603 * t - 0.0059285 * t * t + 0.00013336 * t ** 3 - t ** 4 / 1174000;
    } else if (y < 1860) {
      t = y - 1800;
      return 13.72 - 0.332447 * t + 0.0068612 * t ** 2 + 0.0041116 * t ** 3
        - 0.00037436 * t ** 4 + 0.0000121272 * t ** 5 - 0.0000001699 * t ** 6 + 0.000000000875 * t ** 7;
    } else if (y < 1900) {
      t = y - 1860;
      return 7.62 + 0.5737 * t - 0.251754 * t ** 2 + 0.01680668 * t ** 3
        - 0.0004473624 * t ** 4 + t ** 5 / 233174;
    } else if (y < 1920) {
      t = y - 1900;
      return -2.79 + 1.494119 * t - 0.0598939 * t ** 2 + 0.0061966 * t ** 3 - 0.000197 * t ** 4;
    } else if (y < 1941) {
      t = y - 1920;
      return 21.20 + 0.84493 * t - 0.076100 * t * t + 0.0020936 * t ** 3;
    } else if (y < 1961) {
      t = y - 1950;
      return 29.07 + 0.407 * t - t * t / 233 + t ** 3 / 2547;
    } else if (y < 1986) {
      t = y - 1975;
      return 45.45 + 1.067 * t - t * t / 260 - t ** 3 / 718;
    } else if (y < 2005) {
      t = y - 2000;
      return 63.86 + 0.3345 * t - 0.060374 * t ** 2 + 0.0017275 * t ** 3
        + 0.000651814 * t ** 4 + 0.00002373599 * t ** 5;
    } else if (y < 2050) {
      t = y - 2000;
      return 62.92 + 0.32217 * t + 0.005589 * t * t;
    } else if (y < 2150) {
      u = (y - 1820) / 100;
      return -20 + 32 * u * u - 0.5628 * (2150 - y);
    } else {
      u = (y - 1820) / 100;
      return -20 + 32 * u * u;
    }
  }

  /* ---------- Nutation & obliquity (Meeus ch.22, low precision) ---------- */
  function nutation(T) {
    const Om = 125.04452 - 1934.136261 * T;
    const L = 280.4665 + 36000.7698 * T;
    const Lp = 218.3165 + 481267.8813 * T;
    const dpsi = (-17.20 * sin(Om) - 1.32 * sin(2 * L) - 0.23 * sin(2 * Lp) + 0.21 * sin(2 * Om)) / 3600;
    const deps = (9.20 * cos(Om) + 0.57 * cos(2 * L) + 0.10 * cos(2 * Lp) - 0.09 * cos(2 * Om)) / 3600;
    const eps0 = 23.4392911111 - (46.8150 * T + 0.00059 * T * T - 0.001813 * T * T * T) / 3600;
    return { dpsi, deps, eps0, eps: eps0 + deps };
  }

  /* ---------- Giờ sao Greenwich biểu kiến (Meeus 12.4 + equation of equinoxes) ---------- */
  function gast(jdUT, nut) {
    const T = (jdUT - 2451545) / 36525;
    const gmst = 280.46061837 + 360.98564736629 * (jdUT - 2451545) + 0.000387933 * T * T - T * T * T / 38710000;
    return norm360(gmst + nut.dpsi * cos(nut.eps));
  }

  function eclToEq(lam, bet, eps) {
    const ra = norm360(atan2(sin(lam) * cos(eps) - tan(bet) * sin(eps), cos(lam)));
    const dec = asin(sin(bet) * cos(eps) + cos(bet) * sin(eps) * sin(lam));
    return { ra, dec };
  }

  /* ---------- Mặt Trời (Meeus ch.25) ---------- */
  function sunGeometric(T) {
    const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
    const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
    const e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T;
    const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * sin(M)
      + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
    const theta = norm360(L0 + C), nu = M + C;
    const R = 1.000001018 * (1 - e * e) / (1 + e * cos(nu));
    return { theta, R, e };
  }
  function sun(T) {
    const g = sunGeometric(T);
    const Om = 125.04 - 1934.136 * T;
    const lam = g.theta - 0.00569 - 0.00478 * sin(Om);
    const eps = nutation(T).eps0 + 0.00256 * cos(Om);
    const eq = eclToEq(lam, 0, eps);
    return { ra: eq.ra, dec: eq.dec, distAU: g.R, sd: 0.2666 / g.R };
  }

  /* ---------- Mặt Trăng (Meeus ch.47, các số hạng chính) ---------- */
  // [D, M, M', F, Σl (1e-6 độ), Σr (1e-3 km)]
  const MOON_LR = [
    [0,0,1,0,6288774,-20905355],[2,0,-1,0,1274027,-3699111],[2,0,0,0,658314,-2955968],
    [0,0,2,0,213618,-569925],[0,1,0,0,-185116,48888],[0,0,0,2,-114332,-3149],
    [2,0,-2,0,58793,246158],[2,-1,-1,0,57066,-152138],[2,0,1,0,53322,-170733],
    [2,-1,0,0,45758,-204586],[0,1,-1,0,-40923,-129620],[1,0,0,0,-34720,108743],
    [0,1,1,0,-30383,104755],[2,0,0,-2,15327,10321],[0,0,1,2,-12528,0],
    [0,0,1,-2,10980,79661],[4,0,-1,0,10675,-34782],[0,0,3,0,10034,-23210],
    [4,0,-2,0,8548,-21636],[2,1,-1,0,-7888,24208],[2,1,0,0,-6766,30824],
    [1,0,-1,0,-5163,-8379],[1,1,0,0,4987,-16675],[2,-1,1,0,4036,-12831],
    [2,0,2,0,3994,-10445],[4,0,0,0,3861,-11650],[2,0,-3,0,3665,14403],
    [0,1,-2,0,-2689,-7003],[2,0,-1,2,-2602,0],[2,-1,-2,0,2390,10056],
    [1,0,1,0,-2348,6322],[2,-2,0,0,2236,-9884]
  ];
  // [D, M, M', F, Σb (1e-6 độ)]
  const MOON_B = [
    [0,0,0,1,5128122],[0,0,1,1,280602],[0,0,1,-1,277693],[2,0,0,-1,173237],
    [2,0,-1,1,55413],[2,0,-1,-1,46271],[2,0,0,1,32573],[0,0,2,1,17198],
    [2,0,1,-1,9266],[0,0,2,-1,8822],[2,-1,0,-1,8216],[2,0,-2,-1,4324],
    [2,0,1,1,4200],[2,1,0,-1,-3359],[2,-1,-1,1,2463],[2,-1,0,1,2211],
    [2,-1,-1,-1,2065],[0,1,-1,-1,-1870],[4,0,-1,-1,1828],[0,1,0,1,-1794],
    [0,0,0,3,-1749],[0,1,-1,1,-1565],[1,0,0,1,-1491],[0,1,1,1,-1475],
    [0,1,1,-1,-1410],[0,1,0,-1,-1344],[1,0,0,-1,-1335]
  ];
  function moon(T) {
    const T2 = T * T, T3 = T2 * T, T4 = T3 * T;
    const Lp = norm360(218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841 - T4 / 65194000);
    const D = norm360(297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868 - T4 / 113065000);
    const M = norm360(357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000);
    const Mp = norm360(134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699 - T4 / 14712000);
    const F = norm360(93.2720950 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 + T4 / 863310000);
    const A1 = 119.75 + 131.849 * T, A2 = 53.09 + 479264.290 * T, A3 = 313.45 + 481266.484 * T;
    const E = 1 - 0.002516 * T - 0.0000074 * T2;
    let sl = 0, sr = 0, sb = 0;
    for (const [d, m, mp, f, l, r] of MOON_LR) {
      const arg = d * D + m * M + mp * Mp + f * F;
      const ef = Math.abs(m) === 1 ? E : Math.abs(m) === 2 ? E * E : 1;
      sl += l * ef * sin(arg); sr += r * ef * cos(arg);
    }
    for (const [d, m, mp, f, b] of MOON_B) {
      const ef = Math.abs(m) === 1 ? E : Math.abs(m) === 2 ? E * E : 1;
      sb += b * ef * sin(d * D + m * M + mp * Mp + f * F);
    }
    sl += 3958 * sin(A1) + 1962 * sin(Lp - F) + 318 * sin(A2);
    sb += -2235 * sin(Lp) + 382 * sin(A3) + 175 * sin(A1 - F) + 175 * sin(A1 + F) + 127 * sin(Lp - Mp) - 115 * sin(Lp + Mp);
    const nut = nutation(T);
    const lam = Lp + sl / 1e6 + nut.dpsi, bet = sb / 1e6, dist = 385000.56 + sr / 1000;
    const eq = eclToEq(lam, bet, nut.eps);
    const hp = asin(6378.14 / dist);
    return { ra: eq.ra, dec: eq.dec, distKm: dist, hp, sd: 0.272481 * hp, lam, bet };
  }

  /* ---------- Hành tinh (Schlyter, equinox of date) ---------- */
  const PLANETS = {
    venus:   d => ({ N: 76.6799 + 2.46590e-5 * d, i: 3.3946 + 2.75e-8 * d, w: 54.8910 + 1.38374e-5 * d, a: 0.723330, e: 0.006773 - 1.302e-9 * d, M: 48.0052 + 1.6021302244 * d }),
    mars:    d => ({ N: 49.5574 + 2.11081e-5 * d, i: 1.8497 - 1.78e-8 * d, w: 286.5016 + 2.92961e-5 * d, a: 1.523688, e: 0.093405 + 2.516e-9 * d, M: 18.6021 + 0.5240207766 * d }),
    jupiter: d => ({ N: 100.4542 + 2.76854e-5 * d, i: 1.3030 - 1.557e-7 * d, w: 273.8777 + 1.64505e-5 * d, a: 5.20256, e: 0.048498 + 4.469e-9 * d, M: 19.8950 + 0.0830853001 * d }),
    saturn:  d => ({ N: 113.6634 + 2.38980e-5 * d, i: 2.4886 - 1.081e-7 * d, w: 339.3939 + 2.97661e-5 * d, a: 9.55475, e: 0.055546 - 9.499e-9 * d, M: 316.9670 + 0.0334442282 * d })
  };
  function helio(name, d) {
    const el = PLANETS[name](d);
    const M = norm360(el.M);
    let E = M + R2D * el.e * sin(M) * (1 + el.e * cos(M));
    for (let k = 0; k < 10; k++) E = E - (E - R2D * el.e * sin(E) - M) / (1 - el.e * cos(E));
    const xv = el.a * (cos(E) - el.e), yv = el.a * Math.sqrt(1 - el.e * el.e) * sin(E);
    const v = atan2(yv, xv), r = Math.hypot(xv, yv);
    const vw = v + el.w;
    let x = r * (cos(el.N) * cos(vw) - sin(el.N) * sin(vw) * cos(el.i));
    let y = r * (sin(el.N) * cos(vw) + cos(el.N) * sin(vw) * cos(el.i));
    let z = r * sin(vw) * sin(el.i);
    if (name === 'jupiter' || name === 'saturn') {
      const Mj = 19.8950 + 0.0830853001 * d, Ms = 316.9670 + 0.0334442282 * d;
      let lon = atan2(y, x), lat = asin(z / r);
      if (name === 'jupiter') {
        lon += -0.332 * sin(2 * Mj - 5 * Ms - 67.6) - 0.056 * sin(2 * Mj - 2 * Ms + 21) + 0.042 * sin(3 * Mj - 5 * Ms + 21)
          - 0.036 * sin(Mj - 2 * Ms) + 0.022 * cos(Mj - Ms) + 0.023 * sin(2 * Mj - 3 * Ms + 52) - 0.016 * sin(Mj - 5 * Ms - 69);
      } else {
        lon += 0.812 * sin(2 * Mj - 5 * Ms - 67.6) - 0.229 * cos(2 * Mj - 4 * Ms - 2) + 0.119 * sin(Mj - 2 * Ms - 3)
          + 0.046 * sin(2 * Mj - 6 * Ms - 69) + 0.014 * sin(Mj - 3 * Ms + 32);
        lat += -0.020 * cos(2 * Mj - 4 * Ms - 2) + 0.018 * sin(2 * Mj - 6 * Ms - 49);
      }
      x = r * cos(lon) * cos(lat); y = r * sin(lon) * cos(lat); z = r * sin(lat);
    }
    return { x, y, z };
  }
  function planet(name, jde) {
    const T = (jde - 2451545) / 36525;
    let d = jde - 2451543.5, g, dist = 0;
    for (let k = 0; k < 2; k++) { // hiệu chỉnh thời gian ánh sáng (light-time)
      // cả hành tinh lẫn Trái Đất lấy lúc t − τ → gồm luôn quang sai (Meeus ch.33). Mặt Trời địa tâm = −Trái Đất nhật tâm
      const tau = 0.0057755183 * dist, h = helio(name, d - tau), s = sunGeometric(T - tau / 36525);
      g = { x: h.x + s.R * cos(s.theta), y: h.y + s.R * sin(s.theta), z: h.z };
      dist = Math.hypot(g.x, g.y, g.z);
    }
    const nut = nutation(T);
    const lam = norm360(atan2(g.y, g.x)) + nut.dpsi, bet = atan2(g.z, Math.hypot(g.x, g.y));
    const eq = eclToEq(lam, bet, nut.eps);
    return { ra: eq.ra, dec: eq.dec, distAU: dist };
  }

  /* ---------- Sao: J2000 → biểu kiến (proper motion + precession + nutation + aberration) ---------- */
  // [Số NA, Tên, Bayer, RA J2000 (độ), Dec J2000 (độ), μα* (mas/năm), μδ (mas/năm), Mag]
  const STARS = [
    [1,'Alpheratz','α And',2.096916186,29.090431118,137.46,-163.44,2.06],
    [2,'Ankaa','α Phe',6.571047505,-42.305987197,233.05,-356.30,2.37],
    [3,'Schedar','α Cas',10.12683778292,56.53733115833,46.764,-38.131,2.25],
    [4,'Diphda','β Cet',10.897378736,-17.986606316,232.55,31.99,2.04],
    [5,'Achernar','α Eri',24.428522833,-57.236752806,87,-38.24,0.50],
    [6,'Hamal','α Ari',31.7933571,23.46241755,188.55,-148.08,2.00],
    [7,'Acamar','θ Eri',44.5654792,-40.3047306,-44.6,19,3.2],
    [8,'Menkar','α Cet',45.569887803,4.089738772,-10.41,-76.85,2.5],
    [9,'Mirfak','α Per',51.08070871833,49.86117929306,23.75,-26.23,1.82],
    [10,'Aldebaran','α Tau',68.98016279,16.509302351,65.15,-190.02,0.85],
    [11,'Rigel','β Ori',78.634467067,-8.201638365,1.31,0.5,0.12],
    [12,'Capella','α Aur',79.172327944,45.99799147,75.25,-426.89,0.71],
    [13,'Bellatrix','γ Ori',81.282763557,6.349703264,-8.11,-12.88,1.64],
    [14,'Elnath','β Tau',81.572971332,28.607451725,22.76,-173.58,1.68],
    [15,'Alnilam','ε Ori',84.053388941,-1.201919136,1.44,-0.78,1.70],
    [16,'Betelgeuse','α Ori',88.792938991,7.407063995,27.54,11.3,0.58],
    [17,'Canopus','α Car',95.987957829,-52.695661384,19.93,23.24,-0.72],
    [18,'Sirius','α CMa',101.287155333,-16.716115861,-546.01,-1223.07,-1.47],
    [19,'Adhara','ε CMa',104.656453650,-28.972086167,3.24,1.33,1.51],
    [20,'Procyon','α CMi',114.825497908,5.224987557,-714.59,-1036.8,0.34],
    [21,'Pollux','β Gem',116.328957774,28.02619889,-626.55,-45.8,1.15],
    [22,'Avior','ε Car',125.628480243,-59.509484192,-25.52,22.06,1.86],
    [23,'Suhail','λ Vel',136.998991138,-43.432590909,-24.01,13.52,2.23],
    [24,'Miaplacidus','β Car',138.299906083,-69.717207597,-156.47,108.95,1.70],
    [25,'Alphard','α Hya',141.896844596,-8.658599532,-15.23,34.37,2.00],
    [26,'Regulus','α Leo',152.092962438,11.967208776,-248.73,5.59,1.35],
    [27,'Dubhe','α UMa',165.931964674,61.751034688,-134.11,-34.7,1.87],
    [28,'Denebola','β Leo',177.264909756,14.572058065,-497.68,-114.67,2.14],
    [29,'Gienah','γ Crv',183.951545037,-17.541930458,-158.61,21.86,2.80],
    [30,'Acrux','α Cru',186.6495667,-63.0990917,-35.4,-14.7,0.77], // V gộp α1+α2 (Hipparcos I/239, HIP 60718)
    [31,'Gacrux','γ Cru',187.791498376,-57.113213457,28.23,-265.08,1.63],
    [32,'Alioth','ε UMa',193.507289967,55.959822962,111.91,-8.24,1.76],
    [33,'Spica','α Vir',201.298247362,-11.161319485,-42.35,-30.67,1.04],
    [34,'Alkaid','η UMa',206.885157342,49.313266729,-121.17,-14.91,1.85],
    [35,'Hadar','β Cen',210.955855623,-60.373035162,-33.27,-23.16,0.60],
    [36,'Menkent','θ Cen',211.670614682,-36.369954743,-520.53,-518.06,2.06],
    [37,'Arcturus','α Boo',213.915300295,19.182409162,-1092.66,-1999.96,-0.04],
    [38,'Rigil Kentaurus','α Cen',219.902058332,-60.833992688,-3679.25,473.67,-0.01],
    [39,'Zubenelgenubi','α Lib',222.719637892,-16.04177652,-105.68,-68.4,2.75],
    [40,'Kochab','β UMi',222.676357498,74.155503937,-32.61,11.42,2.08],
    [41,'Alphecca','α CrB',233.671950015,26.714692781,120.27,-89.58,2.24],
    [42,'Antares','α Sco',247.35191542,-26.432002612,-12.11,-23.3,1.09],
    [43,'Atria','α TrA',252.166229507,-69.027711847,17.99,-31.58,1.92],
    [44,'Sabik','η Oph',257.594528711,-15.724906642,40.13,99.17,2.43],
    [45,'Shaula','λ Sco',263.402167184,-37.103823551,-8.53,-30.8,1.62],
    [46,'Rasalhague','α Oph',263.733622721,12.560037392,108.07,-221.57,2.10],
    [47,'Eltanin','γ Dra',269.151541179,51.488895618,-8.48,-22.79,2.23],
    [48,'Kaus Australis','ε Sgr',276.042993351,-34.384616486,-39.42,-124.2,1.80],
    [49,'Vega','α Lyr',279.234734787,38.783688956,201.85,285.46,0.03],
    [50,'Nunki','σ Sgr',283.816360406,-26.296724115,15.14,-53.43,2.06],
    [51,'Altair','α Aql',297.695827296,8.868321196,536.23,385.29,0.77],
    [52,'Peacock','α Pav',306.411904365,-56.735089726,6.9,-86.02,1.91],
    [53,'Deneb','α Cyg',310.357979753,45.280338807,2.01,1.85,1.25],
    [54,'Enif','ε Peg',326.04648391417,9.87500865333,26.92,0.44,2.40],
    [55,"Al Na'ir",'α Gru',332.058269695,-46.960974384,126.69,-147.47,1.74],
    [56,'Fomalhaut','α PsA',344.412692724,-29.622237040,328.95,-164.67,1.16], // 2026-12: vị trí/chuyển động riêng theo Hipparcos (I/311)
    [57,'Markab','α Peg',346.190222691,15.205267148,60.4,-41.3,2.49],
    [0,'Polaris','α UMi',37.95456067,89.26410897,44.48,-11.85,2.01]
  ];

  function starApparent(ra0, dec0, pmra, pmdec, jde) {
    const yrs = (jde - 2451545) / 365.25, t = yrs / 100;
    // 1) Proper motion (μα* đã nhân cosδ)
    let a0 = ra0 + (pmra / 3.6e6) * yrs / cos(dec0);
    let d0 = dec0 + (pmdec / 3.6e6) * yrs;
    // 2) Precession J2000 → ngày quan sát (Meeus 21.2–21.4)
    const zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t * t * t) / 3600;
    const z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t * t * t) / 3600;
    const th = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t * t * t) / 3600;
    const A = cos(d0) * sin(a0 + zeta);
    const B = cos(th) * cos(d0) * cos(a0 + zeta) - sin(th) * sin(d0);
    const C = sin(th) * cos(d0) * cos(a0 + zeta) + cos(th) * sin(d0);
    let a = norm360(atan2(A, B) + z);
    let d = Math.abs(C) > 0.99 ? Math.sign(C) * Math.acos(Math.hypot(A, B)) * R2D : asin(C);
    // 3) Nutation (Meeus 23.1)
    const T = t, nut = nutation(T), e = nut.eps;
    const dA1 = (cos(e) + sin(e) * sin(a) * tan(d)) * nut.dpsi - cos(a) * tan(d) * nut.deps;
    const dD1 = sin(e) * cos(a) * nut.dpsi + sin(a) * nut.deps;
    // 4) Annual aberration (Meeus 23.3)
    const s = sunGeometric(T), k = 20.49552 / 3600;
    const pi = 102.93735 + 1.71946 * T + 0.00046 * T * T, L = s.theta, ec = s.e;
    const dA2 = (-k * (cos(a) * cos(L) * cos(e) + sin(a) * sin(L)) + ec * k * (cos(a) * cos(pi) * cos(e) + sin(a) * sin(pi))) / cos(d);
    const dD2 = -k * (cos(L) * cos(e) * (tan(e) * cos(d) - sin(a) * sin(d)) + cos(a) * sin(d) * sin(L))
      + ec * k * (cos(pi) * cos(e) * (tan(e) * cos(d) - sin(a) * sin(d)) + cos(a) * sin(d) * sin(pi));
    return { ra: norm360(a + dA1 + dA2), dec: d + dD1 + dD2 };
  }

  /* ---------- Toạ độ chân trời ---------- */
  function horizontal(ra, dec, gastDeg, lat, lon) {
    const gha = norm360(gastDeg - ra);
    const lha = norm360(gha + lon);
    const hc = asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(lha));
    const zn = norm360(atan2(-sin(lha) * cos(dec), cos(lat) * sin(dec) - sin(lat) * cos(dec) * cos(lha)));
    return { gha, lha, hc, zn };
  }

  /* ---------- API chính ---------- */
  const BODIES = [
    { id: 'sun', name: 'Sun', vn: 'Mặt Trời', group: 'sun' },
    { id: 'moon', name: 'Moon', vn: 'Mặt Trăng', group: 'moon' },
    { id: 'venus', name: 'Venus', vn: 'Sao Kim', group: 'planet' },
    { id: 'mars', name: 'Mars', vn: 'Sao Hỏa', group: 'planet' },
    { id: 'jupiter', name: 'Jupiter', vn: 'Sao Mộc', group: 'planet' },
    { id: 'saturn', name: 'Saturn', vn: 'Sao Thổ', group: 'planet' }
  ].concat(STARS.map(s => ({ id: 'star:' + s[0], name: s[1], vn: s[2], group: 'star', no: s[0], mag: s[7] })));

  function equatorial(id, jde) {
    const T = (jde - 2451545) / 36525;
    if (id === 'sun') return sun(T);
    if (id === 'moon') return moon(T);
    if (PLANETS[id]) return planet(id, jde);
    if (id.startsWith('star:')) {
      const s = STARS.find(x => x[0] === +id.slice(5));
      return starApparent(s[3], s[4], s[5], s[6], jde);
    }
    throw new Error('Unknown body ' + id);
  }

  /** compute(id, Date UTC, lat (+N), lon (+E)) → kết quả đầy đủ */
  function compute(id, date, lat, lon) {
    const dt = deltaT(date);
    const jd = jdFromDate(date), jde = jd + dt / 86400;
    const T = (jde - 2451545) / 36525;
    const nut = nutation(T);
    const g = gast(jd, nut);
    const eq = equatorial(id, jde);
    const h = horizontal(eq.ra, eq.dec, g, lat, lon);
    const out = { id, ra: eq.ra, dec: eq.dec, sha: norm360(360 - eq.ra), ghaAries: g, gha: h.gha, lha: h.lha, hc: h.hc, zn: h.zn, deltaT: dt };
    if (id === 'moon') { // Parallax: độ cao tâm Trăng nhìn từ mặt đất
      out.hp = eq.hp; out.sd = eq.sd; out.hcGeo = h.hc;
      out.hc = h.hc - eq.hp * cos(h.hc);
    }
    if (eq.sd) out.sd = eq.sd;
    return out;
  }

  /* ---------- Dữ liệu vẽ chòm sao (chỉ để hiển thị, độ chính xác ~0.1°) ---------- */
  // Sao phụ: [khoá, RA J2000, Dec J2000, mag, tên] — nguồn Wikidata (P6257/P6258/P1215); mag Mizar theo trí nhớ
  const EXTRA = [
    ['dOri',83.0017,-0.2991,2.41,'Mintaka'],['zOri',85.1897,-1.9426,1.77,'Alnitak'],['kOri',86.9391,-9.6696,2.06,'Saiph'],['lOri',83.7845,9.9342,3.66,'Meissa'],
    ['bUMa',165.4603,56.3824,2.37,'Merak'],['gUMa',178.4577,53.6948,2.44,'Phecda'],['dUMa',183.8565,57.0326,3.32,'Megrez'],['zUMa',200.9814,54.9254,2.23,'Mizar'],
    ['dUMi',263.0542,86.5865,4.34,'δ UMi'],['eUMi',251.4927,82.0373,4.21,'ε UMi'],['zUMi',236.0147,77.7945,4.27,'ζ UMi'],['hUMi',244.3761,75.7553,4.20,'η UMi'],['gUMi',230.1822,71.8340,3.00,'Pherkad'],
    ['bCas',2.2945,59.1498,2.27,'Caph'],['gCas',14.1772,60.7167,2.39,'γ Cas'],['dCas',21.4540,60.2353,2.68,'Ruchbah'],['eCas',28.5989,63.6701,3.37,'Segin'],
    ['bCru',191.9303,-59.6888,1.25,'Mimosa'],['dCru',183.7863,-58.7489,2.75,'δ Cru'],
    ['bSco',241.3593,-19.8054,2.50,'Acrab'],['dSco',240.0834,-22.6217,2.32,'Dschubba'],['pSco',239.7130,-26.1141,2.91,'π Sco'],['sSco',245.2817,-25.5928,2.89,'σ Sco'],
    ['tSco',248.9706,-28.2160,2.81,'τ Sco'],['eSco',252.5409,-34.2932,2.29,'ε Sco'],['m1Sco',252.9676,-38.0474,2.98,'μ Sco'],['z2Sco',253.6459,-42.3613,3.62,'ζ Sco'],
    ['hSco',258.0383,-43.2392,3.33,'η Sco'],['thSco',264.3297,-42.9978,1.86,'Sargas'],['i1Sco',266.8962,-40.1270,2.99,'ι Sco'],['kSco',265.6220,-39.0300,2.39,'κ Sco'],['uSco',262.6910,-37.2958,2.65,'Lesath'],
    ['gCyg',305.5571,40.2567,2.23,'Sadr'],['bCyg',292.6804,27.9597,3.20,'Albireo'],['eCyg',311.5548,33.9717,2.48,'ε Cyg'],['dCyg',296.2437,45.1308,2.87,'δ Cyg'],
    ['gAql',296.5649,10.6133,2.72,'Tarazed'],['bAql',298.8283,6.4067,3.71,'Alshain'],
    ['hLeo',151.8331,16.7627,3.41,'η Leo'],['gLeo',154.9931,19.8415,1.98,'Algieba'],['zLeo',154.1726,23.4173,3.41,'Adhafera'],['mLeo',148.1909,26.0070,3.88,'Rasalas'],
    ['eLeo',146.4628,23.7743,2.98,'ε Leo'],['dLeo',168.5278,20.5231,2.53,'Zosma'],['thLeo',168.5600,15.4296,3.35,'Chertan'],
    ['aGem',113.6495,31.8883,1.58,'Castor'],
    ['bCMa',95.6749,-17.9559,1.97,'Mirzam'],['dCMa',107.0979,-26.3932,1.84,'Wezen'],['hCMa',111.0238,-29.3031,2.45,'Aludra'],
    ['bPeg',345.9436,28.0828,2.42,'Scheat'],['gPeg',3.3090,15.1836,2.84,'Algenib'],
    ['g2Sgr',271.4520,-30.4241,2.99,'Alnasl'],['dSgr',275.2485,-29.8281,2.67,'Kaus Media'],['lSgr',276.9927,-25.4217,2.81,'Kaus Borealis'],
    ['phSgr',281.4141,-26.9908,3.14,'φ Sgr'],['tSgr',286.7350,-27.6704,3.31,'τ Sgr'],['zSgr',285.6530,-29.8801,2.59,'Ascella'],
    ['zTau',84.4112,21.1425,3.03,'ζ Tau'],['th2Tau',67.1656,15.8709,3.41,'θ Tau'],['gTau',64.9483,15.6276,3.65,'γ Tau'],['d1Tau',65.7337,17.5425,3.76,'δ Tau'],['eTau',67.1542,19.1804,3.53,'Ain'],
    ['bTrA',238.7857,-63.4307,2.85,'β TrA'],['gTrA',229.7274,-68.6795,2.89,'γ TrA']
  ];
  // Đường nối: số = sao định vị (0 = Polaris), chuỗi = khoá sao phụ
  const CONSTELLATIONS = [
    { en: 'Orion', vi: 'Lạp Hộ', lines: [[16,13],[13,'dOri'],['dOri',15],[15,'zOri'],['zOri',16],['zOri','kOri'],['dOri',11],[16,'lOri'],['lOri',13]] },
    { en: 'Ursa Major', vi: 'Đại Hùng', lines: [[27,'bUMa'],['bUMa','gUMa'],['gUMa','dUMa'],['dUMa',27],['dUMa',32],[32,'zUMa'],['zUMa',34]] },
    { en: 'Ursa Minor', vi: 'Tiểu Hùng', lines: [[0,'dUMi'],['dUMi','eUMi'],['eUMi','zUMi'],['zUMi',40],[40,'gUMi'],['gUMi','hUMi'],['hUMi','zUMi']] },
    { en: 'Cassiopeia', vi: 'Thiên Hậu', lines: [['bCas',3],[3,'gCas'],['gCas','dCas'],['dCas','eCas']] },
    { en: 'Crux', vi: 'Nam Thập Tự', lines: [[30,31],['bCru','dCru']] },
    { en: 'Centaurus', vi: 'Bán Nhân Mã', lines: [[38,35],[35,36]] },
    { en: 'Scorpius', vi: 'Bọ Cạp', lines: [['bSco','dSco'],['dSco','pSco'],['dSco','sSco'],['sSco',42],[42,'tSco'],['tSco','eSco'],['eSco','m1Sco'],['m1Sco','z2Sco'],['z2Sco','hSco'],['hSco','thSco'],['thSco','i1Sco'],['i1Sco','kSco'],['kSco',45],[45,'uSco']] },
    { en: 'Cygnus', vi: 'Thiên Nga', lines: [[53,'gCyg'],['gCyg','bCyg'],['eCyg','gCyg'],['gCyg','dCyg']] },
    { en: 'Aquila', vi: 'Thiên Ưng', lines: [['gAql',51],[51,'bAql']] },
    { en: 'Leo', vi: 'Sư Tử', lines: [[26,'hLeo'],['hLeo','gLeo'],['gLeo','zLeo'],['zLeo','mLeo'],['mLeo','eLeo'],['gLeo','dLeo'],['dLeo',28],[28,'thLeo'],['thLeo',26],['thLeo','dLeo']] },
    { en: 'Gemini', vi: 'Song Tử', lines: [['aGem',21]] },
    { en: 'Canis Major', vi: 'Đại Khuyển', lines: [['bCMa',18],[18,'dCMa'],['dCMa',19],['dCMa','hCMa']] },
    { en: 'Pegasus', vi: 'Phi Mã', lines: [[57,'bPeg'],['bPeg',1],[1,'gPeg'],['gPeg',57]] },
    { en: 'Sagittarius', vi: 'Nhân Mã', lines: [['g2Sgr','dSgr'],['dSgr',48],[48,'g2Sgr'],['dSgr','lSgr'],['lSgr','phSgr'],['phSgr','dSgr'],['phSgr',50],[50,'tSgr'],['tSgr','zSgr'],['zSgr','phSgr'],['zSgr',48]] },
    { en: 'Taurus', vi: 'Kim Ngưu', lines: [[10,'th2Tau'],['th2Tau','gTau'],['gTau','d1Tau'],['d1Tau','eTau'],['eTau',14],[10,'zTau']] },
    { en: 'Triangulum Australe', vi: 'Nam Tam Giác', lines: [[43,'bTrA'],['bTrA','gTrA'],['gTrA',43]] }
  ];
  const lineKey = r => typeof r === 'number' ? 'star:' + r : 'x:' + r;
  const PLANET_MAG = { sun: -26.7, moon: -12, venus: -4.2, mars: 0.8, jupiter: -2.3, saturn: 0.7 };

  /** Vị trí Az/Alt của mọi thiên thể (định vị + phụ) tại thời điểm và vị trí cho trước — dùng cho bản đồ bầu trời */
  function skyPositions(date, lat, lon) {
    const jd = jdFromDate(date), jde = jd + deltaT(date) / 86400;
    const T = (jde - 2451545) / 36525;
    const g = gast(jd, nutation(T));
    const pts = {};
    for (const b of BODIES) {
      const eq = equatorial(b.id, jde);
      const h = horizontal(eq.ra, eq.dec, g, lat, lon);
      const alt = b.id === 'moon' ? h.hc - eq.hp * cos(h.hc) : h.hc;
      pts[b.id] = { id: b.id, group: b.group, name: b.name, az: h.zn, alt, mag: b.group === 'star' ? b.mag : PLANET_MAG[b.id] };
    }
    for (const [k, ra, dec, mag, name] of EXTRA) {
      const eq = starApparent(ra, dec, 0, 0, jde);
      const h = horizontal(eq.ra, eq.dec, g, lat, lon);
      pts['x:' + k] = { id: 'x:' + k, group: 'extra', name, az: h.zn, alt: h.hc, mag };
    }
    return pts;
  }

  /** Mặt Trời mọc/lặn trong 24 h kể từ t0 (ms UTC). Quy ước Nautical Almanac: mép trên chạm chân trời,
      khúc xạ 34′, mắt ở mực nước biển → độ cao tâm = −(34′ + SD). Không có thì null; up = Mặt Trời trên chân trời lúc t0 */
  function sunRiseSet(t0, lat, lon) {
    const h = ms => { const r = compute('sun', new Date(ms), lat, lon); return r.hc + r.sd + 34 / 60; };
    const STEP = 600000, out = { rise: null, set: null, up: h(t0) > 0 };
    for (let a = t0, ha = h(a); a < t0 + 86400000; a += STEP) {
      const hb = h(a + STEP);
      if ((ha > 0) !== (hb > 0)) {
        let lo = a, hi = a + STEP; // chia đôi tới 1 giây
        while (hi - lo > 1000) { const m = (lo + hi) / 2; if ((h(m) > 0) === (ha > 0)) lo = m; else hi = m; }
        out[hb > 0 ? 'rise' : 'set'] = hi;
      }
      ha = hb;
    }
    return out;
  }

  /* Sai số la bàn: Error = Zn − bearing, chuẩn hoá (−180, 180]; dương = E (la bàn chỉ thấp) */
  function compassError(zn, bearing) {
    let e = norm360(zn - bearing);
    if (e > 180) e -= 360;
    return e;
  }
  /** So sai số (độ) với giới hạn: gyro đưa Gyro Error, mag đưa Deviation. limit = null: ngoài phạm vi điều khoản
   *  gyro: 0.75° × sec(vĩ độ), tới vĩ độ 60° — IMO Res. A.424(XI), Annex, 5.1.2
   *  mag:  5° — RightShip RISQ 3.0, câu 3.13 */
  function compassLimit(type, error, lat) {
    const limit = type === 'mag' ? 5 : Math.abs(lat) <= 60 ? 0.75 / cos(lat) : null;
    // so theo 2 số lẻ như màn hình hiện, tránh báo "0.75° > 0.75°"
    return { limit, over: limit != null && +Math.abs(error).toFixed(2) > +limit.toFixed(2) };
  }

  const api = { compute, compassError, compassLimit, sunRiseSet, skyPositions, CONSTELLATIONS, EXTRA, lineKey, BODIES, STARS, jdFromDate, deltaT, nutation, gast, sun, moon, planet, starApparent, horizontal, norm360 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Astro = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
