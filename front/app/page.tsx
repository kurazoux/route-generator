/**
 * Placeholder for the future document list.
 *
 * The first screen of the product is the list of route documents, not a
 * generator. This page exists only so the frontend builds while the editor is
 * being implemented; it is replaced in M1 (see `docs/IMPLEMENTATION.md`).
 */
export default function HomePage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "2rem",
        textAlign: "center",
      }}
    >
      <div>
        <h1 style={{ margin: 0 }}>route-generator</h1>
        <p style={{ maxWidth: "36rem", color: "#93a1b5" }}>
          Студия планирования маршрутов. Список документов появится здесь в первом срезе.
        </p>
      </div>
    </main>
  );
}
