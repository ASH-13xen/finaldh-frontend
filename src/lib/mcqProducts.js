// The two MCQ products, by name. Rename here (and in backend/constants/mcqProducts.js) to rename them
// everywhere: navigation, home cards, purchase page, receipts.
export const PRODUCTS = {
  practice: {
    key: 'practice',
    name: 'Abhyas',
    tagline: 'Topic-wise practice',
    tab: 'mcq_practice',
    icon: 'target',
    blurb: 'Every past-year question, sorted topic by topic. Answer, see why it is right, and how everyone else answered.',
    points: ['Pick any topic or subtopic', 'Explanation with every answer', 'Revise your mistakes on time']
  },
  tests: {
    key: 'tests',
    name: 'Kasauti',
    tagline: '100-question test series',
    tab: 'mcq_tests',
    icon: 'clock',
    blurb: 'Full UPSC-style papers: 100 questions, 2 hours, +2 / −0.66. Then a deep report on where your marks went.',
    points: ['Real exam timer and rules', 'Rank and percentile', 'Topic, time and strategy analysis']
  }
};

export const productOfTab = (tab) => (tab === 'mcq_practice' || tab?.startsWith('mcq_practice') ? 'practice' : 'tests');

// Abhyas and Kasauti are bought separately, one subject at a time.
export const checkoutKind = (product) => (product === 'practice' ? 'abhyas_subject' : 'mcq_subject');
export const subjectCheckoutTitle = (subject, product) => `${subject} — ${PRODUCTS[product].name}`;
export const subjectTelegramMessage = (user, subject, product) =>
  `I am ${user?.fullName || user?.name || 'Student'}, requesting confirmation for ${PRODUCTS[product].name} access: ${subject}`;
// What one purchase unlocks
export const UNLOCK_LINE = {
  practice: `Unlocks ${PRODUCTS.practice.name} for this subject: every question, topic by topic, with explanations, revision and progress.`,
  tests: `Unlocks every ${PRODUCTS.tests.name} test of this subject, including ones added later.`
};
// A purchase request for this product (requests from before the split have no product: they are Kasauti)
export const requestIsFor = (r, product) => (product === 'practice' ? r.product === 'practice' : r.product !== 'practice');
