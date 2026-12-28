// Switches for sections that are built but not open to students yet.

// The two MCQ products are launched separately (they are also sold separately).
// Abhyas - topic-wise practice from the question bank. While false, its pages show "Coming Soon" to students
// and Buy & Plans does not sell it; admins keep full access to check it. Set to true to launch it, AND set
// ABHYAS_LIVE=true in the backend's environment on Render the same day: until then the backend answers every
// Abhyas request from a student with "Admin only" and refuses Abhyas payments.
export const ABHYAS_LIVE = false;

// Kasauti - the 100-question test series. Stays "Coming Soon" for students until its own questions are ready;
// admins can still build tests and prices under Manage MCQ.
export const KASAUTI_LIVE = false;

// The new student layout (side menu, Home page, phone tab bar, Buy & Plans as the landing page). While false,
// students keep the layout they had before the Abhyas/Kasauti work (links in the top bar, "MCQ Tests - Soon")
// and only admins see the new one. Turn on with Abhyas, or with whichever redesign replaces it.
export const NEW_STUDENT_LAYOUT = false;
export const newStudentLayout = (user) => Boolean(user?.isAdmin) || NEW_STUDENT_LAYOUT;

// Is this MCQ product ('practice' = Abhyas, 'tests' = Kasauti) open to students?
export const productLive = (product) => (product === 'practice' ? ABHYAS_LIVE : KASAUTI_LIVE);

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
