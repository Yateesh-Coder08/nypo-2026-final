/* ==========================================================================
   BoardPulse — Board Examination Countdown & Prep Planner
   Pure Vanilla JS (ES6+), LocalStorage Persistence, Chart.js, Lucide Icons
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'boardpulse_v1_data';

  const DATE_CATEGORIES = ['Pre-Boards', 'Practicals', 'Admit Card', 'Result Day', 'Other'];

  const CATEGORY_STYLES = {
    'Pre-Boards': {
      badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      dot: 'bg-indigo-500',
    },
    Practicals: {
      badge: 'bg-amber-50 text-amber-800 border-amber-200',
      dot: 'bg-amber-500',
    },
    'Admit Card': {
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dot: 'bg-emerald-500',
    },
    'Result Day': {
      badge: 'bg-rose-50 text-rose-700 border-rose-200',
      dot: 'bg-rose-500',
    },
    Other: {
      badge: 'bg-slate-100 text-slate-700 border-slate-200',
      dot: 'bg-slate-400',
    },
  };

  /* -------------------- Global Runtime State -------------------- */
  let state = null;
  let activeTab = 'overview';
  let activeDateFilter = 'All';
  let collapsedSubjects = new Set();
  let progressChart = null;
  let countdownInterval = null;
  let confirmCallback = null;

  /* -------------------- Date & Helper Utilities -------------------- */
  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toDateStr(dateObj) {
    return `${dateObj.getFullYear()}-${pad2(dateObj.getMonth() + 1)}-${pad2(dateObj.getDate())}`;
  }

  function getTodayStr() {
    return toDateStr(new Date());
  }

  function parseLocalDate(dateStr) {
    return new Date(`${dateStr}T00:00:00`);
  }

  function parseLocalDateTime(dateStr, timeStr) {
    const safeTime = timeStr && /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '10:30';
    return new Date(`${dateStr}T${safeTime}:00`);
  }

  function addDays(dateStr, days) {
    const d = parseLocalDate(dateStr);
    d.setDate(d.getDate() + days);
    return toDateStr(d);
  }

  function diffCalendarDays(fromDateStr, toDateStrVal) {
    const d1 = parseLocalDate(fromDateStr);
    const d2 = parseLocalDate(toDateStrVal);
    return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
  }

  function formatDisplayDate(dateStr, includeWeekday = false) {
    if (!dateStr) return 'No date';
    const d = parseLocalDate(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    const opts = includeWeekday
      ? { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }
      : { day: 'numeric', month: 'short', year: 'numeric' };
    return d.toLocaleDateString('en-IN', opts);
  }

  function formatShortDate(dateStr) {
    if (!dateStr) return 'No date';
    const d = parseLocalDate(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  function formatTime12h(timeStr) {
    if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return '';
    const [hStr, mStr] = timeStr.split(':');
    let h = parseInt(hStr, 10);
    const suffix = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${mStr} ${suffix}`;
  }

  function clampDateBeforeExam(candidateStr, examDateStr) {
    const maxAllowed = addDays(examDateStr, -3);
    return candidateStr <= maxAllowed ? candidateStr : maxAllowed;
  }

  /* -------------------- Realistic Preset Generator (Dec 2026 - May 2027) -------------------- */
  function buildChapters(examDateStr, items) {
    const today = getTodayStr();
    return items.map((item) => {
      let targetDate;
      if (typeof item.offsetFromToday === 'number') {
        targetDate = addDays(today, item.offsetFromToday);
      } else {
        targetDate = item.targetDate || clampDateBeforeExam(addDays(today, 20), examDateStr);
      }
      return {
        id: uid('ch'),
        title: item.title,
        targetDate,
        completed: Boolean(item.completed),
      };
    });
  }

  function buildPresetData(presetKey) {
    const today = getTodayStr();
    const yesterday = addDays(today, -1);
    const twoDaysAgo = addDays(today, -2);

    if (presetKey === 'blank') {
      return {
        preset: 'blank',
        streak: 0,
        completedDates: [],
        exams: [],
        importantDates: [],
      };
    }

    if (presetKey === 'cbse_12_com') {
      return {
        preset: 'cbse_12_com',
        streak: 2,
        completedDates: [twoDaysAgo, yesterday],
        exams: [
          {
            id: uid('ex'),
            subject: 'Accountancy',
            date: '2027-02-20',
            time: '10:30',
            notes: 'Code 055 • Theory 80 Marks',
            chapters: buildChapters('2027-02-20', [
              { title: 'Accounting for Partnership Firms — Fundamentals', offsetFromToday: -12, completed: true },
              { title: 'Goodwill: Nature and Valuation', offsetFromToday: -7, completed: true },
              { title: 'Admission & Retirement of a Partner', offsetFromToday: -2, completed: false },
              { title: 'Dissolution of Partnership Firm', offsetFromToday: 0, completed: false },
              { title: 'Accounting for Share Capital', targetDate: '2027-01-08', completed: false },
              { title: 'Issue & Redemption of Debentures', targetDate: '2027-01-22', completed: false },
              { title: 'Cash Flow Statement & Ratio Analysis', targetDate: '2027-02-05', completed: false },
            ]),
          },
          {
            id: uid('ex'),
            subject: 'Business Studies',
            date: '2027-02-22',
            time: '10:30',
            notes: 'Code 054 • Case Studies Focus',
            chapters: buildChapters('2027-02-22', [
              { title: 'Nature and Significance of Management', offsetFromToday: -14, completed: true },
              { title: 'Principles of Management', offsetFromToday: -8, completed: true },
              { title: 'Business Environment & Planning', offsetFromToday: -3, completed: true },
              { title: 'Organising & Staffing', offsetFromToday: 5, completed: false },
              { title: 'Directing & Controlling', targetDate: '2027-01-14', completed: false },
              { title: 'Financial Management & Markets', targetDate: '2027-01-29', completed: false },
              { title: 'Marketing & Consumer Protection', targetDate: '2027-02-10', completed: false },
            ]),
          },
          {
            id: uid('ex'),
            subject: 'English Core',
            date: '2027-02-26',
            time: '10:30',
            notes: 'Code 301 • Flamingo & Vistas',
            chapters: buildChapters('2027-02-26', [
              { title: 'Unseen Passages & Reading Comprehension', offsetFromToday: -10, completed: true },
              { title: 'Notice, Invitations & Formal Letters', offsetFromToday: -4, completed: true },
              { title: 'Flamingo Prose (Ch 1–4)', offsetFromToday: 4, completed: false },
              { title: 'Flamingo Prose (Ch 5–8)', targetDate: '2027-01-12', completed: false },
              { title: 'Flamingo Poetry Anthology', targetDate: '2027-01-25', completed: false },
              { title: 'Vistas Supplementary Reader', targetDate: '2027-02-12', completed: false },
            ]),
          },
          {
            id: uid('ex'),
            subject: 'Economics',
            date: '2027-03-02',
            time: '10:30',
            notes: 'Code 030 • Macro & Indian Eco',
            chapters: buildChapters('2027-03-02', [
              { title: 'National Income and Related Aggregates', offsetFromToday: -9, completed: true },
              { title: 'Money and Banking', offsetFromToday: -1, completed: false },
              { title: 'Determination of Income & Employment', offsetFromToday: 6, completed: false },
              { title: 'Government Budget & Balance of Payments', targetDate: '2027-01-18', completed: false },
              { title: 'Indian Economy 1950–1990 & Reforms', targetDate: '2027-02-01', completed: false },
              { title: 'Human Capital, Rural Dev & Employment', targetDate: '2027-02-15', completed: false },
            ]),
          },
          {
            id: uid('ex'),
            subject: 'Mathematics',
            date: '2027-03-06',
            time: '10:30',
            notes: 'Code 041 • Calculus & Vectors',
            chapters: buildChapters('2027-03-06', [
              { title: 'Relations, Functions & Inverse Trig', offsetFromToday: -15, completed: true },
              { title: 'Matrices and Determinants', offsetFromToday: -5, completed: true },
              { title: 'Continuity & Differentiability', offsetFromToday: 3, completed: false },
              { title: 'Application of Derivatives', targetDate: '2027-01-15', completed: false },
              { title: 'Integrals & Differential Equations', targetDate: '2027-02-02', completed: false },
              { title: 'Vectors, 3D Geometry & Probability', targetDate: '2027-02-20', completed: false },
            ]),
          },
        ],
        importantDates: [
          {
            id: uid('dt'),
            title: 'Pre-Board Examination Series Begins',
            category: 'Pre-Boards',
            date: '2026-12-16',
            time: '09:00',
            notes: 'Full syllabus mock tests across all 5 subjects',
            completed: false,
          },
          {
            id: uid('dt'),
            title: 'Accountancy & Economics Project Viva',
            category: 'Practicals',
            date: '2027-01-15',
            time: '09:30',
            notes: 'Submit signed project files with external examiner',
            completed: false,
          },
          {
            id: uid('dt'),
            title: 'CBSE Board Admit Card Collection',
            category: 'Admit Card',
            date: '2027-02-02',
            time: '11:00',
            notes: 'Verify roll number, exam centre & subject codes',
            completed: false,
          },
          {
            id: uid('dt'),
            title: 'CBSE Class 12 Board Results (Tentative)',
            category: 'Result Day',
            date: '2027-05-12',
            time: '12:00',
            notes: 'Check via cbseresults.nic.in & DigiLocker',
            completed: false,
          },
        ],
      };
    }

    if (presetKey === 'cbse_10') {
      return {
        preset: 'cbse_10',
        streak: 2,
        completedDates: [twoDaysAgo, yesterday],
        exams: [
          {
            id: uid('ex'),
            subject: 'Mathematics Standard',
            date: '2027-02-18',
            time: '10:30',
            notes: 'Code 041 • NCERT + Exemplar',
            chapters: buildChapters('2027-02-18', [
              { title: 'Real Numbers & Polynomials', offsetFromToday: -14, completed: true },
              { title: 'Pair of Linear Equations & Quadratics', offsetFromToday: -8, completed: true },
              { title: 'Arithmetic Progressions & Triangles', offsetFromToday: -2, completed: false },
              { title: 'Coordinate Geometry & Trigonometry', offsetFromToday: 0, completed: false },
              { title: 'Circles & Areas Related to Circles', targetDate: '2027-01-12', completed: false },
              { title: 'Surface Areas, Volumes & Statistics', targetDate: '2027-01-28', completed: false },
            ]),
          },
          {
            id: uid('ex'),
            subject: 'Science',
            date: '2027-02-20',
            time: '10:30',
            notes: 'Code 086 • Phy, Chem & Bio',
            chapters: buildChapters('2027-02-20', [
              { title: 'Chemical Reactions, Acids & Metals', offsetFromToday: -12, completed: true },
              { title: 'Carbon and its Compounds', offsetFromToday: -5, completed: true },
              { title: 'Life Processes & Control-Coordination', offsetFromToday: 3, completed: false },
              { title: 'Heredity & How Do Organisms Reproduce', targetDate: '2027-01-10', completed: false },
              { title: 'Light: Reflection, Refraction & Human Eye', targetDate: '2027-01-24', completed: false },
              { title: 'Electricity & Magnetic Effects of Current', targetDate: '2027-02-06', completed: false },
            ]),
          },
          {
            id: uid('ex'),
            subject: 'English',
            date: '2027-02-25',
            time: '10:30',
            notes: 'Code 184 • Language & Literature',
            chapters: buildChapters('2027-02-25', [
              { title: 'Reading Comprehension & Grammar Drills', offsetFromToday: -10, completed: true },
              { title: 'Analytical Paragraph & Formal Letters', offsetFromToday: -3, completed: true },
              { title: 'First Flight Prose (Part 1)', offsetFromToday: 5, completed: false },
              { title: 'First Flight Prose (Part 2) & Poems', targetDate: '2027-01-16', completed: false },
              { title: 'Footprints Without Feet (All Chapters)', targetDate: '2027-02-04', completed: false },
              { title: 'Full Sample Paper Timed Practice', targetDate: '2027-02-16', completed: false },
            ]),
          },
          {
            id: uid('ex'),
            subject: 'Social Science',
            date: '2027-03-04',
            time: '10:30',
            notes: 'Code 087 • History, Geo, Civics, Eco',
            chapters: buildChapters('2027-03-04', [
              { title: 'Rise of Nationalism in Europe & India', offsetFromToday: -9, completed: true },
              { title: 'Resources, Agriculture & Minerals', offsetFromToday: -1, completed: false },
              { title: 'Power Sharing, Federalism & Parties', offsetFromToday: 7, completed: false },
              { title: 'Development, Money & Globalisation', targetDate: '2027-01-22', completed: false },
              { title: 'Print Culture & Manufacturing Industries', targetDate: '2027-02-08', completed: false },
              { title: 'Map Work Mastery (History & Geography)', targetDate: '2027-02-22', completed: false },
            ]),
          },
          {
            id: uid('ex'),
            subject: 'Hindi',
            date: '2027-03-10',
            time: '10:30',
            notes: 'Code 002 • Course A (Kshitij & Kritika)',
            chapters: buildChapters('2027-03-10', [
              { title: 'Apathit Gadyansh & Vyakaran (Ras, Vakya)', offsetFromToday: -11, completed: true },
              { title: 'Kshitij Kavya Khand (Surdas, Tulsidas)', offsetFromToday: -4, completed: true },
              { title: 'Kshitij Gadya Khand (Netaji, Balgobin)', offsetFromToday: 8, completed: false },
              { title: 'Kritika Bhag 2 (All 3 Chapters)', targetDate: '2027-01-28', completed: false },
              { title: 'Anuchhed, Patra & Vigyapan Lekhan', targetDate: '2027-02-18', completed: false },
              { title: 'Previous Year Papers Revision', targetDate: '2027-03-01', completed: false },
            ]),
          },
        ],
        importantDates: [
          {
            id: uid('dt'),
            title: 'Pre-Board Exams Start',
            category: 'Pre-Boards',
            date: '2026-12-15',
            time: '09:00',
            notes: 'School-level pre-board examination round 1',
            completed: false,
          },
          {
            id: uid('dt'),
            title: 'Internal Assessment & Lab Submissions',
            category: 'Practicals',
            date: '2027-01-14',
            time: '10:00',
            notes: 'Science practical file & Math portfolio submission',
            completed: false,
          },
          {
            id: uid('dt'),
            title: 'Class 10 Board Admit Card Issued',
            category: 'Admit Card',
            date: '2027-02-02',
            time: '11:00',
            notes: 'Collect signed admit card from class teacher',
            completed: false,
          },
          {
            id: uid('dt'),
            title: 'CBSE Class 10 Result Day (Tentative)',
            category: 'Result Day',
            date: '2027-05-12',
            time: '13:00',
            notes: 'Check results online with roll number & school code',
            completed: false,
          },
        ],
      };
    }

    // Default: CBSE Class 12 Science (PCM)
    return {
      preset: 'cbse_12_sci',
      streak: 3,
      completedDates: [addDays(today, -3), twoDaysAgo, yesterday],
      exams: [
        {
          id: uid('ex'),
          subject: 'Physics',
          date: '2027-02-19',
          time: '10:30',
          notes: 'Code 042 • Theory 70 Marks',
          chapters: buildChapters('2027-02-19', [
            { title: 'Electric Charges, Fields & Potential', offsetFromToday: -14, completed: true },
            { title: 'Current Electricity', offsetFromToday: -9, completed: true },
            { title: 'Moving Charges & Magnetism', offsetFromToday: -3, completed: false },
            { title: 'Electromagnetic Induction & AC', offsetFromToday: 0, completed: false },
            { title: 'Ray Optics & Optical Instruments', targetDate: '2027-01-08', completed: false },
            { title: 'Wave Optics', targetDate: '2027-01-20', completed: false },
            { title: 'Dual Nature, Atoms & Nuclei', targetDate: '2027-02-01', completed: false },
            { title: 'Semiconductor Electronics', targetDate: '2027-02-11', completed: false },
          ]),
        },
        {
          id: uid('ex'),
          subject: 'Chemistry',
          date: '2027-02-21',
          time: '10:30',
          notes: 'Code 043 • Only 2 days after Physics!',
          chapters: buildChapters('2027-02-21', [
            { title: 'Solutions & Colligative Properties', offsetFromToday: -12, completed: true },
            { title: 'Electrochemistry', offsetFromToday: -6, completed: true },
            { title: 'Chemical Kinetics', offsetFromToday: -2, completed: false },
            { title: 'd- and f-Block & Coordination Compounds', offsetFromToday: 4, completed: false },
            { title: 'Haloalkanes, Alcohols & Phenols', targetDate: '2027-01-12', completed: false },
            { title: 'Aldehydes, Ketones & Carboxylic Acids', targetDate: '2027-01-26', completed: false },
            { title: 'Amines & Biomolecules', targetDate: '2027-02-09', completed: false },
          ]),
        },
        {
          id: uid('ex'),
          subject: 'English Core',
          date: '2027-02-26',
          time: '10:30',
          notes: 'Code 301 • Flamingo & Vistas',
          chapters: buildChapters('2027-02-26', [
            { title: 'Unseen Comprehension & Case Passages', offsetFromToday: -15, completed: true },
            { title: 'Formal Writing: Notice, Letters & Reports', offsetFromToday: -8, completed: true },
            { title: 'Flamingo Prose: Ch 1–4', offsetFromToday: -4, completed: true },
            { title: 'Flamingo Prose: Ch 5–8', offsetFromToday: 6, completed: false },
            { title: 'Flamingo Poetry (All 5 Poems)', targetDate: '2027-01-18', completed: false },
            { title: 'Vistas Supplementary Reader', targetDate: '2027-02-08', completed: false },
          ]),
        },
        {
          id: uid('ex'),
          subject: 'Mathematics',
          date: '2027-03-06',
          time: '10:30',
          notes: 'Code 041 • 80 Marks Theory',
          chapters: buildChapters('2027-03-06', [
            { title: 'Relations, Functions & Inverse Trig', offsetFromToday: -16, completed: true },
            { title: 'Matrices and Determinants', offsetFromToday: -10, completed: true },
            { title: 'Continuity & Differentiability', offsetFromToday: -4, completed: true },
            { title: 'Application of Derivatives', offsetFromToday: 5, completed: false },
            { title: 'Indefinite & Definite Integrals', targetDate: '2027-01-16', completed: false },
            { title: 'Differential Equations & Area', targetDate: '2027-02-02', completed: false },
            { title: 'Vectors, 3D Geometry & LPP', targetDate: '2027-02-18', completed: false },
            { title: 'Probability & Bayes Theorem', targetDate: '2027-02-27', completed: false },
          ]),
        },
        {
          id: uid('ex'),
          subject: 'Computer Science',
          date: '2027-03-15',
          time: '10:30',
          notes: 'Code 083 • Python, SQL & Networks',
          chapters: buildChapters('2027-03-15', [
            { title: 'Python Revision Tour & Functions', offsetFromToday: -13, completed: true },
            { title: 'File Handling (Text, Binary & CSV)', offsetFromToday: -5, completed: true },
            { title: 'Data Structures: Stacks in Python', offsetFromToday: 7, completed: false },
            { title: 'Computer Networks & Protocols', targetDate: '2027-01-22', completed: false },
            { title: 'Relational Databases & SQL Queries', targetDate: '2027-02-12', completed: false },
            { title: 'Interface of Python with MySQL', targetDate: '2027-03-03', completed: false },
          ]),
        },
      ],
      importantDates: [
        {
          id: uid('dt'),
          title: 'Pre-Board Examination Round 1',
          category: 'Pre-Boards',
          date: '2026-12-16',
          time: '09:00',
          notes: 'Full syllabus PCM + English + CS timed mocks',
          completed: false,
        },
        {
          id: uid('dt'),
          title: 'CBSE Practical Exams & External Viva',
          category: 'Practicals',
          date: '2027-01-12',
          time: '09:30',
          notes: 'Physics, Chemistry & CS practicals (30 marks each)',
          completed: false,
        },
        {
          id: uid('dt'),
          title: 'CBSE Board Admit Card Release',
          category: 'Admit Card',
          date: '2027-02-02',
          time: '11:00',
          notes: 'Verify roll number, photo & exam centre address',
          completed: false,
        },
        {
          id: uid('dt'),
          title: 'CBSE Class 12 Result Day (Tentative)',
          category: 'Result Day',
          date: '2027-05-12',
          time: '12:00',
          notes: 'Expected on cbseresults.nic.in & DigiLocker',
          completed: false,
        },
      ],
    };
  }

  /* -------------------- Persistence & Streak Engine -------------------- */
  function computeStreak(completedDates) {
    if (!Array.isArray(completedDates) || completedDates.length === 0) return 0;
    const uniqueSet = new Set(completedDates);
    const today = getTodayStr();
    const yesterday = addDays(today, -1);

    let cursor = null;
    if (uniqueSet.has(today)) {
      cursor = today;
    } else if (uniqueSet.has(yesterday)) {
      cursor = yesterday;
    } else {
      return 0;
    }

    let streak = 0;
    while (uniqueSet.has(cursor)) {
      streak += 1;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.exams) && Array.isArray(parsed.importantDates)) {
          parsed.completedDates = Array.isArray(parsed.completedDates) ? parsed.completedDates : [];
          parsed.streak = computeStreak(parsed.completedDates);
          return parsed;
        }
      }
    } catch (err) {
      console.warn('BoardPulse: failed to parse saved data, loading default preset.', err);
    }
    const fresh = buildPresetData('cbse_12_sci');
    fresh.streak = computeStreak(fresh.completedDates);
    saveState(fresh);
    return fresh;
  }

  function saveState(nextState = state) {
    try {
      nextState.streak = computeStreak(nextState.completedDates);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch (err) {
      console.error('BoardPulse: could not save to localStorage.', err);
    }
  }

  function logTodayActivity() {
    const today = getTodayStr();
    if (!state.completedDates.includes(today)) {
      state.completedDates.push(today);
    }
    state.streak = computeStreak(state.completedDates);
  }

  /* -------------------- Analytics, Readiness & Smart Warnings -------------------- */
  function calcReadiness(chapters) {
    const today = getTodayStr();
    if (!Array.isArray(chapters) || chapters.length === 0) {
      return {
        score: 0,
        completionPct: 0,
        completed: 0,
        total: 0,
        overdueCount: 0,
        label: 'At Risk',
        pillClass: 'bg-rose-50 text-rose-700 border-rose-200',
        barClass: 'bg-rose-500',
      };
    }

    const total = chapters.length;
    const completed = chapters.filter((c) => c.completed).length;
    const overdueCount = chapters.filter((c) => !c.completed && c.targetDate && c.targetDate < today).length;

    const completionRatio = completed / total;
    const onTimeRatio = (total - overdueCount) / total;
    const score = Math.round(completionRatio * 75 + onTimeRatio * 25);
    const completionPct = Math.round(completionRatio * 100);

    let label = 'At Risk';
    let pillClass = 'bg-rose-50 text-rose-700 border-rose-200';
    let barClass = 'bg-rose-500';

    if (score >= 80) {
      label = 'Exam Ready';
      pillClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
      barClass = 'bg-emerald-500';
    } else if (score >= 55) {
      label = 'On Track';
      pillClass = 'bg-indigo-50 text-indigo-700 border-indigo-200';
      barClass = 'bg-indigo-600';
    } else if (score >= 30) {
      label = 'Needs Focus';
      pillClass = 'bg-amber-50 text-amber-800 border-amber-200';
      barClass = 'bg-amber-500';
    }

    return { score, completionPct, completed, total, overdueCount, label, pillClass, barClass };
  }

  function getSortedExams() {
    return [...state.exams].sort(
      (a, b) => parseLocalDateTime(a.date, a.time) - parseLocalDateTime(b.date, b.time)
    );
  }

  function getUpcomingExams(now = new Date()) {
    return getSortedExams().filter((ex) => parseLocalDateTime(ex.date, ex.time) > now);
  }

  function getSmartWarnings() {
    const now = new Date();
    const today = getTodayStr();
    const upcoming = getUpcomingExams(now);

    const warnings = [];
    const closeExamIds = new Set();
    const behindExamMap = new Map();

    // 1. Close-Exam Warning (<= 48 hours or <= 2 calendar days apart)
    for (let i = 0; i < upcoming.length - 1; i += 1) {
      const a = upcoming[i];
      const b = upcoming[i + 1];
      const dtA = parseLocalDateTime(a.date, a.time);
      const dtB = parseLocalDateTime(b.date, b.time);
      const diffHours = (dtB - dtA) / (1000 * 60 * 60);
      const calDays = diffCalendarDays(a.date, b.date);

      if (diffHours <= 48 || calDays <= 2) {
        closeExamIds.add(a.id);
        closeExamIds.add(b.id);
        const gapText =
          calDays <= 0
            ? 'on the same day'
            : calDays === 1
            ? 'only 1 day apart'
            : `only ${calDays} days apart`;

        warnings.push({
          type: 'close-exam',
          tone: 'amber',
          title: `Tight gap: ${a.subject} & ${b.subject} are ${gapText}`,
          detail: `Scheduled on ${formatShortDate(a.date)} and ${formatShortDate(b.date)} — front-load revision for ${b.subject} early!`,
        });
      }
    }

    // 2. Behind-Schedule Warning (overdue chapters OR required pace > 1.5 chapters/day)
    upcoming.forEach((ex) => {
      const chapters = ex.chapters || [];
      const pending = chapters.filter((c) => !c.completed);
      const overdue = pending.filter((c) => c.targetDate && c.targetDate < today);
      const daysUntil = Math.max(1, diffCalendarDays(today, ex.date));
      const reqPace = pending.length / daysUntil;

      if (overdue.length > 0 || reqPace > 1.5) {
        const reasons = [];
        if (overdue.length > 0) {
          reasons.push(`${overdue.length} overdue ${overdue.length === 1 ? 'chapter' : 'chapters'}`);
        }
        if (reqPace > 1.5) {
          reasons.push(`needs ${reqPace.toFixed(1)} ch/day to finish`);
        }
        const reasonStr = reasons.join(' & ');
        behindExamMap.set(ex.id, reasonStr);

        warnings.push({
          type: 'behind-schedule',
          tone: 'rose',
          examId: ex.id,
          title: `Behind schedule in ${ex.subject}`,
          detail: `${reasonStr}. Check off pending topics or use Auto-Rebalance in Prep & Chapters.`,
        });
      }
    });

    return { warnings, closeExamIds, behindExamMap };
  }

  function getTodayStudyPlan() {
    const now = new Date();
    const today = getTodayStr();
    const upcoming = getUpcomingExams(now);

    const priority1 = []; // Overdue
    const priority2 = []; // Due today
    const priority3 = []; // Upcoming pending

    upcoming.forEach((ex) => {
      const daysToExam = Math.max(0, diffCalendarDays(today, ex.date));
      const pending = (ex.chapters || []).filter((c) => !c.completed);

      pending.forEach((ch) => {
        const item = {
          examId: ex.id,
          examSubject: ex.subject,
          examDate: ex.date,
          daysToExam,
          chapter: ch,
        };

        if (ch.targetDate && ch.targetDate < today) {
          const overdueDays = diffCalendarDays(ch.targetDate, today);
          priority1.push({
            ...item,
            priority: 1,
            reason: `Overdue by ${overdueDays} ${overdueDays === 1 ? 'day' : 'days'}`,
            badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
          });
        } else if (ch.targetDate === today) {
          priority2.push({
            ...item,
            priority: 2,
            reason: 'Due Today',
            badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
          });
        } else {
          priority3.push({
            ...item,
            priority: 3,
            reason: `Exam in ${daysToExam} ${daysToExam === 1 ? 'day' : 'days'} • High Priority`,
            badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
          });
        }
      });
    });

    const sortByExamThenTarget = (a, b) => {
      if (a.examDate !== b.examDate) return a.examDate.localeCompare(b.examDate);
      return (a.chapter.targetDate || '9999-12-31').localeCompare(b.chapter.targetDate || '9999-12-31');
    };

    priority1.sort(sortByExamThenTarget);
    priority2.sort(sortByExamThenTarget);
    priority3.sort(sortByExamThenTarget);

    const combined = [...priority1, ...priority2];
    const targetCount = 5;
    for (const item of priority3) {
      if (combined.length >= targetCount) break;
      combined.push(item);
    }

    return combined;
  }

  function getUpcomingReminders() {
    const today = getTodayStr();
    const limitDate = addDays(today, 14);
    const items = [];

    // Upcoming exams within 14 days
    state.exams.forEach((ex) => {
      if (ex.date >= today && ex.date <= limitDate) {
        const d = diffCalendarDays(today, ex.date);
        items.push({
          type: 'Exam',
          title: `${ex.subject} Board Exam`,
          date: ex.date,
          time: ex.time,
          daysLeft: d,
          badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        });
      }

      // Incomplete chapter targets overdue or due within 14 days
      (ex.chapters || []).forEach((ch) => {
        if (!ch.completed && ch.targetDate && ch.targetDate <= limitDate) {
          const d = diffCalendarDays(today, ch.targetDate);
          items.push({
            type: 'Chapter',
            title: `${ex.subject}: ${ch.title}`,
            date: ch.targetDate,
            daysLeft: d,
            badgeClass:
              d < 0
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-indigo-50 text-indigo-700 border-indigo-200',
          });
        }
      });
    });

    // Important dates not completed within 14 days
    state.importantDates.forEach((dt) => {
      if (!dt.completed && dt.date >= today && dt.date <= limitDate) {
        const d = diffCalendarDays(today, dt.date);
        const catStyle = CATEGORY_STYLES[dt.category] || CATEGORY_STYLES.Other;
        items.push({
          type: dt.category,
          title: dt.title,
          date: dt.date,
          time: dt.time,
          daysLeft: d,
          badgeClass: catStyle.badge,
        });
      }
    });

    items.sort((a, b) => a.date.localeCompare(b.date));
    return items;
  }

  /* -------------------- Google Calendar & RFC 5545 .ics Export -------------------- */
  function formatIcsLocalDateTime(dateObj) {
    return (
      `${dateObj.getFullYear()}${pad2(dateObj.getMonth() + 1)}${pad2(dateObj.getDate())}` +
      `T${pad2(dateObj.getHours())}${pad2(dateObj.getMinutes())}00`
    );
  }

  function formatIcsDateOnly(dateStr) {
    return dateStr.replace(/-/g, '');
  }

  function buildGoogleCalendarUrl({ title, date, time, durationHours = 3, details = '' }) {
    const params = new URLSearchParams();
    params.set('action', 'TEMPLATE');
    params.set('text', title);
    if (details) params.set('details', details);

    if (time && /^\d{2}:\d{2}$/.test(time)) {
      const start = parseLocalDateTime(date, time);
      const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);
      params.set('dates', `${formatIcsLocalDateTime(start)}/${formatIcsLocalDateTime(end)}`);
    } else {
      const startStr = formatIcsDateOnly(date);
      const endStr = formatIcsDateOnly(addDays(date, 1));
      params.set('dates', `${startStr}/${endStr}`);
    }

    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  function escapeIcsText(text) {
    return String(text || '')
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');
  }

  function exportICS() {
    if (state.exams.length === 0 && state.importantDates.length === 0) {
      showToast('Add at least one exam or important date before exporting.', 'amber');
      return;
    }

    const nowUtc = new Date();
    const dtStamp =
      `${nowUtc.getUTCFullYear()}${pad2(nowUtc.getUTCMonth() + 1)}${pad2(nowUtc.getUTCDate())}` +
      `T${pad2(nowUtc.getUTCHours())}${pad2(nowUtc.getUTCMinutes())}${pad2(nowUtc.getUTCSeconds())}Z`;

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//BoardPulse//Board Exam Prep Planner//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:BoardPulse Exam Schedule',
    ];

    state.exams.forEach((ex) => {
      const start = parseLocalDateTime(ex.date, ex.time || '10:30');
      const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
      const summary = `Board Exam: ${ex.subject}`;
      const desc = ex.notes ? `${ex.notes} (Scheduled via BoardPulse)` : 'Board Examination (BoardPulse)';

      lines.push(
        'BEGIN:VEVENT',
        `UID:${ex.id}@boardpulse.app`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART:${formatIcsLocalDateTime(start)}`,
        `DTEND:${formatIcsLocalDateTime(end)}`,
        `SUMMARY:${escapeIcsText(summary)}`,
        `DESCRIPTION:${escapeIcsText(desc)}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(`Reminder: ${ex.subject} exam is tomorrow!`)}`,
        'TRIGGER:-P1D',
        'END:VALARM',
        'END:VEVENT'
      );
    });

    state.importantDates.forEach((dt) => {
      const summary = `[${dt.category}] ${dt.title}`;
      const desc = dt.notes || `${dt.category} milestone (BoardPulse)`;
      lines.push('BEGIN:VEVENT', `UID:${dt.id}@boardpulse.app`, `DTSTAMP:${dtStamp}`);

      if (dt.time && /^\d{2}:\d{2}$/.test(dt.time)) {
        const start = parseLocalDateTime(dt.date, dt.time);
        const end = new Date(start.getTime() + 60 * 60 * 1000);
        lines.push(`DTSTART:${formatIcsLocalDateTime(start)}`, `DTEND:${formatIcsLocalDateTime(end)}`);
      } else {
        lines.push(
          `DTSTART;VALUE=DATE:${formatIcsDateOnly(dt.date)}`,
          `DTEND;VALUE=DATE:${formatIcsDateOnly(addDays(dt.date, 1))}`
        );
      }

      lines.push(
        `SUMMARY:${escapeIcsText(summary)}`,
        `DESCRIPTION:${escapeIcsText(desc)}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(`Reminder: ${dt.title} is tomorrow!`)}`,
        'TRIGGER:-P1D',
        'END:VALARM',
        'END:VEVENT'
      );
    });

    lines.push('END:VCALENDAR');

    const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'boardpulse-schedule.ics';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast('Exported boardpulse-schedule.ics with 1-day reminders!', 'emerald');
  }

  /* -------------------- UI Toast & Confirm Dialog -------------------- */
  function showToast(message, tone = 'indigo') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toneMap = {
      indigo: 'bg-slate-900 text-white border-slate-700',
      emerald: 'bg-emerald-700 text-white border-emerald-600',
      amber: 'bg-amber-600 text-white border-amber-500',
      rose: 'bg-rose-600 text-white border-rose-500',
    };

    const el = document.createElement('div');
    el.className = `toast-item pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-lg text-xs sm:text-sm font-medium ${toneMap[tone] || toneMap.indigo}`;
    el.innerHTML = `
      <span>${escapeHtml(message)}</span>
      <button type="button" class="opacity-70 hover:opacity-100 text-xs font-bold">✕</button>
    `;

    el.querySelector('button').addEventListener('click', () => el.remove());
    container.appendChild(el);

    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 3600);
  }

  function openConfirm(title, message, onConfirm) {
    document.getElementById('confirm-modal-title').textContent = title;
    document.getElementById('confirm-modal-message').textContent = message;
    confirmCallback = onConfirm;
    const modal = document.getElementById('confirm-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  function closeConfirm() {
    const modal = document.getElementById('confirm-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    confirmCallback = null;
  }

  /* -------------------- Live Countdown Ticker (1000ms) -------------------- */
  function formatBreakdown(diffMs) {
    const totalSeconds = Math.max(0, Math.floor(diffMs / 1000));
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return { days, hours, minutes, seconds };
  }

  function tickCountdowns() {
    const now = new Date();
    let needsRerender = false;

    // Update Hero Countdown Banners
    const upcoming = getUpcomingExams(now);
    const nextExam = upcoming[0];

    if (nextExam) {
      const target = parseLocalDateTime(nextExam.date, nextExam.time);
      const diff = target - now;
      if (diff <= 0) {
        needsRerender = true;
      } else {
        const { days, hours, minutes, seconds } = formatBreakdown(diff);
        document.querySelectorAll('[data-hero-days]').forEach((el) => (el.textContent = String(days)));
        document.querySelectorAll('[data-hero-hours]').forEach((el) => (el.textContent = pad2(hours)));
        document.querySelectorAll('[data-hero-mins]').forEach((el) => (el.textContent = pad2(minutes)));
        document.querySelectorAll('[data-hero-secs]').forEach((el) => (el.textContent = pad2(seconds)));
      }
    }

    // Update Per-Exam Live Countdowns on Cards
    document.querySelectorAll('[data-exam-countdown]').forEach((el) => {
      const examId = el.getAttribute('data-exam-countdown');
      const exam = state.exams.find((e) => e.id === examId);
      if (!exam) return;
      const diff = parseLocalDateTime(exam.date, exam.time) - now;
      if (diff <= 0) {
        needsRerender = true;
      } else {
        const { days, hours, minutes } = formatBreakdown(diff);
        el.textContent = `${days}d ${pad2(hours)}h ${pad2(minutes)}m left`;
      }
    });

    if (needsRerender) {
      renderAll();
    }
  }

  /* -------------------- Rendering: Navbar, Hero & Warnings -------------------- */
  function renderNavbar() {
    const switcher = document.getElementById('preset-switcher');
    if (switcher) switcher.value = state.preset || 'cbse_12_sci';

    const streakVal = state.streak || 0;
    const navStreak = document.getElementById('nav-streak-text');
    if (navStreak) navStreak.textContent = `${streakVal}-day streak`;

    const reminders = getUpcomingReminders();
    const badge = document.getElementById('reminders-badge');
    if (badge) {
      if (reminders.length > 0) {
        badge.textContent = reminders.length > 9 ? '9+' : String(reminders.length);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }
  }

  function renderHeroBanners() {
    const now = new Date();
    const upcoming = getUpcomingExams(now);
    const nextExam = upcoming[0];

    let html = '';
    if (!nextExam) {
      const hasCompleted = state.exams.length > 0;
      html = `
        <div class="hero-banner-bg rounded-2xl p-6 sm:p-7 text-white shadow-md shadow-indigo-900/10">
          <div class="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-xs font-semibold">
                <i data-lucide="${hasCompleted ? 'award' : 'calendar-plus'}" class="w-3.5 h-3.5"></i>
                ${hasCompleted ? 'All Exams Completed!' : 'No Upcoming Exams'}
              </span>
              <h2 class="text-xl sm:text-2xl font-extrabold mt-2">
                ${hasCompleted ? 'Congratulations on finishing your board exams!' : 'Add your board exam dates to activate live countdowns'}
              </h2>
              <p class="text-indigo-100 text-sm mt-1">
                ${hasCompleted ? 'Review your milestones or switch presets to plan your next goal.' : 'Start from scratch or pick a CBSE preset from the top bar.'}
              </p>
            </div>
            <button type="button" data-open-exam-modal class="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 text-sm font-bold shadow-sm transition">
              <i data-lucide="plus" class="w-4 h-4"></i>
              <span>Add Exam</span>
            </button>
          </div>
        </div>
      `;
    } else {
      const readiness = calcReadiness(nextExam.chapters);
      const gcalUrl = buildGoogleCalendarUrl({
        title: `Board Exam: ${nextExam.subject}`,
        date: nextExam.date,
        time: nextExam.time,
        durationHours: 3,
        details: nextExam.notes || 'BoardPulse Scheduled Examination',
      });

      html = `
        <div class="hero-banner-bg rounded-2xl p-6 sm:p-7 text-white shadow-md shadow-indigo-900/10">
          <div class="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div class="space-y-2">
              <div class="flex flex-wrap items-center gap-2">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-semibold uppercase tracking-wider">
                  <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Next Upcoming Exam
                </span>
                <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-semibold">
                  Readiness: ${readiness.score}% (${readiness.label})
                </span>
              </div>
              <h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">${escapeHtml(nextExam.subject)}</h2>
              <p class="text-indigo-100 text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
                <span class="inline-flex items-center gap-1.5">
                  <i data-lucide="calendar" class="w-4 h-4 text-indigo-200"></i>
                  ${formatDisplayDate(nextExam.date, true)}
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <i data-lucide="clock" class="w-4 h-4 text-indigo-200"></i>
                  ${formatTime12h(nextExam.time || '10:30')}
                </span>
                ${nextExam.notes ? `<span class="text-indigo-200">• ${escapeHtml(nextExam.notes)}</span>` : ''}
              </p>
              <div class="pt-1">
                <a href="${gcalUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-100 hover:text-white underline underline-offset-4">
                  <i data-lucide="calendar-plus" class="w-3.5 h-3.5"></i>
                  Add to Google Calendar
                </a>
              </div>
            </div>

            <!-- Live Countdown Grid -->
            <div class="grid grid-cols-4 gap-2.5 sm:gap-3 shrink-0">
              <div class="countdown-box rounded-xl px-3 py-2.5 sm:px-4 sm:py-3 text-center min-w-[66px] sm:min-w-[80px]">
                <div data-hero-days class="text-2xl sm:text-3xl font-extrabold tabular-nums leading-none">--</div>
                <div class="text-[10px] sm:text-[11px] uppercase tracking-wider text-indigo-200 font-semibold mt-1.5">Days</div>
              </div>
              <div class="countdown-box rounded-xl px-3 py-2.5 sm:px-4 sm:py-3 text-center min-w-[66px] sm:min-w-[80px]">
                <div data-hero-hours class="text-2xl sm:text-3xl font-extrabold tabular-nums leading-none">--</div>
                <div class="text-[10px] sm:text-[11px] uppercase tracking-wider text-indigo-200 font-semibold mt-1.5">Hours</div>
              </div>
              <div class="countdown-box rounded-xl px-3 py-2.5 sm:px-4 sm:py-3 text-center min-w-[66px] sm:min-w-[80px]">
                <div data-hero-mins class="text-2xl sm:text-3xl font-extrabold tabular-nums leading-none">--</div>
                <div class="text-[10px] sm:text-[11px] uppercase tracking-wider text-indigo-200 font-semibold mt-1.5">Mins</div>
              </div>
              <div class="countdown-box rounded-xl px-3 py-2.5 sm:px-4 sm:py-3 text-center min-w-[66px] sm:min-w-[80px]">
                <div data-hero-secs class="text-2xl sm:text-3xl font-extrabold tabular-nums leading-none">--</div>
                <div class="text-[10px] sm:text-[11px] uppercase tracking-wider text-indigo-200 font-semibold mt-1.5">Secs</div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    ['hero-overview', 'hero-exams'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = html;
    });
  }

  function renderWarnings() {
    const { warnings } = getSmartWarnings();

    const html =
      warnings.length === 0
        ? ''
        : warnings
            .map((w) => {
              const isAmber = w.tone === 'amber';
              const boxClass = isAmber
                ? 'bg-amber-50 border-amber-200/90 text-amber-900'
                : 'bg-rose-50 border-rose-200/90 text-rose-900';
              const iconColor = isAmber ? 'text-amber-600' : 'text-rose-600';
              const iconName = isAmber ? 'zap' : 'alert-circle';

              return `
                <div class="flex items-start justify-between gap-3 px-4 py-3 rounded-2xl border ${boxClass}">
                  <div class="flex items-start gap-3">
                    <i data-lucide="${iconName}" class="w-5 h-5 ${iconColor} shrink-0 mt-0.5"></i>
                    <div class="text-xs sm:text-sm">
                      <span class="font-bold">${escapeHtml(w.title)}</span>
                      <span class="opacity-85"> — ${escapeHtml(w.detail)}</span>
                    </div>
                  </div>
                  ${
                    w.examId
                      ? `<button type="button" data-rebalance-exam="${w.examId}" class="shrink-0 text-xs font-bold px-2.5 py-1 rounded-lg bg-white/80 hover:bg-white border border-rose-200 text-rose-700 transition">Auto-Rebalance</button>`
                      : ''
                  }
                </div>
              `;
            })
            .join('');

    ['warnings-overview', 'warnings-exams'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = html;
    });
  }

  /* -------------------- Rendering: Tab 1 (Today & Overview) -------------------- */
  function renderOverview() {
    const today = getTodayStr();
    const allChapters = state.exams.flatMap((e) => e.chapters || []);
    const overall = calcReadiness(allChapters);

    // 1. Overall Readiness KPI
    const scoreEl = document.getElementById('overview-readiness-score');
    const badgeEl = document.getElementById('overview-readiness-badge');
    const fracEl = document.getElementById('overview-chapters-fraction');
    const barEl = document.getElementById('overview-readiness-bar');

    scoreEl.textContent = `${overall.score}%`;
    badgeEl.textContent = overall.total === 0 ? 'No Chapters' : overall.label;
    badgeEl.className = `text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
      overall.total === 0 ? 'bg-slate-100 text-slate-600 border-slate-200' : overall.pillClass
    }`;
    fracEl.textContent = `${overall.completed}/${overall.total} chapters done`;
    barEl.style.width = `${overall.score}%`;
    barEl.className = `h-full rounded-full transition-all duration-500 ${overall.barClass}`;

    // 2. Pace Insight Box
    const paceBox = document.getElementById('pace-insight-content');
    const upcoming = getUpcomingExams();
    const totalPending = allChapters.filter((c) => !c.completed).length;

    if (upcoming.length === 0) {
      paceBox.innerHTML = `<p class="text-sm text-slate-500">No upcoming exams scheduled yet. Add exams to see your daily study pace.</p>`;
    } else {
      const nextExam = upcoming[0];
      const daysToNext = Math.max(1, diffCalendarDays(today, nextExam.date));
      const nextPending = (nextExam.chapters || []).filter((c) => !c.completed).length;
      const overallPerDay = (totalPending / daysToNext).toFixed(2);
      const paceTone = Number(overallPerDay) > 1.5 ? 'text-rose-600' : Number(overallPerDay) > 0.8 ? 'text-amber-600' : 'text-emerald-600';

      paceBox.innerHTML = `
        <div class="flex items-baseline gap-2">
          <span class="text-3xl font-extrabold text-slate-900">${totalPending}</span>
          <span class="text-xs font-medium text-slate-500">chapters left • ${daysToNext}d to ${escapeHtml(nextExam.subject)}</span>
        </div>
        <p class="text-xs text-slate-600 mt-2">
          Target pace: <span class="font-bold ${paceTone}">${overallPerDay} ch/day</span> overall
          (${nextPending} left in ${escapeHtml(nextExam.subject)}).
        </p>
      `;
    }

    // 3. Streak & 7-Day Activity Tracker
    const streakVal = state.streak || 0;
    const completedSet = new Set(state.completedDates || []);
    const doneToday = completedSet.has(today);

    document.getElementById('card-streak-badge').textContent = `🔥 ${streakVal} ${streakVal === 1 ? 'day' : 'days'}`;
    document.getElementById('streak-subtext').textContent = doneToday
      ? 'Great work! You logged study progress today.'
      : 'Check off any chapter today to keep your streak alive.';

    const dayPillsHtml = [];
    for (let offset = -6; offset <= 0; offset += 1) {
      const dStr = addDays(today, offset);
      const dObj = parseLocalDate(dStr);
      const dayLetter = dObj.toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 2);
      const isActive = completedSet.has(dStr);
      const isToday = offset === 0;

      dayPillsHtml.push(`
        <div class="flex flex-col items-center gap-1">
          <div class="w-full h-7 rounded-lg flex items-center justify-center text-[11px] font-bold transition ${
            isActive
              ? 'bg-emerald-500 text-white shadow-xs'
              : isToday
              ? 'bg-indigo-50 border border-dashed border-indigo-400 text-indigo-600'
              : 'bg-slate-100 text-slate-400'
          }">
            ${isActive ? '✓' : dayLetter}
          </div>
          <span class="text-[10px] font-medium ${isToday ? 'text-indigo-600 font-bold' : 'text-slate-400'}">${
        isToday ? 'Today' : dayLetter
      }</span>
        </div>
      `);
    }
    document.getElementById('seven-day-tracker').innerHTML = dayPillsHtml.join('');

    // 4. Today's Smart Study Plan
    document.getElementById('today-date-label').textContent = `${formatDisplayDate(
      today,
      true
    )} • Auto-prioritized from overdue & nearest exams`;

    const plan = getTodayStudyPlan();
    const planContainer = document.getElementById('today-plan-list');

    if (state.exams.length === 0) {
      planContainer.innerHTML = `
        <div class="text-center py-10 px-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
          <i data-lucide="clipboard-list" class="w-8 h-8 text-slate-400 mx-auto mb-2"></i>
          <p class="text-sm font-semibold text-slate-700">No study plan yet</p>
          <p class="text-xs text-slate-500 mt-1">Add exams and chapters to generate your prioritized daily tasks.</p>
          <button type="button" data-open-exam-modal class="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition">
            <i data-lucide="plus" class="w-3.5 h-3.5"></i>
            Add Your First Exam
          </button>
        </div>
      `;
    } else if (plan.length === 0) {
      planContainer.innerHTML = `
        <div class="text-center py-10 px-4 rounded-xl border border-emerald-200 bg-emerald-50/60">
          <i data-lucide="check-circle-2" class="w-9 h-9 text-emerald-600 mx-auto mb-2"></i>
          <p class="text-sm font-bold text-emerald-900">All syllabus chapters completed!</p>
          <p class="text-xs text-emerald-700 mt-1">Great job — switch to timed mock papers or add revision chapters in Prep &amp; Chapters.</p>
        </div>
      `;
    } else {
      planContainer.innerHTML = plan
        .map(
          (item) => `
          <label class="group flex items-start gap-3.5 p-3.5 rounded-xl border border-slate-200/80 hover:border-indigo-300 hover:bg-indigo-50/20 transition cursor-pointer">
            <input
              type="checkbox"
              class="bp-checkbox mt-0.5"
              data-today-check="${item.examId}"
              data-chapter-id="${item.chapter.id}"
            />
            <div class="flex-1 min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">${escapeHtml(
                  item.examSubject
                )}</span>
                <span class="text-[11px] font-semibold px-2 py-0.5 rounded-md border ${item.badgeClass}">${escapeHtml(
                  item.reason
                )}</span>
              </div>
              <p class="text-sm font-semibold text-slate-800 mt-1.5 group-hover:text-indigo-900 transition">${escapeHtml(
                item.chapter.title
              )}</p>
              <p class="text-xs text-slate-500 mt-0.5">
                Target: ${formatShortDate(item.chapter.targetDate)} • Exam: ${formatShortDate(item.examDate)}
              </p>
            </div>
          </label>
        `
        )
        .join('');
    }

    // 5. Render Progress Chart
    renderProgressChart();
  }

  function renderProgressChart() {
    const canvas = document.getElementById('progress-chart');
    const wrapper = document.getElementById('chart-wrapper');
    const emptyEl = document.getElementById('chart-empty-state');

    if (progressChart) {
      progressChart.destroy();
      progressChart = null;
    }

    if (!state.exams || state.exams.length === 0) {
      wrapper.classList.add('hidden');
      emptyEl.classList.remove('hidden');
      return;
    }

    wrapper.classList.remove('hidden');
    emptyEl.classList.add('hidden');

    const sorted = getSortedExams();
    const labels = sorted.map((ex) => (ex.subject.length > 14 ? `${ex.subject.slice(0, 13)}…` : ex.subject));
    const completionData = sorted.map((ex) => calcReadiness(ex.chapters).completionPct);
    const readinessData = sorted.map((ex) => calcReadiness(ex.chapters).score);

    const ctx = canvas.getContext('2d');
    progressChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Completion %',
            data: completionData,
            backgroundColor: '#10b981',
            borderRadius: 6,
            maxBarThickness: 22,
          },
          {
            label: 'Readiness Score',
            data: readinessData,
            backgroundColor: '#4f46e5',
            borderRadius: 6,
            maxBarThickness: 22,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              usePointStyle: true,
              boxWidth: 8,
              font: { family: 'Inter', size: 11, weight: '600' },
              color: '#475569',
            },
          },
          tooltip: {
            backgroundColor: '#0f172a',
            padding: 10,
            cornerRadius: 8,
            callbacks: {
              label: (context) => `${context.dataset.label}: ${context.parsed.y}%`,
            },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            max: 100,
            grid: { color: '#f1f5f9' },
            ticks: {
              stepSize: 25,
              color: '#64748b',
              font: { family: 'Inter', size: 11 },
              callback: (v) => `${v}%`,
            },
          },
          x: {
            grid: { display: false },
            ticks: {
              color: '#334155',
              font: { family: 'Inter', size: 11, weight: '500' },
            },
          },
        },
      },
    });
  }

  /* -------------------- Rendering: Tab 2 (Exams & Countdown) -------------------- */
  function renderExamsTab() {
    const grid = document.getElementById('exams-grid');
    const sorted = getSortedExams();
    const now = new Date();
    const { closeExamIds, behindExamMap } = getSmartWarnings();

    if (sorted.length === 0) {
      grid.innerHTML = `
        <div class="col-span-full bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <i data-lucide="calendar-x" class="w-10 h-10 text-slate-400 mx-auto mb-3"></i>
          <h3 class="text-base font-bold text-slate-800">No exams added yet</h3>
          <p class="text-sm text-slate-500 mt-1">Click "Add Exam" above or choose a CBSE preset from the top navbar.</p>
          <button type="button" data-open-exam-modal class="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition">
            <i data-lucide="plus" class="w-4 h-4"></i>
            Add Your First Exam
          </button>
        </div>
      `;
      return;
    }

    grid.innerHTML = sorted
      .map((ex) => {
        const dt = parseLocalDateTime(ex.date, ex.time);
        const isPast = dt <= now;
        const readiness = calcReadiness(ex.chapters);
        const isTight = !isPast && closeExamIds.has(ex.id);
        const behindReason = !isPast ? behindExamMap.get(ex.id) : null;

        const gcalUrl = buildGoogleCalendarUrl({
          title: `Board Exam: ${ex.subject}`,
          date: ex.date,
          time: ex.time || '10:30',
          durationHours: 3,
          details: ex.notes || 'Scheduled via BoardPulse',
        });

        return `
          <article class="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:shadow-md hover:border-slate-300/80 transition flex flex-col justify-between gap-4">
            <div>
              <!-- Header + Actions -->
              <div class="flex items-start justify-between gap-2">
                <div>
                  <h3 class="text-base font-bold text-slate-900 leading-snug">${escapeHtml(ex.subject)}</h3>
                  <p class="text-xs text-slate-500 mt-0.5">
                    ${formatDisplayDate(ex.date, true)} • ${formatTime12h(ex.time || '10:30')}
                  </p>
                  ${ex.notes ? `<p class="text-[11px] text-slate-400 mt-0.5">${escapeHtml(ex.notes)}</p>` : ''}
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    data-edit-exam="${ex.id}"
                    title="Edit exam"
                    class="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition"
                  >
                    <i data-lucide="pencil" class="w-4 h-4"></i>
                  </button>
                  <button
                    type="button"
                    data-delete-exam="${ex.id}"
                    title="Delete exam"
                    class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                  >
                    <i data-lucide="trash-2" class="w-4 h-4"></i>
                  </button>
                </div>
              </div>

              <!-- Live Countdown or Completed Badge -->
              <div class="mt-3.5 flex flex-wrap items-center gap-2">
                ${
                  isPast
                    ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                        <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i>
                        Completed
                      </span>`
                    : `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-700 text-xs font-bold tabular-nums">
                        <i data-lucide="clock" class="w-3.5 h-3.5"></i>
                        <span data-exam-countdown="${ex.id}">--</span>
                      </span>`
                }
                <span class="inline-flex items-center px-2.5 py-1 rounded-lg border text-xs font-semibold ${readiness.pillClass}">
                  ${readiness.score}% • ${readiness.label}
                </span>
              </div>

              <!-- Smart Warnings on Card -->
              ${
                isTight || behindReason
                  ? `<div class="mt-2.5 flex flex-wrap gap-1.5">
                      ${
                        isTight
                          ? `<span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                              <i data-lucide="zap" class="w-3 h-3"></i> Tight Exam Gap
                            </span>`
                          : ''
                      }
                      ${
                        behindReason
                          ? `<span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                              <i data-lucide="alert-circle" class="w-3 h-3"></i> ${escapeHtml(behindReason)}
                            </span>`
                          : ''
                      }
                    </div>`
                  : ''
              }

              <!-- Syllabus Progress Bar -->
              <div class="mt-4">
                <div class="flex items-center justify-between text-xs mb-1.5">
                  <span class="font-medium text-slate-600">${readiness.completed}/${readiness.total} chapters</span>
                  <span class="font-bold text-slate-800">${readiness.completionPct}%</span>
                </div>
                <div class="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div class="h-full rounded-full ${readiness.barClass} transition-all duration-500" style="width: ${readiness.completionPct}%"></div>
                </div>
              </div>
            </div>

            <!-- Card Footer Actions -->
            <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                data-focus-subject="${ex.id}"
                class="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
              >
                <span>Chapters</span>
                <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>
              </button>
              <a
                href="${gcalUrl}"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold transition"
              >
                <i data-lucide="calendar-plus" class="w-3.5 h-3.5 text-indigo-600"></i>
                <span>Google Calendar</span>
              </a>
            </div>
          </article>
        `;
      })
      .join('');
  }

  /* -------------------- Rendering: Tab 3 (Prep & Chapters) -------------------- */
  function renderPrepTab() {
    const container = document.getElementById('prep-subjects-list');
    const sorted = getSortedExams();
    const today = getTodayStr();
    const now = new Date();
    const { behindExamMap } = getSmartWarnings();

    const allCh = sorted.flatMap((e) => e.chapters || []);
    const doneCh = allCh.filter((c) => c.completed).length;
    document.getElementById('prep-summary-subtitle').textContent =
      allCh.length > 0
        ? `${doneCh} of ${allCh.length} total chapters completed across ${sorted.length} subjects.`
        : 'Add subjects and chapters to build your preparation timeline.';

    const toggleAllBtn = document.getElementById('toggle-all-subjects-btn');
    if (toggleAllBtn) {
      const allCollapsed = sorted.length > 0 && sorted.every((e) => collapsedSubjects.has(e.id));
      toggleAllBtn.innerHTML = `<i data-lucide="chevrons-up-down" class="w-4 h-4"></i><span>${
        allCollapsed ? 'Expand All' : 'Collapse All'
      }</span>`;
    }

    if (sorted.length === 0) {
      container.innerHTML = `
        <div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <i data-lucide="book-open" class="w-10 h-10 text-slate-400 mx-auto mb-3"></i>
          <h3 class="text-base font-bold text-slate-800">No subjects to prepare yet</h3>
          <p class="text-sm text-slate-500 mt-1">Add an exam subject first, then organize its chapters and target dates.</p>
          <button type="button" data-open-exam-modal class="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition">
            <i data-lucide="plus" class="w-4 h-4"></i>
            Add Subject
          </button>
        </div>
      `;
      return;
    }

    container.innerHTML = sorted
      .map((ex) => {
        const readiness = calcReadiness(ex.chapters);
        const isPast = parseLocalDateTime(ex.date, ex.time) <= now;
        const daysLeft = diffCalendarDays(today, ex.date);
        const isCollapsed = collapsedSubjects.has(ex.id);
        const behindReason = !isPast ? behindExamMap.get(ex.id) : null;
        const chapters = ex.chapters || [];
        const defaultTarget = clampDateBeforeExam(addDays(today, 7), ex.date);
        const safeDefaultTarget = defaultTarget >= today ? defaultTarget : today;

        const chaptersHtml =
          chapters.length === 0
            ? `<p class="text-xs text-slate-500 italic py-3">No chapters added yet. Use the quick-add bar below to start tracking.</p>`
            : chapters
                .map((ch) => {
                  const isOverdue = !ch.completed && ch.targetDate && ch.targetDate < today;
                  const isToday = !ch.completed && ch.targetDate === today;

                  let dateBadgeClass = 'bg-slate-100 text-slate-600 border-slate-200';
                  let dateLabel = formatShortDate(ch.targetDate);
                  if (ch.completed) {
                    dateBadgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                    dateLabel = `Done • ${formatShortDate(ch.targetDate)}`;
                  } else if (isOverdue) {
                    dateBadgeClass = 'bg-rose-50 text-rose-700 border-rose-200 font-bold';
                    dateLabel = `Overdue • ${formatShortDate(ch.targetDate)}`;
                  } else if (isToday) {
                    dateBadgeClass = 'bg-indigo-50 text-indigo-700 border-indigo-200 font-bold';
                    dateLabel = 'Due Today';
                  }

                  return `
                    <div class="flex items-center justify-between gap-3 py-2.5 px-3 rounded-xl hover:bg-slate-50 transition border border-transparent hover:border-slate-200/70">
                      <label class="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          class="bp-checkbox"
                          ${ch.completed ? 'checked' : ''}
                          data-chapter-check="${ex.id}"
                          data-chapter-id="${ch.id}"
                        />
                        <span class="text-sm font-medium truncate ${
                          ch.completed ? 'line-through text-slate-400' : 'text-slate-800'
                        }">${escapeHtml(ch.title)}</span>
                      </label>
                      <div class="flex items-center gap-2 shrink-0">
                        <span class="text-[11px] px-2 py-0.5 rounded-md border ${dateBadgeClass}">${dateLabel}</span>
                        <button
                          type="button"
                          data-delete-chapter="${ex.id}"
                          data-chapter-id="${ch.id}"
                          title="Delete chapter"
                          class="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                        >
                          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                      </div>
                    </div>
                  `;
                })
                .join('');

        return `
          <div id="subject-card-${ex.id}" class="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <!-- Subject Accordion Header -->
            <div class="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white">
              <div class="flex-1 min-w-0 cursor-pointer" data-toggle-subject="${ex.id}">
                <div class="flex flex-wrap items-center gap-2">
                  <i data-lucide="${isCollapsed ? 'chevron-right' : 'chevron-down'}" class="w-4 h-4 text-slate-400"></i>
                  <h2 class="text-base sm:text-lg font-bold text-slate-900">${escapeHtml(ex.subject)}</h2>
                  <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full border ${readiness.pillClass}">
                    Readiness ${readiness.score}% • ${readiness.label}
                  </span>
                  ${
                    behindReason
                      ? `<span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                          <i data-lucide="alert-triangle" class="w-3 h-3"></i> ${escapeHtml(behindReason)}
                        </span>`
                      : ''
                  }
                </div>
                <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pl-6">
                  <span>Exam: <strong class="text-slate-700">${formatDisplayDate(ex.date)}</strong> (${
          isPast ? 'Completed' : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`
        })</span>
                  <span>${readiness.completed}/${readiness.total} chapters • <strong class="text-slate-700">${readiness.completionPct}%</strong></span>
                </div>
                <div class="mt-2.5 pl-6 max-w-md">
                  <div class="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div class="h-full rounded-full ${readiness.barClass} transition-all duration-500" style="width: ${readiness.completionPct}%"></div>
                  </div>
                </div>
              </div>

              <!-- Subject Action Buttons -->
              <div class="flex items-center gap-2 pl-6 md:pl-0 shrink-0">
                <button
                  type="button"
                  data-rebalance-exam="${ex.id}"
                  class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 text-indigo-700 text-xs font-semibold transition"
                  title="Evenly spread incomplete chapters from tomorrow up to 3 days before exam"
                >
                  <i data-lucide="wand-sparkles" class="w-3.5 h-3.5"></i>
                  <span>Auto-Rebalance Dates</span>
                </button>
              </div>
            </div>

            <!-- Collapsible Chapter List & Quick Add -->
            <div class="${isCollapsed ? 'hidden' : 'block'} border-t border-slate-100 px-5 py-4 bg-slate-50/40">
              <div class="space-y-1 bg-white rounded-xl border border-slate-200/70 p-2">
                ${chaptersHtml}
              </div>

              <!-- Quick-Add Chapter Form -->
              <form data-add-chapter-form="${ex.id}" class="mt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  name="title"
                  required
                  placeholder="Add new chapter title..."
                  class="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                />
                <input
                  type="date"
                  name="targetDate"
                  required
                  value="${safeDefaultTarget}"
                  class="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                />
                <button
                  type="submit"
                  class="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition shrink-0"
                >
                  <i data-lucide="plus" class="w-4 h-4"></i>
                  <span>Add</span>
                </button>
              </form>
            </div>
          </div>
        `;
      })
      .join('');
  }

  /* -------------------- Rendering: Tab 4 (Important Dates) -------------------- */
  function renderDatesTab() {
    const chipsContainer = document.getElementById('date-filter-chips');
    const listContainer = document.getElementById('important-dates-list');
    const today = getTodayStr();

    const filters = ['All', ...DATE_CATEGORIES];
    chipsContainer.innerHTML = filters
      .map((cat) => {
        const isActive = activeDateFilter === cat;
        const count =
          cat === 'All'
            ? state.importantDates.length
            : state.importantDates.filter((d) => d.category === cat).length;

        return `
          <button
            type="button"
            data-date-filter="${cat}"
            class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
              isActive
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }"
          >
            <span>${cat}</span>
            <span class="text-[10px] px-1.5 py-0.2 rounded-full ${
              isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
            }">${count}</span>
          </button>
        `;
      })
      .join('');

    const filtered = state.importantDates
      .filter((d) => activeDateFilter === 'All' || d.category === activeDateFilter)
      .sort((a, b) => a.date.localeCompare(b.date));

    if (filtered.length === 0) {
      listContainer.innerHTML = `
        <div class="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <i data-lucide="calendar-days" class="w-10 h-10 text-slate-400 mx-auto mb-3"></i>
          <h3 class="text-base font-bold text-slate-800">No important dates in this view</h3>
          <p class="text-sm text-slate-500 mt-1">Track pre-boards, practicals, admit cards, or result day here.</p>
          <button type="button" id="empty-add-date-btn" class="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition">
            <i data-lucide="plus" class="w-4 h-4"></i>
            Add Important Date
          </button>
        </div>
      `;
      const emptyBtn = document.getElementById('empty-add-date-btn');
      if (emptyBtn) emptyBtn.addEventListener('click', openAddDateModal);
      return;
    }

    listContainer.innerHTML = filtered
      .map((dt) => {
        const catStyle = CATEGORY_STYLES[dt.category] || CATEGORY_STYLES.Other;
        const daysLeft = diffCalendarDays(today, dt.date);

        let timingBadge = '';
        if (dt.completed) {
          timingBadge = `<span class="text-xs font-semibold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">Done</span>`;
        } else if (daysLeft < 0) {
          timingBadge = `<span class="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 border border-slate-200">${Math.abs(
            daysLeft
          )}d ago</span>`;
        } else if (daysLeft === 0) {
          timingBadge = `<span class="text-xs font-bold px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200">Today</span>`;
        } else {
          timingBadge = `<span class="text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200">In ${daysLeft} ${
            daysLeft === 1 ? 'day' : 'days'
          }</span>`;
        }

        const gcalUrl = buildGoogleCalendarUrl({
          title: `[${dt.category}] ${dt.title}`,
          date: dt.date,
          time: dt.time || '',
          durationHours: 1,
          details: dt.notes || 'BoardPulse Important Milestone',
        });

        return `
          <div class="timeline-item bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="flex items-start gap-3.5 min-w-0">
              <input
                type="checkbox"
                class="bp-checkbox mt-1"
                ${dt.completed ? 'checked' : ''}
                data-toggle-date="${dt.id}"
                aria-label="Mark milestone done"
              />
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${catStyle.badge}">
                    <span class="w-1.5 h-1.5 rounded-full ${catStyle.dot}"></span>
                    ${escapeHtml(dt.category)}
                  </span>
                  <span class="text-xs font-medium text-slate-500">
                    ${formatDisplayDate(dt.date, true)}${dt.time ? ` • ${formatTime12h(dt.time)}` : ''}
                  </span>
                </div>
                <h3 class="text-base font-bold mt-1.5 ${
                  dt.completed ? 'line-through text-slate-400' : 'text-slate-900'
                }">${escapeHtml(dt.title)}</h3>
                ${dt.notes ? `<p class="text-xs text-slate-500 mt-1">${escapeHtml(dt.notes)}</p>` : ''}
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2 pl-7 sm:pl-0 shrink-0">
              ${timingBadge}
              <a
                href="${gcalUrl}"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold transition"
              >
                <i data-lucide="calendar-plus" class="w-3.5 h-3.5 text-indigo-600"></i>
                <span>Google Cal</span>
              </a>
              <button
                type="button"
                data-delete-date="${dt.id}"
                title="Delete date"
                class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
              >
                <i data-lucide="trash-2" class="w-4 h-4"></i>
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  /* -------------------- Rendering: Reminders Drawer -------------------- */
  function updateNotificationStatusText() {
    const statusEl = document.getElementById('notif-status-text');
    if (!statusEl) return;

    if (!('Notification' in window)) {
      statusEl.textContent = 'Browser notifications are not supported in this browser; in-app alerts will be used instead.';
    } else if (Notification.permission === 'granted') {
      statusEl.textContent = 'Browser notifications are enabled. Use "Test Reminder" to preview an alert.';
    } else if (Notification.permission === 'denied') {
      statusEl.textContent = 'Notifications are blocked in your browser settings. In-app reminders remain active.';
    } else {
      statusEl.textContent = 'Enable desktop/mobile notifications to receive study and exam reminders.';
    }
  }

  function renderRemindersDrawer() {
    updateNotificationStatusText();
    const listEl = document.getElementById('reminders-list');
    const items = getUpcomingReminders();

    if (items.length === 0) {
      listEl.innerHTML = `
        <div class="text-center py-12 text-slate-500">
          <i data-lucide="bell-off" class="w-8 h-8 text-slate-300 mx-auto mb-2"></i>
          <p class="text-sm font-semibold text-slate-700">All clear for the next 14 days</p>
          <p class="text-xs mt-1">No overdue targets or upcoming deadlines within two weeks.</p>
        </div>
      `;
    } else {
      listEl.innerHTML = items
        .map((item) => {
          const timeText =
            item.daysLeft < 0
              ? `Overdue by ${Math.abs(item.daysLeft)}d`
              : item.daysLeft === 0
              ? 'Today'
              : `In ${item.daysLeft}d`;

          return `
            <div class="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 flex items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${item.badgeClass}">${escapeHtml(
                    item.type
                  )}</span>
                  <span class="text-xs text-slate-500">${formatShortDate(item.date)}${
            item.time ? ` • ${formatTime12h(item.time)}` : ''
          }</span>
                </div>
                <p class="text-sm font-semibold text-slate-800 mt-1.5">${escapeHtml(item.title)}</p>
              </div>
              <span class="shrink-0 text-xs font-bold ${
                item.daysLeft <= 0 ? 'text-rose-600' : 'text-indigo-600'
              }">${timeText}</span>
            </div>
          `;
        })
        .join('');
    }
  }

  /* -------------------- Master Render Function -------------------- */
  function renderAll() {
    renderNavbar();
    renderHeroBanners();
    renderWarnings();
    renderOverview();
    renderExamsTab();
    renderPrepTab();
    renderDatesTab();
    renderRemindersDrawer();

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
    tickCountdowns();
  }

  /* -------------------- Tab & Modal Navigation -------------------- */
  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('hidden', panel.id !== `tab-${tabName}`);
    });
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const isMatch = btn.getAttribute('data-tab') === tabName;
      btn.classList.toggle('active-tab', isMatch);
      btn.classList.toggle('text-slate-500', !isMatch);
      btn.classList.toggle('border-transparent', !isMatch);
    });

    if (tabName === 'overview') {
      renderProgressChart();
    }
  }

  function openExamModal(exam = null) {
    const modal = document.getElementById('exam-modal');
    document.getElementById('exam-modal-title').textContent = exam ? 'Edit Exam' : 'Add Exam';
    document.getElementById('exam-id-input').value = exam ? exam.id : '';
    document.getElementById('exam-subject-input').value = exam ? exam.subject : '';
    document.getElementById('exam-date-input').value = exam ? exam.date : addDays(getTodayStr(), 45);
    document.getElementById('exam-time-input').value = exam ? exam.time || '10:30' : '10:30';
    document.getElementById('exam-notes-input').value = exam ? exam.notes || '' : '';

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.getElementById('exam-subject-input').focus();
  }

  function openAddDateModal() {
    const modal = document.getElementById('date-modal');
    document.getElementById('date-form').reset();
    document.getElementById('date-date-input').value = addDays(getTodayStr(), 14);
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.getElementById('date-title-input').focus();
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }

  function openRemindersDrawer() {
    renderRemindersDrawer();
    document.getElementById('reminders-drawer').classList.remove('hidden');
    if (window.lucide) window.lucide.createIcons();
  }

  function closeRemindersDrawer() {
    document.getElementById('reminders-drawer').classList.add('hidden');
  }

  /* -------------------- CRUD Actions -------------------- */
  function handleSaveExam(e) {
    e.preventDefault();
    const id = document.getElementById('exam-id-input').value.trim();
    const subject = document.getElementById('exam-subject-input').value.trim();
    const date = document.getElementById('exam-date-input').value;
    const time = document.getElementById('exam-time-input').value || '10:30';
    const notes = document.getElementById('exam-notes-input').value.trim();

    if (!subject || !date) return;

    if (id) {
      const existing = state.exams.find((ex) => ex.id === id);
      if (existing) {
        existing.subject = subject;
        existing.date = date;
        existing.time = time;
        existing.notes = notes;
      }
      showToast(`Updated ${subject}.`, 'indigo');
    } else {
      state.exams.push({
        id: uid('ex'),
        subject,
        date,
        time,
        notes,
        chapters: [],
      });
      showToast(`Added ${subject} to your schedule.`, 'emerald');
    }

    saveState();
    closeModal('exam-modal');
    renderAll();
  }

  function deleteExam(examId) {
    const exam = state.exams.find((ex) => ex.id === examId);
    if (!exam) return;
    openConfirm(
      `Delete ${exam.subject}?`,
      'This will permanently remove this exam and all of its chapters.',
      () => {
        state.exams = state.exams.filter((ex) => ex.id !== examId);
        collapsedSubjects.delete(examId);
        saveState();
        renderAll();
        showToast(`Deleted ${exam.subject}.`, 'rose');
      }
    );
  }

  function toggleChapter(examId, chapterId, fromTodayView = false) {
    const exam = state.exams.find((ex) => ex.id === examId);
    if (!exam) return;
    const ch = (exam.chapters || []).find((c) => c.id === chapterId);
    if (!ch) return;

    ch.completed = !ch.completed;

    if (ch.completed) {
      logTodayActivity();
      showToast(
        fromTodayView ? 'Chapter completed! Plan updated.' : `Completed "${ch.title}"!`,
        'emerald'
      );
    }

    saveState();
    renderAll();
  }

  function addChapter(examId, title, targetDate) {
    const exam = state.exams.find((ex) => ex.id === examId);
    if (!exam || !title.trim()) return;

    exam.chapters = exam.chapters || [];
    exam.chapters.push({
      id: uid('ch'),
      title: title.trim(),
      targetDate: targetDate || getTodayStr(),
      completed: false,
    });

    saveState();
    renderAll();
    showToast(`Added chapter to ${exam.subject}.`, 'indigo');
  }

  function deleteChapter(examId, chapterId) {
    const exam = state.exams.find((ex) => ex.id === examId);
    if (!exam) return;
    exam.chapters = (exam.chapters || []).filter((c) => c.id !== chapterId);
    saveState();
    renderAll();
  }

  function rebalanceSubject(examId) {
    const exam = state.exams.find((ex) => ex.id === examId);
    if (!exam) return;

    const incomplete = (exam.chapters || []).filter((c) => !c.completed);
    if (incomplete.length === 0) {
      showToast(`All chapters in ${exam.subject} are already completed!`, 'emerald');
      return;
    }

    const today = getTodayStr();
    let startStr = addDays(today, 1);
    let endStr = addDays(exam.date, -3);

    if (endStr < startStr) {
      startStr = today;
      endStr = exam.date >= today ? exam.date : today;
    }

    const spanDays = Math.max(0, diffCalendarDays(startStr, endStr));
    const count = incomplete.length;

    incomplete.forEach((ch, idx) => {
      if (count === 1) {
        ch.targetDate = startStr;
      } else {
        const offset = Math.round((idx / (count - 1)) * spanDays);
        ch.targetDate = addDays(startStr, offset);
      }
    });

    saveState();
    renderAll();
    showToast(`Rebalanced ${count} ${count === 1 ? 'chapter' : 'chapters'} in ${exam.subject}!`, 'emerald');
  }

  function handleSaveImportantDate(e) {
    e.preventDefault();
    const title = document.getElementById('date-title-input').value.trim();
    const category = document.getElementById('date-category-input').value;
    const date = document.getElementById('date-date-input').value;
    const time = document.getElementById('date-time-input').value;
    const notes = document.getElementById('date-notes-input').value.trim();

    if (!title || !date) return;

    state.importantDates.push({
      id: uid('dt'),
      title,
      category,
      date,
      time,
      notes,
      completed: false,
    });

    saveState();
    closeModal('date-modal');
    renderAll();
    showToast(`Added "${title}" to Important Dates.`, 'emerald');
  }

  function toggleImportantDate(dateId) {
    const dt = state.importantDates.find((d) => d.id === dateId);
    if (!dt) return;
    dt.completed = !dt.completed;
    saveState();
    renderAll();
  }

  function deleteImportantDate(dateId) {
    state.importantDates = state.importantDates.filter((d) => d.id !== dateId);
    saveState();
    renderAll();
    showToast('Important date removed.', 'rose');
  }

  /* -------------------- Browser Notifications -------------------- */
  function requestNotifications() {
    if (!('Notification' in window)) {
      updateNotificationStatusText();
      showToast('Browser notifications are not supported on this device.', 'amber');
      return;
    }

    Notification.requestPermission().then((perm) => {
      updateNotificationStatusText();
      if (perm === 'granted') {
        showToast('Browser notifications enabled!', 'emerald');
      } else if (perm === 'denied') {
        showToast('Notifications blocked. You can still use in-app reminders.', 'amber');
      }
    });
  }

  function sendTestReminder() {
    const upcoming = getUpcomingExams();
    const next = upcoming[0];
    const body = next
      ? `Next exam: ${next.subject} on ${formatDisplayDate(next.date)}. Stay on track!`
      : 'BoardPulse reminders are active and ready to keep you on schedule.';

    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('BoardPulse Study Reminder', { body });
      showToast('Test notification sent!', 'emerald');
    } else {
      showToast(`In-App Reminder: ${body}`, 'indigo');
    }
  }

  /* -------------------- Event Listeners -------------------- */
  function initEventListeners() {
    // Tab switching
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
    });

    // Preset switcher with confirmation
    const presetSwitcher = document.getElementById('preset-switcher');
    presetSwitcher.addEventListener('change', (e) => {
      const targetPreset = e.target.value;
      const previousPreset = state.preset;
      const label = e.target.options[e.target.selectedIndex].text;

      openConfirm(
        `Switch to "${label}"?`,
        'Loading this preset will replace your current exams, chapters, and important dates.',
        () => {
          state = buildPresetData(targetPreset);
          collapsedSubjects.clear();
          activeDateFilter = 'All';
          saveState();
          renderAll();
          showToast(`Loaded ${label}.`, 'indigo');
        }
      );

      // Revert select visually until confirmed
      e.target.value = previousPreset;
    });

    // Navbar streak button scrolls to streak card
    document.getElementById('nav-streak-btn').addEventListener('click', () => {
      switchTab('overview');
      document.getElementById('streak-card').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    // Export .ics
    document.getElementById('export-ics-btn').addEventListener('click', exportICS);

    // Reminders drawer controls
    document.getElementById('reminders-btn').addEventListener('click', openRemindersDrawer);
    document.getElementById('close-reminders-btn').addEventListener('click', closeRemindersDrawer);
    document.getElementById('reminders-backdrop').addEventListener('click', closeRemindersDrawer);
    document.getElementById('enable-notif-btn').addEventListener('click', requestNotifications);
    document.getElementById('test-notif-btn').addEventListener('click', sendTestReminder);

    // Open Modals
    document.getElementById('open-add-exam-btn').addEventListener('click', () => openExamModal(null));
    document.getElementById('open-add-date-btn').addEventListener('click', openAddDateModal);

    // Close modal buttons & backdrop clicks
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close-modal')));
    });
    ['exam-modal', 'date-modal'].forEach((id) => {
      document.getElementById(id).addEventListener('click', (e) => {
        if (e.target.id === id) closeModal(id);
      });
    });

    // Confirm modal actions
    document.getElementById('confirm-cancel-btn').addEventListener('click', closeConfirm);
    document.getElementById('confirm-ok-btn').addEventListener('click', () => {
      const fn = confirmCallback;
      closeConfirm();
      if (typeof fn === 'function') fn();
    });
    document.getElementById('confirm-modal').addEventListener('click', (e) => {
      if (e.target.id === 'confirm-modal') closeConfirm();
    });

    // Forms
    document.getElementById('exam-form').addEventListener('submit', handleSaveExam);
    document.getElementById('date-form').addEventListener('submit', handleSaveImportantDate);

    // Toggle all subjects collapse/expand
    document.getElementById('toggle-all-subjects-btn').addEventListener('click', () => {
      const allCollapsed = state.exams.length > 0 && state.exams.every((e) => collapsedSubjects.has(e.id));
      if (allCollapsed) {
        collapsedSubjects.clear();
      } else {
        state.exams.forEach((e) => collapsedSubjects.add(e.id));
      }
      renderPrepTab();
      if (window.lucide) window.lucide.createIcons();
    });

    // Clear all data button in footer
    document.getElementById('clear-all-data-btn').addEventListener('click', () => {
      openConfirm(
        'Reset all BoardPulse data?',
        'This clears all exams, chapters, streaks, and important dates so you can start blank.',
        () => {
          state = buildPresetData('blank');
          collapsedSubjects.clear();
          activeDateFilter = 'All';
          saveState();
          renderAll();
          showToast('All data cleared. Ready to start fresh.', 'amber');
        }
      );
    });

    // Event delegation across <main> for dynamically rendered elements
    const mainEl = document.querySelector('main');

    mainEl.addEventListener('click', (e) => {
      const openExamBtn = e.target.closest('[data-open-exam-modal]');
      if (openExamBtn) {
        openExamModal(null);
        return;
      }

      const jumpBtn = e.target.closest('[data-jump-tab]');
      if (jumpBtn) {
        switchTab(jumpBtn.getAttribute('data-jump-tab'));
        return;
      }

      const focusSubjectBtn = e.target.closest('[data-focus-subject]');
      if (focusSubjectBtn) {
        const examId = focusSubjectBtn.getAttribute('data-focus-subject');
        collapsedSubjects.delete(examId);
        switchTab('prep');
        renderPrepTab();
        if (window.lucide) window.lucide.createIcons();
        const card = document.getElementById(`subject-card-${examId}`);
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }

      const editBtn = e.target.closest('[data-edit-exam]');
      if (editBtn) {
        const exam = state.exams.find((ex) => ex.id === editBtn.getAttribute('data-edit-exam'));
        if (exam) openExamModal(exam);
        return;
      }

      const delExamBtn = e.target.closest('[data-delete-exam]');
      if (delExamBtn) {
        deleteExam(delExamBtn.getAttribute('data-delete-exam'));
        return;
      }

      const rebalanceBtn = e.target.closest('[data-rebalance-exam]');
      if (rebalanceBtn) {
        rebalanceSubject(rebalanceBtn.getAttribute('data-rebalance-exam'));
        return;
      }

      const toggleSubj = e.target.closest('[data-toggle-subject]');
      if (toggleSubj) {
        const examId = toggleSubj.getAttribute('data-toggle-subject');
        if (collapsedSubjects.has(examId)) {
          collapsedSubjects.delete(examId);
        } else {
          collapsedSubjects.add(examId);
        }
        renderPrepTab();
        if (window.lucide) window.lucide.createIcons();
        return;
      }

      const delChBtn = e.target.closest('[data-delete-chapter]');
      if (delChBtn) {
        deleteChapter(
          delChBtn.getAttribute('data-delete-chapter'),
          delChBtn.getAttribute('data-chapter-id')
        );
        return;
      }

      const filterChip = e.target.closest('[data-date-filter]');
      if (filterChip) {
        activeDateFilter = filterChip.getAttribute('data-date-filter');
        renderDatesTab();
        if (window.lucide) window.lucide.createIcons();
        return;
      }

      const delDateBtn = e.target.closest('[data-delete-date]');
      if (delDateBtn) {
        deleteImportantDate(delDateBtn.getAttribute('data-delete-date'));
      }
    });

    // Checkbox change delegation
    mainEl.addEventListener('change', (e) => {
      const target = e.target;
      if (target.matches('[data-today-check]')) {
        toggleChapter(
          target.getAttribute('data-today-check'),
          target.getAttribute('data-chapter-id'),
          true
        );
      } else if (target.matches('[data-chapter-check]')) {
        toggleChapter(
          target.getAttribute('data-chapter-check'),
          target.getAttribute('data-chapter-id'),
          false
        );
      } else if (target.matches('[data-toggle-date]')) {
        toggleImportantDate(target.getAttribute('data-toggle-date'));
      }
    });

    // Quick-add chapter form submission delegation
    mainEl.addEventListener('submit', (e) => {
      const form = e.target.closest('[data-add-chapter-form]');
      if (!form) return;
      e.preventDefault();
      const examId = form.getAttribute('data-add-chapter-form');
      const titleInput = form.querySelector('input[name="title"]');
      const dateInput = form.querySelector('input[name="targetDate"]');
      addChapter(examId, titleInput.value, dateInput.value);
    });

    // Keyboard Escape to close open modals/drawer
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal('exam-modal');
        closeModal('date-modal');
        closeConfirm();
        closeRemindersDrawer();
      }
    });
  }

  /* -------------------- Bootstrap Application -------------------- */
  function initApp() {
    state = loadState();
    initEventListeners();
    renderAll();

    if (countdownInterval) clearInterval(countdownInterval);
    countdownInterval = setInterval(tickCountdowns, 1000);
  }

  document.addEventListener('DOMContentLoaded', initApp);
})();