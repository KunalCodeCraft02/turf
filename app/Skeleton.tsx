export default function Skeleton({
  meals = false,
  indoor = false,
}: {
  meals?: boolean;
  indoor?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={meals ? "shimmer meal-load" : "shimmer screen"}
    >
      {!meals && (
        <header>
          <b className="brand">
            <i />
            TURF<em>.</em>
          </b>
          <i className="ghost avatar" />
        </header>
      )}
      <small>
        {meals
          ? "Groq is planning your week…"
          : indoor
            ? "Loading your training…"
            : "Loading TURF…"}
      </small>
      <div className="ghost lead">
        <i />
        <i />
        <i />
      </div>
      {meals || indoor ? (
        [0, 1, 2, 3].map((i) => (
          <div key={i} className="ghost row-load">
            <i />
            <i />
          </div>
        ))
      ) : (
        <>
          <div className="ghost tabs-load" />
          <div className="ghost map-load" />
        </>
      )}
      {!meals && <div className="ghost tabs-load" />}
    </div>
  );
}
