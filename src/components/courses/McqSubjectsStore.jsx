import { useEffect, useState } from "react";
import Icon from "../mcq/Icon";
import { Chip } from "../mcq/ui";
import RazorpayCheckout from "../RazorpayCheckout";
import { mcq, errorMessage } from "../../lib/mcqApi";
import { PRODUCTS, checkoutKind, subjectCheckoutTitle, subjectTelegramMessage } from "../../lib/mcqProducts";
import { KASAUTI_LIVE, useAbhyasLive } from "../../lib/features";

const priceOf = (p) => (p ? (p.useDiscount ? p.discountedPrice : p.price) : null);
const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

// Prelims MCQs on Buy & Plans: one card per subject. Abhyas (topic-wise practice) and Kasauti (test series)
// are separate products with their own prices; each is sold only once it is live (admins see both, to check
// prices). Visitors see the cards too; "Buy" sends them to sign in first.
export default function McqSubjectsStore({ user, guest = false, onLogin, onOpen }) {
  const abhyasLive = useAbhyasLive();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [buying, setBuying] = useState(null); // { subject, product }

  useEffect(() => {
    let cancelled = false;
    mcq("/store")
      .then((d) => { if (!cancelled) { setData(d); setError(""); } })
      .catch((err) => { if (!cancelled) setError(errorMessage(err, "Could not load MCQ subjects.")); });
    return () => { cancelled = true; };
  }, [reload]);

  if (!data && !error) {
    return <section className="mt-10 h-40 rounded-2xl bg-sunken animate-pulse" aria-label="Loading Prelims MCQs" />;
  }
  if (error) {
    return (
      <section className="mt-10 p-5 rounded-2xl border border-border-default bg-surface text-sm text-text-secondary flex items-center justify-between gap-3">
        <span>{error}</span>
        <button type="button" onClick={() => setReload((k) => k + 1)} className="font-bold text-brand cursor-pointer">Try again</button>
      </section>
    );
  }

  const isAdmin = !!data.isAdmin;
  const sellAbhyas = abhyasLive || isAdmin;
  const sellKasauti = KASAUTI_LIVE || isAdmin;
  const subjects = data.subjects.filter((s) => isAdmin || (sellAbhyas && s.abhyas.pricing) || (sellKasauti && s.kasauti.pricing));
  if (!subjects.length) return null;

  return (
    <section className="mt-10 md:mt-14" aria-label="Prelims MCQs">
      <div className="mb-5">
        <p className="text-xs font-bold uppercase tracking-wider text-brand">Prelims MCQs</p>
        <h2 className="text-xl md:text-3xl font-display font-semibold text-text-primary tracking-tight mt-1">
          {PRODUCTS.practice.name}: {PRODUCTS.practice.tagline.toLowerCase()}, one subject at a time
        </h2>
        <p className="text-sm text-text-secondary mt-2 max-w-3xl leading-relaxed">
          Every past-year question of the subject, sorted topic by topic. Answer, see why it is right and how everyone else answered,
          and revise your mistakes on time. Your progress shows for every topic and subtopic.
          {sellKasauti && <> <b className="text-text-primary">{PRODUCTS.tests.name}</b> ({PRODUCTS.tests.tagline.toLowerCase()}) is bought separately.</>}
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {subjects.map((s) => (
          <SubjectCard
            key={s.subject}
            s={s}
            guest={guest}
            isAdmin={isAdmin}
            sellAbhyas={sellAbhyas}
            sellKasauti={sellKasauti}
            onBuy={(product) => (guest ? onLogin?.() : setBuying({ subject: s.subject, product }))}
            onOpen={onOpen}
          />
        ))}
      </div>

      {buying && (
        <RazorpayCheckout
          title={subjectCheckoutTitle(buying.subject, buying.product)}
          item={{ kind: checkoutKind(buying.product), subject: buying.subject }}
          onPaid={() => setReload((k) => k + 1)}
          onClose={() => setBuying(null)}
          telegramMessage={subjectTelegramMessage(user, buying.subject, buying.product)}
          telegramTrackEndpointBase="/api/mcq/purchase-requests"
        />
      )}
    </section>
  );
}

function SubjectCard({ s, guest, isAdmin, sellAbhyas, sellKasauti, onBuy, onOpen }) {
  const { abhyas, kasauti } = s;
  const testsLine = kasauti.tests
    ? [kasauti.full ? plural(kasauti.full, "full test") : null, kasauti.sectional ? plural(kasauti.sectional, "sectional test") : null].filter(Boolean).join(" + ") || plural(kasauti.tests, "test")
    : "No tests yet";

  return (
    <article className="bg-surface border border-border-default rounded-2xl p-5 md:p-6 flex flex-col gap-4 shadow-sm">
      <h3 className="text-xl font-display font-extrabold text-text-primary leading-tight">{s.subject}</h3>

      {sellAbhyas && (
        <Offer
          product="practice"
          offer={abhyas}
          guest={guest}
          isAdmin={isAdmin}
          onBuy={() => onBuy("practice")}
          onOpen={() => onOpen?.(PRODUCTS.practice.tab)}
          facts={abhyas.questions
            ? [plural(abhyas.questions, "question"), plural(abhyas.topics, "topic"), plural(abhyas.subtopics, "subtopic"), abhyas.cseQuestions ? `${abhyas.cseQuestions.toLocaleString()} asked in UPSC CSE` : null].filter(Boolean)
            : ["Questions coming soon"]}
          note={!abhyas.owned && abhyas.pricing?.previewCount > 0
            ? `Try before you buy: the first ${abhyas.pricing.previewCount} questions of every subtopic are free.`
            : null}
        />
      )}

      {sellKasauti ? (
        <Offer
          product="tests"
          offer={kasauti}
          guest={guest}
          isAdmin={isAdmin}
          onBuy={() => onBuy("tests")}
          onOpen={() => onOpen?.(PRODUCTS.tests.tab)}
          facts={[testsLine, "Timed, ranked, full report"]}
          note={isAdmin && !KASAUTI_LIVE ? `Students don't see ${PRODUCTS.tests.name} yet (it is switched off).` : null}
        />
      ) : (
        <p className="text-xs text-text-tertiary flex items-center gap-1.5">
          <Icon name={PRODUCTS.tests.icon} className="w-3.5 h-3.5" /> {PRODUCTS.tests.name} ({PRODUCTS.tests.tagline.toLowerCase()}) for {s.subject}: coming soon.
        </p>
      )}
    </article>
  );
}

// One product of a subject: what it holds, its price and the button to buy or open it
function Offer({ product, offer, facts, note, guest, isAdmin, onBuy, onOpen }) {
  const P = PRODUCTS[product];
  const p = offer.pricing;
  const price = priceOf(p);
  const discounted = p?.useDiscount && p.discountedPrice < p.price;
  return (
    <div className={`rounded-xl border p-4 flex flex-col gap-3 ${product === "practice" ? "border-brand/30 bg-accent-soft-bg/40" : "border-border-default bg-sunken"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-extrabold text-text-primary"><Icon name={P.icon} className="w-4 h-4 text-brand" /> {P.name} <span className="font-semibold text-text-tertiary">· {P.tagline}</span></p>
          <p className="text-sm text-text-secondary mt-1">{facts.join(" · ")}</p>
        </div>
        {offer.owned ? <Chip tone="success"><Icon name="check" className="w-3.5 h-3.5" strokeWidth={3} /> {p?.isFree && !isAdmin ? "Free" : "Unlocked"}</Chip>
          : offer.pending ? <Chip tone="warning">Pending verification</Chip>
            : !p ? <Chip tone="neutral">No price set</Chip> : null}
      </div>

      {note && <p className="text-xs text-text-secondary flex items-start gap-1.5"><Icon name="sparkles" className="w-3.5 h-3.5 text-brand mt-0.5 shrink-0" /> {note}</p>}
      {isAdmin && !p && <p className="text-xs text-status-warning-text">Not for sale until it has a price: set one in Manage MCQ → Pricing.</p>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {offer.owned ? (
          <button type="button" onClick={onOpen} className="inline-flex items-center gap-1.5 rounded-xl font-bold text-sm px-4 py-2.5 cursor-pointer bg-brand text-text-on-accent hover:opacity-90">
            Open {P.name} <Icon name="arrowRight" className="w-4 h-4" />
          </button>
        ) : (
          <>
            <div>
              {price != null && (
                <p className="flex items-baseline gap-2">
                  <span className="text-2xl font-display font-extrabold text-text-primary">₹{price}</span>
                  {discounted && <span className="text-sm text-text-tertiary line-through">₹{p.price}</span>}
                </p>
              )}
              {price != null && <p className="text-xs text-text-tertiary">One-time · {P.name} only</p>}
            </div>
            {offer.pending ? (
              <span className="text-xs text-text-secondary max-w-[15rem]">Payment received. {P.name} opens once it is verified, usually within a few hours.</span>
            ) : price != null && (
              <button type="button" onClick={onBuy} className="inline-flex items-center gap-2 rounded-xl bg-brand text-text-on-accent font-bold text-sm px-5 py-2.5 cursor-pointer hover:opacity-90">
                <Icon name="lock" className="w-4 h-4" /> {guest ? "Sign in to buy" : `Buy ${P.name} — ₹${price}`}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
