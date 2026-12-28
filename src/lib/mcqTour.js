const TOUR_KEY = 'mcq_tour_v1';

// localStorage can throw (private mode, blocked storage) - the tour then simply shows again next time.
export const hasSeenTour = () => { try { return localStorage.getItem(TOUR_KEY) === '1'; } catch { return false; } };
export const markTourSeen = () => { try { localStorage.setItem(TOUR_KEY, '1'); } catch { /* ignore */ } };

// Abhyas: the "How a practice session works" card opens by itself the first time a student starts a session.
const SESSION_HELP_KEY = 'abhyas_session_help_v1';
export const hasSeenSessionHelp = () => { try { return localStorage.getItem(SESSION_HELP_KEY) === '1'; } catch { return false; } };
export const markSessionHelpSeen = () => { try { localStorage.setItem(SESSION_HELP_KEY, '1'); } catch { /* ignore */ } };
