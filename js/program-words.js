// Exercise-name matcher for "Import a gym program" (0.24.0). Logic only, no user-visible text.
// matchExercise(name, ex, { families, lang, extraNames }) -> { id, score, alts: [id, ...] } | null
//   name: the exercise as written (English, Danish, Persian, Finglish, gym abbreviations).
//   ex: exercise list [{ id, name, nameEn?, equipment, primary, hidden, twin }]; hidden ones are never returned
//       (their names help their twin). families: [{ key, name, members: [{ id, version }], add? }]
//       (m: ids for `add` entries are derived when they are not in members). extraNames: { id: [names] } optional
//       (e.g. Danish / Persian names of every exercise) used as more search text.
// How: normalise -> translate Danish / Persian / Finglish gym words to English (word tables) -> canonical English
// tokens (abbreviations, plurals, joined words) -> score every exercise (name + family + version + equipment words,
// IDF weights, penalties for missing / extra words) + a bonus for the usual version of a family and for the common
// version of a bare name (DEFAULTS).

// ---------- normalising ----------
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹', AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export function normName(s) {
  return String(s || '').normalize('NFKC').toLowerCase()
    .replace(/[۰-۹]/g, d => FA_DIGITS.indexOf(d)).replace(/[٠-٩]/g, d => AR_DIGITS.indexOf(d))
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه').replace(/[أإٱ]/g, 'ا').replace(/ؤ/g, 'و')
    .replace(/[ً-ٰٟـ]/g, '')          // harakat, tatweel (kashida)
    .replace(/[‌‍‎‏⁦-⁩‪-‮]/g, ' ')   // ZWNJ etc.
    .replace(/['’‘`´]/g, '')                               // farmer's -> farmers, fly's -> flys
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ').trim();
}

// ---------- word tables ----------
// Keys are normalised phrases. A space in a key also matches no space (joined words: سیمکش, jolopa).
// A key ending in '*' also matches the rest of the word (Danish endings: udfaldsskridt, tåhævninger).
const DA = {
  // presses
  'bænkpres*': 'bench press', 'bænk': 'bench', 'skrå bænkpres*': 'incline bench press', 'skråbænkpres*': 'incline bench press', 'skråbænk*': 'incline bench',
  'negativ bænkpres*': 'decline bench press', 'skrå': 'incline', 'negativ': 'decline', 'flad': 'flat',
  'håndvægtspres*': 'dumbbell press', 'skrå håndvægtspres*': 'incline dumbbell press', 'brystpres*': 'chest press',
  'skulderpres*': 'shoulder press', 'militærpres*': 'military press', 'military press': 'military press',
  'fransk press': 'skullcrusher', 'fransk pres': 'skullcrusher', 'armstrækning*': 'push up', 'dips*': 'dip',
  // pulls / rows
  'nedtræk*': 'lat pulldown', 'træk til bryst*': 'lat pulldown', 'træk til brystet': 'lat pulldown', 'hageløft*': 'chin up',
  'roning*': 'row', 'kabelroning*': 'seated cable row', 'opret roning*': 'upright row', 'foroverbøjet*': 'bent over',
  'foroverbøjede': 'bent over', 'rygløft*': 'back extension', 'rygstræk*': 'back extension', 'rygekstension*': 'back extension',
  'skulderløft*': 'shrug', 'dødløft*': 'deadlift', 'rumænsk*': 'romanian', 'stiv benet*': 'stiff leg', 'strakte ben': 'stiff leg',
  // legs
  'knæbøj*': 'squat', 'frontsquat*': 'front squat', 'bulgarsk*': 'bulgarian', 'benpres*': 'leg press', 'benstræk*': 'leg extension',
  'lårcurl*': 'leg curl', 'baglårscurl*': 'leg curl', 'nordisk baglårscurl*': 'nordic', 'nordisk*': 'nordic', 'benbøj*': 'leg curl',
  'tåhævning*': 'calf raise', 'tåløft*': 'calf raise', 'lægløft*': 'calf raise', 'lægpres*': 'calf press', 'udfald*': 'lunge',
  'bækkenløft*': 'glute bridge', 'hoftebøj*': 'hip thrust', 'abduktor*': 'hip abduction', 'adduktor*': 'hip adduction',
  'inderlår*': 'adductor', 'yderlår*': 'abduction', 'step up på bænk': 'step up', 'fra forhøjning': 'deficit',
  'forhøjning': 'deficit',
  // shoulders / arms
  'sidehæv*': 'lateral raise', 'sideløft*': 'lateral raise', 'fronthæv*': 'front raise', 'frontløft*': 'front raise',
  'omvendt flyes': 'reverse fly', 'omvendte flyes': 'reverse fly', 'omvendt*': 'reverse', 'flyes': 'fly', 'kabelflyes': 'cable fly',
  'kabelcross*': 'cable crossover', 'bicepscurl*': 'biceps curl', 'hammercurl*': 'hammer curl', 'scott curl*': 'preacher curl',
  'koncentrationscurl*': 'concentration curl', 'over hovedet': 'overhead',
  // core
  'planke*': 'plank', 'sideplanke*': 'side plank', 'knæløft*': 'knee raise', 'benløft*': 'leg raise', 'mavebøjning*': 'crunch',
  'mavebøj*': 'crunch', 'hængende*': 'hanging', 'russisk twist': 'russian twist', 'elastik*': 'band',
  'skrå crunch*': 'oblique crunch', 'mavehjul*': 'ab roller', 'sidebøjning*': 'side bend', 'hofteløft*': 'hip raise',
  'bagskulderløft*': 'reardelt fly', 'bagskulder*': 'reardelt', 'nakke*': 'neck', 'kropsroning*': 'inverted row',
  'bagudfald*': 'reverse lunge', 'hofteadduktion*': 'hip adduction', 'hofteabduktion*': 'hip abduction', 'stolesquat*': 'chair squat',
  'omvendt rygekstension*': 'reverse hyper', 'udadrotation*': 'external rotation', 'indadrotation*': 'internal rotation',
  'armstrækning* på forhøjning': 'incline push up', 'hævede fødder': 'feet elevated', 'plyometrisk*': 'plyo', 'saksehop*': 'scissors jump',
  'skiftevis': 'alternating', 'kæde*': 'chain', 'kasse*': 'box', 'spring': 'jump', 'hop': 'jump', 'motionscykel*': 'bike',
  'liggecykel*': 'recumbent bike', 'kropsvægt*': 'bodyweight', 'stropper': 'straps', 'medicinbold*': 'medicine ball',
  'træningsbold*': 'exercise ball', 'pilatesbold*': 'exercise ball', 'bold*': 'ball', 'håndfladerne opad': 'palm up',
  'håndfladen opad': 'palm up', 'håndfladerne nedad': 'palm down', 'håndfladen nedad': 'palm down', 'smal fodstilling': 'narrow stance',
  'bred fodstilling': 'wide stance', 'knælende': 'kneeling', 'høj trisse': 'high cable', 'lav trisse': 'low cable',
  'pladebelastet*': 'leverage', 'håndled*': 'wrist', 'koncentration*': 'concentration', 'læg': 'calf', 'lår': 'leg', 'baglår': 'leg',
  'gulv': 'floor', 'vippe': 'seesaw', 'militær': 'military', 'indre': 'inner', 'negativt': 'decline', 'skråt': 'incline', 'bagud': 'reverse',
  // positions / equipment / grips
  'håndvægt*': 'dumbbell', 'stang': 'barbell', 'stangen': 'barbell', 'vægtstang*': 'barbell', 'ez stang*': 'ez bar',
  'lige stang*': 'straight bar', 'reb': 'rope', 'rebet': 'rope', 'v greb*': 'v bar', 'v stang*': 'v bar', 'v håndtag*': 'v bar',
  'kabel': 'cable', 'kabler': 'cable', 'kabelmaskine*': 'cable', 'trisse*': 'cable', 'maskine*': 'machine', 'smithmaskine*': 'smith',
  'bredt greb': 'wide grip', 'bred': 'wide', 'smalt greb': 'close grip', 'smal': 'close', 'underhåndsgreb*': 'underhand',
  'overhåndsgreb*': 'overhand', 'neutralt greb*': 'neutral grip', 'greb': 'grip', 'siddende': 'seated', 'stående': 'standing',
  'liggende': 'lying', 'gående': 'walking', 'baglæns': 'reverse', 'etarms*': 'one arm', 'et arms*': 'one arm', 'enarms*': 'one arm',
  'en arm': 'one arm', 'én arm': 'one arm', 'et ben': 'one leg', 'ét ben': 'one leg', 'etbens*': 'one leg', 'strakt knæ': 'standing',
  'strakt': 'straight', 'på gulvet': 'floor', 'gulv': 'floor', 'bænken': 'bench', 'løbebånd*': 'treadmill', 'romaskine*': 'rower',
  'kondicykel': 'bike', 'cykel': 'bike', 'cykling': 'bike', 'med': '', 'm': '', 'i': '', 'på': '', 'til': '', 'og': '', 'eller': '',
  'pr': '', 'pres': 'press', 'ben': 'leg', 'bryst': 'chest', 'ryg': 'back', 'skulder': 'shoulder', 'skuldre': 'shoulder', 'mave': 'abs',
};
const FA = {
  // chest
  'پرس سینه': 'bench press', 'پرس بالا سینه': 'incline bench press', 'پرس زیر سینه': 'decline bench press',
  'بالا سینه': 'incline', 'زیر سینه': 'decline', 'پرس سینه دست جمع': 'close grip bench press',
  'قفسه سینه': 'fly', 'قفسه': 'fly', 'قفسه معکوس': 'reverse fly', 'پروانه': 'pec deck', 'پک دک': 'pec deck', 'پکدک': 'pec deck',
  'کراس اوور': 'cable crossover', 'کراس اور': 'cable crossover', 'کراس': 'cable crossover', 'شنا سوئدی': 'push up', 'شنا': 'push up',
  'دیپ': 'dip', 'پارالل': 'parallel bar', 'پول اور': 'pullover', 'پلاور': 'pullover', 'سینه': 'chest',
  // back
  'زیربغل سیم کش': 'lat pulldown', 'زیر بغل سیم کش': 'lat pulldown', 'زیربغل': 'row', 'زیر بغل': 'row', 'قایقی': 'seated cable row',
  'پارویی': 'bent over row', 'بارفیکس': 'pull up', 'بارفیکس دست برعکس': 'chin up', 'تی بار': 't bar', 
  'پول داون': 'pulldown', 'پولداون': 'pulldown', 'دست صاف': 'straight arm', 'کشش': 'pulldown', 'فیس پول': 'face pull',
  'ددلیفت': 'deadlift', 'ددلیف': 'deadlift', 'لیفت مرده': 'deadlift', 'رومانیایی': 'romanian', 'رومانی': 'romanian', 'پا صاف': 'stiff leg',
  'سومو': 'sumo', 'فیله کمر': 'back extension', 'هایپراکستنشن': 'back extension', 'هایپر اکستنشن': 'back extension', 'هایپر': 'back extension',
  'شراگ': 'shrug', 'کول': 'shrug', 'فیله کول': 'upright row',
  // shoulders
  'پرس سرشانه': 'shoulder press', 'پرس سر شانه': 'shoulder press', 'سرشانه': 'shoulder', 'سر شانه': 'shoulder', 'پرس': 'press',
  'نشر از جانب': 'lateral raise', 'نشر جانب': 'lateral raise', 'نشر از پهلو': 'lateral raise', 'نشر از جلو': 'front raise',
  'نشر جلو': 'front raise', 'نشر خم': 'reverse fly bent over', 'نشر': 'raise', 'آرنولد': 'arnold', 'میلیتاری': 'military',
  // arms
  'جلو بازو': 'biceps curl', 'پشت بازو سیم کش': 'triceps pushdown', 'پشت بازو': 'triceps extension', 'بازو': 'arm',
  'چکشی': 'hammer', 'لاری': 'preacher', 'تمرکزی': 'concentration', 'کیک بک': 'kickback', 'خوابیده': 'lying',
  'هالتر خوابیده': 'barbell lying', 'اسکال کراشر': 'skullcrusher',
  // legs
  'اسکوات': 'squat', 'اسکات': 'squat', 'هاک اسکوات': 'hack squat', 'هاک': 'hack', 'گابلت': 'goblet', 'بلغاری': 'bulgarian split squat',
  'اسکوات بلغاری': 'bulgarian split squat', 'لانج': 'lunge', 'پرس پا': 'leg press', 'جلو پا': 'leg extension', 'پشت پا': 'leg curl',
  'ساق پا': 'calf raise', 'ساق': 'calf raise', 'هیپ تراست': 'hip thrust', 'پل باسن': 'glute bridge', 'باسن': 'glute',
  'بازکننده ران': 'hip abduction', 'جمع کننده ران': 'hip adduction', 'استپ آپ': 'step up',
  // core
  'کرانچ': 'crunch', 'پلانک': 'plank', 'زیرشکم خلبانی': 'hanging leg raise captain chair', 'خلبانی': 'captain chair',
  'زیرشکم': 'leg raise', 'زیر شکم': 'leg raise', 'آویزان': 'hanging', 'آویزون': 'hanging', 'دراز و نشست': 'sit up',
  'شکم روی میز شیب دار': 'decline sit up', 'شک روی میز شیب دار': 'decline sit up', 'شکم': 'crunch',
  // cardio
  'تردمیل': 'treadmill', 'دوچرخه': 'bike', 'طناب زدن': 'jump rope', 'الپتیکال': 'elliptical', 'پیاده روی': 'walk',
  // equipment / grips / positions
  'هالتر': 'barbell', 'هالتر خمیده': 'ez bar', 'دمبل': 'dumbbell', 'کتل بل': 'kettlebell', 'کتلبل': 'kettlebell', 'اسمیت': 'smith',
  'دستگاه': 'machine', 'ماشین': 'machine', 'سیم کش': 'cable', 'کش': 'band', 'طنابی': 'rope', 'طناب': 'rope', 'وی': 'v bar',
  'میله وی': 'v bar', 'میله v': 'v bar', 'میله هفت': 'v bar', 'مثلثی': 'v bar', 'میله صاف': 'straight bar', 'میله': 'bar',
  'دست باز': 'wide grip', 'دست جمع': 'close grip', 'دست برعکس': 'reverse grip', 'برعکس': 'reverse grip', 'معکوس': 'reverse',
  'تک دست': 'one arm', 'یک دست': 'one arm', 'تک': 'one arm', 'تک پا': 'one leg', 'یک پا': 'one leg', 'خم': 'bent over',
  'نشسته': 'seated', 'ایستاده': 'standing', 'شیب دار': 'incline', 'از پشت سر': 'overhead', 'پشت سر': 'overhead',
  'از پشت': 'behind neck', 'از پایین': 'low to high', 'از بالا': 'high to low', 'اسکوات از جلو': 'front squat',
  'اسکوات جلو': 'front squat', 'اسکات از جلو': 'front squat', 'راه رفتن': 'walking', 'پهلو': 'side', 'جانبی': 'side',
  'نشر جانبی': 'lateral raise', 'شیب منفی': 'decline', 'شیب مثبت': 'incline', 'آبدومینال': 'crunch',
  'نیمکت': 'bench', 'صاف': 'flat', 'زانو زده': 'kneeling', 'زانو': 'knee', 'جعبه': 'box', 'پرش': 'jump', 'پرشی': 'jump',
  'کلین': 'clean', 'جرک': 'jerk', 'یک ضرب': 'snatch', 'دوضرب': 'clean and jerk', 'دو ضرب': 'clean and jerk', 'هنگ': 'hang',
  'پوش پرس': 'push press', 'تراستر': 'thruster', 'ویندمیل': 'windmill', 'یک درمیان': 'alternating', 'یکدرمیان': 'alternating',
  'زنجیر': 'chain', 'پرس زمین': 'floor press', 'زمین': 'floor', 'چرخش روسی': 'russian twist', 'چرخش خارجی': 'external rotation',
  'چرخش داخلی': 'internal rotation', 'چرخش': 'twist', 'ساعد': 'wrist curl', 'گود مورنینگ': 'good morning', 'هالو': 'halo',
  'لندماین': 'landmine', 'ماسل آپ': 'muscle up', 'سورتمه': 'sled', 'فارمر واک': 'farmer walk', 'راه رفتن کشاورز': 'farmer walk',
  'کشاورز': 'farmer', 'توپ طبی': 'medicine ball', 'توپ': 'ball', 'رول شکم': 'ab rollout', 'چرخ شکم': 'ab roller', 'دیوار': 'wall',
  'گردن': 'neck', 'لگن': 'hip', 'داخل ران': 'hip adduction', 'خارج ران': 'hip abduction', 'دمر': 'prone', 'طاق باز': 'supine',
  'آرنج': 'elbow', 'اهرمی': 'leverage', 'فلای': 'fly', 'دست چکشی': 'neutral grip', 'کرانچ پهلو': 'oblique crunch',
  'کرانچ دوچرخه': 'air bike', 'شنای': 'push up', 'بالانس': 'handstand', 'دو': 'two', 'صندلی': 'chair', 'اسکات جلو': 'front squat', 'پشت گردن': 'behind neck', 'از جلو': '', 'با': '', 'روی': '', 'و': '', 'یا': '', 'حرکت': '',
};
const FINGLISH = {
  'press sine': 'bench press', 'press balasine': 'incline bench press', 'press bala sine': 'incline bench press',
  'press zirsine': 'decline bench press', 'press zir sine': 'decline bench press', 'balasine': 'incline', 'zirsine': 'decline',
  'ghafase sine': 'fly', 'ghafaseh sine': 'fly', 'ghafase': 'fly', 'ghafaseh': 'fly', 'sine': 'chest', 'parvane': 'pec deck',
  'pek dek': 'pec deck', 'shena': 'push up', 'shena soedi': 'push up', 'keras over': 'cable crossover',
  'zirbaghal simkesh': 'lat pulldown', 'zir baghal sim kesh': 'lat pulldown', 'zirbaghal': 'row', 'zir baghal': 'row',
  'ghayeghi': 'seated cable row', 'ghayegi': 'seated cable row', 'qayeqi': 'seated cable row', 'parooyi': 'bent over row',
  'paruyi': 'bent over row', 'barfiks': 'pull up', 'barfix': 'pull up', 'dedlift': 'deadlift', 'file kamar': 'back extension',
  'file kool': 'upright row', 'shrag': 'shrug', 'press sarshane': 'shoulder press', 'press sar shane': 'shoulder press',
  'sarshane': 'shoulder', 'sar shane': 'shoulder', 'nashr az janeb': 'lateral raise', 'nashr janeb': 'lateral raise',
  'nashr az jolo': 'front raise', 'nashr jolo': 'front raise', 'nashr kham': 'reverse fly bent over', 'nashr': 'raise',
  'jolo bazoo': 'biceps curl', 'jolo bazu': 'biceps curl', 'posht bazoo simkesh': 'triceps pushdown',
  'posht bazu simkesh': 'triceps pushdown', 'posht bazoo': 'triceps extension', 'posht bazu': 'triceps extension',
  'chakoshi': 'hammer', 'lari': 'preacher', 'tamarkozi': 'concentration', 'eskat': 'squat', 'eskvat': 'squat', 'eskuat': 'squat',
  'lanj': 'lunge', 'press pa': 'leg press', 'jolo pa': 'leg extension', 'posht pa': 'leg curl', 'saq pa': 'calf raise',
  'sagh pa': 'calf raise', 'kranch': 'crunch', 'zirshekam': 'leg raise', 'halter': 'barbell', 'dambel': 'dumbbell',
  'dumbel': 'dumbbell', 'dambl': 'dumbbell', 'simkesh': 'cable', 'sim kesh': 'cable', 'tanabi': 'rope', 'tanab': 'rope',
  'dastgah': 'machine', 'mashin': 'machine', 'dast baz': 'wide grip', 'dast jam': 'close grip', 'dast baraks': 'reverse grip',
  'tak dast': 'one arm', 'tak': 'one arm', 'kham': 'bent over', 'neshaste': 'seated', 'istade': 'standing', 'khabide': 'lying',
  'mile saf': 'straight bar', 'dochakhe': 'bike', 'teredmil': 'treadmill',
};

// English canonical forms (applied to the user's text AND to the exercise names, after plurals are removed).
const EN = {
  // joined words
  'pull down': 'pulldown', 'lat pd': 'lat pulldown', 'pd': 'pushdown', 'push down': 'pushdown',
  'press down': 'pushdown', 'pressdown': 'pushdown', 'tricep pushdown': 'triceps pushdown',
  'straight arm push down': 'straightarm pulldown', 'straight arm pushdown': 'straightarm pulldown',
  'straight arm pulldown': 'straightarm pulldown', 'straight arm pull down': 'straightarm pulldown', 'straight arm': 'straightarm',
  'pull up': 'pullup', 'pullup': 'pullup', 'chin up': 'chinup', 'chinup': 'chinup', 'chin': 'chinup', 'to chin': 'tochin',
  'push up': 'pushup', 'press up': 'pushup', 'pushup': 'pushup', 'sit up': 'situp', 'step up': 'stepup', 'dead lift': 'deadlift',
  'muscle up': 'muscleup', 'skull crusher': 'skullcrusher', 'skull': 'skullcrusher', 'nose breaker': 'skullcrusher',
  'french press': 'skullcrusher', 'pull over': 'pullover', 'kick back': 'kickback', 'good morning': 'goodmorning',
  'face pull': 'facepull', 'l sit': 'lsit', 'cross over': 'crossover', 'cable cross': 'crossover',
  // attachments, bars, equipment
  't bar': 'tbar', 'v bar': 'vbar', 'v handle': 'vbar', 'v grip': 'vbar', 'vgrip': 'vbar', 'triangle': 'vbar',
  'triangle handle': 'vbar', 'ez bar': 'ez', 'ezbar': 'ez', 'ez curl bar': 'ez', 'straight bar': 'straightbar', 'trap bar': 'trapbar',
  'hex bar': 'trapbar', 'smith machine': 'smith', 'sm': 'smith', 'db': 'dumbbell', 'dumbell': 'dumbbell', 'dumbel': 'dumbbell',
  'bb': 'barbell', 'kb': 'kettlebell', 'cable machine': 'cable', 'pulley': 'cable', 'resistance band': 'band', 'exercise band': 'band',
  'tricep': 'triceps', 'bicep': 'biceps', 'deltoid': 'delt', 'bar': '',
  // grips and sides
  'close grip': 'close', 'narrow grip': 'close', 'close hand': 'close', 'narrow stance': 'narrowstance', 'wide stance': 'widestance',
  'wide grip': 'wide', 'reverse grip': 'underhand', 'underhand grip': 'underhand', 'supinated': 'underhand', 'palm up': 'underhand',
  'overhand grip': 'overhand', 'pronated': 'overhand', 'palm down': 'overhand', 'neutral grip': 'neutral', 'palm in': 'neutral',
  'palm facing': 'neutral', 'hammer grip': 'neutral', 'parallel grip': 'neutral', 'single arm': 'onearm', 'one arm': 'onearm',
  'one armed': 'onearm', '1 arm': 'onearm', 'unilateral': 'onearm', '3 point': 'onearm', 'single leg': 'oneleg', 'one leg': 'oneleg',
  'one legged': 'oneleg', 'single legged': 'oneleg', '1 leg': 'oneleg', 'alternate': 'alternating', 'alt': 'alternating',
  'behind the neck': 'behindneck', 'behind neck': 'behindneck', 'bent over': 'bentover', 'bend over': 'bentover',
  'bent arm': 'bentarm', 'bent knee': 'bentknee', 'flat': '', 'inc': 'incline', 'dec': 'decline', 'ext': 'extension',
  'oh': 'overhead', 'low bar': 'lowbar', 'high bar': 'highbar',
  // movements
  'ohp': 'ohp press', 'overhead press': 'ohp press', 'military press': 'military ohp press', 'shoulder press': 'shoulder ohp press',
  'standing press': 'ohp press', 'hammer strength': 'leverage machine', 'high to low': 'hightolow', 'low to high': 'lowtohigh',
  'paused': 'pause', 'ghr': 'glute ham raise', 'wood chop': 'woodchop', 'woodchopper': 'woodchop', 'wood chopper': 'woodchop',
  'get up': 'getup', 'battle rope': 'battlingrope', 'battling rope': 'battlingrope', 'v': 'vbar', 'v up': 'vup', 'v sit': 'vsit',
  'rdl': 'romanian deadlift', 'sldl': 'romanian stiffleg deadlift', 'stiff leg': 'romanian stiffleg', 'stiff legged': 'romanian stiffleg',
  'straight leg deadlift': 'romanian stiffleg deadlift', 'bss': 'bulgarian split squat', 'rfess': 'bulgarian split squat',
  'bulgarian': 'bulgarian split squat', 'bulgarian split squat': 'bulgarian split squat', 'cgbp': 'close bench press',
  'close grip bench': 'close bench press', 'close grip bench press': 'close bench press', 'bp': 'bench press',
  'ham curl': 'leg curl', 'hamstring curl': 'leg curl', 'hammy curl': 'leg curl', 'nordic hamstring curl': 'nordic',
  'nordic hamstring': 'nordic', 'nordic curl': 'nordic', 'lat raise': 'lateral raise', 'side raise': 'lateral raise',
  'side lateral raise': 'lateral raise', 'side lateral': 'lateral raise', 'rear delt fly': 'reardelt fly',
  'rear delt flye': 'reardelt fly', 'rear delt raise': 'reardelt fly', 'rear lateral raise': 'reardelt fly',
  'rear lateral': 'reardelt fly', 'reverse fly': 'reardelt fly', 'reverse flye': 'reardelt fly', 'rear fly': 'reardelt fly',
  'back fly': 'reardelt fly', 'reverse pec deck': 'reardelt fly machine', 'reverse machine fly': 'reardelt fly machine',
  'crossover': 'crossover fly', 'adductor': 'adduction', 'abductor': 'abduction', 'bbb': '', 'boring but big': '',
  'rear delt': 'reardelt', 'pec deck': 'pecdeck', 'pec dec': 'pecdeck', 'butterfly': 'pecdeck', 'machine fly': 'pecdeck',
  'chest fly': 'fly', 'flye': 'fly', 'hyperextension': 'backextension', 'hyper extension': 'backextension',
  'back extension': 'backextension', 'back raise': 'backextension', 'reverse hyperextension': 'reversehyper',
  'reverse hyper': 'reversehyper', 'back squat': 'squat', 'farmer carry': 'farmer walk', 'farmers carry': 'farmer walk',
  'farmers walk': 'farmer walk', 'rower': 'rowing stationary', 'rowing machine': 'rowing stationary', 'indoor row': 'rowing stationary',
  'erg': 'rowing stationary', 'air bike': 'airbike', 'bicycle crunch': 'airbike', 'bicycle': 'airbike', 'bike': 'bicycling stationary', 'stationary bike': 'bicycling stationary',
  'exercise bike': 'bicycling stationary', 'spin bike': 'bicycling stationary', 'cycling': 'bicycling stationary', 'walk': 'walking',
  'jump rope': 'ropejump', 'rope jumping': 'ropejump', 'skipping rope': 'ropejump', 'glute bridge': 'glutebridge',
  'hip bridge': 'glutebridge', 'bridging': 'glutebridge', 'bridge': 'glutebridge', 'captain chair': 'captainchair',
  'captains chair': 'captainchair', 'body row': 'inverted row', 'australian pullup': 'inverted row',
  'low row': 'seated cable row', 'scapula': 'scapular', 'lateral lunge': 'side lunge',
  'pistol': 'pistol squat', 'pistol squat': 'pistol squat', 'scott curl': 'preacher curl', 'scott': 'preacher', 'leg ext': 'leg extension',
};

const STOP = new Set(['with', 'the', 'a', 'an', 'on', 'of', 'and', 'to', 'using', 'for', 'in', 'at', 'from', 'version', 'grip',
  'attachment', 'handle', 'handles', 'position', 'exercise', 'movement', 'or', 'set', 'rep', 'x', 'style', 'your', 'ea', 'each']);
const EQ = { Barbell: 'barbell', Dumbbell: 'dumbbell', Cable: 'cable', Machine: 'machine', Kettlebell: 'kettlebell', Bands: 'band',
  Bodyweight: 'bodyweight' };
const EQUIP = new Set(['barbell', 'dumbbell', 'cable', 'machine', 'kettlebell', 'band', 'bodyweight', 'ez', 'plate']);
// Missing one of these is a small matter (the plan usually leaves it out).
const SOFT = new Set([...EQUIP, 'standing', 'bentover', 'triceps', 'biceps', 'chest', 'arm', 'lat', 'abs', 'back', 'leg',
  'shoulder', 'military', 'two', 'seated', 'lying', 'weight', 'free', 'front']);
const MOVE = new Set(['press', 'curl', 'row', 'squat', 'deadlift', 'pulldown', 'pushdown', 'pullup', 'chinup', 'pushup', 'dip',
  'fly', 'raise', 'extension', 'lunge', 'crunch', 'plank', 'shrug', 'situp', 'stepup', 'kickback', 'skullcrusher', 'thrust',
  'glutebridge', 'swing', 'clean', 'snatch', 'jerk', 'pullover', 'crossover', 'pecdeck', 'facepull', 'backextension', 'treadmill',
  'bicycling', 'rowing', 'walking', 'ohp', 'goodmorning', 'rollout', 'twist', 'jump', 'carry', 'walk', 'pull', 'nordic',
  'reversehyper', 'muscleup', 'lsit', 'ropejump', 'elliptical', 'stairmaster', 'abduction', 'adduction', 'kick', 'hold']);

// Usual version of a bare name (sorted canonical words -> id), on top of "first member of its family".
const DEFAULTS = {
  'curl': 'd:biceps-curls-with-barbell', 'row': 'x:Bent_Over_Barbell_Row', 'bentover row': 'x:Bent_Over_Barbell_Row',
  'dumbbell row': 'x:One-Arm_Dumbbell_Row', 'ohp press': 'x:Standing_Military_Press', 'military ohp press': 'x:Standing_Military_Press',
  'ohp press shoulder': 'd:dumbbell-shoulder-press', 'dip weighted': 'm:triceps-dip-weighted', 'dip': 'x:Parallel_Bar_Dip', 'fly': 'd:dumbbell-flys', 'cable fly': 'd:cable-crossover',
  'calf raise': 'd:standing-calf-raises-using-machine', 'goblet squat': 'm:goblet-squat-dumbbell', 'lunge': 'd:dumbbell-lunges',
  'chest press': 'd:machine-bench-press', 'leg curl': 'd:lying-leg-curl-machine', 'kettlebell swing': 'm:kettlebell-swing-two-hands',
  'swing': 'm:kettlebell-swing-two-hands', 'dumbbell press': 'd:bench-press-dumbbell', 'bench press': 'd:bench-press', 'barbell bench press': 'd:bench-press',
  'pushdown': 'd:triceps-pushdown-with-cable', 'pushdown triceps': 'd:triceps-pushdown-with-cable', 'lat pulldown': 'x:Wide-Grip_Lat_Pulldown',
  'pulldown': 'x:Wide-Grip_Lat_Pulldown', 'squat': 'd:barbell-squat', 'barbell row': 'x:Bent_Over_Barbell_Row',
  'fly reardelt': 'm:reverse-fly-dumbbells-bent-over', 'cable curl': 'd:standing-biceps-curl-with-cable',
  'pistol squat': 'm:pistol-squat-bodyweight', 'skullcrusher': 'x:EZ-Bar_Skullcrusher', 'nordic': 'x:Floor_Glute-Ham_Raise',
  'deadlift romanian stiffleg': 'x:Stiff-Legged_Barbell_Deadlift', 'extension overhead triceps': 'd:standing-triceps-extension-2', 'deadlift': 'd:barbell-dead-lifts', 'press': 'd:bench-press',
};

// ---------- compiled tables ----------
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function compile(table, joinable) {
  const keys = Object.keys(table).sort((a, b) => b.length - a.length);
  const map = new Map();
  const parts = keys.map(k => {
    const star = k.endsWith('*'), base = star ? k.slice(0, -1) : k;
    map.set(base, table[k]);
    let p = base.split(' ').map(esc).join(joinable ? ' ?' : ' ');
    return star ? p + '\\p{L}*' : p;
  });
  const re = new RegExp('(?<![\\p{L}\\p{N}])(?:' + parts.join('|') + ')(?![\\p{L}\\p{N}])', 'gu');
  const stars = keys.filter(k => k.endsWith('*')).map(k => k.slice(0, -1)).sort((a, b) => b.length - a.length);
  return s => s.replace(re, m => {
    const k = m;
    if (map.has(k)) return ' ' + map.get(k) + ' ';
    const j = [...map.keys()].find(x => x.replace(/ /g, '') === k.replace(/ /g, ''));
    if (j != null) return ' ' + map.get(j) + ' ';
    const st = stars.find(x => k.replace(/ /g, '').startsWith(x.replace(/ /g, '')));
    return st != null ? ' ' + map.get(st) + ' ' : m;
  });
}
const foreign = compile({ ...FINGLISH, ...DA, ...FA }, true);
const english1 = compile(EN, false);
const english = s => english1(english1(s));

const KEEP_S = new Set(['pres', 'biceps', 'triceps', 'abs', 'press', 'pres', 'plus', 'series', 'chess', 'swiss', 'cross', 'ups', 'downs', 'ins']);
function singular(w) {
  if (!/^[a-z]+$/.test(w)) return w;
  if (w === 'ups') return 'up';
  if (w === 'downs') return 'down';
  if (w.length < 4 || KEEP_S.has(w)) return w;
  if (w === 'flyes' || w === 'flies' || w === 'flys') return 'fly';
  if (/ies$/.test(w)) return w.slice(0, -3) + 'y';
  if (/(ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (/ves$/.test(w)) return w.slice(0, -3) + 'f';
  if (/(ss|us|is)$/.test(w)) return w;
  return w.endsWith('s') ? w.slice(0, -1) : w;
}

// Text -> canonical English token list.
const daSplit = s => s.replace(/(?<![\p{L}])kabel(?=\p{L}{3,})/gu, 'kabel ')
  .replace(/(?<=[a-zæøå]{3,})(maskinen?|pres|roning)(?![\p{L}])/gu, ' $1');
export function words(s, { query = false } = {}) {
  let t = foreign(' ' + daSplit(normName(s)) + ' ');
  t = t.split(/\s+/).filter(Boolean).map(singular).join(' ');
  t = english(' ' + t + ' ');
  let w = t.split(/\s+/).filter(x => x && !STOP.has(x) && !/^\d+$/.test(x)).map(singular);
  let set = [...new Set(w)];
  if (set.includes('curl') && !set.includes('leg') && !set.includes('wrist')) set = set.filter(x => x !== 'biceps');
  if (query) set = inferMove(set);
  return set;
}
const ROWKIND = ['upright', 'high', 'onearm', 'reardelt', 'kneeling', 'standing', 'tbar', 'inverted', 'bentover', 'seal',
  'machine', 'smith', 'renegade', 'pendlay'];
function inferMove(q) {
  const has = x => q.includes(x), add = (...a) => { for (const x of a) if (!q.includes(x)) q.push(x); };
  if (has('row') && (has('cable') || has('seated')) && !ROWKIND.some(has)) add('seated', 'cable');
  if (has('fly') && has('machine') && !has('reardelt')) add('pecdeck');
  const drop = x => { const i = q.indexOf(x); if (i >= 0) q.splice(i, 1); };
  if (has('pushdown') && ['overhead', 'lying', 'incline', 'kneeling'].some(has)) { drop('pushdown'); add('extension'); }
  if (has('dip')) drop('extension');
  if (has('curl') && has('underhand')) { drop('underhand'); add('reverse'); }
  if (has('pulldown') && !has('straightarm')) add('lat');
  if (has('extension') && !['leg', 'backextension', 'hip', 'wrist', 'neck', 'back'].some(has)) add('triceps');
  if (q.some(x => MOVE.has(x))) return q;
  if (has('bench') || has('incline') || has('decline')) add('press');
  else if (has('calf')) add('raise');
  else if (has('tbar')) add('row');
  else if (has('biceps')) add('curl');
  else if (has('triceps')) add('extension');
  else if (has('cable') && has('seated')) add('row');
  else if (has('cable') || has('lat')) add('lat', 'pulldown');
  return q;
}

// ---------- index ----------
const cache = new WeakMap();
function famKey(families) { return families || []; }
function buildIndex(ex, families, extraNames) {
  const byId = new Map(ex.map(e => [e.id, e]));
  const visible = id => { const e = byId.get(id); return e && !e.hidden ? e : null; };
  const target = id => { const e = byId.get(id); if (!e) return null; if (!e.hidden) return e; return e.twin ? visible(e.twin) : null; };
  const docs = new Map();      // id -> { id, names: [Set], ver: Set, fam: [Set], famAll: Set, eq, fk, first }
  const doc = e => {
    if (!docs.has(e.id)) docs.set(e.id, { id: e.id, names: [], ver: new Set(), fam: [], famAll: new Set(), eq: EQ[e.equipment] || null,
      fk: null, first: false, m: e.id.startsWith('m:') });
    return docs.get(e.id);
  };
  for (const e of ex) if (!e.hidden) {
    const d = doc(e);
    if (/smith/i.test(e.nameEn || e.name)) d.smith = true;
    d.names.push(new Set(words(e.nameEn || e.name)));
    if (e.nameEn && e.name && e.name !== e.nameEn) d.names.push(new Set(words(e.name)));
    for (const n of (extraNames && extraNames[e.id]) || []) d.names.push(new Set(words(n)));
  }
  for (const e of ex) if (e.hidden) { const t = target(e.id); if (t) doc(t).names.push(new Set(words(e.nameEn || e.name))); }
  const famOf = new Map();
  for (const f of families || []) {
    const members = [...(f.members || [])];
    for (const a of f.add || []) {
      const id = 'm:' + a.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (!members.some(m => m.id === id)) members.push({ id, version: a.version });
    }
    const alts = String(f.name).split(/\s+and\s+|\s*&\s*|[()]/).map(x => new Set(words(x).filter(w => !EQUIP.has(w)))).filter(x => x.size);
    const all = new Set(alts.flatMap(a => [...a]));
    let first = true;
    for (const m of members) {
      const t = target(m.id); if (!t || famOf.has(t.id)) continue;
      const d = doc(t); famOf.set(t.id, f.key);
      d.fk = f.key; d.fam = alts; d.famAll = all; d.first = first; first = false;
      for (const w of words(m.version || '')) if (!EQUIP.has(w) || w !== d.eq) d.ver.add(w);
    }
  }
  // IDF over every word an exercise knows
  const df = new Map(); let n = 0;
  for (const d of docs.values()) {
    if (!d.names.length) continue; n++;
    const all = new Set([...d.names.flatMap(s => [...s]), ...d.ver, ...d.famAll]);
    for (const w of all) df.set(w, (df.get(w) || 0) + 1);
  }
  const weight = w => { const f = df.get(w); if (!f) return 0; return Math.min(3.5, Math.max(0.4, Math.log((n + 1) / (f + 0.5)))); };
  return { docs: [...docs.values()].filter(d => d.names.length), weight, famOf };
}

// ---------- scoring ----------
// A query word found in the name or version counts fully, in the family name 0.8, only as the equipment 0.7.
// Missing query words cost their weight (SOFT ones less, FREE ones nothing); words the exercise has but the query
// lacks cost a little (rare words capped, so an odd version word never decides alone).
const FREE = new Set(['standing']);
const KIND = new Set(['barbell', 'dumbbell', 'cable', 'machine', 'kettlebell', 'band', 'smith', 'ez']);
const CHEAP = new Set(['barbell', 'dumbbell', 'cable', 'machine', 'kettlebell', 'bodyweight', 'ez', 'standing']);
function scoreDoc(d, q, W, bonusId) {
  let best = -Infinity, cov = 0;
  for (const N of d.names) {
    let s = 0, c = 0;
    for (const w of q) {
      const wt = W(w); if (!wt) continue;
      const f = FREE.has(w) ? 0.3 : 1;
      if (N.has(w) || d.ver.has(w)) { s += f * wt; c += wt; }
      else if (d.famAll.has(w)) { s += f * (d.first ? 1 : 0.8) * wt; c += wt; }
      else if (w === d.eq && !d.smith) { s += f * 0.7 * wt; c += wt; }
      else s -= (FREE.has(w) ? 0 : SOFT.has(w) ? 0.4 : 1) * wt;
    }
    // the plan names equipment this exercise does not use
    const qe = q.filter(w => KIND.has(w));
    if (qe.length && !qe.some(w => N.has(w) || d.ver.has(w) || (w === d.eq && !d.smith) || (w === 'ez' && d.eq === 'barbell'))) s -= 2;
    const X = w => Math.min(2, W(w));
    for (const w of N) if (!q.includes(w)) s -= (CHEAP.has(w) ? 0.12 : 0.3) * X(w);
    for (const w of d.ver) if (!q.includes(w) && !N.has(w)) s -= (CHEAP.has(w) ? 0.05 : 0.1) * X(w);
    if (d.fam.length) {
      let m = Infinity;
      for (const a of d.fam) { let x = 0; for (const w of a) if (!q.includes(w) && !N.has(w)) x += X(w); m = Math.min(m, x); }
      s -= 0.2 * m;
    }
    if (s > best) { best = s; cov = c; }
  }
  if (d.first) best += 0.5;
  if (d.id === bonusId) best += 3;
  if (d.m) best -= 0.05;
  return { s: best, cov };
}

function rank(q, idx) {
  const key = q.filter(w => idx.weight(w) > 0).sort().join(' ');
  const bonusId = DEFAULTS[key] || null;
  return idx.docs.map(d => ({ d, ...scoreDoc(d, q, idx.weight, bonusId) })).sort((a, b) => b.s - a.s);
}

// Splits "A or B" / "A eller B" / "A یا B" / "A (or B)" into [A, B, ...].
function alternatives(name) {
  const s = String(name || '');
  const out = [];
  const main = s.replace(/\((?:or|eller|یا|alt\.?|alternate with)\s+([^)]*)\)/gi, (m, b) => { out.push(b); return ' '; });
  const parts = main.split(/\s+(?:or|eller|یا)\s+|\s*\/\s*(?=[^\d])/i).map(x => x.trim()).filter(Boolean);
  return [...parts, ...out];
}

// Top n candidates with scores (for tests and tuning).
export function explain(name, ex, opts = {}, n = 6) {
  matchExercise(name, ex, opts);
  const c = cache.get(ex); const q = unglue(words(alternatives(name)[0] || name, { query: true }), c.idx.weight);
  return { q, top: rank(q, c.idx).slice(0, n).map(x => ({ id: x.d.id, s: Math.round(x.s * 100) / 100, cov: Math.round(x.cov * 100) / 100 })) };
}

function unglue(q, W) {
  const out = [];
  for (const w of q) {
    let done = false;
    if (!W(w) && /^\p{L}{6,}$/u.test(w)) {
      for (let i = 3; i <= w.length - 3 && !done; i++) {
        const a = words(w.slice(0, i)), b = words(w.slice(i));
        if (a.length === 1 && b.length === 1 && W(a[0]) && W(b[0])) { out.push(a[0], b[0]); done = true; }
      }
    }
    if (!done) out.push(w);
  }
  return [...new Set(out)];
}

export function matchExercise(name, ex, { families, lang, extraNames } = {}) {
  if (!name || !ex || !ex.length) return null;
  let c = cache.get(ex);
  if (!c || c.families !== famKey(families) || c.extraNames !== extraNames) {
    c = { families: famKey(families), extraNames, idx: buildIndex(ex, families, extraNames) };
    cache.set(ex, c);
  }
  const idx = c.idx;
  const [first, ...others] = alternatives(name);
  const q = unglue(words(first || name, { query: true }), idx.weight);
  const known = q.filter(w => idx.weight(w) > 0);
  if (!known.length) return null;
  // most words unknown ("made up thing" only knows "up") → no match; half unknown → a low score (shown as "not sure")
  const plain = q.filter(w => w.length >= 3 && !/^\d/.test(w)), unknown = plain.filter(w => !(idx.weight(w) > 0)).length;
  if (plain.length && unknown * 2 > plain.length) return null;
  const sure = unknown && unknown * 2 === plain.length ? 0.5 : 1;
  const r = rank(q, idx);
  const top = r[0];
  const total = known.reduce((a, w) => a + idx.weight(w), 0);
  const score = Math.max(0, Math.min(1, top.s / total)) * sure;
  if (top.cov < 0.45 * total || top.s <= 0) return null;
  const alts = [];
  for (const o of others) {
    const oq = words(o, { query: true });
    if (!oq.some(w => idx.weight(w) > 0)) continue;
    const or = rank(oq, idx)[0];
    if (or && or.d.id !== top.d.id && !alts.includes(or.d.id)) alts.push(or.d.id);
  }
  const fk = top.d.fk;
  for (const x of r.slice(1)) if (fk && x.d.fk === fk && alts.length < 5 && !alts.includes(x.d.id)) alts.push(x.d.id);
  for (const x of r.slice(1)) { if (alts.length >= 5) break; if (!alts.includes(x.d.id)) alts.push(x.d.id); }
  return { id: top.d.id, score: Math.round(score * 100) / 100, alts: alts.slice(0, 5) };
}
