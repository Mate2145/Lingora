import Link from "next/link";

export default function HomePage() {
  return (
    <main className="page-stack">
      <section className="hero-card">
        <p className="badge">Lingora v1</p>
        <h1>Build a daily Serbian-Hungarian habit.</h1>
        <p>
          Vocabulary-first learning with a lesson path, streak tracking, and spaced repetition reviews.
        </p>
        <div className="row">
          <Link href="/dashboard" className="btn-primary">
            Open dashboard
          </Link>
          <Link href="/learn" className="btn-ghost">
            Start learning
          </Link>
        </div>
      </section>
    </main>
  );
}
