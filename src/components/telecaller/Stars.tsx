export function Stars({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="whitespace-nowrap text-base leading-none text-amber-500" aria-label={`${count} star`}>
      {"★".repeat(count)}
    </span>
  );
}
