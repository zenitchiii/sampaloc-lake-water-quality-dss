export default function CardGrid({
  items,
  numbered = false,
}: {
  items: { title: string; text: string }[];
  numbered?: boolean;
}) {
  return (
    <>
      {items.map(({ title, text }, index) => (
        <div className="card rv" key={title}>
          {numbered && <span className="num">{index + 1}</span>}
          <h3>{title}</h3>
          <p>{text}</p>
        </div>
      ))}
    </>
  );
}
