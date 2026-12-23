// Astana map data in local metres: x = east, y = north, origin 51.12°N 71.43°E
// (1° lon = 69 900 m, 1° lat = 111 200 m at this latitude). Landmark positions are from their published coordinates.
export const ll = (lat, lon) => [(lon - 71.43) * 69900, (lat - 51.12) * 111200];

export const LM = {
  arch:       { name: 'Мәңгілік Ел', sub: 'Триумфальная арка, 20 м', p: ll(51.104306, 71.430083) },
  baiterek:   { name: 'Бәйтерек', sub: 'монумент, 105 м', p: ll(51.12828, 71.43051) },
  khanShatyr: { name: 'Хан Шатыр', sub: 'шатёр Нормана Фостера, 150 м', p: ll(51.13222, 71.40389) },
  akorda:     { name: 'Ақорда', sub: 'резиденция президента, 80 м', p: ll(51.12583, 71.44639) },
  pyramid:    { name: 'Пирамида', sub: 'Дворец мира и согласия, 62 м', p: ll(51.12302, 71.46364) },
  kazakhEli:  { name: 'Қазақ Елі', sub: 'монумент на площади Независимости, 91 м', p: ll(51.12286, 71.47050) },
  mosque:     { name: 'Хазрет Султан', sub: 'мечеть, минареты 77 м, купол 51 м', p: ll(51.12543, 71.47217) },
  nurAlem:    { name: 'Нұр Әлем', sub: 'сфера ЭКСПО-2017, 80 м', p: ll(51.08921, 71.41607) },
};
// the Nurzhol axis: Ak Orda -> Baiterek -> Khan Shatyr
export const AXIS = (() => {
  const a = LM.akorda.p, b = LM.khanShatyr.p; const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { a, b, L, d, n: [d[1], -d[0]] };   // n points north of the axis
})();
export const onAxis = (t, off = 0) => [AXIS.a[0] + AXIS.d[0] * t + AXIS.n[0] * off, AXIS.a[1] + AXIS.d[1] * t + AXIS.n[1] * off];

// extra named buildings placed by their position relative to the axis
export const EXTRA = {
  goldenN: onAxis(260, 105), goldenS: onAxis(260, -105),     // the two golden towers flanking the boulevard by Ak Orda
  kmg: onAxis(2380, 0),                                        // KazMunayGas HQ arching over the boulevard
  transport: onAxis(560, -330),                                // Transport Tower
  concert: onAxis(1950, 330),                                  // Central Concert Hall "Kazakhstan"
};

// Esil (Ishim) river centreline [x, y, halfWidth]
export const RIVER = [
  [5600, -420, 70], [4300, -60, 70], [3400, 105, 72], [2700, 140, 75], [2120, 95, 78], [1760, 230, 80], [1630, 600, 80],
  [1590, 1100, 82], [1480, 1650, 85], [1160, 2050, 88], [600, 2260, 90], [-200, 2240, 90], [-900, 2060, 88],
  [-1500, 1885, 85], [-2100, 1800, 82], [-2700, 1650, 80], [-3400, 1350, 78], [-4300, 960, 75],
];

// road network: [name, lanes per direction, control points]; centre lines are smoothed and resampled in city.js
const A = AXIS;
export const ROADS = [
  ['Мәңгілік Ел', 4, [[-860, -4300], [-690, -3300], [-330, -2480], LM.arch.p, [230, -1000], [420, -320], [610, 230], onAxis(-60, -175)]],
  ['Орынбор', 3, [[-2750, -1690], [-1300, -1722], LM.arch.p, [1300, -1762], [2650, -1790]]],
  ['Қабанбай батыр', 3, [[-1720, -4300], [-1610, -2500], [-1510, -1000], [-1420, 420], onAxis(2560, -175), onAxis(2700, 120), [-1420, 1660]]],
  ['Тұран', 3, [[-2780, -4200], [-2640, -1500], [-2530, 600], [-2440, 1560]]],
  ['Нұржол оңтүстік', 2, [onAxis(-60, -175), onAxis(600, -175), onAxis(1200, -175), onAxis(1800, -175), onAxis(2560, -175), onAxis(3100, -175)]],
  ['Нұржол солтүстік', 2, [onAxis(-60, 175), onAxis(600, 175), onAxis(1200, 175), onAxis(1800, 175), onAxis(2560, 175), onAxis(3100, 175)]],
  ['Ақорда айналма', 2, [onAxis(-60, -175), onAxis(-260, -140), onAxis(-330, 0), onAxis(-260, 140), onAxis(-60, 175)]],
  ['Көпір — Тәуелсіздік', 3, [onAxis(-260, -140), [1500, 350], [1900, 330], [2280, 345], [2470, 230]]],
  ['Тәуелсіздік', 3, [[1880, -1250], [2080, -560], [2290, -60], [2470, 230], [2536, 318], [2738, 604], [3000, 1000], [3320, 1560]]],
  ['Жағалау', 2, [[-1420, 1660], [-700, 1820], [0, 1980], [700, 1960], [1180, 1700], [1340, 1250], [1360, 800], onAxis(-60, 175)]],
  ['Сарайшық', 2, [[2470, 900], [2860, 905], [3300, 930], [3700, 960]]],
  ['ЭКСПО оңтүстік', 3, [[-2750, -3320], [-1660, -3310], [-690, -3300], [400, -3270], [1300, -3200]]],
  ['Сығанақ', 3, [[-2700, -620], [-1500, -650], [330, -655], [2080, -560]]],
  ['Түркістан', 2, [[-1550, -2480], [-330, -2480], [1000, -2460]]],
  ['Республика', 3, [[620, 1960], [650, 2600], [700, 3500]]],
  ['Абай', 2, [[-1300, 2950], [650, 2900], [2400, 2950]]],
  ['Бейбітшілік', 2, [[-600, 2200], [-650, 3450]]],
  ['Достық', 2, [onAxis(1200, -175), [-130, 300], [-60, -650]]],
  ['Қонаев', 2, [onAxis(1200, 175), [380, 1330], [420, 1980]]],
  ['Үлытау', 2, [[-1500, -1000], [230, -1000], [1100, -980]]],
];

// parks and plazas: polygons (paving vs grass)
export const PARKS = [
  // botanical garden between Kabanbai batyr, Orynbor, Turkistan and Bukar zhyrau
  [[-1385, -1150], [-440, -1362], [-600, -2062], [-1535, -1855]],
  // Presidential park around the Pyramid (right bank)
  [[1900, 150], [2470, 230], [2400, 520], [2050, 600], [1850, 420]],
  // Independence square, the Pyramid's park and the mosque grounds (right bank)
  [[2560, 120], [3160, 140], [3160, 830], [2700, 840], [2560, 600]],
];
export const PLAZAS = [
  // Nurzhol boulevard: a 130 m wide paved strip from Ak Orda to Khan Shatyr
  [onAxis(70, -62), onAxis(2930, -62), onAxis(2930, 62), onAxis(70, 62)],
  // Independence square with the Kazakh Eli monument
  [[2600, 150], [2900, 170], [2930, 520], [2640, 500]],
  // forecourt of the mosque towards Tauelsizdik avenue
  [[2760, 500], [3060, 500], [3060, 720], [2760, 720]],
];
export const TOUR = ['arch', 'baiterek', 'akorda', 'pyramid', 'kazakhEli', 'mosque', 'khanShatyr', 'nurAlem'];
export const BOUNDS = { x0: -3600, x1: 4300, y0: -4600, y1: 5200 };
