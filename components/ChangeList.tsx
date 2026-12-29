import type { Change } from "@/lib/requests/changes";

/** 딸이 고친 곳을 고치기 전과 나란히 보여준다. 고친 곳이 없으면 아무것도 그리지 않는다. */
export default function ChangeList({ title, changes }: { title: string; changes: Change[] }) {
  if (!changes.length) return null;
  return (
    <div className="changes">
      <b>{title}</b>
      {changes.map(({ label, before, after }) => (
        <p key={label}>
          {label}: <s>{before}</s> → <strong>{after}</strong>
        </p>
      ))}
    </div>
  );
}
