import ThreadArt from './ThreadArt';

export default function AuthShell({ title, subtitle, topRight, children }) {
  return (
    <main className="auth-shell">
      <div className="auth-side">
        <div className="auth-top">
          <div className="wordmark"><img src="/logo.svg" alt="" width="36"/>Tether</div>
          {topRight}
        </div>
        <section className="auth-form">
          <h1>{title}</h1>
          {subtitle && <p className="auth-subtitle">{subtitle}</p>}
          {children}
          <nav aria-label="About Tether" className="mt-6 flex flex-wrap justify-center gap-4 text-xs underline">
            <a href="/about.html">About Tether</a>
            <a href="/privacy.html">Privacy policy</a>
            <a href="/terms.html">Terms</a>
          </nav>
        </section>
      </div>
      <aside className="auth-art">
        <div className="auth-copy">
          <p className="flex items-center gap-3"><span className="h-px w-8 bg-violet-300"/> Tether CRM</p>
          <h2>From first hello<br/>to <em>closed deal.</em></h2>
        </div>
        <ThreadArt />
        <p className="auth-foot">Keep conversations, follow-ups and deals together.</p>
      </aside>
    </main>
  );
}
