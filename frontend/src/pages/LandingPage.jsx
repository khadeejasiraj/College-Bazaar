import { ArrowRight, ShoppingBag, Tag, Repeat, HeartHandshake, MailCheck, ShieldCheck, PackagePlus, Users, BookOpen, Laptop, Ruler, Sparkles } from 'lucide-react';
import Button from '../components/common/Button';
import { useAuth, homePathFor } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const FEATURES = [
  { icon: ShoppingBag, title: 'Buy Affordable Products', text: 'Find textbooks, gadgets and essentials from seniors and classmates at student-friendly prices.', tone: 'bg-brand-50 text-brand-700' },
  { icon: Tag, title: 'Sell Unused Items', text: 'Turn the things you no longer need into cash — list them in under two minutes.', tone: 'bg-indigo-50 text-indigo-700' },
  { icon: Repeat, title: 'Exchange Products', text: 'Swap your old calculator for a lab coat. Trade what you have for what you need.', tone: 'bg-sky-50 text-sky-700' },
  { icon: HeartHandshake, title: 'Donate and Reuse', text: 'Give items away for free and help a fellow student while reducing waste.', tone: 'bg-emerald-50 text-emerald-700' },
];

const STEPS = [
  { icon: MailCheck, title: 'Register using your college email', text: 'Sign up with your official college email address.' },
  { icon: ShieldCheck, title: 'Get your student account verified', text: 'An administrator reviews and approves your registration.' },
  { icon: PackagePlus, title: 'List products or explore items', text: 'Post what you want to sell, swap or donate — or browse listings.' },
  { icon: Users, title: 'Connect with your college community', text: 'Meet on campus and trade with people you can trust.' },
];

function HeroVisual() {
  const cards = [
    { icon: BookOpen, title: 'Engineering Mathematics', meta: 'Textbooks · Good', price: '₹350', badge: 'For Sale', badgeCls: 'bg-brand-50 text-brand-700', cls: 'left-0 top-0 rotate-[-4deg]' },
    { icon: Laptop, title: 'Scientific Calculator', meta: 'Electronics · Like New', price: 'Exchange', badgeCls: 'bg-sky-50 text-sky-700', badge: 'Exchange', cls: 'right-0 top-[150px] rotate-[3deg]' },
    { icon: Ruler, title: 'Drafter & Drawing Kit', meta: 'Engineering Tools · Used', price: 'FREE', badge: 'Free Donation', badgeCls: 'bg-emerald-50 text-emerald-700', cls: 'left-6 top-[300px] rotate-[-1deg]' },
  ];
  return (
    <div className="relative mx-auto h-[430px] w-full max-w-md" aria-hidden>
      <div className="absolute inset-6 rounded-[2.5rem] bg-gradient-to-br from-brand-200/60 via-indigo-100 to-white blur-2xl" />
      {cards.map((c) => (
        <div key={c.title} className={`absolute w-64 rounded-2xl border border-white bg-white/95 p-4 shadow-pop ${c.cls}`}>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-brand-100 to-indigo-50 text-brand-700"><c.icon className="h-6 w-6" /></div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{c.title}</p>
              <p className="truncate text-xs text-muted">{c.meta}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${c.badgeCls}`}>{c.badge}</span>
            <span className="text-base font-bold text-ink">{c.price}</span>
          </div>
        </div>
      ))}
      <p className="absolute -bottom-8 left-0 right-0 text-center text-[11px] text-muted">Illustration — sample listing layout</p>
    </div>
  );
}

export default function LandingPage() {
  useDocumentTitle(null);
  const { user } = useAuth();
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 -z-10 h-[620px] bg-[radial-gradient(60%_60%_at_70%_10%,rgba(91,60,196,0.14),transparent),radial-gradient(40%_50%_at_10%_30%,rgba(67,56,202,0.08),transparent)]" />
        <div className="container-page grid items-center gap-14 py-14 sm:py-20 lg:grid-cols-2 lg:py-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-semibold text-brand-700 shadow-sm">
              <Sparkles className="h-3.5 w-3.5" /> For verified college students only
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-6xl">
              Your Campus, <span className="bg-gradient-to-r from-brand-600 to-secondary bg-clip-text text-transparent">Your Marketplace.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              Buy, sell, exchange and donate products within your college community. Make student life more affordable and sustainable.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button to={user ? homePathFor(user) : '/register'} size="lg" rightIcon={ArrowRight}>Get Started</Button>
              <Button to="/marketplace" size="lg" variant="outline">Explore College Bazaar</Button>
            </div>
            <p className="mt-4 text-xs text-muted">Exploring listings requires a verified student account.</p>
          </div>
          <div className="pb-8"><HeroVisual /></div>
        </div>
      </section>

      <section id="features" className="py-16 sm:py-20">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">What you can do</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Everything students trade, in one place</h2>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="card p-6 transition-shadow hover:shadow-pop">
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${f.tone}`}><f.icon className="h-6 w-6" /></div>
                <h3 className="mt-5 text-base font-semibold text-ink">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-20 bg-white py-16 sm:py-20">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">How it works</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Start trading in four simple steps</h2>
          </div>
          <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative rounded-2xl border border-line bg-canvas p-6">
                <span className="text-xs font-bold uppercase tracking-wider text-brand-600">Step {i + 1}</span>
                <div className="mt-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white text-brand-700 shadow-card"><s.icon className="h-5 w-5" /></div>
                <h3 className="mt-4 text-base font-semibold text-ink">{s.title}</h3>
                <p className="mt-1.5 text-sm text-muted">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="about" className="scroll-mt-20 py-16 sm:py-20">
        <div className="container-page grid items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">About College Bazaar</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Built for students, kept within campus</h2>
            <p className="mt-4 leading-relaxed text-muted">
              Every semester, useful textbooks, lab equipment, electronics and furniture go unused while other students pay full price
              for the same things. College Bazaar connects them — in a closed marketplace where every member is a verified student of the college.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-ink">
              {['College email domain check at registration', 'Manual approval of every student account by an administrator', 'Listings tied to real, verified student profiles'].map((t) => (
                <li key={t} className="flex items-start gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" /> {t}</li>
              ))}
            </ul>
          </div>
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-secondary p-8 text-white sm:p-10">
            <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
            <h3 className="relative text-2xl font-bold">Ready to clear your shelf — or fill it?</h3>
            <p className="relative mt-3 text-brand-100">Create your account with your college email. Once an admin verifies you, you can start listing and exploring.</p>
            <div className="relative mt-7 flex flex-col gap-3 sm:flex-row">
              <Button to="/register" variant="white" size="lg">Create account</Button>
              <Button to="/login" size="lg" className="border border-white/40 bg-white/10 text-white hover:bg-white/20">I already have one</Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
