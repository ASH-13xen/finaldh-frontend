// Switches for sections that are built but not open to students yet.
import { useSyncExternalStore } from 'react';

// The two MCQ products are launched separately (they are also sold separately).
// Abhyas - topic-wise practice from the question bank. Admins open it to students with "Make it live for
// everybody" on Manage MCQ; the server keeps that switch and the site asks for it (GET /api/mcq/live), so
// nothing here needs changing on launch day. Until then its pages show "Coming Soon" to students, Buy & Plans
// does not sell it, and the backend answers students' Abhyas requests with "Admin only"; admins keep full
// access to check it. ABHYAS_LIVE = true here forces it on in the site whatever the server says.
export const ABHYAS_LIVE = false;

// The server's answer, remembered on this device so a returning student does not see the old menu flash
// before the answer comes back.
const LIVE_KEY = 'dh_abhyas_live';
let abhyasLiveNow = ABHYAS_LIVE || (typeof localStorage !== 'undefined' && localStorage.getItem(LIVE_KEY) === '1');
const liveListeners = new Set();
export const abhyasLive = () => abhyasLiveNow;
export function setAbhyasLive(on) {
  const next = ABHYAS_LIVE || !!on;
  try { localStorage.setItem(LIVE_KEY, next ? '1' : '0'); } catch { /* private mode */ }
  if (next === abhyasLiveNow) return;
  abhyasLiveNow = next;
  liveListeners.forEach((fn) => fn());
}
// Ask the server once when the site opens (App.jsx), and again after an admin flips the switch.
export function loadLiveSwitches() {
  return fetch('/api/mcq/live', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { if (d) setAbhyasLive(d.abhyas); })
    .catch(() => { /* offline: keep the remembered answer */ });
}
// Components that show or hide Abhyas call this, so they redraw when the answer arrives.
export function useAbhyasLive() {
  return useSyncExternalStore((fn) => { liveListeners.add(fn); return () => liveListeners.delete(fn); }, abhyasLive, abhyasLive);
}

// Kasauti - the 100-question test series. Stays "Coming Soon" for students until its own questions are ready;
// admins can still build tests and prices under Manage MCQ.
export const KASAUTI_LIVE = false;

// Kasauti inside the admin panel (Manage MCQ). HIDDEN FOR NOW (2026-12-28, the owner's request): Kasauti has
// no questions of its own yet, so admins see only Abhyas. While this is false, Manage MCQ hides:
//   - the tabs "Create / Manage Tests", "Kasauti tests", "Upload Questions (old)", "Build Questions" and
//     "Student Attempts" (attempt limits only exist for timed tests; Abhyas practice is unlimited),
//   - the "One full test (Kasauti)" choice in "Word files" (every upload goes to the Abhyas question bank),
//   - the Kasauti price block in "Pricing".
// Nothing is deleted: the code, the API and any tests or prices already saved stay as they are. When Kasauti's
// Word files arrive, set this to true to bring all of it back (and KASAUTI_LIVE above to open it to students).
export const KASAUTI_IN_ADMIN = false;

// The "one clear next step" layout (canvas idea 1): side menu, the Today page, phone tab bar. On for everybody
// since 2026-12-28 (the client's "students don't know which course to use how"). Abhyas inside it stays
// "Soon" for students until an admin makes it live. Set to false to give students back the old layout
// (links in the top bar, "MCQ Tests - Soon"); admins always get the new one.
export const NEW_STUDENT_LAYOUT = true;
export const newStudentLayout = (user) => Boolean(user?.isAdmin) || NEW_STUDENT_LAYOUT;

// Is this MCQ product ('practice' = Abhyas, 'tests' = Kasauti) open to students?
export const productLive = (product) => (product === 'practice' ? abhyasLive() : KASAUTI_LIVE);

// Interview Prep (DAF, predicted questions, question bank, practice, notes). Launched 2026-11-20: open to every
// signed-in student. Set to false to hide it from students again (admins keep it); the backend closes its API
// to students when INTERVIEW_SECTION_LIVE=false is set in its environment.
export const INTERVIEW_SECTION_LIVE = true;

// Current-topic notes in Interview Prep's Notes tab. While false, Notes shows only the 100-question guide (to
// everyone, admins included - the admin desk for drafting notes is hidden too) and nothing else in the site
// mentions current topics. Notes already written stay in the database. Set to true to bring them back.
// Hidden 2026-11-20 at the client's request.
export const CURRENT_TOPICS_LIVE = false;

// The "Fill it in" card on My DAF (typing the DAF in from scratch). Hidden 2026-11-20, back 2026-11-22 at the
// client's request. The roll number can't be typed in: it comes only from the official DAF upload (checked by
// our team). Unlocking still needs that upload to be verified.
export const DAF_FILL_IN_OPTION = true;
