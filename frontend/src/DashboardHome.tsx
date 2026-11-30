import BrandLogo from "./BrandLogo";
import Icon from "./Icon";
import { DASHBOARD_ROUTES, type DashboardRoute } from "./dashboardRoutes";

type Props = {
  onNavigate: (path: DashboardRoute) => void;
  /** Signed-in user's full name, used for the greeting. */
  userName?: string;
};

const destinations = [
  {
    path: DASHBOARD_ROUTES.basicChat,
    icon: "chat" as const,
    number: "01",
    title: "AI Assistant",
    description: "Start a natural conversation and get quick, helpful responses.",
    label: "Open basic chat",
    tone: "blue"
  },
  {
    path: DASHBOARD_ROUTES.supportChat,
    icon: "headset" as const,
    number: "02",
    title: "FAQs & orders",
    description: "Find answers from your FAQs and look up customer order details.",
    label: "Explore support chat",
    tone: "accent"
  },
  {
    path: DASHBOARD_ROUTES.documentChat,
    icon: "file" as const,
    number: "03",
    title: "Chat with documents",
    description: "Upload documents, then ask questions grounded in their contents.",
    label: "Explore document chat",
    tone: "accent"
  }
];

function SignedInDashboard({
  firstName,
  onNavigate
}: {
  firstName: string;
  onNavigate: (path: DashboardRoute) => void;
}) {
  return (
    <main className="w-full min-h-0 overflow-y-auto overscroll-contain">
      <div className="mx-auto w-full max-w-[1276px] px-[clamp(15px,3vw,38px)] pt-8 pb-8 max-[900px]:px-[26px] max-[700px]:px-[18px] max-[700px]:pt-6 max-[560px]:px-[15px]">
        <section
          className="relative isolate overflow-hidden rounded-[26px] border border-blue/15 bg-gradient-to-br from-blue-soft via-surface-solid to-accent-soft px-8 py-8 shadow-xl max-[700px]:px-5 max-[700px]:py-6"
          aria-labelledby="workspace-welcome"
        >
          <div className="absolute -top-24 -right-12 size-64 rounded-full bg-accent/10 blur-3xl" aria-hidden="true" />
          <div className="relative z-10 flex min-h-[170px] items-center justify-between gap-8">
            <div className="max-w-[660px]">
              <span className="inline-flex items-center gap-2 rounded-full border border-blue/20 bg-surface-solid/75 px-3 py-2 text-[11px] font-bold tracking-[0.12em] text-blue-strong">
                <Icon name="sparkles" size={15} />
                YOUR WORKSPACE
              </span>
              <h1
                className="mt-4 mb-2 text-[clamp(34px,4vw,52px)] leading-tight font-extrabold tracking-[-0.06em] text-text max-[560px]:text-[34px]"
                id="workspace-welcome"
              >
                Welcome back, <span className="text-blue">{firstName}</span>
              </h1>
              <p className="m-0 max-w-[560px] text-sm leading-7 text-muted">
                Your support tools are ready. Choose an assistant to start a conversation or get answers from your knowledge.
              </p>
            </div>
            <div className="grid size-36 shrink-0 place-items-center rounded-[30px] border border-border/70 bg-surface-solid/70 shadow-lg max-[700px]:hidden" aria-hidden="true">
              <BrandLogo className="size-24 drop-shadow-md" />
            </div>
          </div>
        </section>

        <section className="mt-8" aria-labelledby="workspace-tools-title">
          <div className="mb-4 flex items-end justify-between gap-4 max-[700px]:flex-col max-[700px]:items-start max-[700px]:gap-1">
            <div>
              <span className="text-[11px] font-bold tracking-[0.12em] text-accent">YOUR ASSISTANTS</span>
              <h2 className="mt-1.5 mb-0 text-[23px] font-bold tracking-[-0.04em] text-text" id="workspace-tools-title">
                Choose a workspace
              </h2>
            </div>
            <p className="m-0 text-xs text-muted">Each assistant is designed for a different support task.</p>
          </div>
          <div className="grid grid-cols-3 gap-3.5 max-[700px]:grid-cols-2 max-[560px]:grid-cols-1">
            {destinations.map((destination) => (
              <button
                type="button"
                key={destination.path}
                className="group flex min-h-[205px] flex-col items-start rounded-2xl border border-border bg-surface p-5 text-left text-text shadow-sm transition hover:-translate-y-1 hover:border-blue/35 hover:shadow-lg max-[560px]:min-h-0"
                onClick={() => onNavigate(destination.path)}
              >
                <span className={`grid size-11 place-items-center rounded-[14px] ${destination.tone === "blue" ? "bg-blue-soft text-blue" : "bg-accent-soft text-accent"}`}>
                  <Icon name={destination.icon} size={21} />
                </span>
                <strong className="mt-4 text-sm font-bold">{destination.title}</strong>
                <span className="mt-1.5 text-xs leading-relaxed text-muted">{destination.description}</span>
                <span className={`mt-auto inline-flex items-center gap-1.5 pt-4 text-xs font-bold ${destination.tone === "blue" ? "text-blue" : "text-accent"}`}>
                  Open workspace
                  <span className="text-[15px] transition-transform group-hover:translate-x-1" aria-hidden="true">→</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-border bg-surface/75 px-5 py-4 text-xs font-semibold text-muted" aria-label="Workspace capabilities">
          <span className="inline-flex items-center gap-2"><Icon className="text-green" name="check" size={15} />Grounded answers</span>
          <span className="inline-flex items-center gap-2"><Icon className="text-green" name="check" size={15} />FAQ and order lookup</span>
          <span className="inline-flex items-center gap-2"><Icon className="text-green" name="check" size={15} />Document OCR and search</span>
        </div>
      </div>
    </main>
  );
}

export default function DashboardHome({ onNavigate, userName }: Props) {
  const firstName = userName?.trim().split(/\s+/)[0];

  if (firstName) {
    return <SignedInDashboard firstName={firstName} onNavigate={onNavigate} />;
  }

  return (
    <main className="w-full min-h-0 overflow-y-auto overscroll-contain">
      <div className="mx-auto w-full max-w-[1276px] px-[clamp(15px,3vw,38px)] pt-10 pb-5 max-[900px]:px-[26px] max-[700px]:px-[18px] max-[700px]:pt-7 max-[560px]:px-[15px] max-[560px]:pt-6">
        <section className="grid min-h-[390px] grid-cols-[minmax(0,1fr)_minmax(390px,0.94fr)] items-center gap-[34px] max-[900px]:grid-cols-[minmax(0,1fr)_minmax(330px,0.9fr)] max-[900px]:gap-[22px] max-[700px]:grid-cols-1 max-[700px]:gap-1" aria-labelledby="home-title">
          <div className="relative z-[1] py-2 pb-4 max-[700px]:pt-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue/20 bg-blue-soft/65 px-3 py-2 text-[11px] font-bold tracking-[0.12em] text-blue-strong">
              <Icon name="sparkles" size={15} />
              ONE SMARTER SUPPORT WORKSPACE
            </span>
            <h1 className="my-[22px] mb-[15px] max-w-[610px] text-[clamp(42px,5vw,65px)] leading-[1.04] font-extrabold tracking-[-0.065em] text-text max-[900px]:text-[clamp(40px,5vw,56px)] max-[700px]:mt-[17px] max-[700px]:text-[clamp(42px,9vw,60px)] max-[560px]:text-[clamp(38px,10vw,49px)]" id="home-title">
              Better answers.
              <span className="text-blue"> Happier customers.</span>
            </h1>
            <p className="m-0 max-w-[530px] text-[15px] leading-[1.8] text-muted max-[700px]:max-w-[580px] max-[700px]:text-sm">
              AI Customer Support brings conversations, FAQs, orders, and your
              documents together—so finding a helpful answer feels effortless.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-5">
              <button
                type="button"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[13px] bg-gradient-to-r from-blue-strong to-accent px-[17px] text-[13px] font-bold text-white shadow-[0_7px_17px_color-mix(in_srgb,var(--blue)_22%,transparent)] transition hover:-translate-y-px hover:shadow-lg dark:text-slate-950"
                onClick={() => onNavigate(DASHBOARD_ROUTES.basicChat)}
              >
                <Icon name="chat" size={17} />
                Start a conversation
              </button>
              <button
                type="button"
                className="group inline-flex min-h-10 items-center gap-2 border-0 bg-transparent py-2 text-[13px] font-semibold text-text"
                onClick={() => onNavigate(DASHBOARD_ROUTES.documentChat)}
              >
                Explore document chat
                <span className="text-lg text-accent transition-transform group-hover:translate-x-1" aria-hidden="true">→</span>
              </button>
            </div>
            <div className="mt-6 flex flex-wrap gap-x-4 gap-y-2 max-[560px]:gap-x-3" aria-label="Application capabilities">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted"><Icon className="text-green" name="check" size={15} />Grounded answers</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted"><Icon className="text-green" name="check" size={15} />Document OCR</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted"><Icon className="text-green" name="check" size={15} />Semantic search</span>
            </div>
          </div>

          <div className="home-art" aria-label="Illustration of connected AI support tools" role="img">
            <div className="art-orbit art-orbit-one" />
            <div className="art-orbit art-orbit-two" />
            <div className="art-spark art-spark-one"><Icon name="sparkles" size={19} /></div>
            <div className="art-spark art-spark-two"><Icon name="plus" size={13} /></div>
            <div className="art-window">
              <div className="art-window-bar">
                <span /><span /><span />
                <i>support workspace</i>
              </div>
              <div className="art-window-body">
                <div className="art-side-rail">
                  <b><Icon name="sparkles" size={15} /></b>
                  <span><Icon name="chat" size={14} /></span>
                  <span><Icon name="file" size={14} /></span>
                  <span><Icon name="headset" size={14} /></span>
                </div>
                <div className="art-conversation">
                  <div className="art-status"><i />AI ASSISTANT <span>READY TO HELP</span></div>
                  <div className="art-question">
                    <span className="art-mini-avatar"><Icon name="user" size={13} /></span>
                    <div><i /><i className="short" /></div>
                  </div>
                  <div className="art-answer">
                    <span className="art-mini-avatar assistant"><Icon name="bot" size={14} /></span>
                    <div className="art-answer-card">
                      <strong><Icon name="sparkles" size={12} /> A helpful answer, grounded in your knowledge.</strong>
                      <i /><i className="medium" /><i className="short" />
                    </div>
                  </div>
                  <div className="art-source">
                    <Icon name="file" size={13} />
                    <span>Source found in your documents</span>
                    <Icon name="check" size={13} />
                  </div>
                </div>
              </div>
              <div className="art-window-footer"><span>Ask anything about your support content</span><b><Icon name="send" size={14} /></b></div>
            </div>
            <div className="art-float-card art-float-top">
              <span className="art-float-icon"><Icon name="file" size={16} /></span>
              <span><b>Knowledge connected</b><small>FAQs · orders · documents</small></span>
              <Icon name="check" size={15} />
            </div>
            <div className="art-float-card art-float-bottom">
              <span className="art-live-dot" />
              <span><b>Context-aware</b><small>Answers with relevant sources</small></span>
            </div>
          </div>
        </section>

        <section className="mt-[33px] max-[700px]:mt-3" aria-labelledby="tools-title">
          <div className="mb-[17px] flex items-end justify-between gap-5 max-[700px]:flex-col max-[700px]:items-start max-[700px]:gap-1">
            <div>
              <span className="text-[11px] font-bold tracking-[0.12em] text-accent">YOUR SUPPORT TOOLKIT</span>
              <h2 className="mt-1.5 text-[22px] font-bold tracking-[-0.04em] text-text" id="tools-title">Where would you like to start?</h2>
            </div>
            <p className="m-0 mb-0.5 text-xs text-muted">Choose a workspace to jump right in.</p>
          </div>
          <div className="grid grid-cols-3 gap-3.5 max-[700px]:grid-cols-2 max-[560px]:grid-cols-1 max-[560px]:gap-2.5">
            {destinations.map((destination) => (
              <button
                type="button"
                className={`group flex min-w-0 flex-col items-start rounded-2xl border border-border bg-surface p-[17px] text-left text-text shadow-[0_7px_20px_rgba(32,57,101,0.035)] transition duration-150 hover:-translate-y-[3px] hover:shadow-lg ${destination.tone === "blue" ? "hover:border-blue/45 hover:shadow-blue/10" : "hover:border-accent/45 hover:shadow-accent/10"} ${destination.path === DASHBOARD_ROUTES.documentChat ? "max-[700px]:col-span-2 max-[560px]:col-span-1" : ""}`}
                key={destination.path}
                onClick={() => onNavigate(destination.path)}
              >
                <span className="mb-3.5 flex w-full items-center justify-between">
                  <span className={`grid size-[39px] place-items-center rounded-xl ${destination.tone === "blue" ? "bg-blue-soft text-blue" : "bg-accent-soft text-accent"}`}><Icon name={destination.icon} size={20} /></span>
                  <span className="text-[11px] font-bold tracking-[0.08em] text-muted">{destination.number}</span>
                </span>
                <strong className="text-sm font-bold tracking-[-0.02em]">{destination.title}</strong>
                <span className="mt-1.5 min-h-[38px] text-xs leading-relaxed text-muted max-[560px]:min-h-0">{destination.description}</span>
                <span className={`mt-3 flex w-full items-center justify-between border-t border-border pt-3 text-xs font-bold ${destination.tone === "blue" ? "text-blue" : "text-accent"}`}>{destination.label}<span className="text-[15px] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true">↗</span></span>
              </button>
            ))}
          </div>
        </section>

        <section className="mt-5 grid grid-cols-[1.05fr_1fr_auto_1fr_auto_1fr] items-center gap-[15px] rounded-[17px] border border-border bg-[linear-gradient(105deg,var(--blue-soft),var(--surface)_52%,var(--accent-soft))] p-[21px] max-[900px]:grid-cols-[1fr_auto_1fr_auto_1fr] max-[900px]:gap-3 max-[700px]:grid-cols-2 max-[700px]:gap-[18px] max-[700px]:p-[18px] max-[560px]:grid-cols-1" aria-label="How AI Customer Support works">
          <div className="max-[900px]:col-span-full max-[700px]:col-span-full max-[560px]:col-span-auto">
            <span className="text-[11px] font-bold tracking-[0.12em] text-accent">HOW IT WORKS</span>
            <h2 className="mt-1.5 text-lg leading-tight font-bold tracking-[-0.04em] text-text">From your knowledge<br />to a useful answer.</h2>
          </div>
          <div className="grid min-w-0 justify-items-start gap-1">
            <span className="mb-0.5 grid size-[31px] place-items-center rounded-[10px] bg-blue-soft text-blue-strong"><Icon name="upload" size={18} /></span>
            <span className="text-[11px] font-bold tracking-[0.1em] text-muted">STEP 01</span>
            <strong className="text-xs text-text">Bring your knowledge</strong>
            <p className="m-0 text-xs leading-snug text-muted">Use FAQs, order data, or upload your documents.</p>
          </div>
          <span className="h-px w-5 bg-gradient-to-r from-blue to-accent opacity-50 max-[700px]:hidden" aria-hidden="true" />
          <div className="grid min-w-0 justify-items-start gap-1">
            <span className="mb-0.5 grid size-[31px] place-items-center rounded-[10px] bg-accent-soft text-accent"><Icon name="sparkles" size={18} /></span>
            <span className="text-[11px] font-bold tracking-[0.1em] text-muted">STEP 02</span>
            <strong className="text-xs text-text">Find relevant context</strong>
            <p className="m-0 text-xs leading-snug text-muted">Search retrieves information related to the question.</p>
          </div>
          <span className="h-px w-5 bg-gradient-to-r from-blue to-accent opacity-50 max-[700px]:hidden" aria-hidden="true" />
          <div className="grid min-w-0 justify-items-start gap-1 max-[700px]:col-span-full max-[560px]:col-span-auto">
            <span className="mb-0.5 grid size-[31px] place-items-center rounded-[10px] bg-blue-soft text-blue"><Icon name="bot" size={18} /></span>
            <span className="text-[11px] font-bold tracking-[0.1em] text-muted">STEP 03</span>
            <strong className="text-xs text-text">Answer with confidence</strong>
            <p className="m-0 text-xs leading-snug text-muted">AI uses that context to shape a more useful response.</p>
          </div>
        </section>

        <footer className="flex items-center justify-between gap-3 px-0.5 pt-[17px] pb-1 text-xs text-muted max-[560px]:flex-col max-[560px]:items-start">
          <span className="inline-flex items-center gap-2 font-bold text-blue-strong"><BrandLogo className="size-[23px] rounded-lg" />AI Customer Support</span>
          <span>One workspace. More helpful conversations.</span>
        </footer>
      </div>
    </main>
  );
}
