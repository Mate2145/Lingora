export default function ProfilePage() {
  return (
    <main className="page-stack">
      <section className="card">
        <h1>Profile</h1>
        <p className="label">Manage timezone, daily goal, and language preferences.</p>
        <div className="grid" style={{ marginTop: "1rem" }}>
          <article className="stat">
            <span className="label">Primary pair</span>
            <span className="value" style={{ fontSize: "1rem" }}>
              Serbian &lt;&gt; Hungarian
            </span>
          </article>
          <article className="stat">
            <span className="label">Daily XP goal</span>
            <span className="value" style={{ fontSize: "1rem" }}>
              50 XP
            </span>
          </article>
        </div>
      </section>
    </main>
  );
}
