import { useState, useEffect, useRef } from "react";
import LoadingSpinner from "../components/LoadingSpinner";
import RazorpayCheckout from "../components/RazorpayCheckout";
import MmfHeroBanner from "../components/courses/MmfHeroBanner";
import ComboOffersSection from "../components/courses/ComboOffersSection";
import CategorizedCourseGrid from "../components/courses/CategorizedCourseGrid";
import SamplePreviewSection from "../components/courses/SamplePreviewSection";
import InterviewStagePanel from "../components/courses/InterviewStagePanel";
import CourseCategoryNav from "../components/courses/CourseCategoryNav";
import ExamStageToggle from "../components/courses/ExamStageToggle";
import { ownsCourse } from "../lib/courseOwnership";
import McqSubjectsStore from "../components/courses/McqSubjectsStore";
import { PageIntro } from "../components/today/TodayUI";
import { PRODUCTS } from "../lib/mcqProducts";
import { KASAUTI_LIVE, useAbhyasLive, newStudentLayout } from "../lib/features";
import {
  CAC_FEATURES,
  PRELIMS_FEATURES,
  categorizeCourses,
  splitByExamStage,
} from "../components/courses/courseHelpers";

export default function PurchaseCourses({ user, setActiveTab }) {
  const abhyasLive = useAbhyasLive();
  const [courses, setCourses] = useState([]);
  const [purchaseRequests, setPurchaseRequests] = useState([]);
  const [comboOffers, setComboOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  // Which track the toggle is currently showing. Defaults to Mains since that's still
  // where the large majority of courses (and existing students) are.
  const [examStageView, setExamStageView] = useState("Mains");
  const [error, setError] = useState("");

  // Checkout State - selectedCourse/comboPurchaseDraft choose WHAT to buy; paying for it happens in the
  // shared RazorpayCheckout component.
  const [selectedCourse, setSelectedCourse] = useState(null);

  // Combo purchase flow state
  const [pickerCombo, setPickerCombo] = useState(null); // combo offer currently being configured (picker step)
  const [pickerSelectedIds, setPickerSelectedIds] = useState([]); // courseIds the student picked in the picker
  const [comboPurchaseDraft, setComboPurchaseDraft] = useState(null); // { comboOffer, selectedCourseIds } once "Continue to Payment" is clicked

  // Sample preview state (per-PDF viewer state lives inside SamplePreviewSection itself)
  const [activeSampleCourse, setActiveSampleCourse] = useState(null);
  const sampleSectionRef = useRef(null);

  const handleSeeSample = (course) => {
    setActiveSampleCourse(course);
    setTimeout(() => {
      sampleSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  // Fetch all courses, combo offers, and purchase requests
  const fetchData = async () => {
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("token");

      // Fetch all courses
      const courseRes = await fetch("/api/courses/list");
      let courseData = { courses: [] };
      if (courseRes.ok) {
        courseData = await courseRes.json();
      }

      // Fetch active combo offers
      const comboRes = await fetch("/api/courses/combo-offers/active");
      let comboData = { comboOffers: [] };
      if (comboRes.ok) {
        comboData = await comboRes.json();
      }

      // Fetch user's purchase requests
      let requestsData = [];
      if (token) {
        const reqRes = await fetch("/api/courses/purchase-requests", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (reqRes.ok) {
          requestsData = await reqRes.json();
        }
      }

      setCourses(courseData.courses || []);
      setComboOffers(comboData.comboOffers || []);
      setPurchaseRequests(requestsData || []);
    } catch (err) {
      console.error("Error fetching purchase course details:", err);
      setError("Failed to retrieve course details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const pollingIntervalRef = useRef(null);

  useEffect(() => {
    return () => {
      if (pollingIntervalRef.current) clearInterval(pollingIntervalRef.current);
    };
  }, []);

  const handleStartCheckout = (course) => {
    setSelectedCourse(course);
    setComboPurchaseDraft(null);
  };

  const handleCloseCheckout = () => {
    setSelectedCourse(null);
    setComboPurchaseDraft(null);
  };

  // Open the course-picker step for a combo offer
  const handleOpenComboPicker = (combo) => {
    setPickerCombo(combo);
    setPickerSelectedIds([]);
  };

  const handleClosePicker = () => {
    setPickerCombo(null);
    setPickerSelectedIds([]);
  };

  const togglePickerCourse = (courseId) => {
    setPickerSelectedIds((prev) => {
      if (prev.includes(courseId)) return prev.filter((id) => id !== courseId);
      if (prev.length >= pickerCombo.pickCount) return prev; // already at the pick limit
      return [...prev, courseId];
    });
  };

  const isOwned = (courseId) => ownsCourse(user, courseId);

  const handleContinueComboToPayment = () => {
    if (!pickerCombo || pickerSelectedIds.length !== pickerCombo.pickCount)
      return;
    setComboPurchaseDraft({
      comboOffer: pickerCombo,
      selectedCourseIds: pickerSelectedIds,
    });
    setPickerCombo(null);
    setPickerSelectedIds([]);
  };

  // Determine combo purchase status (only "available" vs "pending" — once approved, courses unlock individually)
  const getComboStatus = (combo) => {
    const pendingRequest = purchaseRequests.find(
      (r) => r.comboOffer?._id === combo._id && r.status === "pending",
    );
    if (pendingRequest)
      return {
        type: "pending",
        label: "Pending Verification",
        request: pendingRequest,
      };
    return { type: "available", label: "Available" };
  };

  // Called by RazorpayCheckout as soon as the payment is confirmed: reload the requests so the course shows
  // "Pending Verification" (with the Telegram button) behind the checkout's success screen.
  const handlePurchasePaid = async () => {
    try {
      const reqRes = await fetch("/api/courses/purchase-requests", {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      if (reqRes.ok) {
        setPurchaseRequests(await reqRes.json());
      }
    } catch (err) {
      console.error("Error refreshing purchase requests:", err);
    }
  };

  // Handle opening Telegram with pre-filled message to tdhadmin (offered while a purchase request is pending)
  const handleTelegramNotify = (request, course, e) => {
    if (e) e.stopPropagation();

    // 1. Open the Telegram redirection URL immediately (synchronous user action to bypass browser popup blockers)
    const studentName = user?.fullName || user?.name || "Student";
    const courseName = course?.name || request?.courseName || "Course";
    const text = `I am ${studentName} enrolled in ${courseName}, requesting for confirmation and group link`;

    // Detect mobile browser
    const isMobile =
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
        navigator.userAgent,
      );

    let telegramUrl = `https://t.me/tdhadmin?text=${encodeURIComponent(text)}`;
    if (!isMobile) {
      // Direct laptop/desktop users directly to Telegram Web K version
      telegramUrl = `https://web.telegram.org/k/#@tdhadmin`;
      // Attempt to copy the message text to clipboard for easy pasting (Ctrl+V)
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(text)
          .then(() => {
            console.log("[Telegram Redirect] Message copied to clipboard");
          })
          .catch((err) => {
            console.warn("[Telegram Redirect] Clipboard copy failed:", err);
          });
      }
    }

    console.log(
      `[Telegram Redirect] Device: ${isMobile ? "Mobile" : "Desktop"}, Opening URL: ${telegramUrl}`,
    );
    window.open(telegramUrl, "_blank");

    // 2. Fire the database tracking counter in the background
    const token = localStorage.getItem("token");
    fetch(`/api/courses/purchase-requests/${request._id}/notify-telegram`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          console.warn(
            "[Telegram Redirect] Backend counter tracking failed:",
            data.error,
          );
          return;
        }

        // Update list of requests to synchronize counts
        const updatedRequests = purchaseRequests.map((r) =>
          r._id === request._id
            ? {
                ...r,
                telegramNotificationCount: data.telegramNotificationCount,
              }
            : r,
        );
        setPurchaseRequests(updatedRequests);
      })
      .catch((err) => {
        console.error(
          "[Telegram Redirect] Background tracking fetch failed:",
          err,
        );
      });
  };

  // courseIds this course unlocks along with itself: every course sharing its Shared Access ID
  const linkedCourseIds = (course) => {
    const group = (course.accessGroup || "").trim().toLowerCase();
    if (!group) return [course.courseId];
    return courses
      .filter((c) => (c.accessGroup || "").trim().toLowerCase() === group)
      .map((c) => c.courseId);
  };

  // A pending request covers this course if it is for this course or any course linked to it
  const findPendingRequest = (course) => {
    const ids = linkedCourseIds(course);
    return purchaseRequests.find((r) => r.status === "pending" && ids.includes(r.courseId));
  };

  // Determine course purchase status
  const getCourseStatus = (course) => {
    // 1. Check if the user already owns the course
    if (isOwned(course.courseId)) return { type: "purchased", label: "Purchased" };

    // 2. Check if user has a paid purchase waiting for admin verification (for this course or a linked one)
    const pendingRequest = findPendingRequest(course);
    if (pendingRequest)
      return { type: "pending", label: "Pending Verification" };

    // 3. Check if user has a rejected request
    const rejectedRequest = purchaseRequests.find(
      (r) => r.courseId === course.courseId && r.status === "rejected",
    );
    if (rejectedRequest)
      return { type: "rejected", label: "Rejected (Try Again)" };

    return { type: "available", label: "Available" };
  };

  // Generalized checkout target — either a single course or a configured combo draft
  const checkoutName = comboPurchaseDraft
    ? comboPurchaseDraft.comboOffer.label
    : selectedCourse?.name;

  // Top-level split: Prelims courses get their own section entirely separate from every
  // Mains course/subject below, so the page never implies "Mains-only" to a new visitor.
  const { prelims, mains, interview } = splitByExamStage(courses);

  // Mains Master File and Current Affairs Compass are identified by their fixed courseId
  // rather than by "oldest/second-oldest All GS course" - a position-based guess breaks the
  // moment another All GS (or Prelims) course is added, which is exactly what happened when
  // Prelims Master File was introduced.
  const mmfCourse = mains.find((c) => c.courseId === "MMF") || null;
  const cacCourse = mains.find((c) => c.courseId === "CAC") || null;
  const featuredIds = [mmfCourse?._id, cacCourse?._id].filter(Boolean);
  const { optional, gsCore } = categorizeCourses(mains, featuredIds);
  const mmfStatus = mmfCourse ? getCourseStatus(mmfCourse) : null;
  const cacStatus = cacCourse ? getCourseStatus(cacCourse) : null;
  const getPendingRequest = findPendingRequest;
  const mmfPendingRequest = mmfCourse ? getPendingRequest(mmfCourse) : null;
  const cacPendingRequest = cacCourse ? getPendingRequest(cacCourse) : null;

  const sampleStatus = activeSampleCourse ? getCourseStatus(activeSampleCourse) : null;
  const sampleStatusPendingRequest = activeSampleCourse ? getPendingRequest(activeSampleCourse) : null;

  return (
    <div className="w-full max-w-6xl mx-auto px-4 md:px-6 py-6 md:py-14">
      {newStudentLayout(user) ? (
        <div className="mb-8">
          <PageIntro
            title="Buy & Plans"
            text={`Pick what you need. Each one is a one-time payment, and it opens as soon as your payment is verified.${abhyasLive || user?.isAdmin ? ` ${PRODUCTS.practice.name} subjects are under Prelims.` : ""}`}
          />
        </div>
      ) : (
      <div className="mb-8 md:mb-12 border-b border-border-default pb-4 md:pb-6">
        <h1 className="text-xl md:text-4xl font-display font-semibold text-text-primary tracking-tight">
          Purchase Courses
        </h1>
        <p className="text-text-secondary text-xs md:text-sm mt-1.5 md:mt-2 font-medium">
          Unlock standard study packages and syllabus guides directly. Pay
          securely with UPI, card or netbanking — access is activated once
          your payment is verified.
        </p>
      </div>
      )}

      {!loading && !error && (
        <ExamStageToggle value={examStageView} onChange={setExamStageView} />
      )}

      {loading ? (
        <div className="py-16 text-center bg-surface-raised border border-border-default rounded-2xl">
          <LoadingSpinner text="Loading courses..." />
        </div>
      ) : error ? (
        <div className="py-12 text-center bg-status-danger-bg border border-status-danger-text/30 rounded-2xl p-6">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            className="w-8 h-8 text-status-danger-text mx-auto mb-3"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <h3 className="font-bold text-text-primary">Failed to load courses</h3>
          <p className="text-xs text-text-secondary mt-1">{error}</p>
        </div>
      ) : examStageView === "Interview" ? (
        <InterviewStagePanel guest={false} onOpen={() => { const w = window.open(`${window.location.pathname}#interview_home`, '_blank'); if (!w) window.location.hash = 'interview_home'; }}>
          {interview.length > 0 && (
            <CategorizedCourseGrid
              courses={interview}
              excludedCourseIds={[]}
              getCourseStatus={getCourseStatus}
              getPendingRequest={getPendingRequest}
              onPurchase={handleStartCheckout}
              onTelegramNotify={handleTelegramNotify}
              onSeeSample={handleSeeSample}
            />
          )}
        </InterviewStagePanel>
      ) : examStageView === "Prelims" ? (
        <>
        {prelims.length === 0 ? (
          <div className="py-16 text-center border border-dashed border-border-default rounded-2xl bg-surface-raised">
            <p className="text-sm text-text-secondary font-semibold">
              No Prelims courses are available yet.
            </p>
          </div>
        ) : (
          prelims.map((course) => (
            <MmfHeroBanner
              key={course._id}
              course={course}
              status={getCourseStatus(course)}
              pendingRequest={getPendingRequest(course)}
              onPurchase={handleStartCheckout}
              onTelegramNotify={handleTelegramNotify}
              onSeeSample={handleSeeSample}
              features={PRELIMS_FEATURES}
              badge="Prelims"
              subtitle="Everything you need for Prelims, compiled into one master file."
            />
          ))
        )}
        {(abhyasLive || KASAUTI_LIVE || user?.isAdmin) && <McqSubjectsStore user={user} onOpen={setActiveTab} />}
        </>
      ) : (
        <>
          <CourseCategoryNav
            hasMmf={!!mmfCourse}
            hasCac={!!cacCourse}
            hasCombos={comboOffers.length > 0}
            optionalCount={optional.length}
            gsCoreCount={gsCore.length}
          />

          {mmfCourse && (
            <div id="category-mmf" className="scroll-mt-20 md:scroll-mt-24">
              <MmfHeroBanner
                course={mmfCourse}
                status={mmfStatus}
                pendingRequest={mmfPendingRequest}
                onPurchase={handleStartCheckout}
                onTelegramNotify={handleTelegramNotify}
                onSeeSample={handleSeeSample}
              />
            </div>
          )}

          {cacCourse && (
            <div id="category-cac" className="scroll-mt-20 md:scroll-mt-24">
              <MmfHeroBanner
                course={cacCourse}
                status={cacStatus}
                pendingRequest={cacPendingRequest}
                onPurchase={handleStartCheckout}
                onTelegramNotify={handleTelegramNotify}
                onSeeSample={handleSeeSample}
                features={CAC_FEATURES}
                badge="Current Affairs"
                subtitle="Comprehensive current affairs coverage built for Mains — bridging news to syllabus."
              />
            </div>
          )}

          {comboOffers.length > 0 && (
            <div id="category-combos" className="scroll-mt-20 md:scroll-mt-24">
              <ComboOffersSection
                comboOffers={comboOffers}
                getComboStatus={getComboStatus}
                onSelectCombo={handleOpenComboPicker}
              />
            </div>
          )}

          {mains.length === 0 ? (
            <div className="py-16 text-center border border-dashed border-border-default rounded-2xl bg-surface-raised">
              <p className="text-sm text-text-secondary font-semibold">
                No courses are currently available for purchase.
              </p>
            </div>
          ) : (
            <CategorizedCourseGrid
              courses={mains}
              excludedCourseIds={featuredIds}
              getCourseStatus={getCourseStatus}
              getPendingRequest={getPendingRequest}
              onPurchase={handleStartCheckout}
              onTelegramNotify={handleTelegramNotify}
              onSeeSample={handleSeeSample}
            />
          )}
        </>
      )}

      <SamplePreviewSection
        key={activeSampleCourse?._id || 'none'}
        activeSampleCourse={activeSampleCourse}
        sectionRef={sampleSectionRef}
        onClose={() => setActiveSampleCourse(null)}
        status={sampleStatus}
        pendingRequest={sampleStatusPendingRequest}
        onPurchase={handleStartCheckout}
        onTelegramNotify={handleTelegramNotify}
      />      {/* Combo Course Picker Modal */}
      {pickerCombo && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-950/70 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-surface border border-border-default rounded-xl md:rounded-2xl w-full max-w-lg p-5 md:p-6 shadow-2xl relative animate-in fade-in zoom-in-95 duration-200 my-auto max-h-[95vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-5">
              <div>
                <span className="text-[9px] font-bold text-brand bg-accent-soft-bg border border-accent-soft-border rounded px-1.5 py-0.5 uppercase tracking-wide">
                  Bundle Offer
                </span>
                <h3 className="text-base md:text-lg font-display font-semibold text-text-primary mt-1.5 leading-snug">
                  {pickerCombo.label}
                </h3>
                <p className="text-[11px] text-text-secondary mt-1 font-medium">
                  Choose exactly {pickerCombo.pickCount} paper
                  {pickerCombo.pickCount > 1 ? "s" : ""} below for a flat ₹
                  {pickerCombo.price}.
                </p>
              </div>
              <button
                onClick={handleClosePicker}
                className="text-text-secondary hover:text-text-primary p-1 hover:bg-sunken rounded-lg transition"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  className="w-5 h-5"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className="space-y-2 mb-4">
              {pickerCombo.eligibleCourses.map((c) => {
                const owned = isOwned(c.courseId);
                const checked = pickerSelectedIds.includes(c.courseId);
                const disabled =
                  owned ||
                  (!checked &&
                    pickerSelectedIds.length >= pickerCombo.pickCount);
                return (
                  <button
                    type="button"
                    key={c.courseId}
                    disabled={disabled}
                    onClick={() => togglePickerCourse(c.courseId)}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition ${
                      checked
                        ? "bg-accent-soft-bg border-brand text-brand cursor-pointer font-semibold"
                        : disabled
                          ? "bg-sunken/50 border-border-subtle text-text-tertiary cursor-not-allowed"
                          : "bg-surface border-border-default text-text-secondary hover:border-brand/40 cursor-pointer font-medium"
                    }`}
                  >
                    <span className="text-xs font-bold">{c.name}</span>
                    {owned ? (
                      <span className="text-[9px] font-bold text-status-success-text uppercase tracking-wide shrink-0">
                        Already owned
                      </span>
                    ) : (
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${checked ? "bg-brand border-brand" : "border-border-default"}`}
                      >
                        {checked && (
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            className="w-2.5 h-2.5 text-white"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {pickerCombo.requiredCourses.length > 0 && (
              <div className="mb-4">
                <p className="text-[10px] font-bold text-text-tertiary uppercase tracking-wider mb-1.5">
                  Always included
                </p>
                <div className="flex flex-wrap gap-2">
                  {pickerCombo.requiredCourses.map((c) => {
                    const owned = isOwned(c.courseId);
                    return (
                      <span
                        key={c.courseId}
                        className={`text-[11px] font-bold rounded-lg px-3 py-1.5 border ${owned ? "bg-status-danger-bg border-status-danger-text/25 text-status-danger-text" : "bg-status-success-bg border-status-success-text/25 text-status-success-text"}`}
                      >
                        {c.name}
                        {owned ? " (already owned)" : ""}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {pickerCombo.requiredCourses.some((c) => isOwned(c.courseId)) && (
              <div className="p-3 bg-status-danger-bg border border-status-danger-text/25 text-status-danger-text rounded-xl text-[11px] font-bold mb-4">
                You already own a course that's always included in this bundle,
                so it can't be purchased this way.
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-3 border-t border-border-default">
              <span className="text-[11px] font-bold text-text-secondary">
                {pickerSelectedIds.length} / {pickerCombo.pickCount} selected
              </span>
              <div className="flex gap-3">
                <button
                  onClick={handleClosePicker}
                  className="px-4 py-2 text-text-secondary hover:text-text-primary text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleContinueComboToPayment}
                  disabled={
                    pickerSelectedIds.length !== pickerCombo.pickCount ||
                    pickerCombo.requiredCourses.some((c) => isOwned(c.courseId))
                  }
                  className="px-5 py-2 bg-brand hover:bg-brand-hover disabled:bg-surface-raised disabled:border disabled:border-border-default disabled:text-text-tertiary text-text-on-accent rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Continue to Payment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Razorpay checkout - shared with the MCQ purchase flow */}
      {(selectedCourse || comboPurchaseDraft) && (
        <RazorpayCheckout
          title={checkoutName}
          item={
            comboPurchaseDraft
              ? {
                  kind: "combo",
                  comboOfferId: comboPurchaseDraft.comboOffer._id,
                  selectedCourseIds: comboPurchaseDraft.selectedCourseIds,
                }
              : { kind: "course", courseId: selectedCourse.courseId }
          }
          onPaid={handlePurchasePaid}
          onClose={handleCloseCheckout}
          telegramMessage={`I am ${user?.fullName || user?.name || "Student"} enrolled in ${checkoutName}, requesting for confirmation and group link`}
          telegramTrackEndpointBase="/api/courses/purchase-requests"
        />
      )}
    </div>
  );
}
