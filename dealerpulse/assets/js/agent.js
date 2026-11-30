/* DealerPulse agent engine (prototype).
   A deterministic, multilingual (English / Roman Urdu / Arabic) dealership service agent.
   In production this is replaced by an LLM with tool calls (check_slots, book_appointment,
   lookup_status, handoff) — the conversation contract and events stay the same.
   Depends on window.DP (core.js). Exposes DP.Agent and DP.mountChat. */
(function () {
  'use strict';
  const DP = window.DP;

  // ---------- copy ----------
  const AR_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const EN_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const T = {
    en: {
      greet: (a, d) => `Hi! I'm ${a}, the virtual service assistant for ${d} 👋\nI can book a service, check if your car is ready, share prices, or set up a test drive. How can I help?`,
      hello: 'Hi again! How can I help?',
      menu: ['Book a service', 'Is my car ready?', 'Prices', 'Test drive', 'Opening hours'],
      askService: 'Sure! What does the car need?',
      askVehicle: 'Which car is it? Model and year, e.g. "Corolla 2021".',
      askDay: 'What day suits you?',
      slots: (day) => `Open slots for ${day}:`,
      noSlots: (day) => `Sorry, ${day} is fully booked.`,
      closed: (day) => `We're closed on ${day}.`,
      notAvail: (t) => `${t} isn't available. The closest open slots are:`,
      askName: 'Great. What name should I put the booking under?',
      confirm: (s) => `Please confirm:\n🔧 ${s.service}\n🚗 ${s.vehicle}\n📅 ${s.when}\n💰 ${s.price}\n\nShall I book it?`,
      estimate: (p, m) => `Estimate ${p} · about ${m} min`,
      priceTbc: 'Your advisor will confirm the price',
      confirmChips: ['Yes, book it', 'Change time'],
      booked: (ref) => `✅ You're booked! Reference ${ref}.\nWe'll send a WhatsApp reminder the day before. Anything else I can help with?`,
      priceOne: (svc, p, m) => `${svc} costs ${p} and takes about ${m} min. Want me to book it?`,
      priceChips: ['Yes, book it', 'Other prices'],
      priceList: (lines) => `Our most popular services:\n${lines}\n\nWhich one would you like to book?`,
      askRef: 'Sure — what\'s your booking reference or number plate?',
      status: [
        (car, amt) => `✅ Good news — ${car} is ready for pickup! Final bill: ${amt}.`,
        (car) => `🔧 ${car} is in final wash and quality check. It'll be ready by 5:30 PM today — I'll message you the moment it's done.`,
        (car) => `⏳ ${car} is waiting for a part that arrives tomorrow morning. Your advisor will call you by 11:00 AM with an update.`
      ],
      yourCar: 'your car',
      hours: (lines, addr) => `Our service hours:\n${lines}\n\n📍 ${addr}`,
      closedWord: 'Closed',
      askModel: 'Which model would you like to test drive?',
      askTdName: 'Perfect. What\'s your name? A sales consultant will confirm with you.',
      tdDone: (m, w) => `✅ Test drive booked: ${m}, ${w}.\nA sales consultant will call you shortly to confirm and share finance options.`,
      recall: 'Recall work is always free of charge and usually takes about 45 minutes. Shall I book a recall inspection?',
      recallChips: ['Yes, book it', 'Not now'],
      handoff: (n) => `No problem — I've alerted our service advisor and shared this conversation. They'll call you back within 15 minutes (or you can call ${n}).`,
      thanks: 'You\'re welcome! 😊 Have a great day.',
      cancel: 'No problem, I\'ve stopped that. What else can I help with?',
      fallback: 'Sorry, I didn\'t quite get that. I can help with:',
      fallback2: 'Let me get a person to help you with this.',
      ok: 'No problem! Anything else?',
      today: 'today', tomorrow: 'tomorrow',
      dayChips: ['Today', 'Tomorrow'],
      at: 'at',
      recallName: 'Recall inspection'
    },
    ur: {
      greet: (a, d) => `Assalam o alaikum! Main ${a} hoon, ${d} ki virtual service assistant 👋\nService booking, gari ka status, prices ya test drive — batayein kya madad karoon?`,
      hello: 'Ji, batayein kya madad karoon?',
      menu: ['Service book karni hai', 'Gari tayyar hai?', 'Prices', 'Test drive', 'Timing'],
      askService: 'Zaroor! Gari mein kya kaam karwana hai?',
      askVehicle: 'Kaunsi gari hai? Model aur saal, jaise "Corolla 2021".',
      askDay: 'Kaunsa din theek rahega?',
      slots: (day) => `${day} ke yeh slots available hain:`,
      noSlots: (day) => `Maazrat, ${day} fully booked hai.`,
      closed: (day) => `${day} ko hum band hote hain.`,
      notAvail: (t) => `${t} available nahi hai. Qareeb ke slots yeh hain:`,
      askName: 'Bohat acha. Booking kis naam se karoon?',
      confirm: (s) => `Confirm kar dein:\n🔧 ${s.service}\n🚗 ${s.vehicle}\n📅 ${s.when}\n💰 ${s.price}\n\nBook kar doon?`,
      estimate: (p, m) => `Andaza ${p} · takreeban ${m} min`,
      priceTbc: 'Price aapka advisor confirm karega',
      confirmChips: ['Haan, book kar dein', 'Time change karna hai'],
      booked: (ref) => `✅ Booking confirm! Reference ${ref}.\nEk din pehle WhatsApp par reminder aa jaye ga. Aur koi madad?`,
      priceOne: (svc, p, m) => `${svc} ${p} mein hoti hai, takreeban ${m} min lagte hain. Booking kar doon?`,
      priceChips: ['Haan, book kar dein', 'Baqi prices'],
      priceList: (lines) => `Hamari popular services:\n${lines}\n\nKaunsi book karni hai?`,
      askRef: 'Zaroor — booking reference ya gari ka number bata dein?',
      status: [
        (car, amt) => `✅ Khushkhabri — ${car} pickup ke liye tayyar hai! Final bill: ${amt}.`,
        (car) => `🔧 ${car} final wash aur quality check mein hai. Aaj 5:30 PM tak ready ho jaye gi — ready hote hi message kar doon gi.`,
        (car) => `⏳ ${car} ka ek part kal subah aa raha hai. Aapka advisor 11:00 AM tak update de ga.`
      ],
      yourCar: 'aapki gari',
      hours: (lines, addr) => `Hamari service timings:\n${lines}\n\n📍 ${addr}`,
      closedWord: 'Band',
      askModel: 'Kaunse model ki test drive leni hai?',
      askTdName: 'Perfect. Aapka naam? Sales consultant aap se confirm kare ga.',
      tdDone: (m, w) => `✅ Test drive book: ${m}, ${w}.\nHamara sales consultant jald call kar ke confirm kare ga aur finance options bhi bataye ga.`,
      recall: 'Recall ka kaam bilkul free hota hai, takreeban 45 minute lagte hain. Recall inspection book kar doon?',
      recallChips: ['Haan, book kar dein', 'Abhi nahi'],
      handoff: (n) => `Koi baat nahi — maine service advisor ko yeh conversation bhej di hai. Woh 15 minute mein call karein ge (ya aap ${n} par call kar lein).`,
      thanks: 'Shukriya! 😊 Allah Hafiz.',
      cancel: 'Theek hai, rok diya. Aur kya madad karoon?',
      fallback: 'Maazrat, samajh nahi aayi. Main in cheezon mein madad kar sakti hoon:',
      fallback2: 'Main aapko kisi staff member se connect karti hoon.',
      ok: 'Koi baat nahi! Aur kuch?',
      today: 'aaj', tomorrow: 'kal',
      dayChips: ['Aaj', 'Kal'],
      at: '',
      recallName: 'Recall inspection'
    },
    ar: {
      greet: (a, d) => `أهلاً وسهلاً! أنا ${a}، المساعدة الافتراضية لخدمة ${d} 👋\nأقدر أحجز لك موعد صيانة، أتأكد إذا سيارتك جاهزة، أعطيك الأسعار، أو أرتب تجربة قيادة. كيف أقدر أساعدك؟`,
      hello: 'أهلاً! كيف أقدر أساعدك؟',
      menu: ['حجز صيانة', 'هل سيارتي جاهزة؟', 'الأسعار', 'تجربة قيادة', 'ساعات العمل'],
      askService: 'أكيد! وش تحتاج السيارة؟',
      askVehicle: 'وش نوع السيارة؟ الموديل والسنة، مثل "كامري 2021".',
      askDay: 'أي يوم يناسبك؟',
      slots: (day) => `المواعيد المتاحة ${day}:`,
      noSlots: (day) => `للأسف ${day} محجوز بالكامل.`,
      closed: (day) => `نحن مغلقون يوم ${day}.`,
      notAvail: (t) => `${t} غير متاح. أقرب المواعيد المتاحة:`,
      askName: 'ممتاز. باسم من أسجل الحجز؟',
      confirm: (s) => `أكد الحجز من فضلك:\n🔧 ${s.service}\n🚗 ${s.vehicle}\n📅 ${s.when}\n💰 ${s.price}\n\nأأكد الحجز؟`,
      estimate: (p, m) => `التكلفة التقديرية ${p} · حوالي ${m} دقيقة`,
      priceTbc: 'مستشار الخدمة بيأكد لك السعر',
      confirmChips: ['نعم، أكد الحجز', 'غير الموعد'],
      booked: (ref) => `✅ تم الحجز! رقم المرجع ${ref}.\nبنرسل لك تذكير على الواتساب قبلها بيوم. أقدر أساعدك بشي ثاني؟`,
      priceOne: (svc, p, m) => `${svc} بسعر ${p} وتاخذ حوالي ${m} دقيقة. أحجز لك؟`,
      priceChips: ['نعم، أكد الحجز', 'أسعار ثانية'],
      priceList: (lines) => `أكثر الخدمات طلباً:\n${lines}\n\nأي خدمة تبي تحجز؟`,
      askRef: 'أكيد — عطني رقم الحجز أو رقم اللوحة؟',
      status: [
        (car, amt) => `✅ خبر حلو — ${car} جاهزة للاستلام! الفاتورة النهائية: ${amt}.`,
        (car) => `🔧 ${car} في الغسيل النهائي وفحص الجودة. بتكون جاهزة الساعة 5:30 مساءً اليوم — وبرسل لك أول ما تخلص.`,
        (car) => `⏳ ${car} تنتظر قطعة توصل بكرة الصبح. مستشار الخدمة بيتصل فيك قبل الساعة 11:00 صباحاً.`
      ],
      yourCar: 'سيارتك',
      hours: (lines, addr) => `أوقات عمل الصيانة:\n${lines}\n\n📍 ${addr}`,
      closedWord: 'مغلق',
      askModel: 'أي موديل تبي تجربه؟',
      askTdName: 'ممتاز. وش اسمك؟ مستشار المبيعات بيأكد معك.',
      tdDone: (m, w) => `✅ تم حجز تجربة القيادة: ${m}، ${w}.\nمستشار المبيعات بيتصل فيك قريب للتأكيد وخيارات التمويل.`,
      recall: 'أعمال الاستدعاء مجانية دائماً وتاخذ حوالي 45 دقيقة. أحجز لك فحص الاستدعاء؟',
      recallChips: ['نعم، أكد الحجز', 'مو الحين'],
      handoff: (n) => `ولا يهمك — بلغت مستشار الخدمة وأرسلت له المحادثة. بيتصل فيك خلال 15 دقيقة (أو تقدر تتصل على ${n}).`,
      thanks: 'العفو! 😊 يومك سعيد.',
      cancel: 'تمام، وقفت الطلب. أقدر أساعدك بشي ثاني؟',
      fallback: 'عذراً، ما فهمت عليك. أقدر أساعدك في:',
      fallback2: 'خلني أحولك لموظف يساعدك.',
      ok: 'ولا يهمك! شي ثاني؟',
      today: 'اليوم', tomorrow: 'بكرة',
      dayChips: ['اليوم', 'بكرة'],
      at: 'الساعة',
      recallName: 'فحص الاستدعاء'
    }
  };

  // ---------- parsing helpers ----------
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  function normalize(text) {
    return String(text || '')
      .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/\s+/g, ' ').trim();
  }
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function hasKw(lower, kw) {
    kw = kw.toLowerCase();
    if (!/^[a-z0-9 /'-]+$/.test(kw)) return lower.includes(kw);
    const tail = kw.length >= 5 ? '' : '(?![a-z])';
    return new RegExp('(^|[^a-z0-9])' + reEsc(kw) + tail).test(lower);
  }
  // Arabic short-word test with whitespace/punctuation boundaries
  function arWord(lower, w) { return new RegExp('(^|[\\s،؟?!.])' + w + '($|[\\s،؟?!.])').test(lower); }

  const UR_WORDS = ['hai', 'hain', 'karwani', 'karwana', 'karni', 'karna', 'chahiye', 'mujhe', 'meri', 'mera', 'gari', 'gaari', 'kitna', 'kitne', 'kitni', 'kab', 'aaj', 'theek', 'thik', 'nahi', 'nahin', 'kya', 'aap', 'batayein', 'baje', 'salam', 'assalam', 'shukriya', 'shukria', 'tayyar', 'tayar', 'kahan', 'haan', 'jee', 'kar', 'dein', 'kardo', 'ki', 'ka', 'ke', 'ko', 'se', 'mein', 'subah', 'shaam', 'naam', 'hoon', 'raha', 'rahi', 'acha', 'achha'];
  const EN_WORDS = ['the', 'i', 'my', 'need', 'want', 'can', 'how', 'is', 'book', 'please', 'hi', 'hello', 'for', 'what', 'when', 'you', 'a', 'an', 'to', 'it', 'yes', 'much', 'would', 'like', 'thanks', 'ready', 'car', 'price', 'service', 'tomorrow', 'today'];

  function detectLang(text) {
    if (/[؀-ۿ]/.test(text)) {
      return { lang: /[ٹڈڑںےھگ]/.test(text) ? 'ur' : 'ar', strong: true };
    }
    const words = text.toLowerCase().match(/[a-z']+/g) || [];
    let ur = 0, en = 0;
    words.forEach((w) => { if (UR_WORDS.includes(w)) ur++; if (EN_WORDS.includes(w)) en++; });
    if (ur >= 2 && ur >= en) return { lang: 'ur', strong: true };
    if (en >= 2 && en > ur) return { lang: 'en', strong: true };
    if (ur === 1 && en === 0) return { lang: 'ur', strong: false };
    return { lang: 'en', strong: false };
  }

  const INTENTS = [
    ['human', /\b(human|real person|representative|manager|advisor|adviser|someone|call me|talk to|speak to|insaan|banda|bande se|baat karni|baat karwa)\b|موظف|شخص|المدير|مسؤول|كلمني/],
    ['cancel', /\b(cancel|never ?mind|forget it|rehne do|chhoro|chodo)\b|إلغاء|الغاء|ألغي|الغي/],
    ['recall', /\b(recall|campaign)\b|استدعاء/],
    ['testdrive', /\b(test ?drive|buy|purchase|new car|khareed|kharid|kharidni|nayi gari|nai gari|finance|installments?|lease)\b|تجربة قيادة|تجربة|شراء|سيارة جديدة|تمويل|أقساط|اقساط/],
    ['status', /\b(ready|status|done yet|is my car|pick ?up|tayyar|tayar|kab milegi|kab mile gi|kab milay)\b|جاهز|جاهزة|حالة|متى استلم|خلصت/],
    ['price', /\b(prices?|cost|costs|how much|rates?|charges|fee|kitna|kitne|kitni|qeemat|kimat|paise)\b|سعر|أسعار|اسعار|الأسعار|تكلفة|بكم/],
    ['hours', /\b(hours|open|opening|close|closing|timings?|location|address|where are you|kahan|kab khul|kab band|directions?)\b|ساعات|تفتح|تفتحون|الدوام|موقع|عنوان|وين/],
    ['book', /\b(book|booking|appointment|appoint|slot|schedule|reserve|service|servicing|repair|fix|maintenance|karwani|karwana|karni|chahiye)\b|حجز|موعد|صيانة|خدمة|تصليح|إصلاح|اصلاح/],
    ['thanks', /\b(thanks|thank you|thx|shukriya|shukria|jazakallah|bye|allah hafiz|khuda hafiz)\b|شكرا|شكراً|مشكور|مع السلامة/],
    ['greet', /^(hi|hello|hey|salam|salaam|assalam|aoa|good (morning|evening|afternoon)|marhaba)\b|^(السلام|مرحبا|هلا|اهلا|أهلا)/]
  ];
  function detectIntent(lower) {
    for (const [name, re] of INTENTS) if (re.test(lower)) return name;
    if (arWord(lower, 'كم')) return 'price';
    return null;
  }

  const YES = /\b(yes|yeah|yep|yup|sure|ok|okay|confirm|book it|go ahead|haan|han|ji|jee|theek|thik|kar dein|kardo|kar do|done|perfect)\b|نعم|أكد|اكد|تمام|اوكي|أوكي|ايوه|أبشر|موافق/;
  const NO = /\b(no|nope|not now|later|change|nahi|nahin|abhi nahi|baad mein|mat)\b|مو الحين|لاحقا|لاحقاً|غير|^لا/;

  const MODEL_RE = /\b(corolla|civic|camry|hilux|city|land ?cruiser|prado|yaris|sportage|tucson|swift|fortuner|elantra|patrol|cr-?v|hr-?v|accord|sunny|altima|alto|cultus|wagon ?r|mehran|vitz|aqua|prius|rav ?4|santa ?fe|sonata|picanto|stonic|seltos|sorento|kona|mg ?hs|haval|h6|jolion|mustang|f-?150|tahoe|model ?[3sxy]|x-?trail|pajero|lancer|outlander|ranger|everest|x5|x3|c-?class|e-?class|a4|q5)\b(?:\s*(?:19|20)\d{2})?/i;
  const AR_MODELS = { 'كامري': 'Camry', 'كورولا': 'Corolla', 'لاندكروزر': 'Land Cruiser', 'لاند كروزر': 'Land Cruiser', 'هايلكس': 'Hilux', 'يارس': 'Yaris', 'باترول': 'Patrol', 'صني': 'Sunny', 'سوناتا': 'Sonata', 'النترا': 'Elantra', 'توسان': 'Tucson', 'سبورتاج': 'Sportage', 'برادو': 'Prado', 'فورتشنر': 'Fortuner', 'اكورد': 'Accord', 'سيفيك': 'Civic' };

  function titleCase(s) { return s.replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bCr-?v\b/i, 'CR-V').replace(/\bHr-?v\b/i, 'HR-V').replace(/\bMg\b/, 'MG'); }
  function parseVehicle(text) {
    const m = text.match(MODEL_RE);
    if (m) return titleCase(m[0].toLowerCase().replace(/\s+/g, ' '));
    for (const k in AR_MODELS) {
      if (text.includes(k)) { const y = text.match(/(19|20)\d{2}/); return AR_MODELS[k] + (y ? ' ' + y[0] : ''); }
    }
    return null;
  }

  function parseDay(lower) {
    const today = DP.startOfDay(new Date());
    const add = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return d; };
    if (/\b(day after tomorrow|parson|parsoon)\b|بعد بكرة|بعد بكره|بعد غد/.test(lower)) return add(2);
    if (/\b(today|tonight|aaj)\b|اليوم/.test(lower)) return add(0);
    if (/\b(tomorrow|tmrw|tmr|kal|kl)\b|بكرة|بكره|غدا|غداً|باكر/.test(lower)) return add(1);
    const enDays = [/\bsun(day)?\b|\bitwar\b/, /\bmon(day)?\b|\bpeer\b|\bsomvar\b/, /\btue(s|sday)?\b|\bmangal\b/, /\bwed(nesday)?\b|\bbudh\b/, /\bthu(r|rs|rsday)?\b|\bjumerat\b/, /\bfri(day)?\b|\bjuma\b|\bjumma\b/, /\bsat(urday)?\b/];
    const arDays = [/الأحد|الاحد/, /الإثنين|الاثنين/, /الثلاثاء/, /الأربعاء|الاربعاء/, /الخميس/, /الجمعة/, /السبت/];
    for (let i = 0; i < 7; i++) {
      if (enDays[i].test(lower) || arDays[i].test(lower)) {
        let off = (i - today.getDay() + 7) % 7; if (off === 0) off = 7;
        return add(off);
      }
    }
    return null;
  }

  // returns {h, m} or {part:'morning'|'afternoon'|'evening'}; bare numbers need a time context
  function parseTime(lower, awaitingTime) {
    const re = /(?:^|[^\d:])(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?|baje|bajay|o'?clock|صباحاً|صباحا|ص|مساءً|مساء|م)?(?!\d)/gi;
    const ctx = /\b(at|baje|bajay|time|slot|waqt)\b|الساعة|الساعه/.test(lower) || awaitingTime || /^\s*\d{1,2}\s*$/.test(lower);
    let m;
    while ((m = re.exec(lower))) {
      let h = parseInt(m[1], 10); const min = m[2] ? parseInt(m[2], 10) : 0; const suf = (m[3] || '').toLowerCase();
      if (!suf && !m[2] && !ctx) continue;
      if (h > 23 || min > 59) continue;
      const isPm = /^p|^م/.test(suf);
      const isAm = /^a|^ص/.test(suf);
      if (isPm && h < 12) h += 12;
      else if (isAm && h === 12) h = 0;
      else if (!isPm && !isAm && h >= 1 && h <= 7) h += 12;
      return { h, m: min };
    }
    if (/\b(morning|subah|subha)\b|صباح|الصبح/.test(lower)) return { part: 'morning' };
    if (/\b(afternoon|noon|dopahar|dopehar)\b|الظهر|العصر/.test(lower)) return { part: 'afternoon' };
    if (/\b(evening|shaam|sham)\b|مساء|المغرب|المسا/.test(lower)) return { part: 'evening' };
    return null;
  }

  function parseName(text) {
    const pats = [
      /(?:my name is|my name's|i am|i'm|this is|name is|naam hai|naam)\s+([A-Za-z][A-Za-z' .-]{1,30})/i,
      /(?:mera naam)\s+([A-Za-z][A-Za-z' .-]{1,30}?)(?:\s+hai)?$/i,
      /(?:اسمي|أنا|انا)\s+([؀-ۿ]+(?:\s[؀-ۿ]+)?)/
    ];
    for (const re of pats) {
      const m = text.match(re);
      if (m) return cleanName(m[1]);
    }
    return null;
  }
  function cleanName(s) {
    return s.replace(/\b(hai|hain|here|please|ji)\b/gi, '').replace(/[.,!?؟]+$/, '').trim().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  }

  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ---------- Agent ----------
  function Agent(opts) {
    this.opts = opts || {};
    this.reset();
  }
  Agent.prototype.reset = function () {
    const enabled = DP.settings.languages;
    this.state = { lang: this.opts.lang || 'en', flow: null, await: null, slots: {}, misses: 0, events: [] };
    if (!enabled[this.state.lang]) this.state.lang = 'en';
  };
  Agent.prototype.t = function () { return T[this.state.lang] || T.en; };
  Agent.prototype.log = function (msg) { if (this.opts.onLog) this.opts.onLog(msg, this.state); };

  Agent.prototype.services = function () { return DP.settings.services; };
  Agent.prototype.getService = function (id) {
    if (id === 'recall') return { id: 'recall', name: T.en.recallName, ur: T.ur.recallName, ar: T.ar.recallName, price: 0, minutes: 45 };
    if (id === 'custom') return { id: 'custom', name: this.state.slots.customService || 'General inspection', price: null, minutes: 60 };
    return this.services().find((s) => s.id === id) || null;
  };
  Agent.prototype.svcName = function (svc) {
    if (!svc) return '';
    const l = this.state.lang;
    return (l === 'ur' && svc.ur) || (l === 'ar' && svc.ar) || svc.name;
  };
  Agent.prototype.matchService = function (lower) {
    // the longest matching keyword wins ("ac service" beats "service")
    let best = null, bestLen = 0;
    for (const s of this.services()) {
      const kws = (s.kw || []).concat([s.name, s.ur || '', s.ar || ''].filter(Boolean));
      for (const k of kws) if (k.length > bestLen && hasKw(lower, k)) { best = s.id; bestLen = k.length; }
    }
    return best;
  };

  Agent.prototype.greeting = function () {
    const t = this.t();
    return this.reply(t.greet(DP.settings.agentName, DP.settings.dealerName), t.menu);
  };

  Agent.prototype.reply = function (text, chips, event) {
    return { text, chips: chips || [], dir: this.state.lang === 'ar' ? 'rtl' : 'ltr', lang: this.state.lang, event: event || null };
  };

  // ----- scheduling -----
  Agent.prototype.dayHours = function (date) { return DP.settings.hours[DP.DAYS[date.getDay()]]; };
  Agent.prototype.slotsFor = function (date, minutes) {
    const hrs = this.dayHours(date);
    if (!hrs || hrs.closed) return null;
    const [oh, om] = hrs.open.split(':').map(Number);
    const [ch, cm] = hrs.close.split(':').map(Number);
    const startM = oh * 60 + om, endM = ch * 60 + cm - Math.max(30, Math.min(minutes || 60, 120));
    const now = new Date();
    const isToday = DP.startOfDay(now).getTime() === DP.startOfDay(date).getTime();
    const nowM = now.getHours() * 60 + now.getMinutes() + 30;
    const taken = new Set(DP.buildAppointments().map((a) => a.start));
    const out = [];
    for (let t = startM; t <= endM; t += 30) {
      if (isToday && t < nowM) continue;
      const d = new Date(date); d.setHours(Math.floor(t / 60), t % 60, 0, 0);
      if (taken.has(d.getTime())) continue;
      if (hashStr(d.toDateString() + t) % 4 === 0) continue; // simulated busy bays
      out.push({ h: Math.floor(t / 60), m: t % 60 });
    }
    return out;
  };
  Agent.prototype.timeLabel = function (h, m) {
    const s = DP.fmtTime(h, m);
    return this.state.lang === 'ar' ? s.replace('AM', 'ص').replace('PM', 'م') : s;
  };
  Agent.prototype.dayLabel = function (date) {
    const t = this.t();
    const today = DP.startOfDay(new Date());
    const diff = Math.round((DP.startOfDay(date) - today) / 86400000);
    const l = this.state.lang;
    const nice = l === 'ar'
      ? AR_DAYS[date.getDay()] + ' ' + date.getDate() + '/' + (date.getMonth() + 1)
      : date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    if (diff === 0) return t.today + ' (' + nice + ')';
    if (diff === 1) return t.tomorrow + ' (' + nice + ')';
    return nice;
  };
  Agent.prototype.dayChips = function () {
    const t = this.t();
    const chips = [];
    const today = DP.startOfDay(new Date());
    const mins = this.currentMinutes();
    for (let i = 0; i < 8 && chips.length < 4; i++) {
      const d = new Date(today); d.setDate(d.getDate() + i);
      const slots = this.slotsFor(d, mins);
      if (!slots || !slots.length) continue;
      if (i === 0) chips.push(t.dayChips[0]);
      else if (i === 1) chips.push(t.dayChips[1]);
      else chips.push(this.state.lang === 'ar' ? AR_DAYS[d.getDay()] : EN_DAYS[d.getDay()]);
    }
    return chips;
  };
  Agent.prototype.currentMinutes = function () {
    const svc = this.getService(this.state.slots.service);
    return svc ? svc.minutes : 60;
  };
  Agent.prototype.pickSlots = function (slots, pref) {
    let pool = slots;
    if (pref && pref.part) {
      const f = pref.part === 'morning' ? (s) => s.h < 12 : pref.part === 'afternoon' ? (s) => s.h >= 12 && s.h < 15 : (s) => s.h >= 15;
      const filtered = slots.filter(f);
      if (filtered.length) pool = filtered;
    } else if (pref && pref.h != null) {
      const target = pref.h * 60 + pref.m;
      pool = slots.slice().sort((a, b) => Math.abs(a.h * 60 + a.m - target) - Math.abs(b.h * 60 + b.m - target)).slice(0, 3)
        .sort((a, b) => a.h * 60 + a.m - (b.h * 60 + b.m));
      return pool;
    }
    if (pool.length <= 4) return pool;
    const step = (pool.length - 1) / 3;
    return [0, 1, 2, 3].map((i) => pool[Math.round(i * step)]);
  };

  // ----- main entry -----
  Agent.prototype.handle = function (raw) {
    const text = normalize(raw);
    const lower = text.toLowerCase();
    const st = this.state;
    const enabled = DP.settings.languages;

    const det = detectLang(text);
    if ((det.strong || !st.langLocked) && enabled[det.lang]) { st.lang = det.lang; if (det.strong) st.langLocked = true; }

    const intent = detectIntent(lower);
    const ent = {
      service: this.matchService(lower),
      vehicle: parseVehicle(text),
      day: parseDay(lower),
      time: parseTime(lower, st.await === 'time'),
      name: parseName(text),
      yes: YES.test(lower),
      no: NO.test(lower),
      intent
    };
    this.log('in  ' + JSON.stringify({ lang: st.lang, intent, service: ent.service, vehicle: ent.vehicle, day: ent.day && ent.day.toDateString(), time: ent.time, name: ent.name, yes: ent.yes, no: ent.no }));

    // global intents
    if (intent === 'human') return this.handoff('Customer asked for a person');
    if (intent === 'cancel') { this.clearFlow(); return this.reply(this.t().cancel, this.t().menu); }
    if (intent === 'thanks' && !st.await) { this.clearFlow(); return this.reply(this.t().thanks); }

    // active awaiting states
    if (st.flow === 'priceOffer' && st.await === 'bookIt') {
      if (ent.yes && !ent.no) { st.flow = 'book'; st.await = null; return this.nextBooking(ent); }
      if (/other|baqi|ثانية|أخرى/.test(lower)) { this.clearFlow(); return this.priceList(); }
      if (ent.no) { this.clearFlow(); return this.reply(this.t().ok, this.t().menu); }
      this.clearFlow();
    }
    if (st.flow === 'recall' && st.await === 'yesno') {
      if (ent.yes && !ent.no) { st.flow = 'book'; st.slots = { service: 'recall' }; st.await = null; return this.nextBooking(ent); }
      this.clearFlow();
      if (ent.no) return this.reply(this.t().ok, this.t().menu);
    }
    if (st.flow === 'status' && st.await === 'ref') {
      this.clearFlow();
      return this.statusReply(ent.vehicle, text);
    }

    if (st.flow === 'book' || st.flow === 'testdrive') {
      if (intent === 'hours') return this.withPending(this.hoursText());
      if (intent === 'status') { this.clearFlow(); return this.statusStart(ent, text); }
      if (intent === 'testdrive' && st.flow === 'book' && !ent.service) { this.clearFlow(); st.flow = 'testdrive'; return this.nextTestDrive(ent, text); }
      return st.flow === 'book' ? this.nextBooking(ent, text) : this.nextTestDrive(ent, text);
    }

    // fresh intents
    if (intent === 'recall') { st.flow = 'recall'; st.await = 'yesno'; return this.reply(this.t().recall, this.t().recallChips); }
    if (intent === 'testdrive') { st.flow = 'testdrive'; st.slots = {}; return this.nextTestDrive(ent, text); }
    if (intent === 'status') return this.statusStart(ent, text);
    if (intent === 'price') {
      if (ent.service) {
        const svc = this.getService(ent.service);
        st.flow = 'priceOffer'; st.await = 'bookIt'; st.slots = { service: ent.service, vehicle: ent.vehicle || undefined };
        return this.reply(this.t().priceOne(this.svcName(svc), DP.money(svc.price), svc.minutes), this.t().priceChips);
      }
      return this.priceList();
    }
    if (intent === 'hours') return this.reply(this.hoursText(), this.t().menu.slice(0, 2));
    if (intent === 'book' || ent.service) { st.flow = 'book'; st.slots = {}; return this.nextBooking(ent, text); }
    if (intent === 'greet') return this.reply(this.t().hello, this.t().menu);
    if (intent === 'thanks') return this.reply(this.t().thanks);

    st.misses++;
    if (st.misses >= 2) { st.misses = 0; return this.handoff('Agent could not understand twice', this.t().fallback2); }
    return this.reply(this.t().fallback, this.t().menu);
  };

  Agent.prototype.clearFlow = function () { this.state.flow = null; this.state.await = null; this.state.slots = {}; };

  Agent.prototype.withPending = function (prefix) {
    const r = this.state.flow === 'book' ? this.nextBooking({}) : this.nextTestDrive({});
    r.text = prefix + '\n\n' + r.text;
    return r;
  };

  Agent.prototype.fillCommon = function (ent, text) {
    const s = this.state.slots; const st = this.state;
    if (ent.vehicle) s.vehicle = ent.vehicle;
    if (ent.day) { s.day = ent.day.getTime(); if (!ent.time) delete s.time; }
    if (ent.time) s.timePref = ent.time;
    if (ent.name) s.name = ent.name;
    // raw answers for open questions
    const short = text && text.length <= 40 && !/\d{3,}/.test(text.replace(/(19|20)\d{2}/, ''));
    if (st.await === 'vehicle' && !ent.vehicle && text && short && !ent.day && !ent.time && !ent.intent) s.vehicle = titleCase(text.toLowerCase());
    if (st.await === 'name' && !ent.name && text && short && !ent.day && !ent.time && !ent.yes && !ent.intent) s.name = cleanName(text.replace(/^(mera naam|my name is|اسمي)\s*/i, ''));
  };

  Agent.prototype.resolveTime = function (needMinutes) {
    // returns null if ok, or a reply when the user must pick a slot
    const s = this.state.slots; const t = this.t();
    const date = new Date(s.day);
    const slots = this.slotsFor(date, needMinutes);
    const dayName = this.state.lang === 'ar' ? AR_DAYS[date.getDay()] : DP.DAY_LABEL[DP.DAYS[date.getDay()]];
    if (slots === null) {
      delete s.day; delete s.timePref; this.state.await = 'day';
      return this.reply(t.closed(dayName) + ' ' + t.askDay, this.dayChips());
    }
    if (!slots.length) {
      delete s.day; delete s.timePref; this.state.await = 'day';
      return this.reply(t.noSlots(this.dayLabel(date)) + ' ' + t.askDay, this.dayChips());
    }
    const pref = s.timePref;
    if (pref && pref.h != null) {
      const hit = slots.find((x) => x.h === pref.h && x.m === pref.m);
      if (hit) { s.time = { h: hit.h, m: hit.m }; delete s.timePref; return null; }
      delete s.timePref; this.state.await = 'time';
      return this.reply(t.notAvail(this.timeLabel(pref.h, pref.m)), this.pickSlots(slots, pref).map((x) => this.timeLabel(x.h, x.m)));
    }
    this.state.await = 'time';
    const chosen = this.pickSlots(slots, pref);
    delete s.timePref;
    return this.reply(t.slots(this.dayLabel(date)), chosen.map((x) => this.timeLabel(x.h, x.m)));
  };

  Agent.prototype.whenLabel = function () {
    const s = this.state.slots; const t = this.t();
    const d = new Date(s.day);
    return this.dayLabel(d) + ' ' + (t.at ? t.at + ' ' : '') + this.timeLabel(s.time.h, s.time.m);
  };

  Agent.prototype.nextBooking = function (ent, text) {
    const st = this.state; const s = st.slots; const t = this.t();
    ent = ent || {};
    if (st.await === 'confirm') {
      if (ent.day || ent.time) { if (ent.day) { s.day = ent.day.getTime(); } delete s.time; if (ent.time) s.timePref = ent.time; }
      else if (ent.yes && !ent.no) return this.finalizeBooking();
      else if (ent.no) { delete s.time; delete s.day; st.await = 'day'; return this.reply(t.askDay, this.dayChips()); }
    }
    if (ent.service) s.service = ent.service;
    if (st.await === 'service' && !ent.service && text && text.length <= 40 && !ent.vehicle && !ent.day && !ent.time) {
      st.missService = (st.missService || 0) + 1;
      if (st.missService >= 2) { s.service = 'custom'; s.customService = text; }
    }
    this.fillCommon(ent, text);

    if (!s.service) { st.await = 'service'; return this.reply(t.askService, this.services().slice(0, 6).map((x) => this.svcName(x))); }
    if (!s.vehicle) { st.await = 'vehicle'; return this.reply(t.askVehicle, ['Corolla 2021', 'Civic 2022', 'Camry 2020', 'Hilux 2019']); }
    if (!s.day) {
      st.await = 'day'; return this.reply(t.askDay, this.dayChips());
    }
    if (!s.time) {
      const r = this.resolveTime(this.currentMinutes());
      if (r) return r;
    }
    if (!s.name) { st.await = 'name'; return this.reply(t.askName); }
    st.await = 'confirm';
    const svc = this.getService(s.service);
    const price = svc.price == null ? t.priceTbc : t.estimate(svc.price === 0 ? (st.lang === 'ar' ? 'مجاناً' : 'Free') : DP.money(svc.price), svc.minutes);
    return this.reply(t.confirm({ service: this.svcName(svc), vehicle: s.vehicle, when: this.whenLabel(), price }), t.confirmChips);
  };

  Agent.prototype.finalizeBooking = function () {
    const s = this.state.slots; const t = this.t();
    const d = new Date(s.day); d.setHours(s.time.h, s.time.m, 0, 0);
    const ref = 'DP-' + (5000 + (hashStr(String(Date.now())) % 4999));
    const svc = this.getService(s.service);
    const appt = {
      id: 'demo-a-' + Date.now(), ref, name: s.name, vehicle: s.vehicle, serviceId: s.service === 'custom' ? 'diag' : s.service,
      serviceName: svc.name, start: d.getTime(), status: 'booked', source: 'AI agent', channel: this.opts.channel || 'whatsapp', createdAt: Date.now(), demo: true
    };
    const ev = { type: 'booked', record: appt, summary: `Booked ${svc.name} for ${s.vehicle} on ${DP.fmtDate(d)} ${DP.fmtTime(s.time.h, s.time.m)} (ref ${ref}).` };
    this.state.lastOutcome = 'booked'; this.state.customer = s.name; this.state.vehicle = s.vehicle; this.state.intentLabel = s.service === 'recall' ? 'Recall' : 'Service booking';
    this.clearFlow();
    this.log('evt booked ' + ref);
    return this.reply(t.booked(ref), [], ev);
  };

  Agent.prototype.nextTestDrive = function (ent, text) {
    const st = this.state; const s = st.slots; const t = this.t();
    ent = ent || {};
    if (st.await === 'model' && text && text.length <= 40 && !ent.day && !ent.time && !ent.intent) s.vehicle = titleCase(text.toLowerCase());
    else if (ent.vehicle) s.vehicle = ent.vehicle;
    if (ent.day) { s.day = ent.day.getTime(); delete s.time; }
    if (ent.time) s.timePref = ent.time;
    if (ent.name) s.name = ent.name;
    if (st.await === 'name' && !ent.name && text && text.length <= 40 && !ent.day && !ent.time && !ent.intent) s.name = cleanName(text.replace(/^(mera naam|my name is|اسمي)\s*/i, ''));

    if (!s.vehicle) { st.await = 'model'; return this.reply(t.askModel, ['Corolla Cross', 'Sportage', 'Tucson', 'Land Cruiser']); }
    if (!s.day) { st.await = 'day'; return this.reply(t.askDay, this.dayChips()); }
    if (!s.time) { const r = this.resolveTime(45); if (r) return r; }
    if (!s.name) { st.await = 'name'; return this.reply(t.askTdName); }
    const d = new Date(s.day); d.setHours(s.time.h, s.time.m, 0, 0);
    const lead = {
      id: 'demo-l-' + Date.now(), name: s.name, model: s.vehicle, source: this.opts.channel === 'call' ? 'Phone' : 'WhatsApp', stage: 'test_drive',
      responseSec: 4, budget: 0, tradeIn: false, ts: Date.now(), score: 82, testDriveAt: d.getTime(), demo: true
    };
    const when = this.whenLabel();
    const ev = { type: 'lead', record: lead, summary: `Test drive booked: ${s.vehicle} on ${DP.fmtDate(d)} ${DP.fmtTime(s.time.h, s.time.m)}. Lead sent to sales.` };
    this.state.lastOutcome = 'lead'; this.state.customer = s.name; this.state.vehicle = s.vehicle; this.state.intentLabel = 'Test drive';
    const model = s.vehicle;
    this.clearFlow();
    return this.reply(t.tdDone(model, when), [], ev);
  };

  Agent.prototype.statusStart = function (ent, text) {
    const hasRef = /\bdp-?\d{3,5}\b/i.test(text) || /\b[a-z]{1,4}-\d{2,4}\b/i.test(text);
    if (hasRef || ent.vehicle) return this.statusReply(ent.vehicle, text);
    this.state.flow = 'status'; this.state.await = 'ref';
    return this.reply(this.t().askRef);
  };
  Agent.prototype.statusReply = function (vehicle, text) {
    const t = this.t();
    const car = vehicle || t.yourCar;
    const i = hashStr(text.toLowerCase()) % 3;
    const amt = DP.money(this.services()[hashStr(text) % this.services().length].price);
    this.state.lastOutcome = this.state.lastOutcome || 'answered'; this.state.intentLabel = this.state.intentLabel || 'Is my car ready?';
    if (vehicle) this.state.vehicle = vehicle;
    return this.reply(t.status[i](car, amt), [], { type: 'status', summary: 'Status check answered for ' + car + '.' });
  };

  Agent.prototype.priceList = function () {
    const t = this.t();
    const list = this.services().slice(0, 6);
    const lines = list.map((s) => `• ${this.svcName(s)} — ${DP.money(s.price)}`).join('\n');
    this.state.intentLabel = this.state.intentLabel || 'Price question';
    return this.reply(t.priceList(lines), list.slice(0, 4).map((s) => this.svcName(s)));
  };

  Agent.prototype.hoursText = function () {
    const t = this.t(); const l = this.state.lang;
    const order = [1, 2, 3, 4, 5, 6, 0];
    const label = (i) => (l === 'ar' ? AR_DAYS[i] : EN_DAYS[i]);
    const tl = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return this.timeLabel(h, m); };
    const groups = [];
    order.forEach((i) => {
      const h = DP.settings.hours[DP.DAYS[i]];
      const key = h.closed ? 'closed' : h.open + '-' + h.close;
      const last = groups[groups.length - 1];
      if (last && last.key === key) last.end = i; else groups.push({ key, start: i, end: i, h });
    });
    const lines = groups.map((g) => {
      const days = g.start === g.end ? label(g.start) : label(g.start) + '–' + label(g.end);
      return `${days}: ${g.key === 'closed' ? t.closedWord : tl(g.h.open) + ' – ' + tl(g.h.close)}`;
    }).join('\n');
    this.state.intentLabel = this.state.intentLabel || 'Hours & location';
    return t.hours(lines, DP.settings.address + ', ' + DP.settings.city);
  };

  Agent.prototype.handoff = function (reason, prefix) {
    const t = this.t();
    this.clearFlow();
    this.state.lastOutcome = 'handoff'; this.state.intentLabel = 'Talk to a human';
    const text = (prefix ? prefix + ' ' : '') + t.handoff(DP.settings.handoffNumber);
    return this.reply(text, [], { type: 'handoff', summary: 'Escalated to staff: ' + reason + '.' });
  };

  DP.Agent = Agent;
  DP.agentInternals = { detectLang, detectIntent, parseDay, parseTime, parseVehicle, parseName };

  // ---------- Chat UI (shared by landing page + app demo) ----------
  DP.mountChat = function (cfg) {
    const log = cfg.log, form = cfg.form, input = cfg.input;
    const agent = new Agent({ onLog: cfg.onLog, channel: cfg.channel || 'whatsapp', lang: cfg.lang });
    let convo = null;
    let busy = false;

    function now() { return new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
    function clearChips() { log.querySelectorAll('.chips').forEach((c) => c.remove()); }
    function add(cls, text, dir, chips) {
      const el = document.createElement('div');
      el.className = 'msg ' + cls;
      if (dir) el.setAttribute('dir', dir);
      el.textContent = text;
      const tm = document.createElement('span'); tm.className = 'time'; tm.textContent = now() + (cls === 'in' ? '' : ' ✓✓');
      el.appendChild(tm);
      if (chips && chips.length) {
        const wrap = document.createElement('div'); wrap.className = 'chips';
        chips.forEach((c) => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = c;
          b.addEventListener('click', () => send(c));
          wrap.appendChild(b);
        });
        el.appendChild(wrap);
      }
      log.appendChild(el);
      log.scrollTop = log.scrollHeight;
      return el;
    }
    function system(text) { const el = document.createElement('div'); el.className = 'msg system'; el.textContent = text; log.appendChild(el); log.scrollTop = log.scrollHeight; }

    function persist(evt) {
      if (!convo) return;
      const st = agent.state;
      convo.lang = st.lang;
      convo.intent = st.intentLabel || convo.intent || 'General';
      if (st.lastOutcome) convo.outcome = st.lastOutcome;
      if (st.customer) convo.name = st.customer;
      if (st.vehicle) convo.vehicle = st.vehicle;
      if (evt && evt.summary) convo.summary = evt.summary;
      convo.ts = Date.now();
      DP.saveConversation(convo);
    }

    function respond(r) {
      add('in', r.text, r.dir, r.chips);
      if (convo) convo.messages.push({ from: 'agent', text: r.text, ts: Date.now() });
      if (r.event) {
        if (r.event.type === 'booked') DP.addAppointment(r.event.record);
        if (r.event.type === 'lead') DP.addLead(r.event.record);
        if (r.event.type === 'booked' || r.event.type === 'lead' || r.event.type === 'handoff') {
          system(r.event.type === 'booked' ? '📅 Appointment added to dashboard' : r.event.type === 'lead' ? '🎯 Lead sent to sales pipeline' : '🔔 Staff notified');
        }
        if (cfg.onEvent) cfg.onEvent(r.event, agent.state);
      }
      persist(r.event);
      if (cfg.onState) cfg.onState(agent.state);
    }

    function send(text) {
      text = String(text || '').trim();
      if (!text || busy) return;
      clearChips();
      add('out', text, /[؀-ۿ]/.test(text) ? 'rtl' : null);
      if (!convo && !cfg.remote) {
        convo = { id: 'demo-c-' + Date.now(), name: 'Website visitor', phone: 'Demo chat', channel: cfg.channel || 'whatsapp', lang: agent.state.lang, intent: 'General', outcome: 'answered', vehicle: '', summary: 'Live demo conversation.', ts: Date.now(), afterHours: true, messages: [], demo: true };
      }
      if (convo) convo.messages.push({ from: 'customer', text, ts: Date.now() });
      busy = true;
      const typing = document.createElement('div'); typing.className = 'msg in typing'; typing.innerHTML = '<i></i><i></i><i></i>';
      log.appendChild(typing); log.scrollTop = log.scrollHeight;
      if (cfg.remote) {
        // Live mode: the message goes to the real Claude agent on the server.
        cfg.remote(text).then((res) => {
          const rtl = /[\u0600-\u06FF]/.test(res.reply || '');
          typing.remove(); busy = false;
          add('in', res.reply || '…', rtl ? 'rtl' : null, []);
          (res.events || []).forEach((ev) => { system(ev.type === 'booked' ? '📅 ' + ev.summary : ev.type === 'lead' ? '🎯 ' + ev.summary : ev.type === 'handoff' ? '🔔 ' + ev.summary : 'ℹ️ ' + ev.summary); if (cfg.onEvent) cfg.onEvent(ev, agent.state); });
        }).catch((e) => { typing.remove(); busy = false; system('⚠️ ' + e.message); });
        return;
      }
      let r;
      try { r = agent.handle(text); } catch (e) { console.error(e); r = agent.reply('Sorry — something went wrong. A staff member will follow up.'); }
      const delay = Math.min(1400, 450 + r.text.length * 6);
      setTimeout(() => { typing.remove(); busy = false; respond(r); }, cfg.instant ? 0 : delay);
    }

    function start() {
      log.innerHTML = '';
      agent.reset();
      convo = null;
      const g = agent.greeting();
      add('in', g.text, g.dir, cfg.remote ? [] : g.chips);
      if (cfg.onState) cfg.onState(agent.state);
    }

    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); const v = input.value; input.value = ''; send(v); });
    start();
    return { agent, send, reset: start };
  };
})();
